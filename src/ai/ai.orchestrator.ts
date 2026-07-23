/**
 * Coordinates one normalized inbound text message through persistence, AI generation, transition validation, and outbound delivery.
 * It owns application-level sequencing while repositories, the transition engine, and transport retain their own boundaries.
 * The dispatcher delegates here and never handles database, provider, knowledge, or outbound transport details directly.
 */
import { aiService } from "./index.js";
import { createPersistenceRepositories, type ConversationSnapshot } from "../database/index.js";
import { transitionConversation } from "../engine/state-machine.js";
import { env } from "../config/env.js";
import { knowledgeService } from "../knowledge/index.js";
import { googleSheetsService, PatientsDashboardSynchronizer, type PatientDashboardInput } from "../google-sheets/index.js";
import { outboundMessageService } from "../messaging/index.js";
import { routeDeterministically } from "../router/deterministic-router.js";
import { ConversationState, Intent, type AiInput, type AiKnowledgeContext, type AiOutput, type AiPatientContext, type Patient } from "../types/index.js";
import { logger } from "../utils/logger.js";
import { recordMilestoneSummary } from "../services/milestone-summary.service.js";
import type { NormalizedMessage } from "../whatsapp/whatsapp.types.js";
import type { AiGenerationErrorCode } from "./types.js";

const HOLDING_REPLY = "One moment please 😊 Let me confirm that for you.";
const ignoredSearchTerms = new Set([
  "a", "an", "and", "are", "at", "can", "do", "for", "how", "i", "in", "is", "me", "my", "of", "on", "please", "the", "to", "what", "where", "with", "you", "your"
]);
const patientsDashboardSynchronizer = new PatientsDashboardSynchronizer(googleSheetsService);

function searchTerms(text: string): string[] {
  return [...new Set(text.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])]
    .filter((term) => term.length > 2 && !ignoredSearchTerms.has(term));
}

function serializeKnowledge(value: unknown): string {
  return JSON.stringify(value);
}

/** Internal classification that future Human Mode can use without exposing provider behavior to patients. */
export type AiFailureClassification = "recoverable" | "unrecoverable";

/** Transient context for a future human handoff; it is returned only and is never persisted or notified here. */
export interface HumanAttentionContext {
  required: true;
  failureClassification: AiFailureClassification;
  failureCategory: AiGenerationErrorCode | "unexpected_error";
  failureReason: string;
  originalPatientMessage: Readonly<Pick<NormalizedMessage, "messageId" | "phoneNumber" | "contactName" | "timestamp" | "messageType" | "text">>;
}

/** The outcome of one AI orchestration attempt, including future-only human-attention context on failure. */
export type AiOrchestrationResult =
  | { replySource: "ai"; output: AiOutput; humanAttention: null; conversationId: string | null }
  | { replySource: "holding"; output: null; humanAttention: HumanAttentionContext; conversationId: string | null };

function classifyFailure(code: AiGenerationErrorCode | "unexpected_error"): AiFailureClassification {
  switch (code) {
    case "network_error":
    case "provider_error":
      return "recoverable";
    case "configuration_error":
    case "authentication_error":
    case "validation_error":
    case "malformed_response":
    case "unknown_error":
    case "unexpected_error":
      return "unrecoverable";
  }
}

function humanAttentionContext(
  message: NormalizedMessage,
  failureCategory: AiGenerationErrorCode | "unexpected_error",
  failureReason: string
): HumanAttentionContext {
  return {
    required: true,
    failureClassification: classifyFailure(failureCategory),
    failureCategory,
    failureReason,
    originalPatientMessage: {
      messageId: message.messageId,
      phoneNumber: message.phoneNumber,
      contactName: message.contactName,
      timestamp: message.timestamp,
      messageType: message.messageType,
      text: message.text
    }
  };
}

