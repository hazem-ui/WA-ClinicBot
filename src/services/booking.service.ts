/** Coordinates the operational booking sequence without giving AI, Calendar, or reporting ownership of each other. */
import { appointmentService, type CalendarBookingPersistencePreflight } from "./appointment.service.js";
import { googleCalendarService, type AvailableSlot, type AvailabilityInput, type CalendarAppointment, type CalendarAppointmentInput, type CalendarResult } from "../google-calendar/index.js";
import { knowledgeService } from "../knowledge/index.js";
import type { WorkflowContext } from "../types/workflow.js";
import type { Appointment } from "../types/appointment.js";

export interface SchedulingRequest {
  serviceId: string;
  branchId: string;
  doctorId: string | null;
  patientName: string;
  start: string;
  end: string;
  timeZone: string;
  availability: AvailabilityInput;
  serviceName: string;
  branchName: string;
  doctorName: string | null;
}

export type BookingExecutionResult =
  | { kind: "scheduled"; request: SchedulingRequest; appointment: Appointment }
  | { kind: "unavailable"; request: SchedulingRequest; alternatives: readonly AvailableSlot[] }
  | { kind: "failure"; code: "invalid_request" | "schema_precondition" | "calendar_failure" | "persistence_failure" | "calendar_rollback_failure"; calendarRolledBack: boolean };

interface CalendarBookingGateway {
  getAvailableSlots(input: AvailabilityInput): Promise<CalendarResult<readonly AvailableSlot[]>>;
  createAppointment(input: CalendarAppointmentInput): Promise<CalendarResult<CalendarAppointment>>;
  rollbackCreatedAppointment(calendarEventId: string): Promise<CalendarResult<void>>;
}

interface AppointmentBookingGateway {
  create(input: Parameters<typeof appointmentService.create>[0]): ReturnType<typeof appointmentService.create>;
  preflightCalendarBookingPersistence(): Promise<CalendarBookingPersistencePreflight>;
}

function localParts(value: Date, timeZone: string): Record<string, string> {
  return Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", weekday: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(value)
    .flatMap((part) => ["year", "month", "day", "weekday", "hour", "minute"].includes(part.type) ? [[part.type, part.value]] : []));
}

function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function resolveDate(value: string, now: Date, timeZone: string): string | null {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const today = `${localParts(now, timeZone).year}-${localParts(now, timeZone).month}-${localParts(now, timeZone).day}`;
  if (/^today$/i.test(trimmed)) return today;
  if (/^tomorrow$/i.test(trimmed)) return addDays(today, 1);
  const match = /^([a-z]+)\s+(\d{1,2})(?:,?\s+(\d{4}))?$/i.exec(trimmed);
  if (!match) return null;
  const month = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"].indexOf(match[1]!.toLowerCase()) + 1;
  const day = Number(match[2]);
  const year = match[3] ? Number(match[3]) : Number(localParts(now, timeZone).year);
  if (month < 1 || day < 1 || year < 1) return null;
  const candidate = new Date(Date.UTC(year, month - 1, day));
  return candidate.getUTCFullYear() === year && candidate.getUTCMonth() === month - 1 && candidate.getUTCDate() === day
    ? `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
    : null;
}

function resolveTime(value: string): string | null {
  const twentyFour = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (twentyFour) {
    const hour = Number(twentyFour[1]);
    const minute = Number(twentyFour[2]);
    return hour < 24 && minute < 60 ? `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}` : null;
  }
  const twelveHour = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i.exec(value.trim());
  if (!twelveHour) return null;
  const hour = Number(twelveHour[1]);
  const minute = Number(twelveHour[2] ?? 0);
  if (hour < 1 || hour > 12 || minute > 59) return null;
  const adjustedHour = (hour % 12) + (twelveHour[3]!.toLowerCase() === "pm" ? 12 : 0);
  return `${String(adjustedHour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function zonedDate(date: string, time: string, timeZone: string): Date | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(time);
  if (!dateMatch || !timeMatch) return null;
  const [year, month, day, hour, minute] = [...dateMatch.slice(1), ...timeMatch.slice(1)].map(Number);
  const target = Date.UTC(year, month - 1, day, hour, minute);
  let instant = target;
  try { new Intl.DateTimeFormat("en-CA", { timeZone }).format(); } catch { return null; }
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = localParts(new Date(instant), timeZone);
    const observed = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute));
    const difference = target - observed;
    if (difference === 0) return new Date(instant);
    instant += difference;
  }
  return null;
}

function durationMinutes(value: string): number | null {
  const minutes = /^(\d+)\s*minutes?/i.exec(value.trim())?.[1];
  return minutes && Number(minutes) > 0 ? Number(minutes) : null;
}

function workingHours(value: string | undefined): { start: string; end: string } | null {
  if (!value || /^closed$/i.test(value.trim())) return null;
  const times = value.match(/\d{1,2}:\d{2}\s*(?:AM|PM)/gi) ?? [];
  if (times.length !== 2) return null;
  const start = resolveTime(times[0]!);
  const end = resolveTime(times[1]!);
  return start && end ? { start, end } : null;
}

