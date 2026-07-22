/**
 * Application entry point for the WhatsApp dental-bot service.
 * It exposes lightweight health and WhatsApp webhook routes for operational readiness.
 * Future infrastructure will be composed here without exposing configuration or secrets.
 */
import express, { type ErrorRequestHandler } from "express";
import { env } from "./config/env.js";
import { healthRouter } from "./routes/health.routes.js";
import { webhookRouter } from "./routes/webhook.routes.js";
import { logger } from "./utils/logger.js";

const malformedJsonHandler: ErrorRequestHandler = (error, _request, response, next) => {
  if (error instanceof SyntaxError && "body" in error) {
    logger.warn("Webhook request rejected: malformed JSON body.");
    response.status(400).json({ error: "Malformed JSON request body." });
    return;
  }
  next(error);
};

const app = express();
app.use(express.json());
app.use("/health", healthRouter);
app.use("/webhook", webhookRouter);
app.use(malformedJsonHandler);
app.listen(env.port, () => {
  logger.info(`WA Dental Bot started: environment=${env.nodeEnv}, port=${env.port}.`);
  logger.info("Webhook routes ready: GET /webhook, POST /webhook.");
});
