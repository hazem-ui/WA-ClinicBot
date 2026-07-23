/**
 * Provides the sole public Google Sheets infrastructure boundary.
 * It authenticates, connects to the configured spreadsheet, and performs typed worksheet operations without exposing the Google SDK.
 */
import { logger } from "../utils/logger.js";
import { GoogleSheetsClient } from "./google-sheets.client.js";
import { googleSheetsFailure, type GoogleSheetsResult, type GoogleSpreadsheet, type GoogleWorksheet, type GoogleWorksheetCellUpdate, type GoogleWorksheetValues } from "./types.js";

export class GoogleSheetsService {
  constructor(private readonly client: GoogleSheetsClient = new GoogleSheetsClient()) {}

  async getSpreadsheet(): Promise<GoogleSheetsResult<GoogleSpreadsheet>> {
    const authenticated = await this.client.authenticate();
    if (!authenticated.ok) {
      logger.error(`Google Sheets authentication failed: category=${authenticated.error.code}.`);
      return authenticated;
    }
    logger.info("Google Sheets authentication succeeded.");

    const spreadsheet = await this.client.getSpreadsheet();
    if (!spreadsheet.ok) {
      logger.error(`Google Sheets spreadsheet connection failed: category=${spreadsheet.error.code}.`);
      return spreadsheet;
    }
    logger.info("Google Sheets spreadsheet connected.");
    return spreadsheet;
  }

  async listWorksheetNames(): Promise<GoogleSheetsResult<readonly string[]>> {
    const spreadsheet = await this.getSpreadsheet();
    return spreadsheet.ok ? { ok: true, data: spreadsheet.data.worksheetNames } : spreadsheet;
  }

  async getWorksheet(name: string): Promise<GoogleSheetsResult<GoogleWorksheet>> {
    const worksheetName = name.trim();
    if (!worksheetName) return googleSheetsFailure("worksheet_not_found", "The requested worksheet was not found.");

    const spreadsheet = await this.getSpreadsheet();
    if (!spreadsheet.ok) return spreadsheet;
    const found = spreadsheet.data.worksheetNames.includes(worksheetName);
    logger.info(`Google Sheets worksheet lookup completed: found=${found}.`);
    return found
      ? { ok: true, data: { name: worksheetName } }
      : googleSheetsFailure("worksheet_not_found", "The requested worksheet was not found.");
  }

  async getWorksheetValues(name: string): Promise<GoogleSheetsResult<GoogleWorksheetValues>> {
    const worksheet = await this.getWorksheet(name);
    if (!worksheet.ok) return worksheet;
    return this.client.getWorksheetValues(worksheet.data.name);
  }

  async appendWorksheetRow(name: string, values: readonly string[]): Promise<GoogleSheetsResult<void>> {
    const worksheet = await this.getWorksheet(name);
    if (!worksheet.ok) return worksheet;
    return this.client.appendWorksheetRow(worksheet.data.name, values);
  }

  async updateWorksheetCells(name: string, rowNumber: number, updates: readonly GoogleWorksheetCellUpdate[]): Promise<GoogleSheetsResult<void>> {
    const worksheet = await this.getWorksheet(name);
    if (!worksheet.ok) return worksheet;
    return this.client.updateWorksheetCells(worksheet.data.name, rowNumber, updates);
  }

  async setupWorksheet(name: string, headers: readonly string[], hiddenColumnIndex: number): Promise<GoogleSheetsResult<"created" | "renamed" | "configured">> {
    const spreadsheet = await this.getSpreadsheet();
    if (!spreadsheet.ok) return spreadsheet;
    const defaultSheet = spreadsheet.data.worksheetNames.includes("Sheet1") ? await this.getWorksheetValues("Sheet1") : null;
    const renameSheetId = !spreadsheet.data.worksheetNames.includes(name) && defaultSheet?.ok && defaultSheet.data.rows.length === 0 ? 0 : null;
    return this.client.setupWorksheet(name, headers, hiddenColumnIndex, renameSheetId);
  }
}

/** Public singleton for future synchronization services. */
export const googleSheetsService = new GoogleSheetsService();
