/**
 * Defines provider-neutral result contracts for the AI service boundary.
 * AI input and output domain contracts remain in src/types/ai.ts and are reused here.
 * Callers receive categorized failures instead of provider exceptions or raw response data.
 */
import type { AiInput, AiOutput } from "../types/index.js";
import type { RouterDecision, RouterInput } from "../router/router.types.js";

export interface PatientSummaryInput { milestone: string; facts: Readonly<Record<string, string | null>>; }
export interface PatientSummaryOutput { summary: string; nextAction: string; shouldAppendConversationLog: boolean; }

/** Stable categories for AI-service failures, independent of the selected provider. */
export type AiGenerationErrorCode =
  | "configuration_error"
  | "authentication_error"
  | "validation_error"
  | "network_error"
  | "provider_error"
  | "malformed_response"
  | "unknown_error";

/** A safe, provider-neutral failure that contains no prompt, patient data, or raw provider response. */
export interface AiGenerationError {
  code: AiGenerationErrorCode;
  message: string;
  statusCode: number | null;
}

/** Explicit success or failure result returned by every AI generation request. */
export type AiGenerationResult = { ok: true; data: AiOutput } | { ok: false; error: AiGenerationError };
export type AiRoutingGenerationResult = { ok: true; data: RouterDecision } | { ok: false; error: AiGenerationError };
export type PatientSummaryResult = { ok: true; data: PatientSummaryOutput } | { ok: false; error: AiGenerationError };

/** Internal provider contract used by the AI service to remain provider-independent. */
export interface AiProvider {
  generate(input: AiInput): Promise<AiGenerationResult>;
  route(input: RouterInput): Promise<AiRoutingGenerationResult>;
  summarize(input: PatientSummaryInput): Promise<PatientSummaryResult>;
}