function weekdayKey(date: Date, timeZone: string): string {
  return localParts(date, timeZone).weekday!.toLowerCase();
}

async function resolveSchedulingRequest(context: WorkflowContext, now = new Date()): Promise<SchedulingRequest | null> {
  if (!context.serviceId || !context.branchId || !context.preferredDate || !context.preferredTime || !context.patientName) return null;
  const [service, branch, doctor, clinic] = await Promise.all([
    knowledgeService.getServiceById(context.serviceId),
    knowledgeService.getBranchById(context.branchId),
    context.doctorId ? knowledgeService.getDoctorById(context.doctorId) : null,
    knowledgeService.getClinic()
  ]);
  if (!service || !branch || (context.doctorId && !doctor) || !service.branchIds.includes(branch.id)) return null;
  const date = resolveDate(context.preferredDate, now, clinic.timezone);
  const time = resolveTime(context.preferredTime);
  if (!date || !time) return null;
  const start = zonedDate(date, time, clinic.timezone);
  const duration = durationMinutes(service.estimatedAppointmentDuration);
  if (!start || !duration) return null;
  const hours = workingHours(branch.openingHours[weekdayKey(start, clinic.timezone)]);
  if (!hours) return null;
  const end = new Date(start.valueOf() + duration * 60_000);
  return {
    serviceId: service.id,
    branchId: branch.id,
    doctorId: doctor?.id ?? null,
    patientName: context.patientName,
    start: start.toISOString(),
    end: end.toISOString(),
    timeZone: clinic.timezone,
    availability: { date, workingHours: hours, appointmentDurationMinutes: duration, slotIntervalMinutes: duration, timeZone: clinic.timezone },
    serviceName: service.displayName,
    branchName: branch.displayName,
    doctorName: doctor?.fullName ?? null
  };
}

function requestedSlotExists(request: SchedulingRequest, slots: readonly AvailableSlot[]): boolean {
  return slots.some((slot) => slot.start === request.start && slot.end === request.end);
}

function nearbySlots(request: SchedulingRequest, slots: readonly AvailableSlot[]): readonly AvailableSlot[] {
  return [...slots]
    .filter((slot) => slot.start !== request.start)
    .sort((left, right) => Math.abs(new Date(left.start).valueOf() - new Date(request.start).valueOf()) - Math.abs(new Date(right.start).valueOf() - new Date(request.start).valueOf()))
    .slice(0, 3);
}

/** The booking coordinator is the only layer that sequences Calendar, appointment persistence, and appointment reporting. */
export class BookingService {
  constructor(
    private readonly calendar: CalendarBookingGateway = googleCalendarService,
    private readonly appointments: AppointmentBookingGateway = appointmentService
  ) {}

  async scheduleFromWorkflow(patientId: string, context: WorkflowContext): Promise<BookingExecutionResult> {
    const request = await resolveSchedulingRequest(context);
    if (!request) return { kind: "failure", code: "invalid_request", calendarRolledBack: false };
    const preflight = await this.appointments.preflightCalendarBookingPersistence();
    if (!preflight.ok) return { kind: "failure", code: "schema_precondition", calendarRolledBack: false };
    const availability = await this.calendar.getAvailableSlots({ ...request.availability, slotIntervalMinutes: 1 });
    if (!availability.ok) return { kind: "failure", code: "calendar_failure", calendarRolledBack: false };
    if (!requestedSlotExists(request, availability.data)) {
      const alternatives = await this.calendar.getAvailableSlots(request.availability);
      return alternatives.ok ? { kind: "unavailable", request, alternatives: nearbySlots(request, alternatives.data) } : { kind: "failure", code: "calendar_failure", calendarRolledBack: false };
    }
    const calendar = await this.calendar.createAppointment({
      patientName: request.patientName,
      serviceName: request.serviceName,
      doctorName: request.doctorName,
      branchName: request.branchName,
      startTime: request.start,
      endTime: request.end,
      notes: context.notes,
      timeZone: request.timeZone
    });
    if (!calendar.ok) return { kind: "failure", code: "calendar_failure", calendarRolledBack: false };
    const appointment = await this.appointments.create({
      patientId,
      doctorId: request.doctorId,
      branchId: request.branchId,
      serviceId: request.serviceId,
      scheduledTime: request.start,
      status: "confirmed",
      bookingSource: "whatsapp",
      notes: context.notes,
      calendarEventId: calendar.data.calendarEventId
    });
    if (appointment.ok) return { kind: "scheduled", request, appointment: appointment.data };

    const rollback = await this.calendar.rollbackCreatedAppointment(calendar.data.calendarEventId);
    return rollback.ok
      ? { kind: "failure", code: "persistence_failure", calendarRolledBack: true }
      : { kind: "failure", code: "calendar_rollback_failure", calendarRolledBack: false };
  }
}

export const bookingService = new BookingService();
