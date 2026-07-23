/** Development-only contract validation for milestone summary output without calling a live model or Sheets. */
import { strict as assert } from "node:assert";
import { patientSummaryPrompt } from "../prompts/patient-summary-prompt.js";
import type { PatientSummaryOutput } from "../ai/types.js";

const output: PatientSummaryOutput = {
  summary: "Interested in whitening. Prefers Achrafieh mornings. Concerned about sensitivity.",
  nextAction: "Confirm availability before offering an appointment.",
  shouldAppendConversationLog: true
};

assert.ok(output.summary.split(/\s+/).length <= 40);
assert.ok(output.nextAction.length > 0);
assert.equal(output.shouldAppendConversationLog, true);
assert.ok(!patientSummaryPrompt.includes("gpt-5"));
assert.ok(patientSummaryPrompt.includes("sticky note"));
assert.ok(patientSummaryPrompt.includes("complements, not repeats"));
assert.ok(patientSummaryPrompt.includes("one to four very short factual fragments"));
assert.ok(patientSummaryPrompt.includes("What should reception do next?"));
console.log("Development-only summaries test succeeded: structured milestone summary contract verified.");
