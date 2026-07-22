/** Public entry point for provider-neutral Google Sheets infrastructure. */
export { googleSheetsService, GoogleSheetsService } from "./google-sheets.service.js";
export { PatientsDashboardSynchronizer, patientsWorksheetName } from "./patients-dashboard.sync.js";
export type { PatientDashboardInput, PatientDashboardSyncOutcome, PatientsWorksheetGateway } from "./patients-dashboard.sync.js";
export { AppointmentsDashboardSynchronizer, appointmentsWorksheetName } from "./appointments-dashboard.sync.js";
export type { AppointmentDashboardInput, AppointmentDashboardSyncOutcome, AppointmentsWorksheetGateway } from "./appointments-dashboard.sync.js";
export type { GoogleSheetsError, GoogleSheetsErrorCode, GoogleSheetsResult, GoogleSpreadsheet, GoogleWorksheet, GoogleWorksheetCellUpdate, GoogleWorksheetValues } from "./types.js";
