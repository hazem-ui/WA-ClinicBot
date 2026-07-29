/**
 * Verifies persistence repositories with a queued in-memory database adapter, not a live Supabase project.
 * It covers mapping, uniqueness recovery, workflow validation, message idempotency, and sanitized errors.
 * No transport, AI, environment credentials, or external network access is exercised by these tests.
 */
import assert from "node:assert/strict";
import { ConversationState } from "../types/conversation-state.js";
import { BookingStep, type WorkflowContext } from "../types/workflow.js";
import { ConversationRepository } from "./conversation.repository.js";
import { AppointmentRepository } from "./appointment.repository.js";
import type { DatabaseClient, DatabaseQuery, DatabaseResponse } from "./database.types.js";
import { MessageRepository } from "./message.repository.js";
import { PatientRepository } from "./patient.repository.js";
import { emptyWorkflowContext } from "./workflow-context.validation.js";

type QueuedResponse = DatabaseResponse<unknown>;

class MockQuery<T> implements DatabaseQuery<T> {
  constructor(private readonly responses: QueuedResponse[], private readonly operations: string[], private readonly writes: Record<string, unknown>[]) {}
  select(): DatabaseQuery<T> { this.operations.push("select"); return this; }
  eq(column: string): DatabaseQuery<T> { this.operations.push(`eq:${column}`); return this; }
  in(column: string): DatabaseQuery<T> { this.operations.push(`in:${column}`); return this; }
  order(column: string): DatabaseQuery<T> { this.operations.push(`order:${column}`); return this; }
  limit(): DatabaseQuery<T> { this.operations.push("limit"); return this; }
  insert(values: Record<string, unknown>): DatabaseQuery<T> { this.operations.push("insert"); this.writes.push(values); return this; }
  update(values: Record<string, unknown>): DatabaseQuery<T> { this.operations.push("update"); this.writes.push(values); return this; }
  private next<R>(): DatabaseResponse<R> { return this.responses.shift() as DatabaseResponse<R>; }
  async maybeSingle(): Promise<DatabaseResponse<T>> { return this.next<T>(); }
  async single(): Promise<DatabaseResponse<T>> { return this.next<T>(); }
  async many(): Promise<DatabaseResponse<T[]>> { return this.next<T[]>(); }
}

class MockDatabaseClient implements DatabaseClient {
  readonly operations: string[] = [];
  readonly writes: Record<string, unknown>[] = [];
  constructor(private readonly responses: QueuedResponse[]) {}
  from<T>(table: "patients" | "conversations" | "messages" | "appointments"): DatabaseQuery<T> {
    this.operations.push(`from:${table}`);
    return new MockQuery<T>(this.responses, this.operations, this.writes);
  }
}

const ok = <T>(data: T | null): QueuedResponse => ({ data, error: null });
const error = (code: string, message = "provider diagnostic"): QueuedResponse => ({ data: null, error: { code, message } });
const workflow = (overrides: Partial<WorkflowContext> = {}): WorkflowContext => ({ ...emptyWorkflowContext(), ...overrides });
const patientRow = { id: "patient-1", phone: "+96170123456", name: null, preferred_language: null, patient_type: "unknown", preferred_branch_id: null, preferred_doctor_id: null, preferred_appointment_time: null, primary_interest_service_id: null, lead_status: "unknown", communication_mode: "unknown", consent_to_follow_up: false, created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z", last_contacted_at: null };
const conversationRow = (overrides: Record<string, unknown> = {}) => ({ id: "conversation-1", patient_id: "patient-1", state: ConversationState.New, detected_language: null, active_intent: null, assigned_human_handoff_id: null, started_at: "2026-01-01T00:00:00.000Z", last_message_at: null, closed_at: null, booking_step: null, workflow_context: workflow(), ...overrides });
const messageRow = (overrides: Record<string, unknown> = {}) => ({ id: "message-1", conversation_id: "conversation-1", provider_message_id: "wamid.1", sender: "patient", message_type: "text", content: "hello", media_url: null, timestamp: "2026-01-01T10:00:00.000Z", delivery_status: "received", ...overrides });
const appointmentRow = (overrides: Record<string, unknown> = {}) => ({ id: "appointment-1", patient_id: "patient-1", doctor_id: null, branch_id: "branch-hamra", service_id: "service-professional-cleaning", scheduled_time: "2026-01-02T10:00:00.000Z", status: "confirmed", booking_source: "whatsapp", notes: null, calendar_event_id: null, created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z", ...overrides });

{
  const repository = new PatientRepository(new MockDatabaseClient([ok(patientRow)]));
  const result = await repository.findPatientByPhone("+961 70 123 456");
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.data?.id, "patient-1");
}

{
  const repository = new PatientRepository(new MockDatabaseClient([ok(null), ok(patientRow)]));
  const result = await repository.findOrCreatePatientByPhone("96170123456");
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.data.created, true);
}

{
  const repository = new PatientRepository(new MockDatabaseClient([ok(null), error("23505"), ok(patientRow)]));
  const result = await repository.findOrCreatePatientByPhone("+96170123456");
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.data.created, false);
}

{
  const repository = new ConversationRepository(new MockDatabaseClient([ok(conversationRow())]));
  const result = await repository.findActiveConversationByPatientId("patient-1");
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.data?.conversation.id, "conversation-1");
}

{
  const repository = new ConversationRepository(new MockDatabaseClient([ok(null), ok(conversationRow())]));
  const result = await repository.findOrCreateActiveConversation("patient-1");
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.data.created, true);
}

{
  const repository = new ConversationRepository(new MockDatabaseClient([ok(null), error("23505"), ok(conversationRow())]));
  const result = await repository.findOrCreateActiveConversation("patient-1");
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.data.created, false);
}

