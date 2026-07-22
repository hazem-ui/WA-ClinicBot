/**
 * Describes an appointment planned for one patient with clinic resources referenced by ID.
 * It does not embed doctor, branch, or service records from clinic-data.
 * Booking and calendar synchronization behavior remain outside this contract.
 */
import type { ClinicEntityId, IsoTimestamp, Nullable, UUID } from "./shared.js";

/** Appointment lifecycle status. */
export type AppointmentStatus = "requested" | "pending_confirmation" | "confirmed" | "completed" | "cancelled" | "no_show";

/** Channel through which the appointment was requested. */
export type BookingSource = "whatsapp" | "phone" | "reception" | "website" | "walk_in";

/**
 * A database-agnostic appointment record.
 * Validation: patientId, doctorId, branchId, and serviceId are required ID references.
 * Each ID must resolve to its respective runtime or clinic-data record; timestamps use ISO 8601 strings.
 */
export interface Appointment {
  id: UUID;
  patientId: UUID;
  doctorId: ClinicEntityId;
  branchId: ClinicEntityId;
  serviceId: ClinicEntityId;
  scheduledTime: IsoTimestamp;
  status: AppointmentStatus;
  bookingSource: BookingSource;
  notes: Nullable<string>;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
}
