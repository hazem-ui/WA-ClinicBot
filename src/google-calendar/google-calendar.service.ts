/** Provides the sole public Google Calendar infrastructure boundary. */
import { logger } from "../utils/logger.js";
import { knowledgeService } from "../knowledge/index.js";
import { GoogleCalendarClient } from "./google-calendar.client.js";
import { calendarFailure, type AvailableSlot, type AvailabilityInput, type CalendarAppointment, type CalendarAppointmentInput, type CalendarBusyInterval, type CalendarConnectionResult, type CalendarEventDraft, type CalendarMetadata, type CalendarProvider, type CalendarResult, type CalendarTimeRange } from "./types.js";

interface CalendarBranchResolver {
  getBranchByName(name: string): Promise<{ address: string } | null>;
}

interface AvailabilityWindow {
  start: Date;
  end: Date;
  range: CalendarTimeRange;
}

function localParts(value: Date, timeZone: string): Record<string, number> {
  return Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
  }).formatToParts(value).flatMap((part) => ["year", "month", "day", "hour", "minute", "second"].includes(part.type) ? [[part.type, Number(part.value)]] : []));
}

function zonedDate(date: string, time: string, timeZone: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match || !timeMatch) return null;
  const [year, month, day, hour, minute] = [...match.slice(1), ...timeMatch.slice(1)].map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return null;
  try { new Intl.DateTimeFormat("en-CA", { timeZone }).format(); } catch { return null; }
  const target = Date.UTC(year, month - 1, day, hour, minute);
  let instant = target;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = localParts(new Date(instant), timeZone);
    const observed = Date.UTC(parts.year!, parts.month! - 1, parts.day!, parts.hour!, parts.minute!);
    const difference = target - observed;
    if (difference === 0) return new Date(instant);
    instant += difference;
  }
  return null;
}

function availabilityWindow(input: AvailabilityInput): AvailabilityWindow | null {
  if (!Number.isInteger(input.appointmentDurationMinutes) || input.appointmentDurationMinutes < 1 || !Number.isInteger(input.slotIntervalMinutes) || input.slotIntervalMinutes < 1) return null;
  const start = zonedDate(input.date, input.workingHours.start, input.timeZone);
  const end = zonedDate(input.date, input.workingHours.end, input.timeZone);
  if (!start || !end || end <= start) return null;
  return { start, end, range: { start: start.toISOString(), end: end.toISOString(), timeZone: input.timeZone } };
}

function displayTime(value: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    hour12: true
  }).format(value);
}

function busyWithinWindow(intervals: readonly CalendarBusyInterval[], window: AvailabilityWindow): readonly { start: Date; end: Date }[] {
  const sorted = intervals.flatMap((interval) => {
    const start = new Date(interval.start);
    const end = new Date(interval.end);
    return Number.isNaN(start.valueOf()) || Number.isNaN(end.valueOf()) || end <= window.start || start >= window.end || end <= start
      ? []
      : [{ start: new Date(Math.max(start.valueOf(), window.start.valueOf())), end: new Date(Math.min(end.valueOf(), window.end.valueOf())) }];
  }).sort((left, right) => left.start.valueOf() - right.start.valueOf());
  return sorted.reduce<{ start: Date; end: Date }[]>((merged, interval) => {
    const previous = merged.at(-1);
    if (previous && interval.start <= previous.end) previous.end = new Date(Math.max(previous.end.valueOf(), interval.end.valueOf()));
    else merged.push(interval);
    return merged;
  }, []);
}

function slotsInGap(start: Date, end: Date, input: AvailabilityInput): AvailableSlot[] {
  const slots: AvailableSlot[] = [];
  const durationMs = input.appointmentDurationMinutes * 60_000;
  const intervalMs = input.slotIntervalMinutes * 60_000;
  for (let candidate = start.valueOf(); candidate + durationMs <= end.valueOf(); candidate += intervalMs) {
    const slotStart = new Date(candidate);
    slots.push({ start: slotStart.toISOString(), end: new Date(candidate + durationMs).toISOString(), durationMinutes: input.appointmentDurationMinutes, displayLabel: displayTime(slotStart, input.timeZone) });
  }
  return slots;
}

function calculateAvailableSlots(input: AvailabilityInput, intervals: readonly CalendarBusyInterval[]): CalendarResult<readonly AvailableSlot[]> {
  const window = availabilityWindow(input);
  if (!window) return calendarFailure("invalid_availability_input", "Calendar availability input is invalid.");
  const busy = busyWithinWindow(intervals, window);
  const slots: AvailableSlot[] = [];
  let gapStart = window.start;
  for (const interval of busy) {
    slots.push(...slotsInGap(gapStart, interval.start, input));
    gapStart = interval.end > gapStart ? interval.end : gapStart;
  }
  slots.push(...slotsInGap(gapStart, window.end, input));
  return { ok: true, data: slots };
}

