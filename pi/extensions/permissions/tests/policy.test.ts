import assert from "node:assert/strict";
import test from "node:test";
import { commandReason, criticalWritePath } from "../policy.ts";

test("project work is not critical", () => {
  assert.equal(criticalWritePath("src/app.ts", process.cwd()), false);
  assert.equal(commandReason("rm -rf ./dist", process.cwd()), undefined);
});

test("system writes and operations require confirmation", () => {
  assert.equal(criticalWritePath("/etc/hosts", process.cwd()), true);
  assert.equal(commandReason("sudo apt install curl", process.cwd()), "Modificar paquetes del sistema");
  assert.equal(commandReason("npm install -g tool", process.cwd()), "Instalar paquetes de forma global");
});
