/** Provider-neutral contracts for the Google Sheets infrastructure boundary. */

export type GoogleSheetsErrorCode =
  | "configuration_error"
  | "authentication_error"
  | "spreadsheet_not_found"
  | "worksheet_not_found"
  | "network_error"
  | "unexpected_error";

/** Safe failure returned by the Sheets service; it never contains SDK diagnostics or credentials. */
export interface GoogleSheetsError {
  code: GoogleSheetsErrorCode;
  message: string;
}

export type GoogleSheetsResult<T> = { ok: true; data: T } | { ok: false; error: GoogleSheetsError };

/** Spreadsheet metadata needed by infrastructure callers without exposing the Google SDK. */
export interface GoogleSpreadsheet {
  title: string;
  worksheetNames: readonly string[];
}

/** A worksheet located by its display name. */
export interface GoogleWorksheet {
  name: string;
}

/** Cell values read from one worksheet, with the first row available to callers as headers. */
export interface GoogleWorksheetValues {
  rows: readonly (readonly string[])[];
}

/** One zero-based column update within an existing worksheet row. */
export interface GoogleWorksheetCellUpdate {
  columnIndex: number;
  value: string;
}

export function googleSheetsFailure(code: GoogleSheetsErrorCode, message: string): GoogleSheetsResult<never> {
  return { ok: false, error: { code, message } };
}
