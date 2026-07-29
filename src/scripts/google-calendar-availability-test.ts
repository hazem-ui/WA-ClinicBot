/** Development-only in-memory validation of provider-neutral Calendar availability calculation. */
import assert from "node:assert/strict";
import { GoogleCalendarService, type AvailabilityInput, type CalendarAppointment, type CalendarBusyInterval, type CalendarConnectionResult, type CalendarEventDraft, type CalendarMetadata, type CalendarProvider, type CalendarResult, type CalendarTimeRange } from "../google-calendar/index.js";

class FakeCalendarProvider implements CalendarProvider {
  constructor(private readonly intervals: readonly CalendarBusyInterval[]) {}

  async connect(): Promise<CalendarConnectionResult> { return { ok: true, data: { connected: true } }; }
  async getCalendarMetadata(): Promise<CalendarResult<CalendarMetadata>> { return { ok: true, data: { id: "development", name: "Development", timeZone: "UTC" } }; }
  async getBusyIntervals(_range: CalendarTimeRange): Promise<CalendarResult<readonly CalendarBusyInterval[]>> { return { ok: true, data: this.intervals }; }
  async createAppointmentEvent(_draft: CalendarEventDraft): Promise<CalendarResult<CalendarAppointment>> { throw new Error("Appointment creation is not used by availability tests."); }
  async deleteAppointmentEvent(_eventId: string): Promise<CalendarResult<void>> { throw new Error("Appointment deletion is not used by availability tests."); }
}

const input: AvailabilityInput = {
  date: "2026-07-30",
  workingHours: { start: "09:00", end: "17:00" },
  appointmentDurationMinutes: 60,
  slotIntervalMinutes: 60,
  timeZone: "UTC"
};

function busy(start: string, end: string): CalendarBusyInterval {
  return { start: `2026-07-30T${start}:00.000Z`, end: `2026-07-30T${end}:00.000Z` };
}

async function slots(intervals: readonly CalendarBusyInterval[], availabilityInput = input) {
  const result = await new GoogleCalendarService(new FakeCalendarProvider(intervals)).getAvailableSlots(availabilityInput);
  assert.equal(result.ok, true);
  return result.ok ? result.data : [];
}

const expected = await slots([busy("09:00", "10:00"), busy("11:00", "12:30"), busy("15:00", "16:00")]);
assert.deepEqual(expected.map((slot) => slot.displayLabel), ["10:00 AM", "12:30 PM", "1:30 PM", "4:00 PM"]);
assert.ok(expected.every((slot) => slot.durationMinutes === 60 && new Date(slot.end).valueOf() - new Date(slot.start).valueOf() === 3_600_000));
assert.ok(expected.every((slot, index) => index === 0 || slot.start >= expected[index - 1]!.end));

const noEvents = await slots([]);
assert.deepEqual(noEvents.map((slot) => slot.displayLabel), ["9:00 AM", "10:00 AM", "11:00 AM", "12:00 PM", "1:00 PM", "2:00 PM", "3:00 PM", "4:00 PM"]);

const fullyBooked = await slots([busy("09:00", "17:00")]);
assert.deepEqual(fullyBooked, []);

const adjacent = await slots([busy("09:00", "10:00"), busy("10:00", "11:00")]);
assert.equal(adjacent[0]?.displayLabel, "11:00 AM");

const smallGap = await slots([busy("09:00", "10:00"), busy("10:30", "17:00")]);
assert.deepEqual(smallGap, []);

console.log(`Available slots:\n\n${expected.map((slot) => slot.displayLabel).join("\n")}`);
console.log("Development-only availability test succeeded.");