async function retrieveKnowledge(text: string | null): Promise<readonly AiKnowledgeContext[]> {
  const contexts = new Map<string, AiKnowledgeContext>();
  const safety = await knowledgeService.getSafety();
  for (const rule of safety.prohibitedCategories) {
    contexts.set(`safety:${rule.id}`, { reference: { domain: "safety", id: rule.id }, content: serializeKnowledge(rule) });
  }

  if (!text?.trim()) return [...contexts.values()];

  for (const term of searchTerms(text)) {
    const [faqEntries, services, doctors, policies] = await Promise.all([
      knowledgeService.searchFaq(term),
      knowledgeService.searchServices(term),
      knowledgeService.searchDoctors(term),
      knowledgeService.searchPolicies(term)
    ]);

    for (const entry of faqEntries) {
      contexts.set(`faq:${entry.id}`, { reference: { domain: "faq", id: entry.id }, content: serializeKnowledge(entry) });
    }
    for (const service of services) {
      contexts.set(`service:${service.id}`, { reference: { domain: "service", id: service.id }, content: serializeKnowledge(service) });
    }
    for (const doctor of doctors) {
      contexts.set(`doctor:${doctor.id}`, { reference: { domain: "doctor", id: doctor.id }, content: serializeKnowledge(doctor) });
    }
    for (const policy of policies) {
      contexts.set(`policy:${policy.id}`, { reference: { domain: "policy", id: policy.id }, content: serializeKnowledge(policy.policy) });
    }
  }

  return [...contexts.values()];
}

function toAiPatientContext(patient: Patient): AiPatientContext {
  return {
    id: patient.id,
    name: patient.name,
    preferredLanguage: patient.preferredLanguage,
    patientType: patient.patientType,
    preferredBranchId: patient.preferredBranchId,
    preferredDoctorId: patient.preferredDoctorId,
    primaryInterestServiceId: patient.primaryInterestServiceId,
    communicationMode: patient.communicationMode
  };
}

function businessStatus(state: ConversationState): string {
  switch (state) {
    case ConversationState.New:
    case ConversationState.AnsweringQuestions:
      return "New Lead";
    case ConversationState.CollectingInformation:
    case ConversationState.Booking:
      return "Booking in Progress";
    case ConversationState.AwaitingConfirmation:
      return "Awaiting Confirmation";
    case ConversationState.WaitingForHuman:
      return "Human Handling";
    case ConversationState.Completed:
    case ConversationState.Archived:
      return "Completed";
  }
}

/** Awaiting confirmation is reachable only from booking; preserve the engine's lifecycle rather than weakening it. */
function alignBookingProposal(output: AiOutput, snapshot: ConversationSnapshot): AiOutput {
  return output.conversationState === ConversationState.AwaitingConfirmation
    && snapshot.conversation.state !== ConversationState.Booking
    ? { ...output, conversationState: ConversationState.Booking }
    : output;
}

function displayIntent(intent: Intent): string {
  return intent.split("_").map((word) => word[0]?.toUpperCase() + word.slice(1)).join(" ");
}

function displayUrgency(level: AiOutput["urgency"]["level"]): string {
  return level[0]?.toUpperCase() + level.slice(1);
}

function formatPreferredTime(date: string | null, time: string | null): string {
  if (!date && !time) return "";
  const formattedTime = time?.match(/^(\d{1,2}):(\d{2})$/)
    ? (() => { const hour = Number(time.slice(0, time.indexOf(":"))); return `${((hour + 11) % 12) + 1}:${time.slice(time.indexOf(":") + 1)} ${hour >= 12 ? "PM" : "AM"}`; })()
    : time ?? "";
  return date && formattedTime ? `${date}, ${formattedTime}` : date ?? formattedTime;
}

/** Rejected proposals never become patient-facing state or confirmation claims. */
function rejectedTransitionOutput(output: AiOutput, snapshot: ConversationSnapshot): AiOutput {
  return {
    ...output,
    replyText: "Thanks, I’ve noted the details so far. We’ll continue with the remaining booking details.",
    conversationState: snapshot.conversation.state,
    proposedBookingStep: snapshot.bookingStep,
    workflowContextPatch: {},
    workflowContextFieldsToClear: [],
    completionReason: null,
    shouldScheduleAppointment: false,
    followUpQuestion: null
  };
}

