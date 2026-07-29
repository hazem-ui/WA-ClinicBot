-- Aligns appointment persistence with optional doctor preference and future Calendar-backed records.
-- Existing appointments remain valid; Calendar event identifiers are nullable until Calendar workflow integration.

begin;

alter table public.appointments
  alter column doctor_id drop not null,
  add column calendar_event_id text;

create unique index appointments_calendar_event_id_unique_idx
  on public.appointments (calendar_event_id)
  where calendar_event_id is not null;

commit;
