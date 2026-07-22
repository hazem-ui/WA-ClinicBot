-- WA Dental Bot initial runtime schema.
-- This migration is intended for the Supabase SQL Editor.

begin;

-- 1. Extensions
create extension if not exists "pgcrypto";

-- 2. Tables
create table public.patients (
  id uuid primary key default gen_random_uuid(),
  phone text not null,
  name text,
  preferred_language text,
  patient_type text not null default 'unknown',
  preferred_branch_id text,
  preferred_doctor_id text,
  preferred_appointment_time text,
  primary_interest_service_id text,
  lead_status text not null default 'unknown',
  communication_mode text not null default 'unknown',
  consent_to_follow_up boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_contacted_at timestamptz,
  constraint patients_phone_key unique (phone),
  constraint patients_patient_type_check
    check (patient_type in ('new', 'returning', 'unknown')),
  constraint patients_lead_status_check
    check (lead_status in ('new', 'contacted', 'qualified', 'converted', 'lost', 'unknown')),
  constraint patients_communication_mode_check
    check (communication_mode in ('whatsapp', 'phone', 'email', 'unknown'))
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null,
  state text not null default 'new',
  detected_language text,
  active_intent text,
  assigned_human_handoff_id uuid,
  started_at timestamptz not null default now(),
  last_message_at timestamptz,
  closed_at timestamptz,
  constraint conversations_state_check
    check (state in (
      'new', 'collecting_information', 'answering_questions', 'booking',
      'awaiting_confirmation', 'waiting_for_human', 'completed', 'archived'
    )),
  constraint conversations_active_intent_check
    check (active_intent is null or active_intent in (
      'book_appointment', 'pricing', 'services', 'doctor_information',
      'clinic_hours', 'location', 'insurance', 'cancellation', 'reschedule',
      'emergency', 'human', 'unknown'
    ))
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null,
  sender text not null,
  message_type text not null,
  content text,
  media_url text,
  timestamp timestamptz not null default now(),
  delivery_status text not null,
  constraint messages_sender_check
    check (sender in ('patient', 'bot', 'human', 'system')),
  constraint messages_message_type_check
    check (message_type in ('text', 'image', 'audio', 'document', 'location', 'interactive', 'unknown')),
  constraint messages_delivery_status_check
    check (delivery_status in ('pending', 'sent', 'delivered', 'read', 'failed', 'received'))
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null,
  source text not null,
  interested_service_id text,
  interested_doctor_id text,
  preferred_branch_id text,
  status text not null default 'new',
  score integer,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint leads_source_check
    check (source in ('whatsapp', 'phone', 'website', 'walk_in', 'referral', 'other')),
  constraint leads_status_check
    check (status in ('new', 'contacted', 'qualified', 'converted', 'lost'))
);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null,
  doctor_id text not null,
  branch_id text not null,
  service_id text not null,
  scheduled_time timestamptz not null,
  status text not null default 'requested',
  booking_source text not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint appointments_status_check
    check (status in ('requested', 'pending_confirmation', 'confirmed', 'completed', 'cancelled', 'no_show')),
  constraint appointments_booking_source_check
    check (booking_source in ('whatsapp', 'phone', 'reception', 'website', 'walk_in'))
);

create table public.follow_ups (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null,
  lead_id uuid,
  appointment_id uuid,
  reason text not null,
  scheduled_for timestamptz not null,
  status text not null default 'scheduled',
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint follow_ups_parent_check
    check (lead_id is not null or appointment_id is not null),
  constraint follow_ups_status_check
    check (status in ('scheduled', 'completed', 'cancelled', 'overdue'))
);

create table public.human_handoffs (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null,
  patient_id uuid not null,
  reason text not null,
  assigned_to text,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  internal_notes text,
  constraint human_handoffs_reason_check
    check (reason in (
      'diagnosis_request', 'medical_question', 'patient_requested_human',
      'complaint', 'emergency', 'pricing_exception', 'technical_issue'
    )),
  constraint human_handoffs_status_check
    check (status in ('pending', 'assigned', 'in_progress', 'resolved', 'closed'))
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id uuid not null,
  action text not null,
  actor_type text not null,
  actor_id text,
  metadata jsonb,
  created_at timestamptz not null default now(),
  constraint audit_logs_actor_type_check
    check (actor_type in ('ai', 'receptionist', 'patient', 'system', 'external_system'))
);

