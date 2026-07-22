/** Synchronizes persisted appointment records to the business-facing Appointments worksheet. */
import { logger } from "../utils/logger.js";
import { googleSheetsFailure, type GoogleSheetsResult, type GoogleWorksheetCellUpdate, type GoogleWorksheetValues } from "./types.js";

export const appointmentsWorksheetName = "Appointments";
const appointmentHeaders = ["Patient", "Date", "Time", "Branch", "Doctor", "Treatment", "Status", "Notes", "Appointment ID"] as const;
const synchronizedHeaders = appointmentHeaders.filter((header) => header !== "Notes");

export interface AppointmentDashboardInput {
  appointmentId: string;
  patient: string;
  date: string;
  time: string;
  branch: string;
  doctor: string;
  treatment: string;
  status: string;
}

export type AppointmentDashboardSyncOutcome = "created" | "updated" | "unchanged";

export interface AppointmentsWorksheetGateway {
  getWorksheetValues(name: string): Promise<GoogleSheetsResult<GoogleWorksheetValues>>;
  appendWorksheetRow(name: string, values: readonly string[]): Promise<GoogleSheetsResult<void>>;
  updateWorksheetCells(name: string, rowNumber: number, updates: readonly GoogleWorksheetCellUpdate[]): Promise<GoogleSheetsResult<void>>;
}

function unavailable(): GoogleSheetsResult<never> {
  return googleSheetsFailure("worksheet_not_found", "The Appointments worksheet is unavailable.");
}

function valuesFor(input: AppointmentDashboardInput): Readonly<Record<(typeof synchronizedHeaders)[number], string>> {
  return {
    Patient: input.patient,
    Date: input.date,
    Time: input.time,
    Branch: input.branch,
    Doctor: input.doctor,
    Treatment: input.treatment,
    Status: input.status,
    "Appointment ID": input.appointmentId
  };
}

/** Appointment-ID-keyed upsert that preserves the receptionist-owned Notes column. */
export class AppointmentsDashboardSynchronizer {
  private readonly pendingByAppointmentId = new Map<string, Promise<GoogleSheetsResult<AppointmentDashboardSyncOutcome>>>();

  constructor(private readonly sheets: AppointmentsWorksheetGateway) {}

  async synchronize(input: AppointmentDashboardInput): Promise<GoogleSheetsResult<AppointmentDashboardSyncOutcome>> {
    const previous = this.pendingByAppointmentId.get(input.appointmentId) ?? Promise.resolve<GoogleSheetsResult<AppointmentDashboardSyncOutcome>>({ ok: true, data: "unchanged" });
    const task = previous.then(() => this.synchronizeOnce(input)).catch(() => {
      logger.warn("Appointment synchronization failed.");
      return unavailable();
    });
    this.pendingByAppointmentId.set(input.appointmentId, task);
    void task.finally(() => {
      if (this.pendingByAppointmentId.get(input.appointmentId) === task) this.pendingByAppointmentId.delete(input.appointmentId);
    });
    return task;
  }

  private async synchronizeOnce(input: AppointmentDashboardInput): Promise<GoogleSheetsResult<AppointmentDashboardSyncOutcome>> {
    const values = await this.sheets.getWorksheetValues(appointmentsWorksheetName);
    if (!values.ok) { logger.warn("Appointment synchronization failed."); return values; }
    const [headers = [], ...rows] = values.data.rows;
    const indexes = new Map(headers.map((header, index) => [header.trim(), index]));
    if (!appointmentHeaders.every((header) => indexes.has(header))) { logger.warn("Appointment synchronization failed."); return unavailable(); }
    const idColumn = indexes.get("Appointment ID")!;
    const matchingRows = rows.map((row, index) => ({ row, rowNumber: index + 2 })).filter(({ row }) => (row[idColumn] ?? "") === input.appointmentId);
    if (matchingRows.length > 1) { logger.warn("Appointment synchronization failed."); return googleSheetsFailure("unexpected_error", "The Appointments worksheet contains duplicate appointment rows."); }

    const dashboardValues = valuesFor(input);
    if (matchingRows.length === 0) {
      const row = appointmentHeaders.map((header) => header === "Notes" ? "" : dashboardValues[header as (typeof synchronizedHeaders)[number]]);
      const created = await this.sheets.appendWorksheetRow(appointmentsWorksheetName, row);
      if (!created.ok) { logger.warn("Appointment synchronization failed."); return created; }
      logger.info("Appointments dashboard appointment row created.");
      return { ok: true, data: "created" };
    }
    const matching = matchingRows[0];
    const updates = synchronizedHeaders.flatMap((header) => {
      const columnIndex = indexes.get(header)!;
      const value = dashboardValues[header];
      return (matching.row[columnIndex] ?? "") === value ? [] : [{ columnIndex, value }];
    });
    if (updates.length === 0) { logger.info("Appointments dashboard appointment row unchanged."); return { ok: true, data: "unchanged" }; }
    const updated = await this.sheets.updateWorksheetCells(appointmentsWorksheetName, matching.rowNumber, updates);
    if (!updated.ok) { logger.warn("Appointment synchronization failed."); return updated; }
    logger.info("Appointments dashboard appointment row updated.");
    return { ok: true, data: "updated" };
  }
}
