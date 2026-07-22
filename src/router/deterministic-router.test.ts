/** Verifies only conservative, pure deterministic routing outcomes. */
import assert from "node:assert/strict";
import { ConversationState } from "../types/conversation-state.js";
import type { RouterInput } from "./router.types.js";
import { routeDeterministically } from "./deterministic-router.js";

function input(text: string, state = ConversationState.New): RouterInput {
  return {
    message: {
      messageId: "router-test-message",
      phoneNumber: "+96170123456",
      contactName: null,
      timestamp: "2026-07-21T10:00:00.000Z",
      messageType: "text",
      text,
      media: null,
      location: null,
      metadata: { source: "whatsapp", originalMessageType: "text", contextMessageId: null }
    },
    currentConversationState: state,
    currentIntent: null,
    currentBookingStep: null,
    workflowContext: { bookingStep: null, serviceId: null, branchId: null, doctorId: null, doctorPreferenceRequired: null, preferredDate: null, preferredTime: null, patientName: null, appointmentReason: null, notes: null },
    recentMessages: []
  };
}

for (const testCase of [
  { text: "  GOOD   MORNING  ", intent: "unknown", reason: "fallback_to_ai", ai: true, knowledge: false, workflow: "none" },
  { text: "BOOK!", intent: "unknown", reason: "fallback_to_ai", ai: true, knowledge: false, workflow: "none" },
  { text: "When are you open?", intent: "unknown", reason: "fallback_to_ai", ai: true, knowledge: false, workflow: "none" },
  { text: "Where is your address?", intent: "unknown", reason: "fallback_to_ai", ai: true, knowledge: false, workflow: "none" },
  { text: "INSURANCE coverage", intent: "unknown", reason: "fallback_to_ai", ai: true, knowledge: false, workflow: "none" },
  { text: "Cancel appointment", intent: "unknown", reason: "fallback_to_ai", ai: true, knowledge: false, workflow: "none" },
  { text: "Please RESCHEDULE", intent: "unknown", reason: "fallback_to_ai", ai: true, knowledge: false, workflow: "none" },
  { text: "Severe swelling", intent: "emergency", reason: "matched_emergency_keyword", ai: false, knowledge: false, workflow: "human_handoff" },
  { text: "Reception please", intent: "human", reason: "matched_human_keyword", ai: false, knowledge: false, workflow: "human_handoff" }
] as const) {
  const result = routeDeterministically(input(testCase.text));
  assert.equal(result.intent, testCase.intent, testCase.text);
  assert.equal(result.routingReason.detail, testCase.reason, testCase.text);
  assert.equal(result.shouldCallAI, testCase.ai, testCase.text);
  assert.equal(result.shouldQueryKnowledge, testCase.knowledge, testCase.text);
  assert.equal(result.workflowType, testCase.workflow, testCase.text);
  assert.equal(result.source, "deterministic", testCase.text);
}

const fallback = routeDeterministically(input("tomorrow"));
assert.deepEqual(fallback, {
  intent: "unknown",
  confidence: 0,
  source: "deterministic",
  shouldCallAI: true,
  shouldQueryKnowledge: false,
  shouldContinueWorkflow: false,
  shouldStartWorkflow: false,
  workflowType: "none",
  routingReason: { code: "strategy_fallback", detail: "fallback_to_ai" }
});

const bookingDate = routeDeterministically(input("tomorrow", ConversationState.Booking));
assert.deepEqual(bookingDate, fallback);

console.log("Deterministic router tests passed.");
