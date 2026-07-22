/** Development-only in-memory validation of Appointments dashboard upsert behavior. */
import { AppointmentsDashboardSynchronizer, appointmentsWorksheetName, type AppointmentsWorksheetGateway } from "../google-sheets/index.js";
import { googleSheetsFailure, type GoogleSheetsResult, type GoogleWorksheetCellUpdate, type GoogleWorksheetValues } from "../google-sheets/types.js";

const headers = ["Patient", "Date", "Time", "Branch", "Doctor", "Treatment", "Status", "Notes", "Appointment ID"];

class InMemoryAppointmentsWorksheet implements AppointmentsWorksheetGateway {
  private readonly rows: string[][] = [headers];
  async getWorksheetValues(name: string): Promise<GoogleSheetsResult<GoogleWorksheetValues>> { return name === appointmentsWorksheetName ? { ok: true, data: { rows: this.rows.map((row) => [...row]) } } : googleSheetsFailure("worksheet_not_found", "Missing."); }
  async appendWorksheetRow(_: string, values: readonly string[]): Promise<GoogleSheetsResult<void>> { this.rows.push([...values]); return { ok: true, data: undefined }; }
  async updateWorksheetCells(_: string, rowNumber: number, updates: readonly GoogleWorksheetCellUpdate[]): Promise<GoogleSheetsResult<void>> { updates.forEach((update) => { this.rows[rowNumber - 1][update.columnIndex] = update.value; }); return { ok: true, data: undefined }; }
  rowCount(): number { return this.rows.length - 1; }
  setNotes(value: string): void { this.rows[1][7] = value; }
  notes(): string { return this.rows[1][7]; }
}

const appointment = { appointmentId: "appointment-development-1", patient: "Development Patient", date: "2026-07-22", time: "10:00 AM", branch: "Hamra", doctor: "Dr. Example", treatment: "Cleaning", status: "Requested" };

async function run(): Promise<void> {
  const sheet = new InMemoryAppointmentsWorksheet();
  const synchronizer = new AppointmentsDashboardSynchronizer(sheet);
  const [created, repeated] = await Promise.all([synchronizer.synchronize(appointment), synchronizer.synchronize(appointment)]);
  sheet.setNotes("Reception note");
  const confirmed = await synchronizer.synchronize({ ...appointment, status: "Confirmed" });
  const rescheduled = await synchronizer.synchronize({ ...appointment, date: "2026-07-23", time: "2:30 PM", status: "Cancelled" });
  const completed = await synchronizer.synchronize({ ...appointment, status: "Completed" });
  const noShow = await synchronizer.synchronize({ ...appointment, status: "No Show" });
  const unknown = await synchronizer.synchronize({ ...appointment, appointmentId: "appointment-development-2", patient: "", branch: "", doctor: "", treatment: "", status: "Requested" });
  const failing = new AppointmentsDashboardSynchronizer({
    getWorksheetValues: async () => googleSheetsFailure("network_error", "Unavailable."),
    appendWorksheetRow: async () => ({ ok: true, data: undefined }),
    updateWorksheetCells: async () => ({ ok: true, data: undefined })
  });
  const failure = await failing.synchronize(appointment);
  if (!created.ok || created.data !== "created" || !repeated.ok || repeated.data !== "unchanged" || !confirmed.ok || confirmed.data !== "updated" || !rescheduled.ok || !completed.ok || !noShow.ok || !unknown.ok || sheet.rowCount() !== 2 || sheet.notes() !== "Reception note" || failure.ok) {
    throw new Error("Appointments dashboard synchronization validation failed.");
  }
  console.log("Development-only Appointments dashboard test succeeded: one-row upsert, status changes, rescheduling, unknown values, failure isolation, and Notes preservation verified.");
}

void run().catch(() => { console.error("Development-only Appointments dashboard test failed."); process.exitCode = 1; });
