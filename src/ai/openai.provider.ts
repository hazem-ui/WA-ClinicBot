/**
 * Implements the internal OpenAI-backed provider for the AI service boundary.
 * It alone owns SDK use, model configuration, prompt construction, request serialization, and response parsing.
 * Raw provider responses and exceptions are normalized before leaving this module.
 */
import OpenAI from "openai";
import { env } from "../config/env.js";
import { routingPrompt } from "../prompts/routing-prompt.js";
import { systemPrompt } from "../prompts/system-prompt.js";
import { patientSummaryPrompt } from "../prompts/patient-summary-prompt.js";
import { BookingStep, ConversationState, Intent, UrgencyLevel, escalationActions, quickReplyTypes, urgencyReasons, type AiInput, type AiKnowledgeReference, type AiOutput, type AiWorkflowContextPatch, type ConversationAssistance, type HumanHandoffReason, type QuickReply, type UrgencyDecision } from "../types/index.js";
import { logger } from "../utils/logger.js";
import { routingReasonCodes, routingSources, workflowTypes, type RouterDecision, type RouterInput } from "../router/router.types.js";
import type { AiGenerationError, AiGenerationErrorCode, AiGenerationResult, AiProvider, AiRoutingGenerationResult, PatientSummaryInput, PatientSummaryOutput, PatientSummaryResult } from "./types.js";

const patientSummarySchema = { type: "object", additionalProperties: false, required: ["summary", "nextAction", "shouldAppendConversationLog"], properties: { summary: { type: "string", maxLength: 320 }, nextAction: { type: "string", maxLength: 120 }, shouldAppendConversationLog: { type: "boolean" } } } as const;

const handoffReasons = [
  "diagnosis_request",
  "medical_question",
  "patient_requested_human",
  "complaint",
  "emergency",
  "pricing_exception",
  "technical_issue"
] as const satisfies readonly HumanHandoffReason[];

const knowledgeDomains = ["clinic", "branch", "doctor", "service", "pricing", "insurance", "policy", "faq", "safety"] as const;

const aiOutputSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "replyText", "intent", "language", "conversationState", "confidence", "requiresHumanHandoff", "handoffReason",
    "proposedBookingStep", "workflowContextPatch", "workflowContextFieldsToClear", "allowBookingPause", "completionReason", "urgency", "knowledgeUsed", "followUpQuestion", "shouldCreateLead", "shouldScheduleAppointment", "metadata", "conversationAssistance"
  ],
  properties: {
    replyText: { type: "string" },
    intent: { type: "string", enum: Object.values(Intent) },
    language: { type: "string" },
    conversationState: { type: "string", enum: Object.values(ConversationState) },
    proposedBookingStep: { anyOf: [{ type: "string", enum: Object.values(BookingStep) }, { type: "null" }] },
    workflowContextPatch: {
      type: "object",
      additionalProperties: false,
      required: ["serviceId", "branchId", "doctorId", "doctorPreferenceRequired", "preferredDate", "preferredTime", "patientName", "appointmentReason", "notes"],
      properties: {
        serviceId: { anyOf: [{ type: "string" }, { type: "null" }] },
        branchId: { anyOf: [{ type: "string" }, { type: "null" }] },
        doctorId: { anyOf: [{ type: "string" }, { type: "null" }] },
        doctorPreferenceRequired: { anyOf: [{ type: "boolean" }, { type: "null" }] },
        preferredDate: { anyOf: [{ type: "string" }, { type: "null" }] },
        preferredTime: { anyOf: [{ type: "string" }, { type: "null" }] },
        patientName: { anyOf: [{ type: "string" }, { type: "null" }] },
        appointmentReason: { anyOf: [{ type: "string" }, { type: "null" }] },
        notes: { anyOf: [{ type: "string" }, { type: "null" }] }
      }
    },
    workflowContextFieldsToClear: {
      type: "array",
      items: { type: "string", enum: ["serviceId", "branchId", "doctorId", "doctorPreferenceRequired", "preferredDate", "preferredTime", "patientName", "appointmentReason", "notes"] }
    },
    allowBookingPause: { type: "boolean" },
    completionReason: { anyOf: [{ type: "string", enum: ["request_resolved", "patient_declined", "booking_reviewed", "human_handoff_resolved"] }, { type: "null" }] },
    confidence: { type: "number", minimum: 0, maximum: 1 },
    requiresHumanHandoff: { type: "boolean" },
    handoffReason: { anyOf: [{ type: "string", enum: handoffReasons }, { type: "null" }] },
    urgency: {
      type: "object",
      additionalProperties: false,
      required: ["level", "reasons", "escalationAction", "confidence"],
      properties: {
        level: { type: "string", enum: Object.values(UrgencyLevel) },
        reasons: { type: "array", items: { type: "string", enum: urgencyReasons } },
        escalationAction: { type: "string", enum: escalationActions },
        confidence: { type: "number", minimum: 0, maximum: 1 }
      }
    },
    knowledgeUsed: { type: "array", items: { $ref: "#/$defs/knowledgeReference" } },
    followUpQuestion: { anyOf: [{ type: "string" }, { type: "null" }] },
    shouldCreateLead: { type: "boolean" },
    shouldScheduleAppointment: { type: "boolean" },
    metadata: {
      type: "object",
      additionalProperties: false,
      required: ["needsClarification", "missingKnowledge"],
      properties: {
        needsClarification: { type: "boolean" },
        missingKnowledge: { type: "array", items: { $ref: "#/$defs/knowledgeReference" } }
      }
    },
    conversationAssistance: {
      anyOf: [
        {
          type: "object",
          additionalProperties: false,
          required: ["quickReplies", "freeTextAvailable"],
          properties: {
            quickReplies: {
              type: "array",
              minItems: 1,
              maxItems: 3,
              items: {
                type: "object",
                additionalProperties: false,
                required: ["label", "value", "type"],
                properties: {
                  label: { type: "string" },
                  value: { type: "string" },
                  type: { anyOf: [{ type: "string", enum: quickReplyTypes }, { type: "null" }] }
                }
              }
            },
            freeTextAvailable: { type: "boolean", enum: [true] }
          }
        },
        { type: "null" }
      ]
    }
  },
  $defs: {
    knowledgeReference: {
      type: "object",
      additionalProperties: false,
      required: ["domain", "id"],
      properties: {
        domain: { type: "string", enum: knowledgeDomains },
        id: { anyOf: [{ type: "string" }, { type: "null" }] }
      }
    }
  }
} as const;

const routerDecisionSchema = {
  type: "object",
  additionalProperties: false,
  required: ["intent", "confidence", "source", "shouldCallAI", "shouldQueryKnowledge", "shouldContinueWorkflow", "shouldStartWorkflow", "workflowType", "routingReason"],
  properties: {
    intent: { type: "string", enum: Object.values(Intent) },
    confidence: { type: "number", minimum: 0, maximum: 1 },
    source: { type: "string", enum: routingSources },
    shouldCallAI: { type: "boolean" },
    shouldQueryKnowledge: { type: "boolean" },
    shouldContinueWorkflow: { type: "boolean" },
    shouldStartWorkflow: { type: "boolean" },
    workflowType: { type: "string", enum: workflowTypes },
    routingReason: {
      type: "object",
      additionalProperties: false,
      required: ["code", "detail"],
      properties: {
        code: { type: "string", enum: routingReasonCodes },
        detail: { anyOf: [{ type: "string" }, { type: "null" }] }
      }
    }
  }
} as const;

