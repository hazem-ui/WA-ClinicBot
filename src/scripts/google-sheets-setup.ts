/** Development-only, idempotent setup of the configured CRM dashboard worksheets. */
import { googleSheetsService } from "../google-sheets/index.js";

const sheets = [
  { name: "Patients", headers: ["Full Name", "Phone Number", "Current Status", "Current Intent", "Urgency", "Interested Treatment", "Preferred Branch", "Preferred Doctor", "Preferred Time", "Next Appointment", "Last Contact", "Last Updated", "Next Action", "Summary", "Reception Notes", "Hidden Patient ID"], id: 15 },
  { name: "Appointments", headers: ["Patient", "Date", "Time", "Branch", "Doctor", "Treatment", "Status", "Notes", "Appointment ID"], id: 8 },
  { name: "Conversation Log", headers: ["Patient", "Started", "Ended", "Outcome", "Final Intent", "Urgency", "Human Handoff", "Summary", "Hidden Conversation ID"], id: 8 }
] as const;

async function run(): Promise<void> {
  for (const sheet of sheets) {
    const current = await googleSheetsService.getWorksheetValues(sheet.name);
    if (current.ok && current.data.rows.length > 0 && current.data.rows[0].join("|") !== sheet.headers.join("|")) {
      console.error(`Google Sheets setup failed: incompatible headers for ${sheet.name}.`); process.exitCode = 1; return;
    }
    const result = await googleSheetsService.setupWorksheet(sheet.name, sheet.headers, sheet.id);
    if (!result.ok) { console.error(`Google Sheets setup failed: ${result.error.code}.`); process.exitCode = 1; return; }
    console.log(`Google Sheets setup: ${sheet.name} ${result.data}.`);
  }
}
void run().catch(() => { console.error("Google Sheets setup failed: unexpected_error."); process.exitCode = 1; });
