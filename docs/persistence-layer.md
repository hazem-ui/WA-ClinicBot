<!-- This document describes the narrow persistence boundary introduced for active conversations. -->
<!-- It covers repository responsibilities and migration preparation only; no workflow is connected yet. -->
<!-- Supabase access remains server-side and is not part of the webhook, AI, or WhatsApp pipeline in this phase. -->

# Conversation Persistence Layer

The internal Supabase adapter is owned by `src/database/database.client.ts`. It uses the configured service-role key only on the trusted server because repositories need privileged runtime persistence; the key is never exported to application callers, clients, logs, or transport code.

Repositories own the narrow persistence tasks for patients, active conversation snapshots, and individual message history. They map database snake_case rows into domain-friendly values and return provider-neutral persistence results instead of raw Supabase errors.

`workflow_context` stores the complete validated `WorkflowContext` snapshot as jsonb. `booking_step` remains a separate constrained column for efficient lifecycle inspection, and every repository read/write validates that both values agree. The database permits at most one active conversation per patient through a partial unique index; `completed` and `archived` conversations do not count as active.

Incoming WhatsApp message IDs are stored in `provider_message_id` with a partial unique index. Duplicate inserts recover the existing row and report `created: false`, preventing webhook redelivery from duplicating history. Recent messages are queried newest-first with a limit and returned in chronological conversational order.

## Migration

Run [002_conversation_workflow_persistence.sql](../supabase/migrations/002_conversation_workflow_persistence.sql) in the Supabase SQL Editor only after `001_initial_schema.sql` has been executed. It adds workflow snapshot storage, the active-conversation unique index, provider-message idempotency, and message-type parity with the runtime contract. This migration has not been executed by this project task.

Part 13.4 will decide when incoming/outgoing workflow code calls these repositories. This phase does not alter webhook, dispatcher, AI, outbound messaging, appointment, or Human Mode behavior.
