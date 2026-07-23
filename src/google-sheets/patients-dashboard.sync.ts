/**
 * Synchronizes the business-facing Patients dashboard without making Google Sheets part of runtime authority.
 * It writes only the dashboard fields owned by runtime or AI and never reads or overwrites Reception Notes.
 */
import { logger } from "../utils/logger.js";
import { googleSheetsFailure, type GoogleSheetsResult, type GoogleWorksheetCellUpdate, type GoogleWorksheetValues } from "./types.js";

export const patientsWorksheetName = "Patients";

const patientHeaders = [
  "Full Name",
  "Phone Number",
  "Current Status",
  "Current Intent",
  "Urgency",
  "Interested Treatment",
  "Preferred Branch",
  "Preferred Doctor",
  "Preferred Time",
  "Next Appointment",
  "Last Contact",
  "Last Updated",
  "Next Action",
  "Summary",
  "Reception Notes",
  "Hidden Patient ID"
] as const;

const synchronizedHeaders = patientHeaders.filter((header) => header !== "Reception Notes");

/** The selected, business-facing values that may be copied to the Patients dashboard. */
export interface PatientDashboardInput {
  patientId: string;
  fullName: string;
  phoneNumber: string;
  currentStatus: string;
  currentIntent: string;
  urgency: string;
  interestedTreatment: string;
  preferredBranch: string;
  preferredDoctor: string;
  preferredTime: string;
  nextAppointment: string;
  lastContact: string;
  lastUpdated: string;
  /** Omitted during ordinary runtime synchronization so the milestone summary service remains their writer. */
  nextAction?: string;
  summary?: string;
}

export type PatientDashboardSyncOutcome = "created" | "updated" | "unchanged";

/** Minimal Sheets operations required by this synchronizer; the Google SDK remains behind the Sheets service. */
export interface PatientsWorksheetGateway {
  getWorksheetValues(name: string): Promise<GoogleSheetsResult<GoogleWorksheetValues>>;
  appendWorksheetRow(name: string, values: readonly string[]): Promise<GoogleSheetsResult<void>>;
  updateWorksheetCells(name: string, rowNumber: number, updates: readonly GoogleWorksheetCellUpdate[]): Promise<GoogleSheetsResult<void>>;
}

function valuesFor(input: PatientDashboardInput): Readonly<Record<(typeof synchronizedHeaders)[number], string | undefined>> {
  return {
    "Full Name": input.fullName,
    "Phone Number": input.phoneNumber,
    "Current Status": input.currentStatus,
    "Current Intent": input.currentIntent,
    Urgency: input.urgency,
    "Interested Treatment": input.interestedTreatment,
    "Preferred Branch": input.preferredBranch,
    "Preferred Doctor": input.preferredDoctor,
    "Preferred Time": input.preferredTime,
    "Next Appointment": input.nextAppointment,
    "Last Contact": input.lastContact,
    "Last Updated": input.lastUpdated,
    "Next Action": input.nextAction,
    Summary: input.summary,
    "Hidden Patient ID": input.patientId
  };
}

function headerIndexes(headers: readonly string[]): Map<string, number> {
  return new Map(headers.map((header, index) => [header.trim(), index]));
}

function unavailable(): GoogleSheetsResult<never> {
  return googleSheetsFailure("worksheet_not_found", "The Patients worksheet is unavailable.");
}

/** Performs phone-keyed, change-detected synchronization while preserving human-owned Reception Notes. */
export class PatientsDashboardSynchronizer {
  private readonly pendingByPhone = new Map<string, Promise<GoogleSheetsResult<PatientDashboardSyncOutcome>>>();

  constructor(private readonly sheets: PatientsWorksheetGateway) {}

  async synchronize(input: PatientDashboardInput): Promise<GoogleSheetsResult<PatientDashboardSyncOutcome>> {
    const previous = this.pendingByPhone.get(input.phoneNumber) ?? Promise.resolve<GoogleSheetsResult<PatientDashboardSyncOutcome>>({ ok: true, data: "unchanged" });
    const task = previous.then(() => this.synchronizeOnce(input)).catch(() => {
      logger.warn("Patients sheet unavailable.");
      return unavailable();
    });
    this.pendingByPhone.set(input.phoneNumber, task);
    void task.finally(() => {
      if (this.pendingByPhone.get(input.phoneNumber) === task) this.pendingByPhone.delete(input.phoneNumber);
    });
    return task;
  }

  private async synchronizeOnce(input: PatientDashboardInput): Promise<GoogleSheetsResult<PatientDashboardSyncOutcome>> {
    const values = await this.sheets.getWorksheetValues(patientsWorksheetName);
    if (!values.ok) {
      logger.warn("Patients sheet unavailable.");
      return values;
    }
    const [headers = [], ...rows] = values.data.rows;
    const indexes = headerIndexes(headers);
    if (!patientHeaders.every((header) => indexes.has(header))) {
      logger.warn("Patients sheet unavailable.");
      return unavailable();
    }

    const phoneColumn = indexes.get("Phone Number")!;
    const patientIdColumn = indexes.get("Hidden Patient ID")!;
    const matchingRows = rows
      .map((row, index) => ({ row, rowNumber: index + 2 }))
      .filter(({ row }) => (row[patientIdColumn] ?? "") === input.patientId || (!(row[patientIdColumn] ?? "") && (row[phoneColumn] ?? "") === input.phoneNumber));
    if (matchingRows.length > 1) {
      logger.warn("Patients sheet unavailable.");
      return googleSheetsFailure("unexpected_error", "The Patients worksheet contains duplicate phone-number rows.");
    }

    const dashboardValues = valuesFor(input);
    if (matchingRows.length === 0) {
      const appendedRow = patientHeaders.map((header) => header === "Reception Notes" ? "" : dashboardValues[header as (typeof synchronizedHeaders)[number]] ?? "");
      const created = await this.sheets.appendWorksheetRow(patientsWorksheetName, appendedRow);
      if (!created.ok) {
        logger.warn("Patients sheet unavailable.");
        return created;
      }
      logger.info("Patients dashboard patient created.");
      return { ok: true, data: "created" };
    }

    const matching = matchingRows[0];
    const updates = synchronizedHeaders.flatMap((header) => {
      const columnIndex = indexes.get(header)!;
      const value = dashboardValues[header];
      return value === undefined || (matching.row[columnIndex] ?? "") === value ? [] : [{ columnIndex, value }];
    });
    if (updates.length === 0) {
      logger.info("Patients dashboard patient unchanged.");
      return { ok: true, data: "unchanged" };
    }

    const updated = await this.sheets.updateWorksheetCells(patientsWorksheetName, matching.rowNumber, updates);
    if (!updated.ok) {
      logger.warn("Patients sheet unavailable.");
      return updated;
    }
    logger.info("Patients dashboard patient updated.");
    return { ok: true, data: "updated" };
  }
}
