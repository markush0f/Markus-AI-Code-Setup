import assert from "node:assert/strict";
import test from "node:test";
import { autonomousText, decideAutonomously, parseCommand, validateQuestions } from "../logic.ts";

test("parses session and persistent commands", () => {
	assert.deepEqual(parseCommand("autonomous"), { mode: "autonomous", save: false, status: false });
	assert.deepEqual(parseCommand("ask --save"), { mode: "ask", save: true, status: false });
	assert.equal(parseCommand("status").status, true);
	assert.equal(parseCommand("--save").error?.includes("--save"), true);
});

test("rejects an invalid questionnaire and resolves recommended options", () => {
	assert.equal("error" in validateQuestions({ questions: [] }), true);
	const valid = validateQuestions({
		questions: [
			{
				question: "What should I do?",
				header: "Scope",
				options: [
					{ label: "Minimal (Recommended)", description: "Only what was asked" },
					{ label: "Broad", description: "Adds extras" },
				],
			},
		],
	});
	assert.equal("questions" in valid, true);
	if (!("questions" in valid)) return;
	assert.deepEqual(decideAutonomously(valid.questions).answers[0]?.selected, ["Minimal (Recommended)"]);
	assert.match(autonomousText(valid.questions, "mode"), /Do not ask the user again/);
});
