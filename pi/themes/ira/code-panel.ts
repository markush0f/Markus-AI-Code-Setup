import { AssistantMessageComponent, UserMessageComponent, type ExtensionAPI, type Theme } from "@earendil-works/pi-coding-agent";
import { backgroundAnsi, Container, Markdown, MouseRegion, parseColor, Spacer, Text, truncateToWidth, visibleWidth, wrapTextWithAnsi, type Component, type DefaultTextStyle, type MarkdownTheme } from "@earendil-works/pi-tui";

const replyBg = parseColor("#22242E");
const thinkingBg = parseColor("#1B1825");

function paintBackground(text: string, ansi: string): string {
  return ansi + text.replace(/\x1b\[(?:0|49)?m/g, (reset) => reset + ansi) + "\x1b[49m";
}

type CodeToken = { type: "code"; text: string; lang?: string };
type Renderer = (this: { theme: MarkdownTheme }, token: { type: string }, width: number, next?: string, style?: unknown) => string[];

function section(theme: Theme, label: string, emphasized = false): Component {
  return {
    invalidate() {},
    render(width) {
      if (width <= 0 || theme.name !== "ira") return [];
      if (width < label.length + 4) return [theme.fg("borderMuted", "─".repeat(width))];
      return [theme.fg("borderMuted", "─ ") + theme.fg(emphasized ? "accent" : "muted", label)
        + theme.fg("borderMuted", " " + "─".repeat(width - label.length - 3))];
    },
  };
}

class FileSection extends Container {
  constructor(readonly body: Component, heading: Component) {
    super();
    this.addChild(heading);
    this.addChild(body);
  }
}

export default function (pi: ExtensionAPI) {
  let restore: (() => void) | undefined;
  pi.registerToolRenderer((name, next) => {
    const native = next();
    const renderCall = native?.renderCall;
    if (!renderCall || (name !== "edit" && name !== "write")) return native;
    return {
      ...native,
      renderCall(args, theme, context) {
        const last = context.lastComponent;
        const body = renderCall(args, theme, last instanceof FileSection ? { ...context, lastComponent: last.body } : context);
        if (!restore || theme.name !== "ira") return body;
        return new FileSection(body, section(theme, name === "edit" ? "Changes" : "File write", true));
      },
    };
  });
  pi.on("session_start", (_event, ctx) => {
    if (ctx.mode !== "tui" || restore) return;

    // shortcut: Pi 1.3.0 has no code-block renderer hook; use the native token renderer until one exists.
    const proto = Markdown.prototype as unknown as { renderToken?: Renderer };
    const native = proto.renderToken;
    if (!native) return;
    const render: Renderer = function (token, width, next, style) {
      const palette = ctx.ui.theme;
      if (token.type !== "code" || palette.name !== "ira" || width < 2) {
        return native.call(this, token, width, next, style);
      }

      const { text, lang } = token as CodeToken;
      const inset = width >= 6 ? " " : "";
      const inner = width - inset.length * 2;
      const bg = palette.getBgAnsi("customMessageBg");
      const paint = (line: string) => paintBackground(inset + truncateToWidth(line, inner, "…", true) + inset, bg);

      const rows = [];
      if (lang && visibleWidth(lang) <= inner) rows.push(paint(palette.fg("muted", lang)));
      const highlighted = this.theme.highlightCode?.(text, lang)
        ?? text.split("\n").map((line) => this.theme.codeBlock(line));
      for (const line of wrapTextWithAnsi(highlighted.join("\n"), inner)) rows.push(paint(line));
      if (next && next !== "space") rows.push("");
      return rows;
    };
    const assistant = AssistantMessageComponent.prototype;
    const nativeUpdate = assistant.updateContent;
    const update: typeof nativeUpdate = function (this: AssistantMessageComponent, ...args) {
      nativeUpdate.apply(this, args);
      const palette = ctx.ui.theme;
      if (palette.name !== "ira") return;

      // shortcut: Pi 1.3.0 has no assistant surface tokens; style the native children until tokens exist.
      const container = (this as unknown as { contentContainer?: Container }).contentContainer;
      const replyAnsi = backgroundAnsi(replyBg, palette.getColorMode());
      const thinkingAnsi = backgroundAnsi(thinkingBg, palette.getColorMode());
      if (!container) return;
      const children: Component[] = [];
      let previousSection: string | undefined;
      for (const child of container.children) {
        const thinking = child instanceof MouseRegion;
        const content = thinking ? (child as unknown as { child?: Component }).child : child;
        const label = thinking ? "Thinking" : content instanceof Markdown ? "Pi" : undefined;
        if (label && label !== previousSection) {
          if (children.at(-1) instanceof Spacer) children.pop();
          children.push(section(palette, label));
          previousSection = label;
        }
        children.push(child);
        if (content instanceof Markdown) {
          const markdown = content as unknown as { defaultTextStyle?: DefaultTextStyle };
          markdown.defaultTextStyle = {
            color: (text) => palette.fg("text", text),
            ...markdown.defaultTextStyle,
            bgColor: (text) => paintBackground(text, thinking ? thinkingAnsi : replyAnsi),
          };
        } else if (thinking && content instanceof Text) {
          content.setCustomBgFn((text) => paintBackground(text, thinkingAnsi));
        }
      }
      container.children = children;
    };

    // shortcut: Pi 1.3.0 has no user section hook; extend the native rebuild until one exists.
    const user = UserMessageComponent.prototype as unknown as { rebuild?: (this: UserMessageComponent) => void };
    const nativeRebuild = user.rebuild;
    const rebuild = function (this: UserMessageComponent) {
      nativeRebuild?.call(this);
      this.children.unshift(section(ctx.ui.theme, "You"));
    };
    proto.renderToken = render;
    assistant.updateContent = update;
    if (nativeRebuild) user.rebuild = rebuild;
    restore = () => {
      if (proto.renderToken === render) proto.renderToken = native;
      if (assistant.updateContent === update) assistant.updateContent = nativeUpdate;
      if (user.rebuild === rebuild) user.rebuild = nativeRebuild;
    };
  });
  pi.on("session_shutdown", () => {
    restore?.();
    restore = undefined;
  });
}