function failure(code: AiGenerationErrorCode, message: string, statusCode: number | null = null): { ok: false; error: AiGenerationError } {
  return { ok: false, error: { code, message, statusCode } };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isKnowledgeReference(value: unknown): value is AiKnowledgeReference {
  return isRecord(value)
    && typeof value.domain === "string"
    && knowledgeDomains.includes(value.domain as (typeof knowledgeDomains)[number])
    && isNullableString(value.id);
}

function isHandoffReason(value: unknown): value is HumanHandoffReason {
  return typeof value === "string" && handoffReasons.includes(value as HumanHandoffReason);
}

function isWorkflowContextPatch(value: unknown): value is AiWorkflowContextPatch {
  if (!isRecord(value)) return false;
  const supportedFields = ["serviceId", "branchId", "doctorId", "doctorPreferenceRequired", "preferredDate", "preferredTime", "patientName", "appointmentReason", "notes"];
  return Object.entries(value).every(([field, fieldValue]) => supportedFields.includes(field)
    && (field === "doctorPreferenceRequired"
      ? fieldValue === null || typeof fieldValue === "boolean"
      : isNullableString(fieldValue)));
}

const workflowContextFields = ["serviceId", "branchId", "doctorId", "doctorPreferenceRequired", "preferredDate", "preferredTime", "patientName", "appointmentReason", "notes"] as const;

function isWorkflowContextFieldsToClear(value: unknown): value is AiOutput["workflowContextFieldsToClear"] {
  return Array.isArray(value) && value.every((field) => typeof field === "string" && workflowContextFields.includes(field as (typeof workflowContextFields)[number]));
}

function isUrgencyDecision(value: unknown): value is UrgencyDecision {
  return isRecord(value)
    && typeof value.level === "string"
    && Object.values(UrgencyLevel).includes(value.level as UrgencyLevel)
    && Array.isArray(value.reasons)
    && value.reasons.every((reason) => typeof reason === "string" && urgencyReasons.includes(reason as UrgencyDecision["reasons"][number]))
    && typeof value.escalationAction === "string"
    && escalationActions.includes(value.escalationAction as UrgencyDecision["escalationAction"])
    && typeof value.confidence === "number"
    && Number.isFinite(value.confidence)
    && value.confidence >= 0
    && value.confidence <= 1;
}

function isQuickReply(value: unknown): value is QuickReply {
  return isRecord(value)
    && typeof value.label === "string"
    && typeof value.value === "string"
    && (value.type === null || (typeof value.type === "string" && quickReplyTypes.includes(value.type as QuickReply["type"] & string)));
}

function isConversationAssistance(value: unknown): value is ConversationAssistance {
  return isRecord(value)
    && Array.isArray(value.quickReplies)
    && value.quickReplies.length >= 1
    && value.quickReplies.length <= 3
    && value.quickReplies.every(isQuickReply)
    && value.freeTextAvailable === true;
}

function isAiOutput(value: unknown): value is AiOutput {
  if (!isRecord(value) || !isRecord(value.metadata)) return false;
  const validIntent = typeof value.intent === "string" && Object.values(Intent).includes(value.intent as Intent);
  const validState = typeof value.conversationState === "string" && Object.values(ConversationState).includes(value.conversationState as ConversationState);
  const validBookingStep = value.proposedBookingStep === null || (typeof value.proposedBookingStep === "string" && Object.values(BookingStep).includes(value.proposedBookingStep as BookingStep));
  const validConfidence = typeof value.confidence === "number" && Number.isFinite(value.confidence) && value.confidence >= 0 && value.confidence <= 1;
  const validReferences = Array.isArray(value.knowledgeUsed) && value.knowledgeUsed.every(isKnowledgeReference);
  const validMissingKnowledge = Array.isArray(value.metadata.missingKnowledge) && value.metadata.missingKnowledge.every(isKnowledgeReference);
  const validHandoff = typeof value.requiresHumanHandoff === "boolean"
    && (value.requiresHumanHandoff ? isHandoffReason(value.handoffReason) : value.handoffReason === null);

  return typeof value.replyText === "string"
    && validIntent
    && typeof value.language === "string"
    && validState
    && validBookingStep
    && isWorkflowContextPatch(value.workflowContextPatch)
    && isWorkflowContextFieldsToClear(value.workflowContextFieldsToClear)
    && typeof value.allowBookingPause === "boolean"
    && (value.completionReason === null || ["request_resolved", "patient_declined", "booking_reviewed", "human_handoff_resolved"].includes(value.completionReason as string))
    && validConfidence
    && validHandoff
    && isUrgencyDecision(value.urgency)
    && validReferences
    && isNullableString(value.followUpQuestion)
    && typeof value.shouldCreateLead === "boolean"
    && typeof value.shouldScheduleAppointment === "boolean"
    && typeof value.metadata.needsClarification === "boolean"
    && validMissingKnowledge
    && (value.conversationAssistance === null || isConversationAssistance(value.conversationAssistance));
}

function isPatientSummaryOutput(value: unknown): value is PatientSummaryOutput {
  return isRecord(value) && typeof value.summary === "string" && typeof value.nextAction === "string" && typeof value.shouldAppendConversationLog === "boolean";
}

function isRouterDecision(value: unknown): value is RouterDecision {
  if (!isRecord(value) || !isRecord(value.routingReason)) return false;
  return typeof value.intent === "string"
    && Object.values(Intent).includes(value.intent as Intent)
    && typeof value.confidence === "number"
    && Number.isFinite(value.confidence)
    && value.confidence >= 0
    && value.confidence <= 1
    && typeof value.source === "string"
    && routingSources.includes(value.source as RouterDecision["source"])
    && typeof value.shouldCallAI === "boolean"
    && typeof value.shouldQueryKnowledge === "boolean"
    && typeof value.shouldContinueWorkflow === "boolean"
    && typeof value.shouldStartWorkflow === "boolean"
    && typeof value.workflowType === "string"
    && workflowTypes.includes(value.workflowType as RouterDecision["workflowType"])
    && typeof value.routingReason.code === "string"
    && routingReasonCodes.includes(value.routingReason.code as RouterDecision["routingReason"]["code"])
    && isNullableString(value.routingReason.detail);
}

/** Strict schemas require every patch key; null is the provider representation for no proposed update. */
function normalizeWorkflowContextPatch(patch: AiWorkflowContextPatch, fieldsToClear: AiOutput["workflowContextFieldsToClear"]): AiWorkflowContextPatch {
  return {
    ...Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== null)),
    ...Object.fromEntries(fieldsToClear.map((field) => [field, null]))
  } as AiWorkflowContextPatch;
}

