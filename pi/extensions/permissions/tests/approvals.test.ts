import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";

// Mock only Pi's agent directory lookup; no live settings or shell commands are touched.
const hook = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "@earendil-works/pi-coding-agent") {
      return { shortCircuit: true, url: "data:text/javascript,export const getAgentDir = () => process.env.TEST_PERMISSIONS_DIR" };
    }
    return next(specifier, context);
  },
});
const { default: permissions } = await import("../index.ts");
hook.deregister();

type Context = {
  cwd: string;
  hasUI: boolean;
  ui: {
    select: (title: string, options: string[]) => Promise<string | undefined>;
    input: () => Promise<string | undefined>;
    notify: () => void;
    setStatus: () => void;
  };
};
type Call = { toolName: string; input: { command?: string; path?: string } };

function setup(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "pi-permissions-"));
  process.env.TEST_PERMISSIONS_DIR = dir;
  t.after(() => { delete process.env.TEST_PERMISSIONS_DIR; rmSync(dir, { recursive: true, force: true }); });
  const commands = new Map<string, (args: string, ctx: Context) => Promise<void>>();
  let toolCall!: (event: Call, ctx: Context) => Promise<{ block: boolean } | undefined>;
  type LifecycleEvent = { message?: { role: string }; aborted?: boolean };
  const lifecycle = new Map<string, (event: LifecycleEvent, ctx: Context) => void>();
  const start = () => permissions({
    on(name: string, fn: typeof toolCall | ((event: LifecycleEvent, ctx: Context) => void)) {
      if (name === "tool_call") toolCall = fn as typeof toolCall;
      else lifecycle.set(name, fn as (event: LifecycleEvent, ctx: Context) => void);
    },
    registerCommand(name: string, options: { handler: (args: string, ctx: Context) => Promise<void> }) { commands.set(name, options.handler); },
  } as unknown as Parameters<typeof permissions>[0]);
  start();
  const answers: (number | undefined)[] = [];
  const dialogs: string[][] = [];
  let prefix: string | undefined;
  const ctx: Context = {
    cwd: dir, hasUI: true,
    ui: {
      async select(_title, options) { dialogs.push(options); return options[answers.shift() ?? -1]; },
      async input() { return prefix; },
      notify() {}, setStatus() {},
    },
  };
  return {
    dir, ctx, dialogs, answers, start,
    prefix(value: string) { prefix = value; },
    call: (command: string, toolName = "bash") => toolCall({ toolName, input: { command } }, ctx),
    write: (path: string) => toolCall({ toolName: "write", input: { path } }, ctx),
    emit: (name: string, event: LifecycleEvent) => lifecycle.get(name)?.(event, ctx),
    slash: (name: string, args = "") => commands.get(name)!(args, ctx),
  };
}

const critical = "sudo apt install curl";

test("old fullAccess settings do not bypass confirmation; the menu cannot start a pause", async t => {
  const pi = setup(t);
  writeFileSync(join(pi.dir, "permissions.json"), '{"fullAccess":true}');
  pi.ctx.hasUI = false;
  assert.equal((await pi.call(critical))?.block, true);
  assert.equal((await pi.write("/etc/hosts"))?.block, true);
  assert.equal(pi.dialogs.length, 0);
  pi.ctx.hasUI = true;
  await pi.slash("permissions");
  assert.deepEqual(pi.dialogs[0], ["Ver o revocar reglas guardadas", "Cerrar"]);
  assert.equal((await pi.call(critical))?.block, true);
});

test("reject, approve once, remember exact, and revoke", async t => {
  const pi = setup(t);
  assert.equal((await pi.call(critical))?.block, true); // Escape
  pi.answers.push(0, 1, 2);
  assert.equal((await pi.call(critical))?.block, true); // No
  assert.equal(await pi.call(critical), undefined); // Once
  assert.equal(await pi.call(critical), undefined); // Exact
  pi.start(); // reload
  assert.equal(await pi.call(critical), undefined);
  assert.equal(pi.dialogs.length, 4);
  assert.equal((await pi.call(`${critical} jq`))?.block, true);
  assert.equal((await pi.call(critical, "powershell"))?.block, true);
  pi.answers.push(0, 1);
  await pi.slash("permissions");
  assert.equal((await pi.call(critical))?.block, true);
  await pi.write("/etc/hosts");
  assert.deepEqual(pi.dialogs.at(-1), [
    "No, bloquear", "Sí, solo esta vez", "Sí, no preguntar más en esta respuesta", "Sí, no preguntar más en esta sesión",
  ]);
});

test("response approval covers remaining calls, then expires on a new message or settlement", async t => {
  const pi = setup(t);
  pi.answers.push(4);
  assert.deepEqual(await Promise.all([pi.call(critical), pi.write("/etc/hosts")]), [undefined, undefined]);
  assert.equal(pi.dialogs.length, 1);
  pi.emit("message_start", { message: { role: "assistant" } });
  assert.equal(await pi.write("/etc/hosts"), undefined);
  pi.emit("message_start", { message: { role: "user" } });
  assert.equal((await pi.call(critical))?.block, true);

  pi.answers.push(2);
  assert.equal(await pi.write("/etc/hosts"), undefined);
  pi.emit("agent_settled", { aborted: true });
  assert.equal((await pi.call(critical))?.block, true);
});

test("session approval survives responses, can be turned off, and is not saved", async t => {
  const pi = setup(t);
  pi.answers.push(5);
  assert.equal(await pi.call(critical), undefined);
  pi.emit("agent_settled", { aborted: false });
  pi.emit("message_start", { message: { role: "user" } });
  assert.equal(await pi.write("/etc/hosts"), undefined);
  assert.equal(pi.dialogs.length, 1);
  pi.answers.push(1);
  await pi.slash("permissions");
  assert.deepEqual(pi.dialogs.at(-1), ["Ver o revocar reglas guardadas", "Volver a preguntar", "Cerrar"]);
  assert.equal((await pi.call(critical))?.block, true);
  pi.answers.push(5);
  assert.equal(await pi.call(critical), undefined);
  pi.start();
  assert.equal((await pi.call(critical))?.block, true);
});

test("prefix covers literal Bash words in the same directory, not shell syntax or partial words", async t => {
  const pi = setup(t);
  pi.answers.push(3, 3);
  pi.prefix("sudo apt ins");
  assert.equal((await pi.call(critical))?.block, true);
  pi.prefix("sudo apt install");
  assert.equal(await pi.call(critical), undefined);
  assert.equal(await pi.call("sudo apt   install jq"), undefined);
  assert.equal(pi.dialogs.length, 2);
  for (const suffix of ["ation reboot", " jq && reboot", " jq | tee /etc/hosts", " jq > /etc/hosts", " $(reboot)", " 'jq'", " jq\nreboot"]) {
    assert.equal((await pi.call(`sudo apt install${suffix}`))?.block, true, suffix);
  }
  pi.ctx.cwd = join(pi.dir, "other");
  assert.equal((await pi.call(critical))?.block, true);
});