async function buildPatientDashboardInput(patient: Patient, snapshot: ConversationSnapshot, output: AiOutput): Promise<PatientDashboardInput> {
  const workflow = snapshot.workflowContext;
  const serviceId = workflow.serviceId ?? patient.primaryInterestServiceId;
  const branchId = workflow.branchId ?? patient.preferredBranchId;
  const doctorId = workflow.doctorId ?? patient.preferredDoctorId;
  const [service, branch, doctor] = await Promise.all([
    serviceId ? knowledgeService.getServiceById(serviceId) : null,
    branchId ? knowledgeService.getBranchById(branchId) : null,
    doctorId ? knowledgeService.getDoctorById(doctorId) : null
  ]);
  const lastUpdated = snapshot.conversation.lastMessageAt ?? patient.updatedAt;
  return {
    patientId: patient.id,
    fullName: workflow.patientName ?? patient.name ?? "",
    phoneNumber: patient.phone,
    currentStatus: output.intent === Intent.BookAppointment && snapshot.conversation.state === ConversationState.Completed
      ? "Booking Requested"
      : businessStatus(snapshot.conversation.state),
    currentIntent: displayIntent(output.intent),
    urgency: displayUrgency(output.urgency.level),
    interestedTreatment: service?.displayName ?? "",
    preferredBranch: branch?.displayName ?? "",
    preferredDoctor: doctor?.fullName ?? "",
    preferredTime: formatPreferredTime(workflow.preferredDate, workflow.preferredTime ?? patient.preferredAppointmentTime),
    nextAppointment: "",
    lastContact: lastUpdated,
    lastUpdated
  };
}

/** Converts internal workflow identifiers into the factual receptionist language needed by the milestone summarizer. */
async function buildMilestoneFacts(snapshot: ConversationSnapshot, output: AiOutput): Promise<Readonly<Record<string, string | null>>> {
  const workflow = snapshot.workflowContext;
  const [service, branch, doctor] = await Promise.all([
    workflow.serviceId ? knowledgeService.getServiceById(workflow.serviceId) : null,
    workflow.branchId ? knowledgeService.getBranchById(workflow.branchId) : null,
    workflow.doctorId ? knowledgeService.getDoctorById(workflow.doctorId) : null
  ]);
  return {
    patientName: workflow.patientName,
    service: service?.displayName ?? null,
    branch: branch?.displayName ?? null,
    doctor: doctor?.fullName ?? null,
    preferredDate: workflow.preferredDate,
    preferredTime: workflow.preferredTime,
    appointmentReason: workflow.appointmentReason,
    notes: workflow.notes,
    intent: output.intent
  };
}

/** Dashboard failure is deliberately isolated from the persisted conversation and outbound patient flow. */
async function synchronizePatientDashboard(patient: Patient, snapshot: ConversationSnapshot, output: AiOutput): Promise<void> {
  try {
    await patientsDashboardSynchronizer.synchronize(await buildPatientDashboardInput(patient, snapshot, output));
  } catch {
    logger.warn("Patients sheet unavailable.");
  }
}

function milestoneFor(previous: ConversationState, next: ConversationState): "booking_requested" | "conversation_completed" | "human_handoff_created" | null {
  if (previous !== ConversationState.AwaitingConfirmation && next === ConversationState.AwaitingConfirmation) return "booking_requested";
  if (previous !== ConversationState.Completed && next === ConversationState.Completed) return "conversation_completed";
  if (previous !== ConversationState.WaitingForHuman && next === ConversationState.WaitingForHuman) return "human_handoff_created";
  return null;
}

/** Keeps the patient projection available before its milestone summary updates the same reporting surface. */
async function synchronizeMilestoneReporting(
  patient: Patient,
  snapshot: ConversationSnapshot,
  output: AiOutput,
  milestone: "booking_requested" | "conversation_completed" | "human_handoff_created",
  messageTimestamp: string
): Promise<void> {
  await synchronizePatientDashboard(patient, snapshot, output);
  const facts = await buildMilestoneFacts(snapshot, output);
  await recordMilestoneSummary({
    milestone,
    patientId: patient.id,
    conversationId: snapshot.conversation.id,
    patient: snapshot.workflowContext.patientName ?? patient.name ?? "",
    started: snapshot.conversation.startedAt,
    ended: snapshot.conversation.lastMessageAt ?? messageTimestamp,
    outcome: milestone,
    finalIntent: output.intent,
    urgency: output.urgency.level,
    humanHandoff: output.requiresHumanHandoff ? "Yes" : "No",
    facts
  });
}