function appointmentDraft(input: CalendarAppointmentInput, address: string, timeZone: string): CalendarResult<CalendarEventDraft> {
  const start = new Date(input.startTime);
  const end = new Date(input.endTime);
  if (!input.patientName.trim() || !input.serviceName.trim() || !input.branchName.trim() || Number.isNaN(start.valueOf()) || Number.isNaN(end.valueOf()) || end <= start) {
    return calendarFailure("invalid_appointment_input", "Calendar appointment input is invalid.");
  }
  const details = [
    `Patient: ${input.patientName.trim()}`,
    `Treatment: ${input.serviceName.trim()}`,
    `Branch: ${input.branchName.trim()}`,
    ...(input.doctorName?.trim() ? [`Doctor: ${input.doctorName.trim()}`] : []),
    ...(input.notes?.trim() ? [`Notes: ${input.notes.trim()}`] : [])
  ];
  return {
    ok: true,
    data: {
      title: `${input.serviceName.trim()} — ${input.patientName.trim()}`,
      description: details.join("\n"),
      location: address,
      start: start.toISOString(),
      end: end.toISOString(),
      timeZone
    }
  };
}

export class GoogleCalendarService {
  constructor(private readonly client: CalendarProvider = new GoogleCalendarClient(), private readonly branches: CalendarBranchResolver = knowledgeService) {}

  async connect(): Promise<CalendarConnectionResult> {
    const connected = await this.client.connect();
    if (!connected.ok) {
      logger.error(`Google Calendar authentication failed: category=${connected.error.code}.`);
      return connected;
    }
    logger.info("Google Calendar authentication succeeded.");
    logger.info("Google Calendar connected.");
    return connected;
  }

  async getCalendarMetadata(): Promise<CalendarResult<CalendarMetadata>> {
    const connected = await this.connect();
    if (!connected.ok) return connected;

    const metadata = await this.client.getCalendarMetadata();
    if (!metadata.ok) {
      logger.error(`Google Calendar metadata lookup failed: category=${metadata.error.code}.`);
      return metadata;
    }
    logger.info("Google Calendar metadata retrieved.");
    return metadata;
  }

  async getAvailableSlots(input: AvailabilityInput): Promise<CalendarResult<readonly AvailableSlot[]>> {
    const window = availabilityWindow(input);
    if (!window) return calendarFailure("invalid_availability_input", "Calendar availability input is invalid.");
    const connected = await this.connect();
    if (!connected.ok) return connected;
    const busy = await this.client.getBusyIntervals(window.range);
    if (!busy.ok) {
      logger.error(`Google Calendar availability lookup failed: category=${busy.error.code}.`);
      return busy;
    }
    const slots = calculateAvailableSlots(input, busy.data);
    if (slots.ok) logger.info(`Google Calendar availability calculated: slots=${slots.data.length}.`);
    return slots;
  }

  async createAppointment(input: CalendarAppointmentInput): Promise<CalendarResult<CalendarAppointment>> {
    const branch = await this.branches.getBranchByName(input.branchName);
    if (!branch) return calendarFailure("branch_not_found", "The requested clinic branch was not found.");
    const metadata = await this.getCalendarMetadata();
    if (!metadata.ok) return metadata;
    const draft = appointmentDraft(input, branch.address, metadata.data.timeZone);
    if (!draft.ok) return draft;
    const appointment = await this.client.createAppointmentEvent(draft.data);
    if (!appointment.ok) {
      logger.error(`Google Calendar appointment creation failed: category=${appointment.error.code}.`);
      return appointment;
    }
    logger.info("Google Calendar appointment created.");
    return appointment;
  }

  /** Compensates for a failed persistence step after this service has created an event. */
  async rollbackCreatedAppointment(calendarEventId: string): Promise<CalendarResult<void>> {
    const rollback = await this.client.deleteAppointmentEvent(calendarEventId);
    if (!rollback.ok) {
      logger.error(`Google Calendar booking rollback failed: category=${rollback.error.code}.`);
      return rollback;
    }
    logger.info("Google Calendar booking rollback completed.");
    return rollback;
  }
}

/** Public singleton for future Calendar operations. */
export const googleCalendarService = new GoogleCalendarService();
