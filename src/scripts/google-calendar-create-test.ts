/** Development-only real Calendar create, verify, and cleanup validation. */
import assert from "node:assert/strict";
import { knowledgeService } from "../knowledge/index.js";
import { GoogleCalendarClient } from "../google-calendar/google-calendar.client.js";
import { googleCalendarService } from "../google-calendar/index.js";

async function run(): Promise<void> {
  const branch = (await knowledgeService.getBranches()).at(0);
  if (!branch) throw new Error("Development-only Calendar create test requires one configured branch.");
  const start = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
  start.setUTCMinutes(0, 0, 0);
  const end = new Date(start.valueOf() + 30 * 60 * 1000);
  const patientName = "Development Calendar Test";
  const serviceName = "Whitening Consultation";
  let eventId: string | null = null;
  const client = new GoogleCalendarClient();

  try {
    const created = await googleCalendarService.createAppointment({
      patientName,
      serviceName,
      doctorName: null,
      branchName: branch.displayName,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      notes: "Development-only validation event.",
      timeZone: "UTC"
    });
    if (!created.ok) throw new Error(`Calendar appointment creation failed: ${created.error.code}.`);
    eventId = created.data.calendarEventId;
    console.log("Appointment created.");

    const verified = await client.getAppointmentEvent(eventId);
    if (!verified.ok) throw new Error(`Calendar appointment verification failed: ${verified.error.code}.`);
    assert.equal(verified.data.title, `${serviceName} — ${patientName}`);
    assert.equal(new Date(verified.data.start).valueOf(), start.valueOf());
    assert.equal(new Date(verified.data.end).valueOf(), end.valueOf());
    assert.match(verified.data.description, new RegExp(`Patient: ${patientName}`));
    assert.match(verified.data.description, new RegExp(`Treatment: ${serviceName}`));
    assert.match(verified.data.description, /Development-only validation event\./);
    assert.equal(verified.data.location, branch.address);
    console.log("Appointment verified.");
  } finally {
    if (eventId) {
      const removed = await client.deleteAppointmentEvent(eventId);
      if (!removed.ok) throw new Error(`Calendar appointment cleanup failed: ${removed.error.code}.`);
      console.log("Appointment removed.");
    }
  }

  console.log("Development-only Calendar create test succeeded.");
}

void run().catch(() => {
  console.error("Development-only Calendar create test failed.");
  process.exitCode = 1;
});
