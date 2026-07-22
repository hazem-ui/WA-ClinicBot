/**
 * Validates pure lifecycle and booking-context transitions for a single conversation.
 * It owns deterministic acceptance, rejection, and next-field calculation without persistence or integrations.
 * AI and future callers may propose changes, but this module remains the authority that decides the result.
 */
import { ConversationState } from "../types/conversation-state.js";
import { BookingStep, type WorkflowContext } from "../types/workflow.js";

/** A supported field that the booking workflow may collect next. */
export type BookingRequiredField = "serviceId" | "branchId" | "preferredDate" | "preferredTime" | "doctorId" | "patientName";

/** A declared reason required before an otherwise eligible conversation may complete. */
export type CompletionReason = "request_resolved" | "patient_declined" | "booking_reviewed" | "human_handoff_resolved";

/** Allowed partial updates to collected values; booking-step ownership remains with the transition engine. */
export type WorkflowContextPatch = Partial<Omit<WorkflowContext, "bookingStep">>;

/** A deterministic proposal supplied by a future AI, receptionist, or workflow coordinator. */
export interface ConversationTransitionInput {
  currentState: ConversationState;
  currentBookingStep: BookingStep | null;
  currentContext: WorkflowContext;
  proposedState: ConversationState;
  proposedBookingStep: BookingStep | null;
  contextPatch: WorkflowContextPatch;
  /** Required to pause a booking for an unrelated informational question. */
  allowBookingPause: boolean;
  /** Required after staff resolve a human handoff before normal progression resumes. */
  allowHumanResume: boolean;
  completionReason: CompletionReason | null;
}

/** The pure result of accepting, adjusting, or rejecting one transition proposal. */
export interface ConversationTransitionResult {
  accepted: boolean;
  previousState: ConversationState;
  nextState: ConversationState;
  previousBookingStep: BookingStep | null;
  nextBookingStep: BookingStep | null;
  updatedContext: WorkflowContext;
  nextRequiredField: BookingRequiredField | null;
  rejectionReason: string | null;
  completedBookingInformation: boolean;
}

const contextFields = [
  "serviceId",
  "branchId",
  "doctorId",
  "doctorPreferenceRequired",
  "preferredDate",
  "preferredTime",
  "patientName",
  "appointmentReason",
  "notes"
] as const;

const completionReasons = new Set<CompletionReason>([
  "request_resolved",
  "patient_declined",
  "booking_reviewed",
  "human_handoff_resolved"
]);

function isPresent(value: string | null): boolean {
  return value !== null && value.trim().length > 0;
}

function isBookingStep(value: unknown): value is BookingStep {
  return typeof value === "string" && Object.values(BookingStep).includes(value as BookingStep);
}

