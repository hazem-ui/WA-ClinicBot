/**
 * Describes the transfer of a conversation from automated assistance to staff.
 * It stores operational handoff context while leaving staffing systems implementation-agnostic.
 * A handoff belongs to one conversation and one patient through their IDs.
 */
import type { IsoTimestamp, Nullable, UUID } from "./shared.js";

/** Reason a conversation requires staff ownership. */
export type HumanHandoffReason = "diagnosis_request" | "medical_question" | "patient_requested_human" | "complaint" | "emergency" | "pricing_exception" | "technical_issue";

/** Human handoff lifecycle status. */
export type HumanHandoffStatus = "pending" | "assigned" | "in_progress" | "resolved" | "closed";

/**
 * A database-agnostic human-handoff record.
 * Validation: conversationId and patientId are required and must reference existing records.
 * assignedTo and resolvedAt remain null until staff assignment and resolution occur.
 */
export interface HumanHandoff {
  id: UUID;
  conversationId: UUID;
  patientId: UUID;
  reason: HumanHandoffReason;
  assignedTo: Nullable<string>;
  status: HumanHandoffStatus;
  createdAt: IsoTimestamp;
  resolvedAt: Nullable<IsoTimestamp>;
  internalNotes: Nullable<string>;
}
