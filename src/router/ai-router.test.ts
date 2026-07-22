/** Verifies deterministic bypass and AI-only routing classification without invoking the real provider. */
import assert from "node:assert/strict";
import { ConversationState } from "../types/conversation-state.js";
import { Intent } from "../types/intent.js";
import type { RouterDecision, RouterInput } from "./router.types.js";
import { routeWithAI, type AiRoutingClient } from "./ai-router.js";

function input(text: string): RouterInput {
  return {
    message: { messageId: "ai-router-test", phoneNumber: "+96170123456", contactName: null, timestamp: "2026-07-21T10:00:00.000Z", messageType: "text", text, media: null, location: null, metadata: { source: "whatsapp", originalMessageType: "text", contextMessageId: null } },
    currentConversationState: ConversationState.New,
    currentIntent: null,
    currentBookingStep: null,
    workflowContext: { bookingStep: null, serviceId: null, branchId: null, doctorId: null, doctorPreferenceRequired: null, preferredDate: null, preferredTime: null, patientName: null, appointmentReason: null, notes: null },
    recentMessages: []
  };
}

const aiDecision: RouterDecision = {
  intent: Intent.Services,
  confidence: 0.82,
  source: "ai",
  shouldCallAI: true,
  shouldQueryKnowledge: true,
  shouldContinueWorkflow: false,
  shouldStartWorkflow: false,
  workflowType: "none",
  routingReason: { code: "message_content", detail: "classified_service_question" }
};

let calls = 0;
const client: AiRoutingClient = {
  async route(): Promise<{ ok: true; data: RouterDecision }> {
    calls += 1;
    return { ok: true, data: aiDecision };
  }
};

const deterministic = await routeWithAI(input("hello"), client);
assert.deepEqual(deterministic, aiDecision);
assert.equal(calls, 1, "normal conversation must remain AI-owned");

for (const message of ["I'm nervous.", "My wedding is next month.", "Does whitening hurt?", "How much is whitening?", "Tell me about Dr. Salim."]) {
  const result = await routeWithAI(input(message), client);
  assert.deepEqual(result, aiDecision, message);
}
assert.equal(calls, 6, "normal conversational messages must invoke AI routing when this classifier is used");

const unavailable: AiRoutingClient = { async route() { return { ok: false as const }; } };
const fallback = await routeWithAI(input("Does whitening hurt?"), unavailable);
assert.equal(fallback.source, "unknown");
assert.equal(fallback.routingReason.detail, "ai_routing_unavailable");
assert.equal("replyText" in fallback, false);

console.log("AI router tests passed.");
