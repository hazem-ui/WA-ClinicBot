/**
 * Provides a development-only terminal console for manually exercising the stateful AI workflow.
 * It creates normalized messages and displays structured AI output without WhatsApp or webhooks, while using configured persistence.
 * This script is for development validation only and must not be used as an application runtime entry point.
 */
import { stdin as input, stdout as output } from "node:process";
import { randomInt, randomUUID } from "node:crypto";
import { createInterface } from "node:readline";
import { aiOrchestrator } from "../ai/ai.orchestrator.js";
import { ConsoleRenderer } from "../conversation-assistance/index.js";
import type { ConversationAssistance } from "../types/index.js";
import type { NormalizedMessage } from "../whatsapp/whatsapp.types.js";

const consoleRenderer = new ConsoleRenderer();

interface ConsoleIdentity {
  sessionId: string;
  phoneNumber: string;
}

function createConsoleIdentity(): ConsoleIdentity {
  return { sessionId: randomUUID(), phoneNumber: `+9617${randomInt(10_000_000, 100_000_000)}` };
}

function createConsoleMessage(text: string, identity: ConsoleIdentity): NormalizedMessage {
  return {
    messageId: `development-console-${identity.sessionId}-${randomUUID()}`,
    phoneNumber: identity.phoneNumber,
    contactName: "Development Console",
    timestamp: new Date().toISOString(),
    messageType: "text",
    text,
    media: null,
    location: null,
    metadata: { source: "whatsapp", originalMessageType: "text", contextMessageId: null }
  };
}

function formatKnowledgeUsed(knowledge: readonly { domain: string; id: string | null }[]): string {
  return knowledge.length === 0
    ? "None"
    : knowledge.map((reference) => `${reference.domain}:${reference.id ?? "none"}`).join(", ");
}

function displayAiFailure(category: string, classification: string, reason: string): void {
  console.log("\n----------------------------------------");
  console.log("AI generation failed");
  console.log(`Category: ${classification}`);
  console.log(`Reason: ${category} — ${reason}`);
  console.log("----------------------------------------");
}

function displayOperationalFailure(category: string, reason: string): void {
  const heading: Record<string, string> = {
    invalid_scheduling_request: "Booking request invalid",
    calendar_schema_precondition: "Calendar booking unavailable",
    calendar_booking_failure: "Calendar booking failed",
    appointment_persistence_failure: "Appointment persistence failed",
    calendar_rollback_failure: "Calendar rollback failed",
    persistence_failure: "Conversation persistence failed"
  };
  console.log("\n----------------------------------------");
  console.log(heading[category] ?? "Operational failure");
  console.log(`Reason: ${reason}`);
  console.log("----------------------------------------");
}

function displayConversationAssistance(assistance: ConversationAssistance | null): void {
  if (assistance === null) return;
  consoleRenderer.render(assistance).forEach((line) => console.log(line));
}

function displayOutput(result: Exclude<Awaited<ReturnType<typeof aiOrchestrator.generateReply>>, { output: null }>, durationMs: number): void {
  const reply = result.output;
  console.log(`\nBot reply: ${reply.replyText}`);
  displayConversationAssistance(reply.conversationAssistance);
  console.log(`Intent: ${reply.intent}`);
  console.log(`Conversation State: ${reply.conversationState}`);
  console.log(`Detected Language: ${reply.language}`);
  console.log(`Urgency: ${reply.urgency.level}`);
  console.log(`Human Handoff: ${reply.requiresHumanHandoff ? "Yes" : "No"}`);
  console.log(`Knowledge Used: ${formatKnowledgeUsed(reply.knowledgeUsed)}`);
  console.log(`Confidence: ${reply.confidence}`);
  console.log(`Response Time: ${durationMs}ms`);
}

function runConsole(): void {
  const consoleInput = createInterface({ input, output });
  let processing = Promise.resolve();
  let exitRequested = false;
  let identity = createConsoleIdentity();
  console.log("----------------------------------------");
  console.log("WA Dental Bot AI Console");
  console.log("Type 'reset' for a fresh simulated patient, or 'exit' to quit.");
  console.log("----------------------------------------");
  output.write("\nYou: ");

  consoleInput.on("line", (line) => {
    processing = processing.then(async () => {
      const message = line.trim();
      if (!message || exitRequested) return;
      if (message.toLocaleLowerCase() === "exit") {
        exitRequested = true;
        consoleInput.close();
        return;
      }
      if (message.toLocaleLowerCase() === "help") {
        console.log("Enter a patient message, type 'reset' for a fresh simulated patient, or type 'exit' to quit.");
        output.write("\nYou: ");
        return;
      }
      if (message.toLocaleLowerCase() === "clear") {
        console.clear();
        output.write("\nYou: ");
        return;
      }
      if (message.toLocaleLowerCase() === "reset") {
        identity = createConsoleIdentity();
        console.log("Started a fresh simulated patient conversation.");
        output.write("\nYou: ");
        return;
      }

      const startedAt = Date.now();
      const result = await aiOrchestrator.handleIncomingMessage(createConsoleMessage(message, identity), { sendOutbound: false });
      const durationMs = Date.now() - startedAt;
      if (!result.output) {
        if (result.operationalFailure) displayOperationalFailure(result.operationalFailure.category, result.operationalFailure.message);
        else displayAiFailure(
          result.humanAttention.failureCategory,
          result.humanAttention.failureClassification,
          result.humanAttention.failureReason
        );
      } else {
        if (result.operationalFailure) displayOperationalFailure(result.operationalFailure.category, result.operationalFailure.message);
        displayOutput(result, durationMs);
      }

      output.write("\nYou: ");
    });
  });

  consoleInput.on("close", () => {
    void processing.then(() => {
      console.log("Goodbye.");
    });
  });
}

void runConsole();
