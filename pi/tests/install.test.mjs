import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = fileURLToPath(new URL('..', import.meta.url));

function install(fail, check) {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'pi-setup-'));
  try {
    const bin = path.join(temporary, 'bin');
    const agent = path.join(temporary, 'agent');
    const log = path.join(temporary, 'commands.jsonl');
    fs.mkdirSync(bin);
    fs.mkdirSync(agent);
    fs.writeFileSync(path.join(agent, 'settings.json'), JSON.stringify({ model: 'keep-me' }));
    for (const command of ['pi', 'npx']) {
      fs.writeFileSync(path.join(bin, command), `#!${process.execPath}
const fs = require('node:fs');
const args = process.argv.slice(2);
fs.appendFileSync(process.env.SETUP_LOG, JSON.stringify([${JSON.stringify(command)}, ...args]) + '\\n');
if (process.env.FAIL_INSTALL === '1' && args[0] === 'install') process.exit(42);
`, { mode: 0o755 });
    }
    const run = () => spawnSync('bash', [path.join(root, 'install.sh')], {
      cwd: temporary,
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, PI_CODING_AGENT_DIR: agent,
        SETUP_LOG: log, FAIL_INSTALL: fail ? '1' : '0' },
      encoding: 'utf8',
    });
    check({ run, agent, commands: () => fs.readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse) });
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
}

test('single installer runs all installers from another directory and can be repeated', () => {
  install(false, ({ run, agent, commands }) => {
    const result = run();
    assert.equal(result.status, 0, result.stderr);
    const calls = commands();
    const extensions = calls.filter(args => args[0] === 'pi' && args[1] === 'install');
    assert.equal(extensions.length, 10);
    assert.ok(extensions.some(args => args[2] === path.join(root, 'extensions/permissions')));
    assert.ok(extensions.some(args => args[2] === path.join(root, 'extensions/questions')));
    assert.deepEqual(calls.at(-2), ['pi', 'mcp', 'add', 'playwright', '--description',
      'Automatización de navegador con Playwright.', '--', 'npx', '-y', '@playwright/mcp@latest']);
    assert.deepEqual(calls.at(-1), ['npx', '-y', '-p', '@playwright/mcp@latest', 'node', '-e', 'process.exit(0)']);
    const settingsFile = path.join(agent, 'settings.json');
    const settings = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
    assert.equal(settings.model, 'keep-me');
    assert.equal(settings.theme, 'markus-minimal');
    assert.ok(fs.existsSync(path.join(agent, 'packages/markus-minimal/themes/markus-minimal.json')));
    const repeated = run();
    assert.equal(repeated.status, 0, repeated.stderr);
    assert.deepEqual(JSON.parse(fs.readFileSync(settingsFile, 'utf8')), settings);
  });
});

test('an installation failure stops before installing MCPs or changing the theme', () => {
  install(true, ({ run, agent, commands }) => {
    assert.equal(run().status, 42);
    assert.equal(commands().length, 1);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(agent, 'settings.json'), 'utf8')), { model: 'keep-me' });
    assert.equal(fs.existsSync(path.join(agent, 'packages')), false);
    const legacy = path.join(agent, 'extensions/intermediate-permissions.ts');
    fs.mkdirSync(path.dirname(legacy), { recursive: true });
    fs.writeFileSync(legacy, 'old');
    assert.equal(run().status, 42);
    assert.equal(fs.readFileSync(legacy, 'utf8'), 'old');
  });

  install(false, ({ run, agent }) => {
    const legacy = path.join(agent, 'extensions/intermediate-permissions.ts');
    fs.mkdirSync(path.dirname(legacy), { recursive: true });
    fs.writeFileSync(legacy, 'old');
    assert.equal(run().status, 0);
    assert.equal(fs.existsSync(legacy), false);
    assert.equal(fs.readFileSync(`${legacy}.disabled`, 'utf8'), 'old');
  });
});