const acceptedTransition = (contextValue: WorkflowContext, state = ConversationState.Booking, bookingStep: BookingStep | null = BookingStep.Service) => ({
  accepted: true as const,
  previousState: ConversationState.New,
  nextState: state,
  previousBookingStep: null,
  nextBookingStep: bookingStep,
  updatedContext: { ...contextValue, bookingStep },
  nextRequiredField: "serviceId" as const,
  rejectionReason: null,
  completedBookingInformation: false
});

{
  const savedContext = workflow({ bookingStep: BookingStep.Service });
  const row = conversationRow({ state: ConversationState.Booking, booking_step: BookingStep.Service, workflow_context: savedContext });
  const repository = new ConversationRepository(new MockDatabaseClient([ok(row)]));
  const result = await repository.updateConversationWorkflow({ conversationId: "conversation-1", transition: acceptedTransition(workflow(), ConversationState.Booking, BookingStep.Service) });
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.data.conversation.state, ConversationState.Booking);
}

{
  const repository = new ConversationRepository(new MockDatabaseClient([ok(conversationRow({ workflow_context: { invalid: true } }))]));
  const result = await repository.findActiveConversationByPatientId("patient-1");
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.error.code, "invalid_workflow_context");
}

{
  const repository = new ConversationRepository(new MockDatabaseClient([ok(conversationRow({ booking_step: "not-a-step" }))]));
  const result = await repository.findActiveConversationByPatientId("patient-1");
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.error.code, "invalid_booking_step");
}

{
  const repository = new MessageRepository(new MockDatabaseClient([ok(messageRow())]));
  const result = await repository.createIncomingMessage({ conversationId: "conversation-1", providerMessageId: "wamid.1", messageType: "text", content: "hello", mediaUrl: null, timestamp: "2026-01-01T10:00:00.000Z" });
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.data.created, true);
}

{
  const repository = new MessageRepository(new MockDatabaseClient([error("23505"), ok(messageRow())]));
  const result = await repository.createIncomingMessage({ conversationId: "conversation-1", providerMessageId: "wamid.1", messageType: "text", content: "hello", mediaUrl: null, timestamp: "2026-01-01T10:00:00.000Z" });
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.data.created, false);
}

{
  const repository = new MessageRepository(new MockDatabaseClient([ok(messageRow({ sender: "bot", provider_message_id: "wamid.out", delivery_status: "sent" }))]));
  const result = await repository.createOutgoingMessage({ conversationId: "conversation-1", providerMessageId: "wamid.out", sender: "bot", messageType: "text", content: "Hi", mediaUrl: null, timestamp: "2026-01-01T10:01:00.000Z", deliveryStatus: "sent" });
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.data.sender, "bot");
}

{
  const client = new MockDatabaseClient([ok(appointmentRow())]);
  const repository = new AppointmentRepository(client);
  const result = await repository.create({ patientId: "patient-1", doctorId: null, branchId: "branch-hamra", serviceId: "service-professional-cleaning", scheduledTime: "2026-01-02T10:00:00.000Z", status: "confirmed", bookingSource: "whatsapp", notes: null, calendarEventId: null });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.data.doctorId, null);
    assert.equal(result.data.calendarEventId, null);
    assert.equal(client.writes[0]?.doctor_id, null);
    assert.equal(client.writes[0]?.calendar_event_id, null);
  }
}

{
  const repository = new AppointmentRepository(new MockDatabaseClient([ok([])]));
  const result = await repository.preflightCalendarBookingPersistence();
  assert.equal(result.ok, true);
}

{
  const repository = new AppointmentRepository(new MockDatabaseClient([error("42703", "column does not exist")]));
  const result = await repository.preflightCalendarBookingPersistence();
  assert.equal(result.ok, false);
}

{
  const client = new MockDatabaseClient([ok(appointmentRow({ doctor_id: "doctor-karim-haddad", calendar_event_id: "calendar-event-1" }))]);
  const repository = new AppointmentRepository(client);
  const result = await repository.create({ patientId: "patient-1", doctorId: "doctor-karim-haddad", branchId: "branch-hamra", serviceId: "service-professional-cleaning", scheduledTime: "2026-01-02T10:00:00.000Z", status: "confirmed", bookingSource: "whatsapp", notes: null, calendarEventId: "calendar-event-1" });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.data.doctorId, "doctor-karim-haddad");
    assert.equal(result.data.calendarEventId, "calendar-event-1");
    assert.equal(client.writes[0]?.doctor_id, "doctor-karim-haddad");
    assert.equal(client.writes[0]?.calendar_event_id, "calendar-event-1");
  }
}

{
  const newest = messageRow({ id: "message-2", timestamp: "2026-01-01T10:02:00.000Z" });
  const oldest = messageRow({ id: "message-1", timestamp: "2026-01-01T10:00:00.000Z" });
  const repository = new MessageRepository(new MockDatabaseClient([ok([newest, oldest])])) ;
  const result = await repository.getRecentMessages("conversation-1", 2);
  assert.equal(result.ok, true);
  if (result.ok) assert.deepEqual(result.data.map((message) => message.id), ["message-1", "message-2"]);
}

{
  const repository = new PatientRepository(new MockDatabaseClient([error("08006", "raw connection secret")])) ;
  const result = await repository.findPatientByPhone("+96170123456");
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.error.message, "Patient lookup failed.");
    assert.equal(result.error.message.includes("secret"), false);
  }
}

assert.equal("serviceRoleKey" in new PatientRepository(new MockDatabaseClient([])), false);
assert.equal("client" in new ConversationRepository(new MockDatabaseClient([])), false);
console.log("Persistence repository tests passed.");
