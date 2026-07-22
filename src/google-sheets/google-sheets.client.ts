/**
 * Encapsulates Google SDK authentication, spreadsheet metadata lookup, and worksheet value operations.
 * No raw SDK client or error leaves this internal module.
 */
import { google } from "googleapis";
import { env } from "../config/env.js";
import { googleSheetsFailure, type GoogleSheetsResult, type GoogleSpreadsheet, type GoogleWorksheetCellUpdate, type GoogleWorksheetValues } from "./types.js";

type GoogleErrorLike = { code?: unknown; response?: { status?: unknown } };

function isGoogleErrorLike(error: unknown): error is GoogleErrorLike {
  return typeof error === "object" && error !== null;
}

function errorStatus(error: unknown): number | null {
  if (!isGoogleErrorLike(error)) return null;
  if (typeof error.code === "number") return error.code;
  return typeof error.response?.status === "number" ? error.response.status : null;
}

function isNetworkError(error: unknown): boolean {
  if (!isGoogleErrorLike(error)) return false;
  return typeof error.code === "string" && ["ECONNRESET", "ENOTFOUND", "ETIMEDOUT", "EAI_AGAIN"].includes(error.code);
}

function providerFailure(error: unknown): GoogleSheetsResult<never> {
  const status = errorStatus(error);
  if (status === 401 || status === 403) return googleSheetsFailure("authentication_error", "Google Sheets authentication failed.");
  if (status === 404) return googleSheetsFailure("spreadsheet_not_found", "The configured spreadsheet was not found.");
  if (isNetworkError(error)) return googleSheetsFailure("network_error", "Google Sheets could not be reached.");
  return googleSheetsFailure("unexpected_error", "Google Sheets could not complete the requested operation.");
}

function quotedWorksheetName(name: string): string {
  return `'${name.replace(/'/g, "''")}'`;
}

function columnName(columnIndex: number): string {
  let index = columnIndex + 1;
  let name = "";
  while (index > 0) {
    const remainder = (index - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    index = Math.floor((index - 1) / 26);
  }
  return name;
}

/** Internal Google SDK adapter used only by the Google Sheets service. */
export class GoogleSheetsClient {
  private sheets: ReturnType<typeof google.sheets> | null = null;

  async authenticate(): Promise<GoogleSheetsResult<void>> {
    if (!env.googleClientEmail || !env.googlePrivateKey || !env.googleSheetId) {
      return googleSheetsFailure("configuration_error", "Google Sheets configuration is incomplete.");
    }
    if (this.sheets) return { ok: true, data: undefined };

    try {
      const auth = new google.auth.JWT({
        email: env.googleClientEmail,
        key: env.googlePrivateKey,
        scopes: ["https://www.googleapis.com/auth/spreadsheets"]
      });
      await auth.authorize();
      this.sheets = google.sheets({ version: "v4", auth });
      return { ok: true, data: undefined };
    } catch (error) {
      return providerFailure(error);
    }
  }

  async getSpreadsheet(): Promise<GoogleSheetsResult<GoogleSpreadsheet>> {
    const authenticated = await this.authenticate();
    if (!authenticated.ok) return authenticated;

    try {
      const response = await this.sheets!.spreadsheets.get({
        spreadsheetId: env.googleSheetId!,
        fields: "properties.title,sheets.properties.title"
      });
      return {
        ok: true,
        data: {
          title: response.data.properties?.title ?? "",
          worksheetNames: response.data.sheets?.flatMap((sheet) => sheet.properties?.title ? [sheet.properties.title] : []) ?? []
        }
      };
    } catch (error) {
      return providerFailure(error);
    }
  }

  async getWorksheetValues(worksheetName: string): Promise<GoogleSheetsResult<GoogleWorksheetValues>> {
    const authenticated = await this.authenticate();
    if (!authenticated.ok) return authenticated;

    try {
      const response = await this.sheets!.spreadsheets.values.get({
        spreadsheetId: env.googleSheetId!,
        range: quotedWorksheetName(worksheetName)
      });
      return { ok: true, data: { rows: response.data.values?.map((row) => row.map((value) => String(value))) ?? [] } };
    } catch (error) {
      return providerFailure(error);
    }
  }

  async appendWorksheetRow(worksheetName: string, values: readonly string[]): Promise<GoogleSheetsResult<void>> {
    const authenticated = await this.authenticate();
    if (!authenticated.ok) return authenticated;

    try {
      await this.sheets!.spreadsheets.values.append({
        spreadsheetId: env.googleSheetId!,
        range: quotedWorksheetName(worksheetName),
        valueInputOption: "RAW",
        insertDataOption: "INSERT_ROWS",
        requestBody: { values: [[...values]] }
      });
      return { ok: true, data: undefined };
    } catch (error) {
      return providerFailure(error);
    }
  }

  async updateWorksheetCells(worksheetName: string, rowNumber: number, updates: readonly GoogleWorksheetCellUpdate[]): Promise<GoogleSheetsResult<void>> {
    const authenticated = await this.authenticate();
    if (!authenticated.ok) return authenticated;

    try {
      await this.sheets!.spreadsheets.values.batchUpdate({
        spreadsheetId: env.googleSheetId!,
        requestBody: {
          valueInputOption: "RAW",
          data: updates.map((update) => ({
            range: `${quotedWorksheetName(worksheetName)}!${columnName(update.columnIndex)}${rowNumber}`,
            values: [[update.value]]
          }))
        }
      });
      return { ok: true, data: undefined };
    } catch (error) {
      return providerFailure(error);
    }
  }
}
