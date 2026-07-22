-- Adds workflow snapshots, active-conversation enforcement, and inbound message idempotency.
-- Run this migration after 001_initial_schema.sql in the Supabase SQL Editor.

begin;

alter table public.conversations
  add column booking_step text,
  add column workflow_context jsonb not null default '{
    "bookingStep": null,
    "serviceId": null,
    "branchId": null,
    "doctorId": null,
    "doctorPreferenceRequired": null,
    "preferredDate": null,
    "preferredTime": null,
    "patientName": null,
    "appointmentReason": null,
    "notes": null
  }'::jsonb,
  add constraint conversations_booking_step_check
    check (booking_step is null or booking_step in (
      'service', 'branch', 'preferred_date', 'preferred_time',
      'doctor_preference', 'patient_name', 'review', 'completed'
    ));

alter table public.messages
  add column provider_message_id text,
  drop constraint messages_message_type_check,
  add constraint messages_message_type_check
    check (message_type in (
      'text', 'image', 'audio', 'video', 'document', 'location',
      'interactive', 'button', 'unknown'
    ));

create unique index conversations_one_active_per_patient_idx
  on public.conversations (patient_id)
  where state not in ('completed', 'archived');

create unique index messages_provider_message_id_unique_idx
  on public.messages (provider_message_id)
  where provider_message_id is not null;

commit;
