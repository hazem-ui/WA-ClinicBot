/**
 * Defines structured, provider-neutral input and output contracts for future AI requests.
 * The application owns action execution; the AI output can only recommend an action or state.
 * These contracts carry references and context, never duplicated clinic facts or raw provider payloads.
 */
import type { ConversationState } from "./conversation-state.js";
import type { HumanHandoffReason } from "./human-handoff.js";
import type { Intent } from "./intent.js";
import type { CommunicationMode, PatientType } from "./patient.js";
import type { MessageSender, MessageType } from "./message.js";
import type { ClinicEntityId, IsoTimestamp, Language, Nullable, UUID } from "./shared.js";
import type { BookingStep, WorkflowContext } from "./workflow.js";
import type { UrgencyDecision } from "./urgency.js";
import type { ConversationAssistance } from "./conversation-assistance.js";

/** Severity classification recommended by the AI; workflow code owns all resulting actions. */
export enum UrgencyLevel {
  None = "none",
  Low = "low",
  Medium = "medium",
  High = "high",
  Critical = "critical"
}

/** A minimal patient view that omits persistence timestamps and unrelated runtime fields. */
export interface AiPatientContext {
  id: Nullable<UUID>;
  name: Nullable<string>;
  preferredLanguage: Nullable<Language>;
  patientType: PatientType;
  preferredBranchId: Nullable<ClinicEntityId>;
  preferredDoctorId: Nullable<ClinicEntityId>;
  primaryInterestServiceId: Nullable<ClinicEntityId>;
  communicationMode: CommunicationMode;
}

/** A minimal conversation view; null is valid before future persistence creates a conversation. */
export interface AiConversationContext {
  id: UUID;
  state: ConversationState;
  activeIntent: Nullable<Intent>;
  startedAt: IsoTimestamp;
  lastMessageAt: Nullable<IsoTimestamp>;
}

/** A transport-neutral recent-message view without delivery metadata, URLs, or database relationships. */
export interface AiMessageContext {
  sender: MessageSender;
  messageType: MessageType;
  content: Nullable<string>;
  timestamp: IsoTimestamp;
}

/** A reference to supplied clinic knowledge; it identifies a source without duplicating its content. */
export interface AiKnowledgeReference {
  domain: "clinic" | "branch" | "doctor" | "service" | "pricing" | "insurance" | "policy" | "faq" | "safety";
  id: Nullable<ClinicEntityId>;
}

/** Clinic knowledge retrieved by the application; content must originate from the Knowledge Service. */
export interface AiKnowledgeContext {
  reference: AiKnowledgeReference;
  content: string;
}

/** Structured workflow facts available to an AI request; values must be primitive and serializable. */
export interface AiWorkflowContext {
  values: Readonly<Record<string, string | number | boolean | null>>;
}

/**
 * The complete structured request sent by a future AI integration.
 * recentMessages and retrievedKnowledge are required arrays, even when empty; nullable fields represent unavailable context.
 * Knowledge content must be retrieved by the application rather than recreated by a caller or inferred by the AI.
 */
export interface AiInput {
  patient: Nullable<AiPatientContext>;
  conversation: Nullable<AiConversationContext>;
  recentMessages: readonly AiMessageContext[];
  detectedLanguage: Nullable<Language>;
  currentConversationState: ConversationState;
  currentIntent: Nullable<Intent>;
  retrievedKnowledge: readonly AiKnowledgeContext[];
  currentDateTime: Nullable<IsoTimestamp>;
  workflowContext: Nullable<AiWorkflowContext>;
}

/** Deterministic response metadata that lets application code request clarification without parsing reply text. */
export interface AiOutputMetadata {
  needsClarification: boolean;
  missingKnowledge: readonly AiKnowledgeReference[];
}

/** AI-proposed workflow values; the transition engine validates every proposed change before persistence. */
export type AiWorkflowContextPatch = Partial<Omit<WorkflowContext, "bookingStep">>;
export type AiWorkflowContextField = Exclude<keyof WorkflowContext, "bookingStep">;

/**
 * The complete structured result expected from a future AI integration.
 * confidence must be a finite number from 0 through 1; handoffReason is required when requiresHumanHandoff is true, otherwise null.
 * All boolean action fields are recommendations only and must never execute a workflow by themselves.
 */
export interface AiOutput {
  replyText: string;
  intent: Intent;
  language: Language;
  conversationState: ConversationState;
  proposedBookingStep: Nullable<BookingStep>;
  workflowContextPatch: AiWorkflowContextPatch;
  workflowContextFieldsToClear: readonly AiWorkflowContextField[];
  allowBookingPause: boolean;
  completionReason: Nullable<"request_resolved" | "patient_declined" | "booking_reviewed" | "human_handoff_resolved">;
  confidence: number;
  requiresHumanHandoff: boolean;
  handoffReason: Nullable<HumanHandoffReason>;
  urgency: UrgencyDecision;
  knowledgeUsed: readonly AiKnowledgeReference[];
  followUpQuestion: Nullable<string>;
  shouldCreateLead: boolean;
  shouldScheduleAppointment: boolean;
  metadata: AiOutputMetadata;
  /** Optional transport-neutral suggestions; null means no suggestions are useful for this reply. */
  conversationAssistance: Nullable<ConversationAssistance>;
}
