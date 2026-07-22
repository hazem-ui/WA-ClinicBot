/**
 * Validates the persisted JSON workflow snapshot before repositories write or return it.
 * It mirrors the runtime WorkflowContext contract without introducing a validation framework or transition behavior.
 * Unknown fields and invalid nullable values are rejected rather than being silently cast from jsonb.
 */
import { BookingStep, type WorkflowContext } from "../types/workflow.js";
import type { PersistenceResult } from "./database.types.js";
import { persistenceFailure } from "./database.types.js";

const workflowFields = [
  "bookingStep", "serviceId", "branchId", "doctorId", "doctorPreferenceRequired",
  "preferredDate", "preferredTime", "patientName", "appointmentReason", "notes"
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

/** Returns a full empty workflow snapshot suitable for a new conversation and the database JSON default. */
export function emptyWorkflowContext(): WorkflowContext {
  return {
    bookingStep: null,
    serviceId: null,
    branchId: null,
    doctorId: null,
    doctorPreferenceRequired: null,
    preferredDate: null,
    preferredTime: null,
    patientName: null,
    appointmentReason: null,
    notes: null
  };
}

/** Validates a JSON value as a complete WorkflowContext snapshot. */
export function validateWorkflowContext(value: unknown): PersistenceResult<WorkflowContext> {
  if (!isRecord(value)) return persistenceFailure("invalid_workflow_context", "Workflow context must be an object.");
  const keys = Object.keys(value);
  if (keys.length !== workflowFields.length || workflowFields.some((field) => !(field in value)) || keys.some((field) => !(workflowFields as readonly string[]).includes(field))) {
    return persistenceFailure("invalid_workflow_context", "Workflow context must contain exactly the supported fields.");
  }
  if (value.bookingStep !== null && (typeof value.bookingStep !== "string" || !Object.values(BookingStep).includes(value.bookingStep as BookingStep))) {
    return persistenceFailure("invalid_booking_step", "Workflow context contains an invalid booking step.");
  }
  if (value.doctorPreferenceRequired !== null && typeof value.doctorPreferenceRequired !== "boolean") {
    return persistenceFailure("invalid_workflow_context", "doctorPreferenceRequired must be a boolean or null.");
  }
  for (const field of ["serviceId", "branchId", "doctorId", "preferredDate", "preferredTime", "patientName", "appointmentReason", "notes"] as const) {
    if (!nullableString(value[field])) return persistenceFailure("invalid_workflow_context", `${field} must be a string or null.`);
  }
  return { ok: true, data: value as unknown as WorkflowContext };
}

/** Validates a standalone persisted booking step. */
export function validateBookingStep(value: unknown): PersistenceResult<BookingStep | null> {
  if (value === null) return { ok: true, data: null };
  if (typeof value === "string" && Object.values(BookingStep).includes(value as BookingStep)) return { ok: true, data: value as BookingStep };
  return persistenceFailure("invalid_booking_step", "Persisted booking step is invalid.");
}
