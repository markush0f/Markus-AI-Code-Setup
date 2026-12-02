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
    const ponytailSource = path.join(temporary, 'ponytail-source');
    const ponytailDir = path.join(temporary, 'vendor/ponytail');
    const cavemanSource = path.join(temporary, 'caveman-source');
    const cavemanDir = path.join(temporary, 'vendor/caveman');
    fs.mkdirSync(bin);
    fs.mkdirSync(agent);
    fs.mkdirSync(path.join(ponytailSource, 'skills/example'), { recursive: true });
    fs.mkdirSync(path.join(ponytailSource, 'pi-extension'), { recursive: true });
    fs.writeFileSync(path.join(ponytailSource, 'package.json'), JSON.stringify({ name: 'ponytail-test' }));
    fs.writeFileSync(path.join(ponytailSource, 'skills/example/SKILL.md'), '---\nname: example\ndescription: test\n---\n');
    fs.writeFileSync(path.join(ponytailSource, 'pi-extension/index.js'), '');
    const gitIn = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8' });
    assert.equal(gitIn(ponytailSource, 'init', '-q').status, 0);
    assert.equal(gitIn(ponytailSource, 'add', '.').status, 0);
    assert.equal(gitIn(ponytailSource, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'fixture').status, 0);
    const ponytailCommit = gitIn(ponytailSource, 'rev-parse', 'HEAD').stdout.trim();
    fs.mkdirSync(path.join(cavemanSource, 'skills/caveman'), { recursive: true });
    fs.mkdirSync(path.join(cavemanSource, 'src/rules'), { recursive: true });
    fs.writeFileSync(path.join(cavemanSource, 'skills/caveman/SKILL.md'), '---\nname: caveman\ndescription: test\n---\n');
    fs.writeFileSync(path.join(cavemanSource, 'src/rules/caveman-activate.md'), 'Respond terse.\n');
    assert.equal(gitIn(cavemanSource, 'init', '-q').status, 0);
    assert.equal(gitIn(cavemanSource, 'add', '.').status, 0);
    assert.equal(gitIn(cavemanSource, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'fixture').status, 0);
    const cavemanCommit = gitIn(cavemanSource, 'rev-parse', 'HEAD').stdout.trim();
    const legacyPonytail = 'git:github.com/DietrichGebert/ponytail@ebd8654c2c627f721eb8f9c0d1bd4090a29f9e10';
    fs.writeFileSync(path.join(agent, 'settings.json'), JSON.stringify({ model: 'keep-me', packages: [legacyPonytail] }));
    for (const command of ['pi', 'npx', 'rtk', 'codegraph']) {
      fs.writeFileSync(path.join(bin, command), `#!${process.execPath}
const fs = require('node:fs');
const args = process.argv.slice(2);
fs.appendFileSync(process.env.SETUP_LOG, JSON.stringify([${JSON.stringify(command)}, ...args]) + '\\n');
if (process.env.FAIL_INSTALL === '1' && args[0] === 'install') process.exit(42);
if (${JSON.stringify(command)} === 'pi' && ['install', 'remove'].includes(args[0])) {
  const settingsPath = require('node:path').join(process.env.PI_CODING_AGENT_DIR, 'settings.json');
  const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
  settings.packages ??= [];
  if (args[0] === 'install' && !settings.packages.includes(args[1])) settings.packages.push(args[1]);
  if (args[0] === 'remove') settings.packages = settings.packages.filter(source => source !== args[1]);
  fs.writeFileSync(settingsPath, JSON.stringify(settings));
}
`, { mode: 0o755 });
    }
    const run = () => spawnSync('bash', [path.join(root, 'install.sh')], {
      cwd: temporary,
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, PI_CODING_AGENT_DIR: agent,
        SETUP_LOG: log, FAIL_INSTALL: fail ? '1' : '0', RTK_BIN: path.join(bin, 'rtk'), CODEGRAPH_BIN: path.join(bin, 'codegraph'),
        PONYTAIL_REPOSITORY: ponytailSource, PONYTAIL_COMMIT: ponytailCommit, PONYTAIL_DIR: ponytailDir,
        CAVEMAN_REPOSITORY: cavemanSource, CAVEMAN_COMMIT: cavemanCommit, CAVEMAN_DIR: cavemanDir },
      encoding: 'utf8',
    });
    check({ run, agent, ponytailDir, cavemanDir, commands: () => fs.readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse) });
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
}

test('single installer runs all installers from another directory and can be repeated', () => {
  install(false, ({ run, agent, ponytailDir, cavemanDir, commands }) => {
    const result = run();
    assert.equal(result.status, 0, result.stderr);
    const calls = commands();
    const extensions = calls.filter(args => args[0] === 'pi' && args[1] === 'install');
    assert.equal(extensions.length, 11);
    assert.ok(extensions.some(args => args[2] === path.join(root, 'extensions/permissions')));
    assert.ok(extensions.some(args => args[2] === path.join(root, 'extensions/questions')));
    assert.ok(extensions.some(args => args[2] === path.join(root, 'extensions/caveman')));
    assert.ok(extensions.some(args => args[2] === ponytailDir));
    assert.ok(fs.existsSync(path.join(cavemanDir, 'skills/caveman/SKILL.md')));
    assert.ok(calls.some(args => args[0] === 'pi' && args[1] === 'remove' && args[2].startsWith('git:github.com/DietrichGebert/ponytail@')));
    assert.ok(calls.some(args => args[0] === 'rtk' && args[1] === 'init' && args[2] === '--agent' && args[3] === 'pi' && args[4] === '--global'));
    assert.deepEqual(calls.at(-1), ['npx', '-y', '-p', '@playwright/mcp@latest', 'node', '-e', 'process.exit(0)']);
    const mcps = JSON.parse(fs.readFileSync(path.join(agent, 'mcp.json'), 'utf8')).mcpServers;
    assert.deepEqual(Object.keys(mcps), ['recraft', 'playwright', 'ssh-mcp', 'codegraph']);
    assert.equal(mcps.playwright.args.at(-1), '@playwright/mcp@latest');
    assert.equal(mcps['ssh-mcp'].command, 'npx');
    assert.deepEqual(mcps['ssh-mcp'].args, ['-y', 'ssh-mcp@2.30.0', '--hostKeyMode=strict']);
    assert.equal(mcps['ssh-mcp'].env, undefined);
    const settingsFile = path.join(agent, 'settings.json');
    const settings = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
    assert.equal(settings.model, 'keep-me');
    assert.ok(settings.packages.includes(ponytailDir));
    assert.ok(!settings.packages.some(source => source.startsWith('git:github.com/DietrichGebert/ponytail@')));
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
    assert.equal(commands().filter(args => args[0] === 'pi' && args[1] === 'install').length, 1);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(agent, 'settings.json'), 'utf8')), { model: 'keep-me', packages: ['git:github.com/DietrichGebert/ponytail@ebd8654c2c627f721eb8f9c0d1bd4090a29f9e10'] });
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
