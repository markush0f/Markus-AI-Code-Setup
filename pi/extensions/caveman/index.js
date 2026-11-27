import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const defaultVendorDir = path.resolve(here, "../../../shared/vendor/caveman");

const STOP_RE = /\b(stop caveman|normal mode)\b/i;
const START_RE = /\b(caveman mode|talk like caveman)\b/i;

function loadActivateRule() {
  const vendorDir = process.env.CAVEMAN_DIR || defaultVendorDir;
  const rulePath = path.join(vendorDir, "src/rules/caveman-activate.md");
  try {
    return fs.readFileSync(rulePath, "utf8").trim();
  } catch {
    return "";
  }
}

export default function cavemanExtension(pi) {
  let active = true;

  pi.registerCommand("caveman", {
    description: "Toggle Caveman voice: on | off | status",
    handler: async (args, ctx) => {
      const cmd = String(args || "").trim().toLowerCase();
      if (cmd === "off" || cmd === "stop") {
        active = false;
        ctx?.ui?.notify?.("Caveman mode: off", "info");
        return;
      }
      if (cmd === "on" || cmd === "full") {
        active = true;
        ctx?.ui?.notify?.("Caveman mode: on", "info");
        return;
      }
      ctx?.ui?.notify?.(`Caveman mode: ${active ? "on" : "off"}`, "info");
    },
  });

  pi.on("input", async (event, ctx) => {
    if (event?.source === "extension") return;
    const text = String(event?.text || "");
    if (active && STOP_RE.test(text)) {
      active = false;
      ctx?.ui?.notify?.("Caveman mode: off", "info");
    } else if (!active && START_RE.test(text)) {
      active = true;
      ctx?.ui?.notify?.("Caveman mode: on", "info");
    }
  });

  pi.on("before_agent_start", async (event) => {
    if (!active) {
      if (event?.systemPromptOptions?.sections) delete event.systemPromptOptions.sections.caveman;
      return;
    }
    const instructions = loadActivateRule();
    if (!instructions) return;

    const sections = event?.systemPromptOptions?.sections;
    if (sections && typeof sections === "object") {
      sections.caveman = instructions;
      return;
    }
    if (Array.isArray(event?.systemPrompt)) {
      return { systemPrompt: [...event.systemPrompt, instructions] };
    }
    const base = event?.systemPrompt ? `${event.systemPrompt}\n\n` : "";
    return { systemPrompt: `${base}${instructions}` };
  });
}
