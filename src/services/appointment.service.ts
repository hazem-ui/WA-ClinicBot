/**
 * Coordinates persistence of real appointment records and non-blocking dashboard synchronization.
 * It never creates an appointment from conversational preferences or makes Google Sheets transactional.
 */
import { createPersistenceRepositories, type CreateAppointmentInput, type PersistenceResult, type UpdateAppointmentInput } from "../database/index.js";
import { AppointmentsDashboardSynchronizer, googleSheetsService, type AppointmentDashboardInput } from "../google-sheets/index.js";
import { knowledgeService } from "../knowledge/index.js";
import type { Appointment, AppointmentStatus } from "../types/index.js";
import { logger } from "../utils/logger.js";

const appointmentsDashboardSynchronizer = new AppointmentsDashboardSynchronizer(googleSheetsService);

/** Safe result for the migration precondition required before Calendar side effects. */
export type CalendarBookingPersistencePreflight =
  | { ok: true }
  | { ok: false; code: "schema_precondition" | "persistence_unavailable" };

const appointmentStatusLabels: Readonly<Record<AppointmentStatus, string>> = {
  requested: "Requested",
  pending_confirmation: "Awaiting Confirmation",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "No Show"
};

function formatScheduledTime(timestamp: string, timezone: string): { date: string; time: string } {
  const value = new Date(timestamp);
  if (!Number.isFinite(value.getTime())) return { date: "", time: "" };
  const dateParts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(value);
  const part = (type: Intl.DateTimeFormatPartTypes): string => dateParts.find((item) => item.type === type)?.value ?? "";
  return {
    date: `${part("year")}-${part("month")}-${part("day")}`,
    time: new Intl.DateTimeFormat("en-US", { timeZone: timezone, hour: "numeric", minute: "2-digit", hour12: true }).format(value)
  };
}

async function toDashboardInput(appointment: Appointment): Promise<AppointmentDashboardInput> {
  const repositories = createPersistenceRepositories();
  const [patientResult, branch, doctor, service, clinic] = await Promise.all([
    repositories.patients.findPatientById(appointment.patientId),
    knowledgeService.getBranchById(appointment.branchId),
    appointment.doctorId ? knowledgeService.getDoctorById(appointment.doctorId) : null,
    knowledgeService.getServiceById(appointment.serviceId),
    knowledgeService.getClinic()
  ]);
  if (!patientResult.ok || patientResult.data === null) logger.warn("Appointment synchronization unresolved reference: category=patient.");
  if (!branch) logger.warn("Appointment synchronization unresolved reference: category=branch.");
  if (!doctor) logger.warn("Appointment synchronization unresolved reference: category=doctor.");
  if (!service) logger.warn("Appointment synchronization unresolved reference: category=service.");
  const scheduled = formatScheduledTime(appointment.scheduledTime, clinic.timezone);
  if (!scheduled.date) logger.warn("Appointment synchronization unresolved reference: category=scheduled_time.");
  return {
    appointmentId: appointment.id,
    patient: patientResult.ok ? patientResult.data?.name ?? "" : "",
    date: scheduled.date,
    time: scheduled.time,
    branch: branch?.displayName ?? "",
    doctor: doctor?.fullName ?? "",
    treatment: service?.displayName ?? "",
    status: appointmentStatusLabels[appointment.status]
  };
}

async function synchronizePersistedAppointment(appointment: Appointment): Promise<void> {
  try {
    await appointmentsDashboardSynchronizer.synchronize(await toDashboardInput(appointment));
  } catch {
    logger.warn("Appointment synchronization failed.");
  }
}

/** Narrow lifecycle operations that synchronize only after a Supabase appointment record has been persisted. */
export class AppointmentService {
  async preflightCalendarBookingPersistence(): Promise<CalendarBookingPersistencePreflight> {
    const result = await createPersistenceRepositories().appointments.preflightCalendarBookingPersistence();
    if (result.ok) return { ok: true };
    const code = result.error.code === "connection_error" ? "persistence_unavailable" : "schema_precondition";
    logger.error(`Appointment schema preflight failed: category=${code}.`);
    return { ok: false, code };
  }

  async create(input: CreateAppointmentInput): Promise<PersistenceResult<Appointment>> {
    const persisted = await createPersistenceRepositories().appointments.create(input);
    if (persisted.ok) await synchronizePersistedAppointment(persisted.data);
    return persisted;
  }

  async update(appointmentId: string, input: UpdateAppointmentInput): Promise<PersistenceResult<Appointment>> {
    const persisted = await createPersistenceRepositories().appointments.update(appointmentId, input);
    if (persisted.ok) await synchronizePersistedAppointment(persisted.data);
    return persisted;
  }
}

export const appointmentService = new AppointmentService();
