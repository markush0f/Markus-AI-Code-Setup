import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type ExtensionAPI, getAgentDir } from "@earendil-works/pi-coding-agent";
import { criticalWritePath, commandReason } from "./policy.ts";

const KEY = "fullAccess";
let session: boolean | undefined;

function path(): string { return join(getAgentDir(), "permissions.json"); }

function saved(): boolean {
  try {
    const parsed: unknown = JSON.parse(readFileSync(path(), "utf8"));
    return Boolean(parsed && typeof parsed === "object" && (parsed as { fullAccess?: unknown }).fullAccess === true);
  } catch { return false; }
}

function current(): boolean { return session ?? saved(); }

function save(value: boolean): void {
  writeFileSync(path(), `${JSON.stringify({ fullAccess: value }, null, 2)}\n`, { mode: 0o600 });
}

function parse(args: string): { value?: boolean; save: boolean; status: boolean; error?: string } {
  const tokens = args.trim().split(/\s+/).filter(Boolean);
  let value: boolean | undefined;
  let persist = false;
  for (const token of tokens) {
    if (token === "--save") { persist = true; continue; }
    if (token === "status") return { save: persist, status: true };
    if (token === "on" || token === "off") {
      if (value !== undefined) return { save: persist, status: false, error: "Usa solo on u off." };
      value = token === "on";
      continue;
    }
    return { save: persist, status: false, error: `Argumento no válido: ${token}` };
  }
  if (persist && value === undefined) return { save: persist, status: false, error: "Usa /full-access on --save u off --save." };
  return { value, save: persist, status: tokens.length === 0 };
}

function label(value: boolean, persisted: boolean): string {
  return `Full access: ${value ? "on" : "off"}, ${persisted ? "saved" : "this session"}`;
}

export default function (pi: ExtensionAPI) {
  let queue = Promise.resolve();
  pi.on("session_start", (_event, ctx) => ctx.ui.setStatus("permissions", current() ? "full access" : undefined));

  pi.registerCommand("full-access", {
    description: "Bypass critical-write confirmations: on, off, status, or --save",
    getArgumentCompletions: prefix => ["on", "off", "status", "on --save", "off --save"]
      .filter(value => value.startsWith(prefix)).map(value => ({ label: value, value })),
    handler: async (args, ctx) => {
      const parsed = parse(args);
      if (parsed.error) { ctx.ui.notify(parsed.error, "error"); return; }
      if (parsed.status || parsed.value === undefined) {
        ctx.ui.notify(label(current(), session === undefined), "info");
        return;
      }
      if (parsed.save) { save(parsed.value); session = undefined; }
      else session = parsed.value;
      ctx.ui.setStatus("permissions", current() ? "full access" : undefined);
      ctx.ui.notify(label(current(), session === undefined), "info");
    },
  });

  pi.on("tool_call", async (event, ctx) => {
    if (current()) return;
    const input = event.input as Record<string, unknown>;
    let reason: string | undefined;
    if (event.toolName === "bash" || event.toolName === "powershell") reason = commandReason(String(input.command ?? ""), ctx.cwd);
    else if (event.toolName === "write" || event.toolName === "edit") {
      const file = input.path;
      if (typeof file === "string" && criticalWritePath(file, ctx.cwd)) reason = "Escribir un archivo crítico del sistema";
    }
    if (!reason) return;
    if (!ctx.hasUI) return { block: true, reason: `Permisos: ${reason}. Sin interfaz para confirmar.` };
    const previous = queue;
    let release!: () => void;
    queue = new Promise<void>(done => { release = done; });
    await previous;
    try {
      const detail = event.toolName === "bash" || event.toolName === "powershell" ? String(input.command) : String(input.path);
      const approved = await ctx.ui.confirm("¿Autorizar escritura crítica del sistema?", `${reason}\n\n${detail}\n\nCancelar = bloquear.`);
      if (!approved) return { block: true, reason: "Escritura crítica del sistema rechazada. No reintentar por otra vía." };
    } finally { release(); }
  });
}