function errorStatus(error: unknown): number | null {
  return isRecord(error) && typeof error.status === "number" ? error.status : null;
}

function safeDiagnosticString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
  return normalized.length > 0 ? normalized.slice(0, 500) : null;
}

/** Provider messages can contain echoed invalid values, so quoted values are removed before development logging. */
function sanitizedProviderMessage(value: unknown): string | null {
  const message = safeDiagnosticString(value);
  return message?.replace(/"[^"\r\n]{0,500}"|'[^'\r\n]{0,500}'/g, "[redacted]") ?? null;
}

/** Logs only selected provider error metadata in development; request content and raw responses stay private. */
function logProviderDiagnostic(error: unknown, statusCode: number | null): void {
  if (env.nodeEnv === "production" || !isRecord(error)) return;
  const type = safeDiagnosticString(error.type) ?? "unavailable";
  const code = safeDiagnosticString(error.code) ?? "unavailable";
  const parameter = safeDiagnosticString(error.param) ?? "unavailable";
  const message = sanitizedProviderMessage(error.message) ?? "unavailable";
  const requestId = safeDiagnosticString(error.request_id ?? error.requestId) ?? "unavailable";
  logger.warn(
    `OpenAI provider diagnostic: status=${statusCode ?? "unavailable"}, type=${type}, code=${code}, parameter=${parameter}, message="${message}", requestId=${requestId}.`
  );
}

