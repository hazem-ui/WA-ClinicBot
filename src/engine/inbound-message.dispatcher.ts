/**
 * Receives normalized inbound messages at the boundary of the future application engine.
 * It validates required transport-neutral fields and records concise dispatch summaries.
 * It delegates valid text messages to the AI orchestrator without handling knowledge, providers, or outbound delivery.
 * Future routing, state persistence, and additional workflows attach after this stable entry point.
 */
import { aiOrchestrator } from "../ai/ai.orchestrator.js";
import type { NormalizedMessage } from "../whatsapp/whatsapp.types.js";
import { logger } from "../utils/logger.js";

function requireField(value: string, field: string): void {
  if (!value.trim()) throw new Error(`Invalid normalized message: ${field} is required.`);
}

function validateNormalizedMessage(message: NormalizedMessage): void {
  requireField(message.messageId, "messageId");
  requireField(message.phoneNumber, "phoneNumber");
  requireField(message.timestamp, "timestamp");
  requireField(message.messageType, "messageType");
  if (Number.isNaN(new Date(message.timestamp).getTime())) {
    throw new Error("Invalid normalized message: timestamp must be an ISO date.");
  }
}

function maskedPhoneNumber(phoneNumber: string): string {
  return `${phoneNumber.slice(0, 4)}…${phoneNumber.slice(-3)}`;
}

/** Validates one message, then schedules AI orchestration for text messages only. */
export function dispatchIncomingMessage(message: NormalizedMessage): void {
  validateNormalizedMessage(message);
  logger.info(`Dispatching incoming message: id=${message.messageId}, phone=${maskedPhoneNumber(message.phoneNumber)}, type=${message.messageType}.`);

  if (message.messageType !== "text") {
    logger.info(`No outbound reply sent for non-text message: id=${message.messageId}, type=${message.messageType}.`);
    return;
  }

  void aiOrchestrator.handleIncomingMessage(message);
}

/** Dispatches normalized messages in source order without parsing or transforming them. */
export function dispatchIncomingMessages(messages: readonly NormalizedMessage[]): void {
  for (const message of messages) dispatchIncomingMessage(message);
}