/** Adjusts only the proposed conversation objective; the transition engine remains the authority that accepts it. */
function applyUrgencyObjective(output: AiOutput): AiOutput {
  switch (output.urgency.escalationAction) {
    case "continue_normal_conversation":
      return output;
    case "prioritize_same_day_attention":
      return {
        ...output,
        intent: Intent.BookAppointment,
        conversationState: ConversationState.Booking,
        shouldScheduleAppointment: true
      };
    case "immediate_human_attention":
      return {
        ...output,
        intent: Intent.Human,
        conversationState: ConversationState.WaitingForHuman,
        requiresHumanHandoff: true,
        handoffReason: "emergency",
        shouldScheduleAppointment: false
      };
  }
}

async function buildAiInput(
  message: NormalizedMessage,
  patient: Patient,
  snapshot: ConversationSnapshot,
  recentMessages: AiInput["recentMessages"]
): Promise<AiInput> {
  return {
    patient: toAiPatientContext(patient),
    conversation: {
      id: snapshot.conversation.id,
      state: snapshot.conversation.state,
      activeIntent: snapshot.conversation.activeIntent,
      startedAt: snapshot.conversation.startedAt,
      lastMessageAt: snapshot.conversation.lastMessageAt
    },
    recentMessages,
    detectedLanguage: snapshot.conversation.detectedLanguage,
    currentConversationState: snapshot.conversation.state,
    currentIntent: snapshot.conversation.activeIntent,
    retrievedKnowledge: await retrieveKnowledge(message.text),
    currentDateTime: new Date().toISOString(),
    workflowContext: { values: { ...snapshot.workflowContext } }
  };
}

