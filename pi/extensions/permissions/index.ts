import { randomUUID } from "node:crypto";
import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type ExtensionAPI, type ExtensionContext, getAgentDir } from "@earendil-works/pi-coding-agent";
import { criticalWritePath, commandReason } from "./policy.ts";

type Shell = "bash" | "powershell";
type Rule = { shell: Shell; cwd: string; kind: "exact" | "prefix"; text: string };

const NO = "No, bloquear";
const YES = "Sí, solo esta vez";
const EXACT = "Sí, recordar este comando exacto";
const PREFIX = "Sí, recordar comandos que empiecen por…";
const RESPONSE = "Sí, no preguntar más en esta respuesta";
const SESSION = "Sí, no preguntar más en esta sesión";

function path(): string { return join(getAgentDir(), "permissions.json"); }

function isRule(value: unknown): value is Rule {
  if (!value || typeof value !== "object") return false;
  const { shell, cwd, kind, text } = value as Partial<Rule>;
  return (shell === "bash" || shell === "powershell") && typeof cwd === "string" && typeof text === "string" &&
    (kind === "exact" || (shell === "bash" && kind === "prefix" && literalWords(text) === text));
}

function savedRules(): Rule[] {
  try {
    const parsed = JSON.parse(readFileSync(path(), "utf8"));
    return Array.isArray(parsed?.rules) ? parsed.rules.filter(isRule) : [];
  } catch { return []; }
}

function saveRules(rules: Rule[]): void {
  const file = path();
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, `${JSON.stringify({ rules }, null, 2)}\n`, { mode: 0o600, flag: "wx" });
    renameSync(temporary, file);
  } finally { rmSync(temporary, { force: true }); }
}

// shortcut: prefix rules accept only literal Bash words; use exact rules for shell syntax.
function literalWords(command: string): string | undefined {
  if (!command || /[^\w./ \t-]/.test(command)) return;
  return command.trim().split(/[ \t]+/).join(" ") || undefined;
}

function startsWithWords(command: string | undefined, prefix: string): boolean {
  return command === prefix || command?.startsWith(`${prefix} `) === true;
}

function display(text: string): string {
  return JSON.stringify(text).replace(/[\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,
    char => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

export default function (pi: ExtensionAPI) {
  let paused: "response" | "session" | undefined;
  let queue = Promise.resolve();
  const updateStatus = (ctx: ExtensionContext) =>
    ctx.ui.setStatus("permissions", paused === "session" ? "avisos pausados · sesión" : paused ? "avisos pausados · respuesta" : undefined);
  const endResponse = (ctx: ExtensionContext) => {
    if (paused !== "response") return;
    paused = undefined;
    updateStatus(ctx);
  };
  pi.on("session_start", (_event, ctx) => updateStatus(ctx));
  pi.on("agent_settled", (_event, ctx) => endResponse(ctx));
  pi.on("message_start", (event, ctx) => {
    if (event.message.role === "user") endResponse(ctx);
  });

  pi.registerCommand("permissions", {
    description: "Manage remembered approvals and resume permission prompts",
    handler: async (_args, ctx) => {
      const resume = "Volver a preguntar";
      const manage = "Ver o revocar reglas guardadas";
      const choice = await ctx.ui.select("Permisos", [manage, ...(paused ? [resume] : []), "Cerrar"]);
      if (choice === resume) {
        paused = undefined;
        updateStatus(ctx);
      } else if (choice === manage) {
        const rules = savedRules();
        if (!rules.length) { ctx.ui.notify("No hay reglas guardadas.", "info"); return; }
        const options = rules.map((rule, i) => `${i + 1}. ${rule.shell} · ${rule.kind === "exact" ? "exacto" : "prefijo"} · ${display(rule.cwd)} · ${display(rule.text)}`);
        const selected = await ctx.ui.select("Elige una regla para revocarla", ["Volver", ...options]);
        const rule = rules[options.indexOf(selected ?? "")];
        if (!rule) return;
        try {
          saveRules(savedRules().filter(r => !(r.shell === rule.shell && r.cwd === rule.cwd && r.kind === rule.kind && r.text === rule.text)));
          ctx.ui.notify("Regla revocada.", "info");
        } catch { ctx.ui.notify("No se pudo revocar la regla.", "error"); }
      }
    },
  });

  pi.on("tool_call", async (event, ctx) => {
    if (paused) return;
    const input = event.input as Record<string, unknown>;
    const shell = event.toolName === "bash" || event.toolName === "powershell" ? event.toolName : undefined;
    const detail = shell ? input.command : input.path;
    if (typeof detail !== "string") return;
    const reason = shell ? commandReason(detail, ctx.cwd) :
      (event.toolName === "write" || event.toolName === "edit") && criticalWritePath(detail, ctx.cwd)
        ? "Escribir un archivo crítico del sistema" : undefined;
    if (!reason) return;
    const words = shell === "bash" ? literalWords(detail) : undefined;
    const blocked = { block: true, reason: "Escritura crítica del sistema rechazada. No reintentar por otra vía." };
    const previous = queue;
    let release!: () => void;
    queue = new Promise<void>(done => { release = done; });
    await previous;
    try {
      if (paused) return;
      if (shell && savedRules().some(rule => rule.shell === shell && rule.cwd === ctx.cwd &&
        (rule.kind === "exact" ? rule.text === detail : startsWithWords(words, rule.text)))) return;
      if (!ctx.hasUI) return { block: true, reason: `Permisos: ${reason}. Sin interfaz para confirmar.` };
      const choices = [NO, YES];
      if (shell) choices.push(EXACT);
      if (words) choices.push(PREFIX);
      choices.push(RESPONSE, SESSION);
      const choice = await ctx.ui.select(`¿Autorizar? ${reason}\n\n${display(detail)}`, choices);
      if (choice === YES) return;
      if (choice === RESPONSE || choice === SESSION) {
        paused = choice === RESPONSE ? "response" : "session";
        updateStatus(ctx);
        return;
      }
      if (!shell || (choice !== EXACT && choice !== PREFIX)) return blocked;
      let text = detail;
      if (choice === PREFIX) {
        const input = await ctx.ui.input(`Guardar prefijo de ${display(detail)}\nUsa palabras completas, por ejemplo «${words?.split(" ").slice(0, 3).join(" ")}».`);
        if (input === undefined) return blocked;
        const prefix = literalWords(input);
        if (!prefix || !startsWithWords(words, prefix)) {
          ctx.ui.notify("El prefijo no coincide con el inicio del comando. No se autorizó.", "warning");
          return blocked;
        }
        text = prefix;
      }
      try {
        saveRules([...savedRules(), { shell, cwd: ctx.cwd, kind: choice === EXACT ? "exact" : "prefix", text }]);
        ctx.ui.notify("Regla guardada. Puedes revocarla con /permissions.", "info");
      } catch {
        ctx.ui.notify("No se pudo guardar la regla. No se autorizó.", "error");
        return blocked;
      }
    } finally { release(); }
  });
}
