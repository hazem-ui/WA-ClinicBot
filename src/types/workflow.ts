/**
 * Defines the reusable context collected while a patient moves through a future workflow.
 * It separates high-level conversation lifecycle from detailed booking progress and collected values.
 * These contracts are state-transition and persistence agnostic; they declare no runtime behavior.
 */
import type { ClinicEntityId, Nullable } from "./shared.js";

/** The current detail being collected within a booking while the overall conversation remains in the booking lifecycle. */
export enum BookingStep {
  Service = "service",
  Branch = "branch",
  PreferredDate = "preferred_date",
  PreferredTime = "preferred_time",
  DoctorPreference = "doctor_preference",
  PatientName = "patient_name",
  Review = "review",
  Completed = "completed"
}

/**
 * Collected, transient workflow values for one conversation.
 * Every field is nullable until a future transition explicitly collects or determines it.
 * Phone numbers are intentionally absent because the WhatsApp identity already owns that information.
 */
export interface WorkflowContext {
  /** The current booking detail to collect; null outside a booking workflow or before progression begins. */
  bookingStep: Nullable<BookingStep>;
  serviceId: Nullable<ClinicEntityId>;
  branchId: Nullable<ClinicEntityId>;
  /** Optional doctor preference, collected only when requested by the patient or required by the chosen service. */
  doctorId: Nullable<ClinicEntityId>;
  /** Whether a future workflow has determined that doctor selection is needed; null until that determination is made. */
  doctorPreferenceRequired: Nullable<boolean>;
  preferredDate: Nullable<string>;
  preferredTime: Nullable<string>;
  patientName: Nullable<string>;
  appointmentReason: Nullable<string>;
  notes: Nullable<string>;
}
