/** Development-only in-memory validation of Patients dashboard matching and change detection. */
import { PatientsDashboardSynchronizer, patientsWorksheetName, type PatientsWorksheetGateway } from "../google-sheets/index.js";
import type { GoogleSheetsResult, GoogleWorksheetCellUpdate, GoogleWorksheetValues } from "../google-sheets/types.js";

const headers = [
  "Full Name", "Phone Number", "Current Status", "Current Intent", "Urgency", "Interested Treatment", "Preferred Branch", "Preferred Doctor", "Preferred Time", "Next Appointment", "Last Contact", "Last Updated", "Next Action", "Summary", "Reception Notes", "Hidden Patient ID"
];

class InMemoryPatientsWorksheet implements PatientsWorksheetGateway {
  private readonly rows: string[][] = [headers];

  async getWorksheetValues(name: string): Promise<GoogleSheetsResult<GoogleWorksheetValues>> {
    if (name !== patientsWorksheetName) throw new Error("Unexpected worksheet.");
    return { ok: true, data: { rows: this.rows.map((row) => [...row]) } };
  }

  async appendWorksheetRow(name: string, values: readonly string[]): Promise<GoogleSheetsResult<void>> {
    if (name !== patientsWorksheetName) throw new Error("Unexpected worksheet.");
    this.rows.push([...values]);
    return { ok: true, data: undefined };
  }

  async updateWorksheetCells(name: string, rowNumber: number, updates: readonly GoogleWorksheetCellUpdate[]): Promise<GoogleSheetsResult<void>> {
    if (name !== patientsWorksheetName) throw new Error("Unexpected worksheet.");
    const row = this.rows[rowNumber - 1];
    if (!row) throw new Error("Unexpected row.");
    updates.forEach((update) => { row[update.columnIndex] = update.value; });
    return { ok: true, data: undefined };
  }

  rowCount(): number { return this.rows.length - 1; }
  value(header: string): string { return this.rows[1]?.[headers.indexOf(header)] ?? ""; }
}

const initial = {
  patientId: "patient-development-1",
  fullName: "Development Patient",
  phoneNumber: "+96170123456",
  currentStatus: "Booking in Progress",
  currentIntent: "Book Appointment",
  urgency: "None",
  interestedTreatment: "Cleaning",
  preferredBranch: "Hamra",
  preferredDoctor: "",
  preferredTime: "Tomorrow morning",
  nextAppointment: "",
  lastContact: "2026-07-22T10:00:00.000Z",
  lastUpdated: "2026-07-22T10:00:00.000Z",
};

async function run(): Promise<void> {
  const worksheet = new InMemoryPatientsWorksheet();
  const synchronizer = new PatientsDashboardSynchronizer(worksheet);
  const [created, unchanged] = await Promise.all([synchronizer.synchronize(initial), synchronizer.synchronize(initial)]);
  const updated = await synchronizer.synchronize({ ...initial, preferredTime: "Tomorrow afternoon", lastUpdated: "2026-07-22T11:00:00.000Z" });
  const summarySaved = await synchronizer.synchronize({ ...initial, summary: "Whitening request. Awaiting confirmation.", nextAction: "Confirm availability before offering an appointment." });
  const routineUpdate = await synchronizer.synchronize({ ...initial, preferredTime: "Tomorrow afternoon", lastUpdated: "2026-07-22T11:00:00.000Z" });
  if (!created.ok || created.data !== "created" || !unchanged.ok || unchanged.data !== "unchanged" || !updated.ok || updated.data !== "updated" || !summarySaved.ok || summarySaved.data !== "updated" || !routineUpdate.ok || routineUpdate.data !== "updated" || worksheet.rowCount() !== 1 || worksheet.value("Summary") !== "Whitening request. Awaiting confirmation." || worksheet.value("Next Action") !== "Confirm availability before offering an appointment.") {
    throw new Error("Patients dashboard synchronization validation failed.");
  }
  console.log("Development-only Patients dashboard test succeeded: one row, unchanged skip, and update verified.");
}

void run().catch(() => {
  console.error("Development-only Patients dashboard test failed.");
  process.exitCode = 1;
});
