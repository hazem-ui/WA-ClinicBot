/** Persists actual appointment records; it does not create appointments from conversational workflow preferences. */
import type { Appointment, AppointmentStatus, BookingSource } from "../types/appointment.js";
import type { DatabaseClient, PersistenceResult } from "./database.types.js";
import { persistenceErrorFor, persistenceFailure } from "./database.types.js";

interface AppointmentRow {
  id: string;
  patient_id: string;
  doctor_id: string | null;
  branch_id: string;
  service_id: string;
  scheduled_time: string;
  status: AppointmentStatus;
  booking_source: BookingSource;
  notes: string | null;
  calendar_event_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateAppointmentInput {
  patientId: string;
  doctorId: string | null;
  branchId: string;
  serviceId: string;
  scheduledTime: string;
  status: AppointmentStatus;
  bookingSource: BookingSource;
  notes: string | null;
  calendarEventId: string | null;
}

export interface UpdateAppointmentInput {
  doctorId?: string | null;
  branchId?: string;
  serviceId?: string;
  scheduledTime?: string;
  status?: AppointmentStatus;
  notes?: string | null;
  calendarEventId?: string | null;
}

function mapAppointment(row: AppointmentRow): PersistenceResult<Appointment> {
  if (!row || typeof row.id !== "string" || typeof row.patient_id !== "string") return persistenceFailure("invalid_data", "Database returned an invalid appointment record.");
  return { ok: true, data: {
    id: row.id,
    patientId: row.patient_id,
    doctorId: row.doctor_id,
    branchId: row.branch_id,
    serviceId: row.service_id,
    scheduledTime: row.scheduled_time,
    status: row.status,
    bookingSource: row.booking_source,
    notes: row.notes,
    calendarEventId: row.calendar_event_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  } };
}

/** Narrow operations for persisted appointment lifecycle records. */
export class AppointmentRepository {
  constructor(private readonly client: DatabaseClient) {}

  async create(input: CreateAppointmentInput): Promise<PersistenceResult<Appointment>> {
    const response = await this.client.from<AppointmentRow>("appointments").insert({
      patient_id: input.patientId,
      doctor_id: input.doctorId,
      branch_id: input.branchId,
      service_id: input.serviceId,
      scheduled_time: input.scheduledTime,
      status: input.status,
      booking_source: input.bookingSource,
      notes: input.notes,
      calendar_event_id: input.calendarEventId
    }).select("*").single();
    if (response.error) return persistenceErrorFor(response.error, "Appointment creation failed.");
    return response.data ? mapAppointment(response.data) : persistenceFailure("unexpected_error", "Appointment creation returned no record.");
  }

  /** Read-only deployment preflight for Calendar-backed appointment writes. */
  async preflightCalendarBookingPersistence(): Promise<PersistenceResult<void>> {
    const response = await this.client.from<Pick<AppointmentRow, "calendar_event_id" | "doctor_id">>("appointments")
      .select("calendar_event_id,doctor_id").limit(1).many();
    if (response.error?.code === "42703") return persistenceFailure("invalid_data", "Appointment schema does not support Calendar-backed bookings.");
    if (response.error) return persistenceErrorFor(response.error, "Appointment schema preflight failed.");
    return { ok: true, data: undefined };
  }

  async update(appointmentId: string, input: UpdateAppointmentInput): Promise<PersistenceResult<Appointment>> {
    const update: Record<string, unknown> = {};
    if (input.doctorId !== undefined) update.doctor_id = input.doctorId;
    if (input.branchId !== undefined) update.branch_id = input.branchId;
    if (input.serviceId !== undefined) update.service_id = input.serviceId;
    if (input.scheduledTime !== undefined) update.scheduled_time = input.scheduledTime;
    if (input.status !== undefined) update.status = input.status;
    if (input.notes !== undefined) update.notes = input.notes;
    if (input.calendarEventId !== undefined) update.calendar_event_id = input.calendarEventId;
    const response = await this.client.from<AppointmentRow>("appointments").update(update).eq("id", appointmentId).select("*").single();
    if (response.error) return persistenceErrorFor(response.error, "Appointment update failed.");
    return response.data ? mapAppointment(response.data) : persistenceFailure("not_found", "Appointment was not found.");
  }
}
