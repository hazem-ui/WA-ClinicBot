/** Milestone-only CRM summaries, isolated from the live receptionist and runtime success path. */
import { aiService } from "../ai/index.js";
import { googleSheetsService } from "../google-sheets/index.js";
import { logger } from "../utils/logger.js";

export type SummaryMilestone = "booking_requested" | "conversation_completed" | "human_handoff_created" | "appointment_confirmed" | "appointment_cancelled" | "appointment_completed" | "human_handoff_resolved";

export interface MilestoneSummaryContext {
  milestone: SummaryMilestone;
  patientId: string;
  conversationId: string;
  patient: string;
  started: string;
  ended: string;
  outcome: string;
  finalIntent: string;
  urgency: string;
  humanHandoff: string;
  facts: Readonly<Record<string, string | null>>;
}

const patientSheet = "Patients";
const conversationSheet = "Conversation Log";

async function findRow(sheet: string, header: string, value: string): Promise<{ headers: readonly string[]; row: readonly string[]; rowNumber: number } | null> {
  const values = await googleSheetsService.getWorksheetValues(sheet);
  if (!values.ok) return null;
  const [headers = [], ...rows] = values.data.rows;
  const column = headers.findIndex((item) => item.trim() === header);
  if (column < 0) return null;
  const index = rows.findIndex((row) => (row[column] ?? "") === value);
  return index < 0 ? null : { headers, row: rows[index], rowNumber: index + 2 };
}

function conversationLogValues(context: MilestoneSummaryContext, summary: string): Readonly<Record<string, string>> {
  return {
    Patient: context.patient,
    Started: context.started,
    Ended: context.ended,
    Outcome: context.outcome,
    "Final Intent": context.finalIntent,
    Urgency: context.urgency,
    "Human Handoff": context.humanHandoff,
    Summary: summary,
    "Hidden Conversation ID": context.conversationId
  };
}

/** Generates one GPT-4o-mini summary only for an approved milestone, then updates reporting sheets best-effort. */
export async function recordMilestoneSummary(context: MilestoneSummaryContext): Promise<void> {
  const summary = await aiService.summarize({ milestone: context.milestone, facts: context.facts });
  if (!summary.ok) return;
  try {
    const patient = await findRow(patientSheet, "Hidden Patient ID", context.patientId);
    if (patient) {
      const updates = ["Summary", "Next Action", "Last Updated"].flatMap((header) => {
        const columnIndex = patient.headers.findIndex((item) => item.trim() === header);
        const value = header === "Summary" ? summary.data.summary : header === "Next Action" ? summary.data.nextAction : context.ended;
        return columnIndex >= 0 && (patient.row[columnIndex] ?? "") !== value ? [{ columnIndex, value }] : [];
      });
      if (updates.length > 0) await googleSheetsService.updateWorksheetCells(patientSheet, patient.rowNumber, updates);
    }
    const logValues = conversationLogValues(context, summary.data.summary);
    const existing = await findRow(conversationSheet, "Hidden Conversation ID", context.conversationId);
    if (existing) {
      const updates = existing.headers.flatMap((header, columnIndex) => {
        const value = logValues[header.trim()];
        return value !== undefined && (existing.row[columnIndex] ?? "") !== value ? [{ columnIndex, value }] : [];
      });
      if (updates.length > 0) await googleSheetsService.updateWorksheetCells(conversationSheet, existing.rowNumber, updates);
      return;
    }
    const values = await googleSheetsService.getWorksheetValues(conversationSheet);
    if (!values.ok || values.data.rows.length === 0) return;
    const headers = values.data.rows[0];
    const row = headers.map((header) => logValues[header] ?? "");
    await googleSheetsService.appendWorksheetRow(conversationSheet, row);
  } catch {
    logger.warn("Milestone summary synchronization failed.");
  }
}
