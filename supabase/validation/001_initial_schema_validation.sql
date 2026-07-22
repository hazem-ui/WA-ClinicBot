-- Validates the initial runtime schema using temporary realistic records.
-- Run this entire script in the Supabase SQL Editor after 001_initial_schema.sql.
-- It intentionally ends with ROLLBACK, leaving no validation records behind.

begin;

do $$
declare
  v_validation_phone text := '+961 70 ' || lpad((floor(random() * 10000000))::text, 7, '0');
  v_patient_id uuid;
  v_conversation_id uuid;
  v_lead_id uuid;
  v_appointment_id uuid;
  v_handoff_id uuid;
  v_created_at timestamptz;
  v_updated_at timestamptz;
  v_conversation_started_at timestamptz;
  v_message_senders text[];
  v_record_count integer;
begin
  -- Patient: UUID generation, unique phone, and timestamp defaults.
  insert into public.patients (phone, name, preferred_language, patient_type, communication_mode, consent_to_follow_up)
  values (v_validation_phone, 'Rana Saad', 'English', 'new', 'whatsapp', true)
  returning id, created_at, updated_at into v_patient_id, v_created_at, v_updated_at;

  if v_patient_id is null or v_created_at is null or v_updated_at is null then
    raise exception 'Patient UUID or timestamp defaults were not generated.';
  end if;

  begin
    insert into public.patients (phone) values (v_validation_phone);
    raise exception 'Expected duplicate patient phone to be rejected.';
  exception when unique_violation then
    null;
  end;

  begin
    insert into public.patients (phone) values (null);
    raise exception 'Expected missing required patient phone to be rejected.';
  exception when not_null_violation then
    null;
  end;

  -- Conversations: patient relationship, state, intent, and timestamps.
  begin
    insert into public.conversations (patient_id, state) values (gen_random_uuid(), 'new');
    raise exception 'Expected unknown conversation patient to be rejected.';
  exception when foreign_key_violation then
    null;
  end;

  insert into public.conversations (patient_id, state, detected_language, active_intent)
  values (v_patient_id, 'answering_questions', 'English', 'pricing')
  returning id, started_at into v_conversation_id, v_conversation_started_at;

  if v_conversation_started_at is null then
    raise exception 'Conversation timestamp default was not generated.';
  end if;

  begin
    update public.conversations set state = 'invalid_state' where id = v_conversation_id;
    raise exception 'Expected invalid conversation state to be rejected.';
  exception when check_violation then
    null;
  end;

  -- Messages: conversation ownership, ordering, sender, type, and delivery status.
  begin
    insert into public.messages (conversation_id, sender, message_type, delivery_status)
    values (gen_random_uuid(), 'patient', 'text', 'received');
    raise exception 'Expected unknown message conversation to be rejected.';
  exception when foreign_key_violation then
    null;
  end;

  begin
    insert into public.messages (conversation_id, message_type, delivery_status)
    values (v_conversation_id, 'text', 'received');
    raise exception 'Expected missing required message sender to be rejected.';
  exception when not_null_violation then
    null;
  end;

  insert into public.messages (conversation_id, sender, message_type, content, timestamp, delivery_status)
  values
    (v_conversation_id, 'patient', 'text', 'Hello, I would like whitening information.', now() - interval '2 minutes', 'received'),
    (v_conversation_id, 'bot', 'text', 'I can help with pricing and consultation details.', now() - interval '1 minute', 'delivered'),
    (v_conversation_id, 'patient', 'text', 'I would like to book an appointment.', now(), 'received');

  select array_agg(sender order by timestamp)
  into v_message_senders
  from public.messages
  where conversation_id = v_conversation_id;

  if v_message_senders <> array['patient', 'bot', 'patient']::text[] then
    raise exception 'Messages did not return in timestamp order.';
  end if;

  -- Lead and appointment: patient relationships plus clinic-data text IDs.
  begin
    insert into public.leads (patient_id, source) values (gen_random_uuid(), 'whatsapp');
    raise exception 'Expected unknown lead patient to be rejected.';
  exception when foreign_key_violation then
    null;
  end;

  insert into public.leads (
    patient_id, source, interested_service_id, preferred_branch_id, status, score
  ) values (
    v_patient_id, 'whatsapp', 'service-teeth-whitening', 'branch-achrafieh', 'qualified', 80
  ) returning id into v_lead_id;

  begin
    insert into public.appointments (
      patient_id, doctor_id, branch_id, service_id, scheduled_time, booking_source
    ) values (
      gen_random_uuid(), 'doctor-karim-haddad', 'branch-achrafieh', 'service-teeth-whitening', now(), 'whatsapp'
    );
    raise exception 'Expected unknown appointment patient to be rejected.';
  exception when foreign_key_violation then
    null;
  end;

  insert into public.appointments (
    patient_id, doctor_id, branch_id, service_id, scheduled_time, status, booking_source
  ) values (
    v_patient_id, 'doctor-karim-haddad', 'branch-achrafieh', 'service-teeth-whitening',
    now() + interval '7 days', 'confirmed', 'whatsapp'
  ) returning id into v_appointment_id;

  -- Follow-up: patient and appointment relationships with scheduling fields.
  begin
    insert into public.follow_ups (patient_id, appointment_id, reason, scheduled_for)
    values (v_patient_id, gen_random_uuid(), 'Invalid appointment reference', now());
    raise exception 'Expected unknown follow-up appointment to be rejected.';
  exception when foreign_key_violation then
    null;
  end;

  insert into public.follow_ups (patient_id, lead_id, appointment_id, reason, scheduled_for, status)
  values (v_patient_id, v_lead_id, v_appointment_id, 'Appointment reminder', now() + interval '6 days', 'scheduled');

  -- Human handoff: conversation and patient relationships, plus one-active-handoff enforcement.
  insert into public.human_handoffs (conversation_id, patient_id, reason, status, internal_notes)
  values (v_conversation_id, v_patient_id, 'patient_requested_human', 'pending', 'Patient requested a receptionist.')
  returning id into v_handoff_id;

  update public.conversations
  set assigned_human_handoff_id = v_handoff_id
  where id = v_conversation_id;

  begin
    update public.conversations
    set assigned_human_handoff_id = gen_random_uuid()
    where id = v_conversation_id;
    raise exception 'Expected unknown assigned handoff to be rejected.';
  exception when foreign_key_violation then
    null;
  end;

  begin
    insert into public.human_handoffs (conversation_id, patient_id, reason, status)
    values (v_conversation_id, v_patient_id, 'pricing_exception', 'assigned');
    raise exception 'Expected a second active handoff to be rejected.';
  exception when unique_violation then
    null;
  end;

  begin
    insert into public.human_handoffs (conversation_id, patient_id, reason, status)
    values (v_conversation_id, gen_random_uuid(), 'technical_issue', 'pending');
    raise exception 'Expected unknown handoff patient to be rejected.';
  exception when foreign_key_violation then
    null;
  end;

  begin
    insert into public.human_handoffs (conversation_id, patient_id, reason, status)
    values (gen_random_uuid(), v_patient_id, 'technical_issue', 'pending');
    raise exception 'Expected unknown handoff conversation to be rejected.';
  exception when foreign_key_violation then
    null;
  end;

  -- Audit logs: entity tracking, valid actor values, and timestamp defaults.
  insert into public.audit_logs (entity_type, entity_id, action, actor_type, metadata)
  values
    ('patient', v_patient_id, 'created', 'system', '{"source":"schema_validation"}'::jsonb),
    ('appointment', v_appointment_id, 'confirmed', 'receptionist', '{"source":"schema_validation"}'::jsonb);

  -- Common query checks.
  select count(*) into v_record_count
  from public.patients where phone = v_validation_phone;
  if v_record_count <> 1 then raise exception 'Patient lookup by phone failed.'; end if;

  select count(*) into v_record_count
  from public.appointments where patient_id = v_patient_id and status = 'confirmed';
  if v_record_count <> 1 then raise exception 'Active appointment query failed.'; end if;

  select count(*) into v_record_count
  from public.leads where patient_id = v_patient_id and status in ('new', 'contacted', 'qualified');
  if v_record_count <> 1 then raise exception 'Open lead query failed.'; end if;

  select count(*) into v_record_count
  from public.human_handoffs where conversation_id = v_conversation_id and status in ('pending', 'assigned', 'in_progress');
  if v_record_count <> 1 then raise exception 'Active handoff query failed.'; end if;

  select count(*) into v_record_count
  from public.audit_logs
  where entity_id in (v_patient_id, v_appointment_id) and created_at is not null;
  if v_record_count <> 2 then raise exception 'Audit log query failed.'; end if;

  raise notice 'Initial schema validation passed. Rolling back all validation records.';
end;
$$;

rollback;