-- 3. Constraints are declared with their owning tables above.

-- 4. Foreign keys
alter table public.conversations
  add constraint conversations_patient_id_fkey
  foreign key (patient_id)
  references public.patients (id)
  on delete restrict;

alter table public.messages
  add constraint messages_conversation_id_fkey
  foreign key (conversation_id)
  references public.conversations (id)
  on delete restrict;

alter table public.leads
  add constraint leads_patient_id_fkey
  foreign key (patient_id)
  references public.patients (id)
  on delete restrict;

alter table public.appointments
  add constraint appointments_patient_id_fkey
  foreign key (patient_id)
  references public.patients (id)
  on delete restrict;

alter table public.follow_ups
  add constraint follow_ups_patient_id_fkey
  foreign key (patient_id)
  references public.patients (id)
  on delete restrict,
  add constraint follow_ups_lead_id_fkey
  foreign key (lead_id)
  references public.leads (id)
  on delete restrict,
  add constraint follow_ups_appointment_id_fkey
  foreign key (appointment_id)
  references public.appointments (id)
  on delete restrict;

alter table public.human_handoffs
  add constraint human_handoffs_conversation_id_fkey
  foreign key (conversation_id)
  references public.conversations (id)
  on delete restrict,
  add constraint human_handoffs_patient_id_fkey
  foreign key (patient_id)
  references public.patients (id)
  on delete restrict;

alter table public.conversations
  add constraint conversations_assigned_human_handoff_id_fkey
  foreign key (assigned_human_handoff_id)
  references public.human_handoffs (id)
  on delete restrict;

-- 5. Indexes
create index patients_preferred_branch_id_idx
  on public.patients (preferred_branch_id);
create index patients_primary_interest_service_id_idx
  on public.patients (primary_interest_service_id);
create index patients_lead_status_idx
  on public.patients (lead_status);

create index conversations_patient_started_at_idx
  on public.conversations (patient_id, started_at desc);
create index conversations_state_last_message_at_idx
  on public.conversations (state, last_message_at);
create index conversations_assigned_human_handoff_id_idx
  on public.conversations (assigned_human_handoff_id);

create index messages_conversation_timestamp_idx
  on public.messages (conversation_id, timestamp);
create index messages_delivery_status_timestamp_idx
  on public.messages (delivery_status, timestamp);

create index leads_patient_created_at_idx
  on public.leads (patient_id, created_at desc);
create index leads_status_updated_at_idx
  on public.leads (status, updated_at);
create index leads_interested_service_id_idx
  on public.leads (interested_service_id) where interested_service_id is not null;
create index leads_interested_doctor_id_idx
  on public.leads (interested_doctor_id) where interested_doctor_id is not null;
create index leads_preferred_branch_id_idx
  on public.leads (preferred_branch_id) where preferred_branch_id is not null;

create index appointments_scheduled_time_idx
  on public.appointments (scheduled_time);
create index appointments_doctor_scheduled_time_idx
  on public.appointments (doctor_id, scheduled_time);
create index appointments_branch_scheduled_time_idx
  on public.appointments (branch_id, scheduled_time);
create index appointments_patient_scheduled_time_idx
  on public.appointments (patient_id, scheduled_time desc);
create index appointments_status_scheduled_time_idx
  on public.appointments (status, scheduled_time);

create index follow_ups_status_scheduled_for_idx
  on public.follow_ups (status, scheduled_for);
create index follow_ups_patient_scheduled_for_idx
  on public.follow_ups (patient_id, scheduled_for desc);
create index follow_ups_lead_id_idx
  on public.follow_ups (lead_id) where lead_id is not null;
create index follow_ups_appointment_id_idx
  on public.follow_ups (appointment_id) where appointment_id is not null;

create unique index human_handoffs_one_active_per_conversation_idx
  on public.human_handoffs (conversation_id)
  where status in ('pending', 'assigned', 'in_progress');
create index human_handoffs_status_created_at_idx
  on public.human_handoffs (status, created_at);
create index human_handoffs_patient_created_at_idx
  on public.human_handoffs (patient_id, created_at desc);

create index audit_logs_entity_created_at_idx
  on public.audit_logs (entity_type, entity_id, created_at desc);
create index audit_logs_actor_created_at_idx
  on public.audit_logs (actor_type, created_at desc);
create index audit_logs_created_at_idx
  on public.audit_logs (created_at desc);

commit;
