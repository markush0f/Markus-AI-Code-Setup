import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Type } from "@earendil-works/pi-ai";
import { type ExtensionAPI, type ExtensionContext, getAgentDir } from "@earendil-works/pi-coding-agent";
import {
	AUTONOMOUS_GUIDELINE,
	autonomousText,
	CUSTOM_OPTION,
	CUSTOM_PREFIX,
	DONE_OPTION,
	decideAutonomously,
	isMode,
	matchOption,
	type Mode,
	normalizeMode,
	type QuestionInput,
	optionLine,
	parseCommand,
	TOOL_NAME,
	validateQuestions,
} from "./logic.ts";

const STATUS_KEY = "questions";
let sessionMode: Mode | undefined;

function configPath(): string {
	return join(getAgentDir(), "questions.json");
}

function savedMode(): Mode {
	const paths = [configPath(), join(getAgentDir(), "preguntas.json")];
	for (const path of paths) {
		try {
			const parsed: unknown = JSON.parse(readFileSync(path, "utf8"));
			const mode = parsed && typeof parsed === "object" ? (parsed as { mode?: unknown }).mode : undefined;
			if (isMode(mode)) return normalizeMode(mode);
		} catch {
			// Try the next config file.
		}
	}
	return "ask";
}

function currentMode(): Mode {
	return sessionMode ?? savedMode();
}

function saveMode(mode: Mode): void {
	writeFileSync(configPath(), `${JSON.stringify({ mode }, null, 2)}\n`, { mode: 0o600 });
}

function modeLabel(mode: Mode, persisted: boolean): string {
	const name = mode === "autonomous" ? "autonomous" : "ask";
	return persisted ? `${name}, saved` : `${name}, this session`;
}

function publishStatus(ctx: ExtensionContext): void {
	ctx.ui.setStatus(STATUS_KEY, currentMode() === "autonomous" ? "questions: auto" : undefined);
}

async function askOne(
	question: QuestionInput,
	ctx: ExtensionContext,
): Promise<{ selected: string[]; custom?: string } | "cancel"> {
	if (!question.multiSelect) {
		const choice = await ctx.ui.select(
			question.question,
			[...question.options.map((option, index) => optionLine(option, index)), CUSTOM_OPTION],
		);
		if (!choice) return "cancel";
		if (choice === CUSTOM_OPTION) {
			const custom = await ctx.ui.editor(question.question, "");
			if (custom === undefined) return "cancel";
			return { selected: [], custom: custom.trim() };
		}
		const option = matchOption(choice, question.options);
		return option ? { selected: [option.label] } : "cancel";
	}

	const selected = new Set<string>();
	let custom = "";
	while (true) {
		const choice = await ctx.ui.select(question.question, [
			...question.options.map((option, index) => optionLine(option, index, selected.has(option.label))),
			custom ? `${CUSTOM_PREFIX}${custom}` : CUSTOM_OPTION,
			DONE_OPTION,
		]);
		if (!choice) return "cancel";
		if (choice === DONE_OPTION) break;
		if (choice === CUSTOM_OPTION || choice.startsWith(CUSTOM_PREFIX)) {
			const typed = await ctx.ui.editor(question.question, custom);
			if (typed === undefined) return "cancel";
			custom = typed.trim();
			continue;
		}
		const option = matchOption(choice, question.options);
		if (!option) return "cancel";
		if (selected.has(option.label)) selected.delete(option.label);
		else selected.add(option.label);
	}
	if (selected.size === 0 && !custom) return "cancel";
	return { selected: [...selected], custom: custom || undefined };
}

