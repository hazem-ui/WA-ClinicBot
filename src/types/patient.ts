/**
 * Describes a person who interacts with the clinic through the application.
 * This runtime contract owns patient contact preferences, never clinic profile data.
 * Clinic relationships are represented by nullable IDs so unknown preferences are allowed.
 */
import type { ClinicEntityId, IsoTimestamp, Language, Nullable, UUID } from "./shared.js";

/** Patient relationship classification. */
export type PatientType = "new" | "returning" | "unknown";

/** Patient's current lead relationship to the clinic. */
export type PatientLeadStatus = "new" | "contacted" | "qualified" | "converted" | "lost" | "unknown";

/** Patient's preferred communication channel. */
export type CommunicationMode = "whatsapp" | "phone" | "email" | "unknown";

/**
 * A database-agnostic patient record.
 * Validation: phone is required and immutable; timestamps use ISO 8601 strings.
 * Preferred clinic IDs must be checked against clinic data when validation is introduced.
 */
export interface Patient {
  id: UUID;
  readonly phone: string;
  name: Nullable<string>;
  preferredLanguage: Nullable<Language>;
  patientType: PatientType;
  preferredBranchId: Nullable<ClinicEntityId>;
  preferredDoctorId: Nullable<ClinicEntityId>;
  preferredAppointmentTime: Nullable<string>;
  primaryInterestServiceId: Nullable<ClinicEntityId>;
  leadStatus: PatientLeadStatus;
  communicationMode: CommunicationMode;
  consentToFollowUp: boolean;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
  lastContactedAt: Nullable<IsoTimestamp>;
}
