export const TOOL_NAME = "ask_user_question";

export type Mode = "ask" | "autonomous";

export interface OptionInput {
	label: string;
	description: string;
	preview?: string;
}

export interface QuestionInput {
	question: string;
	header: string;
	options: OptionInput[];
	multiSelect?: boolean;
}

export interface Answer {
	question: string;
	header: string;
	selected: string[];
	custom?: string;
}

const RESERVED = new Set(["other", "type something.", "type something", "done"]);

export function isMode(value: unknown): value is Mode | "preguntar" | "autonomo" {
	return value === "ask" || value === "autonomous" || value === "preguntar" || value === "autonomo";
}

export function normalizeMode(value: Mode | "preguntar" | "autonomo"): Mode {
	if (value === "preguntar") return "ask";
	if (value === "autonomo") return "autonomous";
	return value;
}

export function parseCommand(args: string): { mode?: Mode; save: boolean; status: boolean; error?: string } {
	const tokens = args.trim().split(/\s+/).filter(Boolean);
	let mode: Mode | undefined;
	let save = false;
	let status = tokens.length === 0;

	for (const token of tokens) {
		if (token === "--save" || token === "--guardar") {
			save = true;
			status = false;
			continue;
		}
		if (token === "status" || token === "estado") {
			status = true;
			continue;
		}
		const normalized = token
			.normalize("NFD")
			.replace(/\p{Diacritic}/gu, "")
			.toLowerCase();
		if (normalized === "ask" || normalized === "on" || normalized === "preguntar") {
			mode = "ask";
			status = false;
			continue;
		}
		if (normalized === "autonomous" || normalized === "auto" || normalized === "off" || normalized === "autonomo") {
			mode = "autonomous";
			status = false;
			continue;
		}
		return { save, status: false, error: `Unrecognized argument: ${token}` };
	}

	if (save && !mode) return { save, status: false, error: "Specify ask or autonomous before --save." };
	return { mode, save, status };
}

export function validateQuestions(value: unknown): { questions: QuestionInput[] } | { error: string } {
	if (!value || typeof value !== "object" || !Array.isArray((value as { questions?: unknown }).questions)) {
		return { error: "Missing questions." };
	}
	const raw = (value as { questions: unknown[] }).questions;
	if (raw.length < 1 || raw.length > 4) return { error: "Provide 1 to 4 questions." };

	const questions: QuestionInput[] = [];
	for (const item of raw) {
		if (!item || typeof item !== "object") return { error: "A question is not an object." };
		const question = item as Record<string, unknown>;
		if (typeof question.question !== "string" || !question.question.trim()) return { error: "A question is empty." };
		if (typeof question.header !== "string" || !question.header.trim() || question.header.length > 16) {
			return { error: "Each header must be 1 to 16 characters." };
		}
		if (!Array.isArray(question.options) || question.options.length < 2 || question.options.length > 4) {
			return { error: "Each question needs 2 to 4 options." };
		}
		const options: OptionInput[] = [];
		const labels = new Set<string>();
		for (const option of question.options) {
			if (!option || typeof option !== "object") return { error: "An option is invalid." };
			const data = option as Record<string, unknown>;
			if (typeof data.label !== "string" || !data.label.trim() || data.label.length > 60) {
				return { error: "Each option needs a label of 1 to 60 characters." };
			}
			if (typeof data.description !== "string" || !data.description.trim()) {
				return { error: `Option ${data.label} has no description.` };
			}
			const key = data.label.trim().toLowerCase();
			if (RESERVED.has(key) || labels.has(key)) return { error: `Reserved or duplicate label: ${data.label}` };
			labels.add(key);
			options.push({
				label: data.label.trim(),
				description: data.description.trim(),
				preview: typeof data.preview === "string" && data.preview.trim() ? data.preview.trim() : undefined,
			});
		}
		questions.push({
			question: question.question.trim(),
			header: question.header.trim(),
			options,
			multiSelect: question.multiSelect === true,
		});
	}
	return { questions };
}

export function isRecommended(label: string): boolean {
	return /\(recommended\)/i.test(label);
}

export function decideAutonomously(questions: QuestionInput[]): { answers: Answer[]; unresolved: QuestionInput[] } {
	const answers: Answer[] = [];
	const unresolved: QuestionInput[] = [];
	for (const question of questions) {
		const recommended = question.options.filter((option) => isRecommended(option.label));
		if (recommended.length === 0) {
			unresolved.push(question);
			continue;
		}
		answers.push({
			question: question.question,
			header: question.header,
			selected: question.multiSelect ? recommended.map((option) => option.label) : [recommended[0].label],
		});
	}
	return { answers, unresolved };
}

export function autonomousText(questions: QuestionInput[], reason: "mode" | "no-ui"): string {
	const { answers, unresolved } = decideAutonomously(questions);
	const lines = [
		reason === "mode"
			? "Autonomous mode is active. The user did not see this questionnaire."
			: "No interactive UI is available. The user did not see this questionnaire.",
		"Do not ask the user again, neither with this tool nor in chat.",
		"Continue the task. State any assumption in one short line.",
	];
	if (answers.length > 0) {
		lines.push("Decisions already made from the recommended options:");
		for (const answer of answers) lines.push(`- ${answer.header}: ${answer.selected.join(", ")}`);
	}
	if (unresolved.length > 0) {
		lines.push("No recommended option existed for:");
		for (const question of unresolved) {
			lines.push(`- ${question.question}`);
			for (const option of question.options) lines.push(`  - ${option.label}: ${option.description}`);
		}
		lines.push("Choose the most reversible option consistent with the request. Do not ask.");
	}
	return lines.join("\n");
}

export function optionLine(option: OptionInput, index: number, selected = false): string {
	const mark = selected ? "[x] " : "";
	const description = option.description.length > 90 ? `${option.description.slice(0, 87)}...` : option.description;
	const preview = option.preview ? " · preview" : "";
	return `${index + 1}. ${mark}${option.label} — ${description}${preview}`;
}

export const CUSTOM_OPTION = "Type something.";
export const DONE_OPTION = "Done";
export const CUSTOM_PREFIX = "Other: ";

export function matchOption(line: string, options: OptionInput[]): OptionInput | undefined {
	const number = /^(\d+)\./.exec(line);
	if (!number) return undefined;
	return options[Number(number[1]) - 1];
}

export const AUTONOMOUS_GUIDELINE =
	"questions-mode:autonomous — Do not ask the user questions, in chat or with ask_user_question. Decide the recommended or most reversible option, state the assumption briefly, and continue.";
