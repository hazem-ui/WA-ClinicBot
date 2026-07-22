/**
 * Defines Meta's inbound WhatsApp webhook verification endpoint.
 * GET performs Meta verification, while POST normalizes, dispatches, and acknowledges events.
 * The configured verification token stays in the environment and is never logged.
 */
import { Router } from "express";
import { env } from "../config/env.js";
import { dispatchIncomingMessages } from "../engine/inbound-message.dispatcher.js";
import { logger } from "../utils/logger.js";
import { normalizeWhatsAppWebhookPayload } from "../whatsapp/whatsapp.parser.js";

export const webhookRouter = Router();

function queryString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

webhookRouter.get("/", (request, response) => {
  const mode = queryString(request.query["hub.mode"]);
  const verifyToken = queryString(request.query["hub.verify_token"]);
  const challenge = queryString(request.query["hub.challenge"]);

  if (!mode || !verifyToken || !challenge) {
    logger.warn("WhatsApp webhook verification failed: missing required query parameters.");
    return response.sendStatus(403);
  }

  if (mode !== "subscribe") {
    logger.warn(`WhatsApp webhook verification failed: unsupported mode "${mode}".`);
    return response.sendStatus(403);
  }

  if (verifyToken !== env.whatsappWebhookVerifyToken) {
    logger.warn("WhatsApp webhook verification failed: invalid verification token.");
    return response.sendStatus(403);
  }

  logger.info("WhatsApp webhook verification succeeded.");
  return response.status(200).type("text/plain").send(challenge);
});

/** Receives, normalizes, dispatches, and acknowledges a Meta event without further processing. */
webhookRouter.post("/", (request, response) => {
  try {
    const event = normalizeWhatsAppWebhookPayload(request.body);
    logger.info(`WhatsApp webhook received: type="${event.eventType}", entries=${event.entryCount}, changes=${event.changeCount}.`);
    if (event.messages.length === 0) logger.info("WhatsApp webhook contained no incoming messages; acknowledged without processing.");
    dispatchIncomingMessages(event.messages);
    return response.sendStatus(200);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    logger.warn(`WhatsApp webhook rejected: ${detail}`);
    return response.status(400).json({ error: "Invalid webhook event envelope." });
  }
});