function isConversationState(value: unknown): value is ConversationState {
  return typeof value === "string" && Object.values(ConversationState).includes(value as ConversationState);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function patchRejectionReason(patch: WorkflowContextPatch): string | null {
  if (!isRecord(patch)) return "Workflow context patch must be an object.";

  for (const [field, value] of Object.entries(patch)) {
    if (!(contextFields as readonly string[]).includes(field)) return `Workflow context patch does not support "${field}".`;
    if (field === "doctorPreferenceRequired") {
      if (value !== null && typeof value !== "boolean") return "doctorPreferenceRequired must be a boolean or null.";
      continue;
    }
    if (value !== null && typeof value !== "string") return `${field} must be a string or null.`;
  }

  return null;
}

function bookingProgress(context: WorkflowContext): Pick<ConversationTransitionResult, "nextBookingStep" | "nextRequiredField" | "completedBookingInformation"> {
  if (!isPresent(context.serviceId)) return { nextBookingStep: BookingStep.Service, nextRequiredField: "serviceId", completedBookingInformation: false };
  if (!isPresent(context.branchId)) return { nextBookingStep: BookingStep.Branch, nextRequiredField: "branchId", completedBookingInformation: false };
  if (!isPresent(context.preferredDate)) return { nextBookingStep: BookingStep.PreferredDate, nextRequiredField: "preferredDate", completedBookingInformation: false };
  if (!isPresent(context.preferredTime)) return { nextBookingStep: BookingStep.PreferredTime, nextRequiredField: "preferredTime", completedBookingInformation: false };
  if (context.doctorPreferenceRequired === true && !isPresent(context.doctorId)) {
    return { nextBookingStep: BookingStep.DoctorPreference, nextRequiredField: "doctorId", completedBookingInformation: false };
  }
  if (!isPresent(context.patientName)) return { nextBookingStep: BookingStep.PatientName, nextRequiredField: "patientName", completedBookingInformation: false };
  return { nextBookingStep: BookingStep.Review, nextRequiredField: null, completedBookingInformation: true };
}

function baseResult(input: ConversationTransitionInput): ConversationTransitionResult {
  return {
    accepted: false,
    previousState: input.currentState,
    nextState: input.currentState,
    previousBookingStep: input.currentBookingStep,
    nextBookingStep: input.currentBookingStep,
    updatedContext: input.currentContext,
    nextRequiredField: null,
    rejectionReason: null,
    completedBookingInformation: bookingProgress(input.currentContext).completedBookingInformation
  };
}

function reject(input: ConversationTransitionInput, reason: string): ConversationTransitionResult {
  return { ...baseResult(input), rejectionReason: reason };
}

function stateChangeAllowed(input: ConversationTransitionInput): string | null {
  const { currentState, proposedState } = input;
  if (currentState === ConversationState.Archived) return "Archived conversations cannot transition.";
  if (currentState === proposedState) return null;

  if (currentState === ConversationState.WaitingForHuman) {
    if (!input.allowHumanResume) return "Waiting-for-human conversations require an explicit human-resume action.";
    if ([ConversationState.CollectingInformation, ConversationState.AnsweringQuestions, ConversationState.Booking, ConversationState.Completed].includes(proposedState)) {
      return null;
    }
    return "Waiting-for-human conversations may resume only to an active workflow or completion.";
  }

  if (proposedState === ConversationState.WaitingForHuman) {
    if ([ConversationState.New, ConversationState.CollectingInformation, ConversationState.AnsweringQuestions, ConversationState.Booking, ConversationState.AwaitingConfirmation].includes(currentState)) {
      return null;
    }
    return "Only active conversations may enter waiting_for_human.";
  }

  if (proposedState === ConversationState.Completed && input.completionReason === null) {
    return "Completion requires a declared completion reason.";
  }

  const standardTransitions: Readonly<Record<ConversationState, readonly ConversationState[]>> = {
    [ConversationState.New]: [ConversationState.CollectingInformation, ConversationState.AnsweringQuestions, ConversationState.Booking],
    [ConversationState.CollectingInformation]: [ConversationState.AnsweringQuestions, ConversationState.Booking, ConversationState.Completed],
    [ConversationState.AnsweringQuestions]: [ConversationState.CollectingInformation, ConversationState.Booking, ConversationState.Completed],
    [ConversationState.Booking]: [ConversationState.CollectingInformation, ConversationState.AwaitingConfirmation, ConversationState.Completed],
    [ConversationState.AwaitingConfirmation]: [ConversationState.Booking, ConversationState.Completed],
    [ConversationState.WaitingForHuman]: [],
    [ConversationState.Completed]: [ConversationState.AnsweringQuestions, ConversationState.CollectingInformation, ConversationState.Booking, ConversationState.Archived],
    [ConversationState.Archived]: []
  };

  if (currentState === ConversationState.Booking && proposedState === ConversationState.AnsweringQuestions) {
    return input.allowBookingPause ? null : "Booking may enter answering_questions only through an explicit booking pause.";
  }

  return standardTransitions[currentState].includes(proposedState)
    ? null
    : `Transition from ${currentState} to ${proposedState} is not allowed.`;
}

/**
 * Purely validates one proposed lifecycle and workflow-context update.
 * The result never mutates input values and never creates appointments, reads knowledge, or calls integrations.
 */
export function transitionConversation(input: ConversationTransitionInput): ConversationTransitionResult {
  if (!isConversationState(input.currentState) || !isConversationState(input.proposedState)) {
    throw new TypeError("Conversation transition input must use valid ConversationState values.");
  }
  if ((input.currentBookingStep !== null && !isBookingStep(input.currentBookingStep)) || (input.proposedBookingStep !== null && !isBookingStep(input.proposedBookingStep))) {
    throw new TypeError("Conversation transition input must use valid BookingStep values or null.");
  }
  if (input.currentContext.bookingStep !== input.currentBookingStep) {
    return reject(input, "Current booking step must match workflow context.");
  }
  if (input.completionReason !== null && !completionReasons.has(input.completionReason)) {
    return reject(input, "Completion reason is not supported.");
  }

  const patchReason = patchRejectionReason(input.contextPatch);
  if (patchReason) return reject(input, patchReason);

  const stateReason = stateChangeAllowed(input);
  if (stateReason) return reject(input, stateReason);

  const patchedContext: WorkflowContext = { ...input.currentContext, ...input.contextPatch };
  const progress = bookingProgress(patchedContext);
  if (input.proposedState === ConversationState.AwaitingConfirmation && !progress.completedBookingInformation) {
    return reject(input, "Awaiting confirmation requires complete booking information.");
  }

  const nextBookingStep = input.proposedState === ConversationState.Booking
    ? progress.nextBookingStep
    : input.proposedState === ConversationState.AwaitingConfirmation
      ? BookingStep.Review
      : null;
  const updatedContext: WorkflowContext = { ...patchedContext, bookingStep: nextBookingStep };

  return {
    accepted: true,
    previousState: input.currentState,
    nextState: input.proposedState,
    previousBookingStep: input.currentBookingStep,
    nextBookingStep,
    updatedContext,
    nextRequiredField: input.proposedState === ConversationState.Booking ? progress.nextRequiredField : null,
    rejectionReason: null,
    completedBookingInformation: progress.completedBookingInformation
  };
}

/** Backward-compatible engine namespace for future callers that prefer the existing state-machine module shape. */
export const stateMachine = { transitionConversation } as const;
