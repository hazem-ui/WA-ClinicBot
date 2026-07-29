/** Verifies the Calendar booking transaction without calling Calendar or Supabase. */
import assert from "node:assert/strict";
import { BookingService } from "./booking.service.js";
import type { CreateAppointmentInput, PersistenceResult } from "../database/index.js";
import type { Appointment, WorkflowContext } from "../types/index.js";
import type { AvailableSlot, AvailabilityInput, CalendarAppointment, CalendarAppointmentInput, CalendarResult } from "../google-calendar/index.js";

const requestedSlot: AvailableSlot = {
  start: "2026-07-27T11:15:00.000Z",
  end: "2026-07-27T12:00:00.000Z",
  durationMinutes: 45,
  displayLabel: "2:15 PM"
};

const workflow: WorkflowContext = {
  bookingStep: "review" as WorkflowContext["bookingStep"],
  serviceId: "service-professional-cleaning",
  branchId: "branch-hamra",
  doctorId: null,
  doctorPreferenceRequired: false,
  preferredDate: "2026-07-27",
  preferredTime: "2:15 PM",
  patientName: "Test Patient",
  appointmentReason: null,
  notes: null
};

class FakeCalendar {
  rollbackIds: string[] = [];
  createdInput: CalendarAppointmentInput | null = null;
  availabilityCalls = 0;

  async getAvailableSlots(_input: AvailabilityInput): Promise<CalendarResult<readonly AvailableSlot[]>> {
    this.availabilityCalls += 1;
    return { ok: true, data: [requestedSlot] };
  }

  async createAppointment(input: CalendarAppointmentInput): Promise<CalendarResult<CalendarAppointment>> {
    this.createdInput = input;
    return { ok: true, data: { calendarEventId: "calendar-event-1", start: input.startTime, end: input.endTime, status: "confirmed", displayLabel: input.serviceName } };
  }

  async rollbackCreatedAppointment(calendarEventId: string): Promise<CalendarResult<void>> {
    this.rollbackIds.push(calendarEventId);
    return { ok: true, data: undefined };
  }
}

const persistedAppointment = (input: CreateAppointmentInput): Appointment => ({
  id: "appointment-1",
  patientId: input.patientId,
  doctorId: input.doctorId,
  branchId: input.branchId,
  serviceId: input.serviceId,
  scheduledTime: input.scheduledTime,
  status: input.status,
  bookingSource: input.bookingSource,
  notes: input.notes,
  calendarEventId: input.calendarEventId,
  createdAt: input.scheduledTime,
  updatedAt: input.scheduledTime
});

const successfulCalendar = new FakeCalendar();
const successService = new BookingService(successfulCalendar, {
  async preflightCalendarBookingPersistence() { return { ok: true }; },
  async create(input): Promise<PersistenceResult<Appointment>> { return { ok: true, data: persistedAppointment(input) }; }
});
const scheduled = await successService.scheduleFromWorkflow("patient-1", workflow);
assert.equal(scheduled.kind, "scheduled");
assert.equal(successfulCalendar.createdInput?.timeZone, "Asia/Beirut");
assert.equal(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Beirut", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(successfulCalendar.createdInput!.startTime)), "2:15 PM");
assert.equal(scheduled.kind === "scheduled" ? scheduled.appointment.calendarEventId : null, "calendar-event-1");

const failingCalendar = new FakeCalendar();
const failingService = new BookingService(failingCalendar, {
  async preflightCalendarBookingPersistence() { return { ok: true }; },
  async create(_input): Promise<PersistenceResult<Appointment>> {
    return { ok: false, error: { code: "connection_error", message: "Persistence intentionally unavailable." } };
  }
});
const failed = await failingService.scheduleFromWorkflow("patient-1", workflow);
assert.deepEqual(failed, { kind: "failure", code: "persistence_failure", calendarRolledBack: true });
assert.deepEqual(failingCalendar.rollbackIds, ["calendar-event-1"]);

const invalidBranchCalendar = new FakeCalendar();
const invalidBranchService = new BookingService(invalidBranchCalendar, {
  async preflightCalendarBookingPersistence() { return { ok: true }; },
  async create(input): Promise<PersistenceResult<Appointment>> { return { ok: true, data: persistedAppointment(input) }; }
});
const invalidBranch = await invalidBranchService.scheduleFromWorkflow("patient-1", { ...workflow, branchId: "achrafieh" });
assert.deepEqual(invalidBranch, { kind: "failure", code: "invalid_request", calendarRolledBack: false });
assert.equal(invalidBranchCalendar.availabilityCalls, 0);

const invalidServiceCalendar = new FakeCalendar();
const invalidService = await new BookingService(invalidServiceCalendar, {
  async preflightCalendarBookingPersistence() { return { ok: true }; },
  async create(input): Promise<PersistenceResult<Appointment>> { return { ok: true, data: persistedAppointment(input) }; }
}).scheduleFromWorkflow("patient-1", { ...workflow, serviceId: "cleaning" });
assert.deepEqual(invalidService, { kind: "failure", code: "invalid_request", calendarRolledBack: false });
assert.equal(invalidServiceCalendar.availabilityCalls, 0);

const schemaCalendar = new FakeCalendar();
const schemaPrecondition = await new BookingService(schemaCalendar, {
  async preflightCalendarBookingPersistence() { return { ok: false as const, code: "schema_precondition" as const }; },
  async create(input): Promise<PersistenceResult<Appointment>> { return { ok: true, data: persistedAppointment(input) }; }
}).scheduleFromWorkflow("patient-1", workflow);
assert.deepEqual(schemaPrecondition, { kind: "failure", code: "schema_precondition", calendarRolledBack: false });
assert.equal(schemaCalendar.availabilityCalls, 0);

const naturalDateCalendar = new FakeCalendar();
const naturalDate = await new BookingService(naturalDateCalendar, {
  async preflightCalendarBookingPersistence() { return { ok: true }; },
  async create(input): Promise<PersistenceResult<Appointment>> { return { ok: true, data: persistedAppointment(input) }; }
}).scheduleFromWorkflow("patient-1", { ...workflow, preferredDate: "July 27", preferredTime: "2:15 PM" });
assert.equal(naturalDate.kind, "scheduled");
assert.equal(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Beirut", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(naturalDateCalendar.createdInput!.startTime)), "2026-07-27");

const doctorCalendar = new FakeCalendar();
const doctorResult = await new BookingService(doctorCalendar, {
  async preflightCalendarBookingPersistence() { return { ok: true }; },
  async create(input): Promise<PersistenceResult<Appointment>> { return { ok: true, data: persistedAppointment(input) }; }
}).scheduleFromWorkflow("patient-1", { ...workflow, doctorId: "doctor-maya-khoury" });
assert.equal(doctorResult.kind, "scheduled");
assert.equal(doctorResult.kind === "scheduled" ? doctorResult.appointment.doctorId : null, "doctor-maya-khoury");

console.log("Booking transaction rollback and local-time tests passed.");
