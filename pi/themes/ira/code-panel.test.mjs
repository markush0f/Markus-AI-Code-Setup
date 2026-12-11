import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const host = process.env.PI_HOST_ROOT;
test("IRA separates messages, thinking, and borderless code without changing other themes", { skip: !host }, async () => {
  const root = pathToFileURL(`${host}/`);
  const { loadExtensions, createExtensionRuntime } = await import(new URL("dist/core/extensions/loader.js", root));
  const { loadThemeFromPath, setThemeInstance, getMarkdownTheme } = await import(new URL("dist/modes/interactive/theme/theme.js", root));
  const { AssistantMessageComponent, ToolExecutionComponent, UserMessageComponent } = await import(new URL("dist/index.js", root));
  const { editRenderers, writeRenderers } = await import(new URL("dist/core/tools/renderers/index.js", root));
  const { Markdown, stripTerminalSequences, visibleWidth } = await import(new URL("../pi-tui/dist/index.js", root));
  const dir = fileURLToPath(new URL("./", import.meta.url));
  const { errors, extensions } = await loadExtensions([`${dir}code-panel.ts`], dir, undefined, createExtensionRuntime());
  assert.deepEqual(errors, []);
  const { handlers } = extensions[0];
  const source = 'Before\n\n```python\ndef greet():\n    """first\n    second"""\n\n    return "hola 界"\n```\n\nAfter';
  const draw = (width) => new Markdown(source, 1, 0, getMarkdownTheme()).render(width);
  const plain = (lines) => lines.map((line) => stripTerminalSequences(line).trimEnd());
  const theme = loadThemeFromPath(`${dir}ira.json`, "truecolor");
  setThemeInstance(theme);
  const ctx = { mode: "tui", ui: { theme } };
  const native = Markdown.prototype.renderToken;
  const nativeUpdate = AssistantMessageComponent.prototype.updateContent;
  await handlers.get("session_start")[0]({ type: "session_start" }, ctx);

  const rows = draw(64);
  assert.deepEqual(plain(rows).filter(Boolean), [
    " Before", "  python", "  def greet():", '      """first', '      second"""',
    '      return "hola 界"', " After",
  ]);
  const panelBg = theme.getBgAnsi("customMessageBg");
  assert.equal(rows.filter((line) => line.includes(panelBg)).length, 6);
  assert.ok(rows.some((line) => line.includes(theme.getFgAnsi("syntaxString") + '    second')));
  for (const width of [4, 8, 24]) {
    const narrow = draw(width);
    assert.ok(narrow.every((line) => visibleWidth(line) <= width));
    assert.ok(!plain(narrow).join("\n").includes("```"));
  }
  const message = { content: [{ type: "thinking", thinking: "A thought" }, { type: "text", text: source }] };
  const assistant = new AssistantMessageComponent(message);
  const find = (lines, text) => lines.find((line) => stripTerminalSequences(line).includes(text));
  const replyBg = "\x1b[48;2;34;36;46m";
  const thinkingBg = "\x1b[48;2;27;24;37m";
  const userBg = theme.getBgAnsi("userMessageBg");
  const transcript = assistant.render(64);
  assert.ok(find(transcript, "Before").includes(replyBg));
  assert.ok(find(transcript, "A thought").includes(thinkingBg));
  assert.ok(find(transcript, "def greet").includes(panelBg));
  const user = new UserMessageComponent("Question");
  assert.ok(find(user.render(64), "Question").includes(userBg));
  assert.match(plain(user.render(64))[0], /^─ You ─+$/);
  assert.deepEqual(plain(transcript).filter((line) => line.startsWith("─")).map((line) => line.trim().split(" ")[1]), ["Thinking", "Pi"]);
  assert.ok(assistant.render(8).every((line) => visibleWidth(line) <= 8));

  const resolveTool = extensions[0].toolRenderers[0];
  const ui = { requestRender() {} };
  const edit = new ToolExecutionComponent("edit", "e1", { path: "example.py" }, {}, {
    ...resolveTool("edit", () => editRenderers), renderShell: "self",
  }, ui, dir);
  edit.updateResult({ content: [], details: { diff: "-1 old_value\n+1 new_value" } });
  const editLines = plain(edit.render(64));
  assert.ok(editLines.some((line) => /^─ Changes ─+$/.test(line)));
  assert.ok(editLines.some((line) => line.includes("edit example.py")));
  assert.ok(editLines.some((line) => line.includes("new_value")));
  const write = new ToolExecutionComponent("write", "w1", { path: "example.py", content: "print('hello')" }, {},
    resolveTool("write", () => writeRenderers), ui, dir);
  write.setExpanded(true);
  assert.ok(find(write.render(64), "File write"));
  assert.ok(find(write.render(64), "print('hello')"));
  assert.equal(new Set([replyBg, thinkingBg, userBg, panelBg]).size, 4);
  assistant.setHideThinkingBlock(true);
  assert.ok(find(assistant.render(64), "Thinking...").includes(thinkingBg));

  ctx.ui.theme = loadThemeFromPath(fileURLToPath(new URL("dist/modes/interactive/theme/dark.json", root)));
  setThemeInstance(ctx.ui.theme);
  assert.ok(plain(draw(64)).join("\n").includes("```python"));
  assistant.invalidate();
  assert.ok(assistant.render(64).every((line) => !line.includes(replyBg) && !line.includes(thinkingBg)));
  edit.invalidate();
  assert.ok(!find(edit.render(64), "Changes"));
  await handlers.get("session_shutdown")[0]({ type: "session_shutdown" }, ctx);
  assert.equal(Markdown.prototype.renderToken, native);
  assert.equal(AssistantMessageComponent.prototype.updateContent, nativeUpdate);
});