export default function (pi: ExtensionAPI) {
	pi.on("session_start", (_event, ctx) => {
		publishStatus(ctx);
	});

	pi.on("before_agent_start", (event) => {
		const guidelines = event.systemPromptOptions.promptGuidelines;
		const index = guidelines.indexOf(AUTONOMOUS_GUIDELINE);
		if (currentMode() === "autonomous" && index < 0) guidelines.push(AUTONOMOUS_GUIDELINE);
		if (currentMode() !== "autonomous" && index >= 0) guidelines.splice(index, 1);
	});

	pi.registerCommand("questions", {
		description: "Turn questions on, switch to autonomous mode, or save the choice",
		getArgumentCompletions: (prefix) => {
			const options = ["ask", "autonomous", "status", "ask --save", "autonomous --save"];
			return options
				.filter((option) => option.startsWith(prefix))
				.map((option) => ({ label: option, value: option }));
		},
		handler: async (args, ctx) => {
			const parsed = parseCommand(args);
			if (parsed.error) {
				ctx.ui.notify(parsed.error, "error");
				return;
			}
			if (parsed.status || !parsed.mode) {
				if (!ctx.hasUI) {
					ctx.ui.notify(`Questions: ${modeLabel(currentMode(), sessionMode === undefined)}`, "info");
					return;
				}
				const choice = await ctx.ui.select("Questions", [
					"Ask this session",
					"Autonomous this session",
					"Save: always ask",
					"Save: always autonomous",
					"Use saved value",
				]);
				if (choice === "Ask this session") sessionMode = "ask";
				else if (choice === "Autonomous this session") sessionMode = "autonomous";
				else if (choice === "Save: always ask") {
					saveMode("ask");
					sessionMode = undefined;
				} else if (choice === "Save: always autonomous") {
					saveMode("autonomous");
					sessionMode = undefined;
				} else if (choice === "Use saved value") sessionMode = undefined;
				else return;
			} else if (parsed.save) {
				saveMode(parsed.mode);
				sessionMode = undefined;
			} else {
				sessionMode = parsed.mode;
			}
			publishStatus(ctx);
			ctx.ui.notify(`Questions: ${modeLabel(currentMode(), sessionMode === undefined)}`, "info");
		},
	});

	pi.registerTool({
		name: TOOL_NAME,
		label: "Questions",
		description:
			"Ask the user 1-4 structured questions when a choice would be expensive to undo. Each question needs a header of at most 16 characters and 2-4 options with label and description. Do not include an Other or Type something option. If autonomous mode is active, this tool does not show a dialog: follow its instruction and continue.",
		promptSnippet: "Ask a structured question only for a costly decision; autonomous mode answers without interrupting.",
		promptGuidelines: [
			"Use ask_user_question instead of a chat question when the user must choose and the choice is costly to undo.",
			"If the tool says autonomous mode is active or no UI is available, do not ask again. Decide and continue.",
		],
		executionMode: "sequential",
		parameters: Type.Object({
			questions: Type.Array(
				Type.Object({
					question: Type.String({ description: "Complete question, ending with a question mark." }),
					header: Type.String({ maxLength: 16, description: "Short tag, at most 16 characters." }),
					options: Type.Array(
						Type.Object({
							label: Type.String({ maxLength: 60, description: "Option label, 1-5 words." }),
							description: Type.String({ description: "What this option means or costs." }),
							preview: Type.Optional(Type.String({ description: "Optional markdown preview." })),
						}),
						{ minItems: 2, maxItems: 4 },
					),
					multiSelect: Type.Optional(Type.Boolean({ description: "Allow selecting more than one option." })),
				}),
				{ minItems: 1, maxItems: 4 },
			),
		}),
		async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
			const validated = validateQuestions(params);
			if ("error" in validated) {
				return { content: [{ type: "text", text: `Error: ${validated.error}` }], details: { error: validated.error } };
			}
			const mode = currentMode();
			if (mode === "autonomous" || !ctx.hasUI) {
				const decision = decideAutonomously(validated.questions);
				return {
					content: [{ type: "text", text: autonomousText(validated.questions, mode === "autonomous" ? "mode" : "no-ui") }],
					details: { mode, shown: false, ...decision },
				};
			}

			const answers = [];
			for (const question of validated.questions) {
				const answer = await askOne(question, ctx);
				if (answer === "cancel") {
					return {
						content: [{ type: "text", text: "The user cancelled the questionnaire. Stop and wait. Do not guess." }],
						details: { mode, shown: true, cancelled: true, answers },
					};
				}
				answers.push({ question: question.question, header: question.header, ...answer });
			}
			const text = answers
				.map((answer) => {
					const chosen = [...answer.selected, answer.custom].filter(Boolean).join(", ");
					return `${answer.header}: ${chosen || "(no answer)"}`;
				})
				.join("\n");
			return {
				content: [{ type: "text", text: `User answers:\n${text}` }],
				details: { mode, shown: true, cancelled: false, answers },
			};
		},
	});
}
