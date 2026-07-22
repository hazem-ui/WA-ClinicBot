/**
 * Exercises the AI service independently from WhatsApp, webhooks, and the dispatcher.
 * It retrieves one clinic fact through the Knowledge Service and sends it through aiService only.
 * Output is intentionally marked development-only and contains no credentials or prompt content.
 */
import { aiService } from "../ai/index.js";
import { knowledgeService } from "../knowledge/index.js";
import { ConversationState, type AiInput } from "../types/index.js";

async function run(): Promise<void> {
  const openingHoursFaq = await knowledgeService.getFaqById("faq-opening-hours");
  if (!openingHoursFaq) throw new Error("AI smoke test requires the faq-opening-hours clinic-data record.");

  const input: AiInput = {
    patient: null,
    conversation: null,
    recentMessages: [
      {
        sender: "patient",
        messageType: "text",
        content: "What are the opening hours for the Hamra branch?",
        timestamp: new Date().toISOString()
      }
    ],
    detectedLanguage: "English",
    currentConversationState: ConversationState.New,
    currentIntent: null,
    retrievedKnowledge: [
      {
        reference: { domain: "faq", id: openingHoursFaq.id },
        content: openingHoursFaq.answer
      }
    ],
    currentDateTime: new Date().toISOString(),
    workflowContext: null
  };

  const result = await aiService.generate(input);
  if (!result.ok) {
    console.error(`Development-only AI smoke test failed: ${result.error.code}.`);
    process.exitCode = 1;
    return;
  }

  console.log("Development-only AI smoke test output:");
  console.log(JSON.stringify(result.data, null, 2));
}

void run().catch((error) => {
  const detail = error instanceof Error ? error.message : String(error);
  console.error(`Development-only AI smoke test could not run: ${detail}`);
  process.exitCode = 1;
});
