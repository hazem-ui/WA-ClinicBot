/**
 * Public barrel for reusable runtime domain contracts.
 * Application modules should import types from this entry point when practical.
 * It intentionally exports contracts only, with no runtime behavior.
 */
export * from "./shared.js";
export * from "./patient.js";
export * from "./conversation-state.js";
export * from "./intent.js";
export * from "./conversation.js";
export * from "./message.js";
export * from "./lead.js";
export * from "./appointment.js";
export * from "./follow-up.js";
export * from "./human-handoff.js";
export * from "./workflow.js";
export * from "./ai.js";
export * from "./urgency.js";
export * from "./conversation-assistance.js";
