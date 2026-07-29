/** Encapsulates Google Calendar SDK authentication and metadata lookup. No SDK type leaves this module. */
import { google } from "googleapis";
import { env } from "../config/env.js";
import { calendarFailure, type CalendarAppointment, type CalendarBusyInterval, type CalendarConnectionResult, type CalendarEventDraft, type CalendarEventVerification, type CalendarMetadata, type CalendarResult, type CalendarTimeRange } from "./types.js";

type GoogleErrorLike = { code?: unknown; response?: { status?: unknown } };

function isGoogleErrorLike(error: unknown): error is GoogleErrorLike {
  return typeof error === "object" && error !== null;
}

function errorStatus(error: unknown): number | null {
  if (!isGoogleErrorLike(error)) return null;
  if (typeof error.code === "number") return error.code;
  return typeof error.response?.status === "number" ? error.response.status : null;
}

function isNetworkError(error: unknown): boolean {
  return isGoogleErrorLike(error) && typeof error.code === "string" && ["ECONNRESET", "ENOTFOUND", "ETIMEDOUT", "EAI_AGAIN"].includes(error.code);
}

function providerFailure(error: unknown): CalendarResult<never> {
  const status = errorStatus(error);
  if (status === 401 || status === 403) return calendarFailure("authentication_error", "Google Calendar authentication failed.");
  if (status === 404) return calendarFailure("calendar_not_found", "The configured calendar was not found.");
  if (isNetworkError(error)) return calendarFailure("network_error", "Google Calendar could not be reached.");
  return calendarFailure("unexpected_error", "Google Calendar could not complete the requested operation.");
}

/** Internal Google SDK adapter used only by the Google Calendar service. */
export class GoogleCalendarClient {
  private calendar: ReturnType<typeof google.calendar> | null = null;

  async connect(): Promise<CalendarConnectionResult> {
    if (!env.googleClientEmail || !env.googlePrivateKey || !env.googleCalendarId) {
      return calendarFailure("configuration_error", "Google Calendar configuration is incomplete.");
    }
    if (this.calendar) return { ok: true, data: { connected: true } };

    try {
      const auth = new google.auth.JWT({
        email: env.googleClientEmail,
        key: env.googlePrivateKey,
        scopes: ["https://www.googleapis.com/auth/calendar"]
      });
      await auth.authorize();
      this.calendar = google.calendar({ version: "v3", auth });
      return { ok: true, data: { connected: true } };
    } catch (error) {
      return providerFailure(error);
    }
  }

  async getCalendarMetadata(): Promise<CalendarResult<CalendarMetadata>> {
    const connected = await this.connect();
    if (!connected.ok) return connected;

    try {
      const response = await this.calendar!.calendars.get({ calendarId: env.googleCalendarId! });
      return {
        ok: true,
        data: {
          id: response.data.id ?? env.googleCalendarId!,
          name: response.data.summary ?? "",
          timeZone: response.data.timeZone ?? ""
        }
      };
    } catch (error) {
      return providerFailure(error);
    }
  }

  async getBusyIntervals(range: CalendarTimeRange): Promise<CalendarResult<readonly CalendarBusyInterval[]>> {
    const connected = await this.connect();
    if (!connected.ok) return connected;

    try {
      const response = await this.calendar!.events.list({
        calendarId: env.googleCalendarId!,
        timeMin: range.start,
        timeMax: range.end,
        singleEvents: true,
        orderBy: "startTime"
      });
      const intervals = response.data.items?.flatMap((event) => {
        const start = event.start?.dateTime;
        const end = event.end?.dateTime;
        return start && end ? [{ start, end }] : [];
      }) ?? [];
      return { ok: true, data: intervals };
    } catch (error) {
      return providerFailure(error);
    }
  }

  async createAppointmentEvent(draft: CalendarEventDraft): Promise<CalendarResult<CalendarAppointment>> {
    const connected = await this.connect();
    if (!connected.ok) return connected;
    try {
      const response = await this.calendar!.events.insert({
        calendarId: env.googleCalendarId!,
        requestBody: {
          summary: draft.title,
          description: draft.description,
          location: draft.location,
          start: { dateTime: draft.start, timeZone: draft.timeZone },
          end: { dateTime: draft.end, timeZone: draft.timeZone }
        }
      });
      const event = response.data;
      if (!event.id || !event.start?.dateTime || !event.end?.dateTime) return calendarFailure("unexpected_error", "Google Calendar returned an incomplete appointment event.");
      return { ok: true, data: { calendarEventId: event.id, start: event.start.dateTime, end: event.end.dateTime, status: event.status ?? "", displayLabel: event.summary ?? draft.title } };
    } catch (error) {
      return providerFailure(error);
    }
  }

  /** Development-only verification helper; it is intentionally not exposed by the public Calendar service. */
  async getAppointmentEvent(eventId: string): Promise<CalendarResult<CalendarEventVerification>> {
    const connected = await this.connect();
    if (!connected.ok) return connected;
    try {
      const event = (await this.calendar!.events.get({ calendarId: env.googleCalendarId!, eventId })).data;
      if (!event.id || !event.start?.dateTime || !event.end?.dateTime) return calendarFailure("unexpected_error", "Google Calendar returned an incomplete appointment event.");
      return { ok: true, data: { calendarEventId: event.id, start: event.start.dateTime, end: event.end.dateTime, status: event.status ?? "", displayLabel: event.summary ?? "", title: event.summary ?? "", description: event.description ?? "", location: event.location ?? "", timeZone: event.start.timeZone ?? "" } };
    } catch (error) {
      return providerFailure(error);
    }
  }

  /** Removes an event created by a booking transaction that could not be persisted. */
  async deleteAppointmentEvent(eventId: string): Promise<CalendarResult<void>> {
    const connected = await this.connect();
    if (!connected.ok) return connected;
    try {
      await this.calendar!.events.delete({ calendarId: env.googleCalendarId!, eventId });
      return { ok: true, data: undefined };
    } catch (error) {
      return providerFailure(error);
    }
  }
}
