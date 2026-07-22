# Project Log

This is a concise, append-only record of project progress. It is intentionally secondary to the implementation work and must not be rewritten on later runs.

## 2026-07-20 — Initial architecture scaffold

- Created the TypeScript folder structure for the WA Dental Bot.
- Installed Express, dotenv, TypeScript, tsx, and the required type definitions.
- Added documented placeholder exports for all planned modules.
- Implemented only `GET /health`, returning `{ "status": "ok" }`.
- Added TypeScript configuration, environment templates, and initial documentation.

## 2026-07-20 — Reusable template boundary

- Moved clinic-specific placeholders out of `src/knowledge/`.
- Added reusable knowledge-system placeholder modules and a root `clinic-data/` source-of-truth folder.
- Added empty, valid JSON placeholders for all future clinic data categories.
- Documented the clinic onboarding boundary without implementing loading or validation.

## 2026-07-20 — Runtime data contracts

- Defined database-agnostic TypeScript contracts for patients, conversations, messages, leads, appointments, follow-ups, and human handoffs.
- Added strongly typed conversation-state and intent enums, along with ID-only relationship documentation.
- Kept clinic-specific data separate: runtime contracts reference clinic entities only by ID.

## 2026-07-20 — WhatsApp API client

- Added a typed, provider-encapsulated outbound client for text messages, read receipts, and message-bound typing indicators.
- Added documented placeholder configuration for Meta's server-only access token and phone-number ID.
- Kept the existing inbound webhook, dispatcher, persistence, and conversation workflows unchanged.

## 2026-07-20 — Receive-to-reply connection

- Added an outbound messaging service between the inbound dispatcher and the WhatsApp client.
- Text messages now receive one fixed acknowledgement; non-text messages are logged without a reply.
- Kept replies deterministic and excluded AI, state, persistence, retries, and dynamic workflows.

## 2026-07-20 — Outbound error handling and logging

- Normalized outbound failures into configuration, authentication, validation, network, provider, and unknown categories.
- Added safe request-outcome logs with masked recipients and elapsed time at the messaging-service boundary.
- Added a bounded outbound request timeout without introducing retries or delaying webhook acknowledgement.

## 2026-07-20 — Outbound messaging public API

- Finalized `src/messaging/` as the sole public interface for text, read, and typing operations.
- Kept the WhatsApp transport client private to the messaging service and removed its public barrel export.
- Preserved the existing transport behavior without adding business workflows or provider details to callers.

## 2026-07-20 — Cloudflare Tunnel readiness

- Confirmed the server uses the configured port with a development fallback and retains lightweight health and webhook routes.
- Added concise, secret-free startup logs identifying the environment, port, and webhook route readiness.
- Did not create a tunnel or change any public callback configuration.

## 2026-07-21 — Outbound validation diagnostics

- Added development-only, sanitized logging for Meta validation details: HTTP status, error type, code, subcode, message, and trace ID.
- Kept raw provider responses, credentials, payloads, and public result types unchanged.

## 2026-07-21 — Permanent AI system instructions

- Replaced the system-prompt placeholder with the single reusable behavioral instruction set for future AI requests.
- Kept clinic facts in clinic-data and required future requests to use the Knowledge Service for clinic-specific information.
- Added no AI SDK, API request, prompt assembly, workflow integration, or runtime behavior.

## 2026-07-21 — Structured AI contracts

- Added reusable, provider-neutral AI input and output contracts using existing runtime enums and shared types.
- Defined urgency, confidence, handoff, knowledge-reference, and action-recommendation expectations without executing workflows.
- Added no AI SDK, API request, prompt assembly, memory, persistence, or business logic.

## 2026-07-21 — AI contract validation suite

- Added a documentation-only acceptance suite covering clinic information, services, booking, safety, handoff, languages, out-of-scope requests, and edge cases.
- Grounded expected outcomes in clinic-data references and structured AI contract fields without generating model responses.
- Identified the existing handoff-reason limitation for unavailable knowledge without changing contracts or workflow behavior.

