/**
 * Exposes the provider-neutral AI service for future application workflows.
 * The OpenAI provider is intentionally internal and must not be imported by callers.
 * Input and output contracts are re-exported from the existing runtime type barrel.
 */
export { aiService } from "./ai.service.js";
export type { AiGenerationError, AiGenerationErrorCode, AiGenerationResult, AiRoutingGenerationResult, PatientSummaryInput, PatientSummaryOutput, PatientSummaryResult } from "./types.js";
