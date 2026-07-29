/** Provider-neutral contracts for the Google Calendar infrastructure boundary. */

export type CalendarFailureCode =
  | "configuration_error"
  | "invalid_availability_input"
  | "invalid_appointment_input"
  | "authentication_error"
  | "calendar_not_found"
  | "branch_not_found"
  | "network_error"
  | "unexpected_error";

/** Safe Calendar failure that never exposes SDK diagnostics or credentials. */
export interface CalendarFailure {
  code: CalendarFailureCode;
  message: string;
}

export type CalendarResult<T> = { ok: true; data: T } | { ok: false; error: CalendarFailure };

/** A successful connection to the configured Calendar service. */
export interface CalendarConnection {
  connected: true;
}

export type CalendarConnectionResult = CalendarResult<CalendarConnection>;

/** Read-only Calendar details needed by application infrastructure. */
export interface CalendarMetadata {
  id: string;
  name: string;
  timeZone: string;
}

/** Local working-hours boundaries supplied by the caller for one requested date. */
export interface CalendarWorkingHours {
  start: string;
  end: string;
}

/** Inputs required to calculate appointment slots without embedding clinic-specific defaults. */
export interface AvailabilityInput {
  date: string;
  workingHours: CalendarWorkingHours;
  appointmentDurationMinutes: number;
  slotIntervalMinutes: number;
  timeZone: string;
}

/** A provider-neutral time range expressed as ISO instants. */
export interface CalendarTimeRange {
  start: string;
  end: string;
  timeZone: string;
}

/** An occupied Calendar period; event titles, attendees, and provider identifiers are deliberately absent. */
export interface CalendarBusyInterval {
  start: string;
  end: string;
}

/** A free appointment-sized interval suitable for presentation by a future workflow. */
export interface AvailableSlot {
  start: string;
  end: string;
  durationMinutes: number;
  displayLabel: string;
}

/** Provider-neutral appointment details accepted by the Calendar service. */
export interface CalendarAppointmentInput {
  patientName: string;
  serviceName: string;
  doctorName: string | null;
  branchName: string;
  startTime: string;
  endTime: string;
  notes: string | null;
  timeZone: string;
}

/** Calendar event information needed only by the internal provider adapter. */
export interface CalendarEventDraft {
  title: string;
  description: string;
  location: string;
  start: string;
  end: string;
  timeZone: string;
}

/** Provider-neutral record of a successfully created Calendar appointment. */
export interface CalendarAppointment {
  calendarEventId: string;
  start: string;
  end: string;
  status: string;
  displayLabel: string;
}

/** Read-only event details used only to verify development test cleanup. */
export interface CalendarEventVerification extends CalendarAppointment {
  title: string;
  description: string;
  location: string;
  timeZone: string;
}

/** Internal capability contract that permits a fake Calendar provider in development tests. */
export interface CalendarProvider {
  connect(): Promise<CalendarConnectionResult>;
  getCalendarMetadata(): Promise<CalendarResult<CalendarMetadata>>;
  getBusyIntervals(range: CalendarTimeRange): Promise<CalendarResult<readonly CalendarBusyInterval[]>>;
  createAppointmentEvent(draft: CalendarEventDraft): Promise<CalendarResult<CalendarAppointment>>;
  /** Removes an event created by an incomplete booking transaction. It is not patient cancellation. */
  deleteAppointmentEvent(eventId: string): Promise<CalendarResult<void>>;
}

export function calendarFailure(code: CalendarFailureCode, message: string): CalendarResult<never> {
  return { ok: false, error: { code, message } };
}