## 2026-07-21 — AI service foundation

- Added the provider-neutral AI service, its internal provider contract, and an internal OpenAI Responses API implementation.
- Reused the permanent system prompt and structured AI contracts while keeping model, SDK, credentials, and response parsing inside the provider.
- Added no dispatcher, webhook, messaging, persistence, or workflow integration.

## 2026-07-21 — AI service smoke test

- Added a development-only AI smoke test that retrieves clinic knowledge through the Knowledge Service and calls the public AI service.
- Added retrieved knowledge content to the AI input contract so the model receives retrieved facts rather than references alone.
- Kept the test independent from the dispatcher, webhook, WhatsApp, persistence, and workflow execution.

## 2026-07-21 — AI smoke-test hardening

- Verified a real structured AI response through the public AI service using Knowledge Service content.
- Added a configurable AI request timeout and disabled automatic provider retries.
- Kept all failure checks isolated from the live workflow.

## 2026-07-21 — Live AI orchestration

- Replaced the dispatcher’s fixed text reply with a dedicated AI orchestrator for inbound text messages.
- The orchestrator retrieves relevant Knowledge Service contexts, calls the public AI service, and delegates reply delivery to the outbound messaging service.
- Added a safe fallback reply for AI failures while keeping webhook acknowledgement non-blocking and adding no persistence or workflow execution.

## 2026-07-21 — Patient-friendly AI failure handling

- Replaced the technical AI fallback with a natural holding reply that does not expose provider or application failures to patients.
- Added transient orchestration metadata for future Human Mode: attention requirement, failure classification, failure category, and the original normalized patient message.
- Kept the metadata in memory only; no receptionist notification, persistence, retry, or Human Mode workflow was introduced.

## 2026-07-21 — End-to-end AI validation correction

- Validation found that the AI system prompt required supplied safety boundaries, while the orchestrator had not included them in retrieved knowledge.
- Corrected the existing knowledge assembly to include the clinic's Safety rules through the public Knowledge Service on every AI request.

## 2026-07-21 — End-to-end AI workflow validation

- Validated the complete raw webhook-to-outbound pipeline for greeting, hours, veneers, booking, emergency, and receptionist-request scenarios using isolated provider transport mocks.
- Verified the patient-friendly provider-failure path, a real structured OpenAI smoke response, development startup, health reachability, and existing local Cloudflare process.
- Added the Part 12.5 validation report with passed scenarios, the safety-context correction, limitations, and remaining external Meta/WhatsApp checks.

## 2026-07-21 — Development AI console

- Added a terminal-only `npm run ai:chat` tool that sends transient normalized messages through the AI orchestrator and AI service without invoking WhatsApp, Meta, webhooks, or Cloudflare.
- Refactored the orchestrator so generation is reusable without transport; the live inbound handler still uses the same generation result before delegating final text to the outbound messaging service.

## 2026-07-21 — Receptionist prompt refinement

- Refined the permanent AI instructions for shorter, natural WhatsApp-style receptionist replies with one next question at most.
- Preserved the existing safety, knowledge-only, hallucination-prevention, stateless, and structured-output boundaries without changing application code or contracts.

## 2026-07-21 — Workflow context contracts

- Defined a small booking-progression enum and nullable workflow context without changing the existing high-level conversation lifecycle.
- Documented the distinct ownership of lifecycle, booking step, and collected values; phone identity remains intentionally outside the context.

## 2026-07-21 — Pure transition engine

- Replaced the state-machine placeholder with a deterministic transition validator for lifecycle changes, immutable workflow patches, and booking next-field progression.
- Added focused table-driven domain tests and documentation for AI proposal versus transition-engine authority, without any AI, transport, knowledge, or persistence integration.

## 2026-07-21 — Conversation persistence preparation

- Added a new migration for validated workflow snapshots, one active conversation per patient, and idempotent provider message IDs without modifying the executed initial migration.
- Added server-only Supabase adapter and focused patient, conversation, and message repository boundaries; workflow integration remains intentionally disconnected.
