/**
 * Describes a business opportunity associated with a patient.
 * A patient may have multiple lead records over time without needing an appointment.
 * Clinic services, doctors, and branches are referenced by IDs only.
 */
import type { ClinicEntityId, IsoTimestamp, Nullable, UUID } from "./shared.js";

/** Channel through which a lead originated. */
export type LeadSource = "whatsapp" | "phone" | "website" | "walk_in" | "referral" | "other";

/** Commercial lifecycle status of a lead. */
export type LeadStatus = "new" | "contacted" | "qualified" | "converted" | "lost";

/**
 * A database-agnostic lead record.
 * Validation: patientId is required, while clinic reference IDs may be null when unknown.
 * A lead may exist without an associated appointment; timestamps use ISO 8601 strings.
 */
export interface Lead {
  id: UUID;
  patientId: UUID;
  source: LeadSource;
  interestedServiceId: Nullable<ClinicEntityId>;
  interestedDoctorId: Nullable<ClinicEntityId>;
  preferredBranchId: Nullable<ClinicEntityId>;
  status: LeadStatus;
  score: Nullable<number>;
  notes: Nullable<string>;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
}
