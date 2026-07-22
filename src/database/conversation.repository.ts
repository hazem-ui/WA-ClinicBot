/**
 * Persists active conversation snapshots and accepted workflow-transition outcomes.
 * It maps snake_case storage rows to domain contracts and validates jsonb workflow context on every boundary.
 * The repository does not decide transitions, create appointments, or integrate with inbound workflows.
 */
import type { ConversationTransitionResult } from "../engine/state-machine.js";
import { ConversationState } from "../types/conversation-state.js";
import type { Conversation } from "../types/conversation.js";
import { Intent } from "../types/intent.js";
import type { BookingStep, WorkflowContext } from "../types/workflow.js";
import type { DatabaseClient, PersistenceResult } from "./database.types.js";
import { isUniqueConstraintError, persistenceErrorFor, persistenceFailure } from "./database.types.js";
import { emptyWorkflowContext, validateBookingStep, validateWorkflowContext } from "./workflow-context.validation.js";

interface ConversationRow {
  id: string;
  patient_id: string;
  state: ConversationState;
  detected_language: string | null;
  active_intent: string | null;
  assigned_human_handoff_id: string | null;
  started_at: string;
  last_message_at: string | null;
  closed_at: string | null;
  booking_step: unknown;
  workflow_context: unknown;
}

export interface ConversationSnapshot {
  conversation: Conversation;
  bookingStep: BookingStep | null;
  workflowContext: WorkflowContext;
}

export interface UpdateConversationWorkflowInput {
  conversationId: string;
  transition: ConversationTransitionResult;
  activeIntent?: Intent | null;
  lastMessageAt?: string | null;
}

const activeStates = [
  ConversationState.New,
  ConversationState.CollectingInformation,
  ConversationState.AnsweringQuestions,
  ConversationState.Booking,
  ConversationState.AwaitingConfirmation,
  ConversationState.WaitingForHuman
] as const;

function mapConversation(row: ConversationRow): PersistenceResult<ConversationSnapshot> {
  if (!row || typeof row.id !== "string" || typeof row.patient_id !== "string" || !Object.values(ConversationState).includes(row.state)) {
    return persistenceFailure("invalid_data", "Database returned an invalid conversation record.");
  }
  if (row.active_intent !== null && !Object.values(Intent).includes(row.active_intent as Intent)) {
    return persistenceFailure("invalid_data", "Database returned an invalid conversation intent.");
  }
  const bookingStep = validateBookingStep(row.booking_step);
  if (!bookingStep.ok) return bookingStep;
  const workflowContext = validateWorkflowContext(row.workflow_context);
  if (!workflowContext.ok) return workflowContext;
  if (workflowContext.data.bookingStep !== bookingStep.data) {
    return persistenceFailure("invalid_workflow_context", "Workflow context booking step does not match the conversation booking step.");
  }
  return {
    ok: true,
    data: {
      conversation: {
        id: row.id,
        patientId: row.patient_id,
        state: row.state,
        detectedLanguage: row.detected_language,
        activeIntent: row.active_intent as Intent | null,
        assignedHumanHandoffId: row.assigned_human_handoff_id,
        startedAt: row.started_at,
        lastMessageAt: row.last_message_at,
        closedAt: row.closed_at
      },
      bookingStep: bookingStep.data,
      workflowContext: workflowContext.data
    }
  };
}

/** Focused active-conversation and workflow-snapshot persistence operations. */
export class ConversationRepository {
  readonly #client: DatabaseClient;

  constructor(client: DatabaseClient) {
    this.#client = client;
  }

  async findActiveConversationByPatientId(patientId: string): Promise<PersistenceResult<ConversationSnapshot | null>> {
    const response = await this.#client.from<ConversationRow>("conversations").select("*").eq("patient_id", patientId).in("state", activeStates).order("started_at", { ascending: false }).limit(1).maybeSingle();
    if (response.error) return persistenceErrorFor(response.error, "Active conversation lookup failed.");
    if (!response.data) return { ok: true, data: null };
    return mapConversation(response.data);
  }

  async createConversation(patientId: string): Promise<PersistenceResult<ConversationSnapshot>> {
    const workflowContext = emptyWorkflowContext();
    const response = await this.#client.from<ConversationRow>("conversations").insert({
      patient_id: patientId,
      state: ConversationState.New,
      booking_step: null,
      workflow_context: workflowContext
    }).select("*").single();
    if (response.error) return persistenceErrorFor(response.error, "Conversation creation failed.");
    if (!response.data) return persistenceFailure("unexpected_error", "Conversation creation returned no record.");
    return mapConversation(response.data);
  }

  /** Finds an active conversation or recovers safely from the active-conversation unique index race. */
  async findOrCreateActiveConversation(patientId: string): Promise<PersistenceResult<{ snapshot: ConversationSnapshot; created: boolean }>> {
    const existing = await this.findActiveConversationByPatientId(patientId);
    if (!existing.ok) return existing;
    if (existing.data) return { ok: true, data: { snapshot: existing.data, created: false } };

    const workflowContext = emptyWorkflowContext();
    const response = await this.#client.from<ConversationRow>("conversations").insert({ patient_id: patientId, state: ConversationState.New, booking_step: null, workflow_context: workflowContext }).select("*").single();
    if (response.error && isUniqueConstraintError(response.error)) {
      const recovered = await this.findActiveConversationByPatientId(patientId);
      if (!recovered.ok) return recovered;
      if (recovered.data) return { ok: true, data: { snapshot: recovered.data, created: false } };
      return persistenceFailure("unexpected_error", "Concurrent active conversation creation could not be recovered.");
    }
    if (response.error) return persistenceErrorFor(response.error, "Conversation creation failed.");
    if (!response.data) return persistenceFailure("unexpected_error", "Conversation creation returned no record.");
    const snapshot = mapConversation(response.data);
    return snapshot.ok ? { ok: true, data: { snapshot: snapshot.data, created: true } } : snapshot;
  }

  /** Stores only an accepted transition result and its optional supported lifecycle metadata. */
  async updateConversationWorkflow(input: UpdateConversationWorkflowInput): Promise<PersistenceResult<ConversationSnapshot>> {
    if (!input.transition.accepted) return persistenceFailure("invalid_data", "Rejected transitions cannot be persisted.");
    const workflowContext = validateWorkflowContext(input.transition.updatedContext);
    if (!workflowContext.ok) return workflowContext;
    const bookingStep = validateBookingStep(input.transition.nextBookingStep);
    if (!bookingStep.ok) return bookingStep;
    if (workflowContext.data.bookingStep !== bookingStep.data) return persistenceFailure("invalid_workflow_context", "Workflow context booking step must match the transition booking step.");

    const update: Record<string, unknown> = {
      state: input.transition.nextState,
      booking_step: bookingStep.data,
      workflow_context: workflowContext.data
    };
    if (input.activeIntent !== undefined) update.active_intent = input.activeIntent;
    if (input.lastMessageAt !== undefined) update.last_message_at = input.lastMessageAt;
    const response = await this.#client.from<ConversationRow>("conversations").update(update).eq("id", input.conversationId).select("*").single();
    if (response.error) return persistenceErrorFor(response.error, "Conversation workflow update failed.");
    if (!response.data) return persistenceFailure("not_found", "Conversation was not found for workflow update.");
    return mapConversation(response.data);
  }
}
