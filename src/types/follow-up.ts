/**
 * Describes a scheduled or completed follow-up concerning a lead or appointment.
 * Both relationships are optional individually, allowing lead-only and appointment-only follow-ups.
 * Future validation requires at least one of the two IDs to be present.
 */
import type { IsoTimestamp, Nullable, UUID } from "./shared.js";

/** Follow-up lifecycle status. */
export type FollowUpStatus = "scheduled" | "completed" | "cancelled" | "overdue";

/**
 * A database-agnostic follow-up record.
 * Validation: patientId is required and at least one of leadId or appointmentId must be present.
 * Both may be present for a follow-up that relates to a converted lead and its appointment.
 */
export interface FollowUp {
  id: UUID;
  patientId: UUID;
  leadId: Nullable<UUID>;
  appointmentId: Nullable<UUID>;
  reason: string;
  scheduledFor: IsoTimestamp;
  status: FollowUpStatus;
  createdAt: IsoTimestamp;
  completedAt: Nullable<IsoTimestamp>;
}