function normalizeProviderFailure(error: unknown): { ok: false; error: AiGenerationError } {
  const statusCode = errorStatus(error);
  logProviderDiagnostic(error, statusCode);
  if (statusCode === 401 || statusCode === 403) return failure("authentication_error", "AI provider authentication failed.", statusCode);
  if (statusCode === 400 || statusCode === 404 || statusCode === 422) return failure("validation_error", "AI provider rejected the configured request.", statusCode);
  if (statusCode !== null) return failure("provider_error", "AI provider request failed.", statusCode);
  if (error instanceof Error && /timeout/i.test(error.name)) return failure("network_error", "AI provider request timed out.");
  return failure("network_error", "AI provider request could not reach the network.");
}

/** Internal OpenAI provider selected by the public AI service. */
export class OpenAiProvider implements AiProvider {
  async generate(input: AiInput): Promise<AiGenerationResult> {
    if (!env.openAiApiKey) return failure("configuration_error", "OPENAI_API_KEY is required before AI generation can be enabled.");

    const client = new OpenAI({ apiKey: env.openAiApiKey, timeout: env.openAiTimeoutMs, maxRetries: 0 });
    try {
      const response = await client.responses.create({
        model: env.openAiModel,
        instructions: `${systemPrompt}\n\nReturn only the structured JSON object required by the response schema.`,
        input: JSON.stringify(input),
        text: {
          format: {
            type: "json_schema",
            name: "ai_output",
            strict: true,
            schema: aiOutputSchema
          }
        }
      });

      let parsed: unknown;
      try {
        parsed = JSON.parse(response.output_text);
      } catch {
        return failure("malformed_response", "AI provider returned an unreadable structured response.");
      }

      return isAiOutput(parsed)
        ? { ok: true, data: { ...parsed, workflowContextPatch: normalizeWorkflowContextPatch(parsed.workflowContextPatch, parsed.workflowContextFieldsToClear) } }
        : failure("malformed_response", "AI provider returned a response that does not match the AI output contract.");
    } catch (error) {
      return normalizeProviderFailure(error);
    }
  }

  /** Uses the same provider boundary for milestone-only CRM summaries, always on GPT-4o mini. */
  async summarize(input: PatientSummaryInput): Promise<PatientSummaryResult> {
    if (!env.openAiApiKey) return failure("configuration_error", "OPENAI_API_KEY is required before summary generation can be enabled.");
    const client = new OpenAI({ apiKey: env.openAiApiKey, timeout: env.openAiTimeoutMs, maxRetries: 0 });
    try {
      const response = await client.responses.create({ model: "gpt-4o-mini", instructions: patientSummaryPrompt, input: JSON.stringify(input), text: { format: { type: "json_schema", name: "patient_summary", strict: true, schema: patientSummarySchema } } });
      let parsed: unknown;
      try { parsed = JSON.parse(response.output_text); } catch { return failure("malformed_response", "AI provider returned an unreadable summary response."); }
      return isPatientSummaryOutput(parsed) ? { ok: true, data: parsed } : failure("malformed_response", "AI provider returned an invalid summary response.");
    } catch (error) { return normalizeProviderFailure(error); }
  }

  /** Uses the same configured provider for strict routing classification without reply generation. */
  async route(input: RouterInput): Promise<AiRoutingGenerationResult> {
    if (!env.openAiApiKey) return failure("configuration_error", "OPENAI_API_KEY is required before AI routing can be enabled.");

    const client = new OpenAI({ apiKey: env.openAiApiKey, timeout: env.openAiTimeoutMs, maxRetries: 0 });
    try {
      const response = await client.responses.create({
        model: env.openAiModel,
        instructions: `${routingPrompt}\n\nReturn only the structured JSON object required by the response schema.`,
        input: JSON.stringify(input),
        text: { format: { type: "json_schema", name: "router_decision", strict: true, schema: routerDecisionSchema } }
      });
      let parsed: unknown;
      try {
        parsed = JSON.parse(response.output_text);
      } catch {
        return failure("malformed_response", "AI provider returned an unreadable routing response.");
      }
      return isRouterDecision(parsed)
        ? { ok: true, data: { ...parsed, source: "ai" } }
        : failure("malformed_response", "AI provider returned a routing response that does not match the routing contract.");
    } catch (error) {
      return normalizeProviderFailure(error);
    }
  }
}
