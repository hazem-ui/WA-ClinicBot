/** Development-only read-only verification of Google Calendar authentication and configured calendar metadata. */
import { googleCalendarService } from "../google-calendar/index.js";

async function run(): Promise<void> {
  const metadata = await googleCalendarService.getCalendarMetadata();
  if (!metadata.ok) {
    console.error(`Development-only Calendar smoke test failed: ${metadata.error.code}.`);
    process.exitCode = 1;
    return;
  }

  console.log(`Calendar:\n${metadata.data.name}\n\nTimezone:\n${metadata.data.timeZone}`);
  console.log("Development-only Calendar smoke test succeeded.");
}

void run().catch(() => {
  console.error("Development-only Calendar smoke test could not complete.");
  process.exitCode = 1;
});
