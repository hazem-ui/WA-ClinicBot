# Database Validation Report

This report accompanies the rollback-based SQL validation script at `supabase/validation/001_initial_schema_validation.sql`. The script is intended to run in the Supabase SQL Editor after the initial schema migration.

## Scope

The script exercises every runtime table: `patients`, `conversations`, `messages`, `leads`, `appointments`, `follow_ups`, `human_handoffs`, and `audit_logs`.

It verifies UUID and timestamp defaults, patient-phone uniqueness, required fields, allowed conversation-state values, runtime foreign keys, message ordering, clinic-data ID storage, the one-active-handoff partial unique index, and common patient, appointment, lead, handoff, and audit queries.

## Cleanup

The validation starts a transaction and always ends with `ROLLBACK` on successful completion. It therefore leaves no sample records behind. If Supabase reports an uncaught error, run `ROLLBACK;` before investigating the reported schema mismatch.

## Execution status

The validation script was statically reviewed against `docs/database-schema.md` and `supabase/migrations/001_initial_schema.sql`. It has not been executed against the live Supabase project because this workspace has no Supabase CLI, project connection, or credentials.

## Assumptions

- `001_initial_schema.sql` has already run successfully in the target Supabase project.
- `pgcrypto` is available, so `gen_random_uuid()` can be used by the test script.
- The clinic-data IDs used by the test match the current file-based configuration; they intentionally are not relational database foreign keys.