class AiOrchestrator {
  /** Loads one active conversation, generates an AI proposal, and persists only an accepted transition. */
  async generateReply(message: NormalizedMessage): Promise<AiOrchestrationResult> {
    try {
      const repositories = createPersistenceRepositories();
      const patientResult = await repositories.patients.findOrCreatePatientByPhone(message.phoneNumber);
      if (!patientResult.ok) return this.persistenceFailure(message, patientResult.error.code);
      logger.info(`Patient loaded: created=${patientResult.data.created}.`);

      const conversationResult = await repositories.conversations.findOrCreateActiveConversation(patientResult.data.patient.id);
      if (!conversationResult.ok) return this.persistenceFailure(message, conversationResult.error.code);
      const snapshot = conversationResult.data.snapshot;
      logger.info(`Conversation loaded: created=${conversationResult.data.created}.`);

      const incomingResult = await repositories.messages.createIncomingMessage({
        conversationId: snapshot.conversation.id,
        providerMessageId: message.messageId,
        messageType: message.messageType,
        content: message.text,
        mediaUrl: message.media?.id ?? null,
        timestamp: message.timestamp
      });
      if (!incomingResult.ok) return this.persistenceFailure(message, incomingResult.error.code);

      const historyResult = await repositories.messages.getRecentMessages(snapshot.conversation.id, env.recentMessageLimit);
      if (!historyResult.ok) return this.persistenceFailure(message, historyResult.error.code);
      logger.info(`Recent message history loaded: count=${historyResult.data.length}.`);

      const recentMessages = historyResult.data.map((historyMessage) => ({
        sender: historyMessage.sender,
        messageType: historyMessage.messageType,
        content: historyMessage.content,
        timestamp: historyMessage.timestamp
      }));
      const operationalRoute = routeDeterministically({
        message,
        currentConversationState: snapshot.conversation.state,
        currentIntent: snapshot.conversation.activeIntent,
        currentBookingStep: snapshot.bookingStep,
        workflowContext: snapshot.workflowContext,
        recentMessages
      });
      logger.info(`Operational route checked: intercepted=${operationalRoute.shouldStartWorkflow}, intent=${operationalRoute.intent}.`);

      const result = await aiService.generate(await buildAiInput(
        message,
        patientResult.data.patient,
        snapshot,
        recentMessages
      ));
      if (!result.ok) {
        const humanAttention = humanAttentionContext(message, result.error.code, result.error.message);
        logger.warn(`AI orchestration could not generate a reply: category=${humanAttention.failureCategory}, classification=${humanAttention.failureClassification}.`);
        return { replySource: "holding", output: null, humanAttention, conversationId: snapshot.conversation.id };
      }

      const urgencyAdjustedOutput = alignBookingProposal(applyUrgencyObjective(result.data), snapshot);
      logger.info(`Urgency objective adjusted: action=${result.data.urgency.escalationAction}.`);
      const transition = transitionConversation({
        currentState: snapshot.conversation.state,
        currentBookingStep: snapshot.bookingStep,
        currentContext: snapshot.workflowContext,
        proposedState: urgencyAdjustedOutput.conversationState,
        proposedBookingStep: urgencyAdjustedOutput.proposedBookingStep,
        contextPatch: urgencyAdjustedOutput.workflowContextPatch,
        allowBookingPause: urgencyAdjustedOutput.allowBookingPause,
        allowHumanResume: false,
        completionReason: urgencyAdjustedOutput.completionReason
      });
      if (!transition.accepted) {
        logger.warn(`Conversation transition rejected: reason=${transition.rejectionReason ?? "unspecified"}.`);
        return { replySource: "ai", output: rejectedTransitionOutput(urgencyAdjustedOutput, snapshot), humanAttention: null, conversationId: snapshot.conversation.id };
      }

      const saved = await repositories.conversations.updateConversationWorkflow({
        conversationId: snapshot.conversation.id,
        transition,
        activeIntent: urgencyAdjustedOutput.intent,
        lastMessageAt: message.timestamp
      });
      if (!saved.ok) return this.persistenceFailure(message, saved.error.code);
      logger.info("Conversation transition accepted and saved.");
      const milestone = milestoneFor(snapshot.conversation.state, saved.data.conversation.state);
      if (milestone) void synchronizeMilestoneReporting(patientResult.data.patient, saved.data, urgencyAdjustedOutput, milestone, message.timestamp).catch(() => logger.warn("Milestone reporting unavailable."));
      else void synchronizePatientDashboard(patientResult.data.patient, saved.data, urgencyAdjustedOutput);
      return { replySource: "ai", output: urgencyAdjustedOutput, humanAttention: null, conversationId: snapshot.conversation.id };
    } catch (error) {
      return this.persistenceFailure(message, error instanceof Error ? error.name : "unexpected_error");
    }
  }

  private persistenceFailure(message: NormalizedMessage, category = "unexpected_error"): AiOrchestrationResult {
    const humanAttention = humanAttentionContext(message, "unexpected_error", "The conversation could not be safely updated.");
    logger.error(`Conversation persistence could not complete: category=${category}; sending the safe holding reply.`);
    return { replySource: "holding", output: null, humanAttention, conversationId: null };
  }

  /** Generates and persists a reply, optionally delivering it through the outbound messaging boundary. */
  async handleIncomingMessage(message: NormalizedMessage, options: { sendOutbound?: boolean } = {}): Promise<AiOrchestrationResult> {
    const result = await this.generateReply(message);
    const replyText = result.output?.replyText ?? HOLDING_REPLY;
    const outboundResult = options.sendOutbound === false ? null : await outboundMessageService.sendText(message.phoneNumber, replyText);
    if (result.conversationId) {
      const repositories = createPersistenceRepositories();
      const stored = await repositories.messages.createOutgoingMessage({
        conversationId: result.conversationId,
        providerMessageId: outboundResult?.ok ? outboundResult.data.messageId : null,
        sender: "bot",
        messageType: "text",
        content: replyText,
        mediaUrl: null,
        timestamp: new Date().toISOString(),
        deliveryStatus: outboundResult === null ? "pending" : outboundResult.ok ? "sent" : "failed"
      });
      if (stored.ok) logger.info("Outgoing message stored.");
      else logger.error("Outgoing message could not be stored.");
    }
    return result;
  }
}

/** The dispatcher-facing orchestrator for the stateful patient conversation workflow. */
export const aiOrchestrator = new AiOrchestrator();
