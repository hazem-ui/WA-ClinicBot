/**
 * Exercises the pure conversation transition engine with deterministic, table-driven domain cases.
 * It uses Node assertions only and never calls transport, AI, persistence, or clinic-data code.
 * The tests also verify that rejected and accepted updates leave input context objects unchanged.
 */
import assert from "node:assert/strict";
import { ConversationState } from "../types/conversation-state.js";
import { BookingStep, type WorkflowContext } from "../types/workflow.js";
import { transitionConversation, type ConversationTransitionInput } from "./state-machine.js";

function context(overrides: Partial<WorkflowContext> = {}): WorkflowContext {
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
    notes: null,
    ...overrides
  };
}

function transition(overrides: Partial<ConversationTransitionInput> = {}) {
  const currentContext = overrides.currentContext ?? context();
  return transitionConversation({
    currentState: ConversationState.New,
    currentBookingStep: currentContext.bookingStep,
    currentContext,
    proposedState: ConversationState.New,
    proposedBookingStep: null,
    contextPatch: {},
    allowBookingPause: false,
    allowHumanResume: false,
    completionReason: null,
    ...overrides
  });
}

for (const testCase of [
  { name: "new enters answering questions", currentState: ConversationState.New, proposedState: ConversationState.AnsweringQuestions },
  { name: "answering questions enters booking", currentState: ConversationState.AnsweringQuestions, proposedState: ConversationState.Booking }
] as const) {
  const result = transition({ currentState: testCase.currentState, proposedState: testCase.proposedState });
  assert.equal(result.accepted, true, testCase.name);
  assert.equal(result.nextState, testCase.proposedState, testCase.name);
}

const invalidArchive = transition({ currentState: ConversationState.New, proposedState: ConversationState.Archived });
assert.equal(invalidArchive.accepted, false);
assert.equal(invalidArchive.nextState, ConversationState.New);

for (const testCase of [
  { name: "service is first", current: context(), field: "serviceId", step: BookingStep.Service },
  { name: "branch follows service", current: context({ serviceId: "service-cleaning" }), field: "branchId", step: BookingStep.Branch },
  { name: "date follows branch", current: context({ serviceId: "service-cleaning", branchId: "branch-hamra" }), field: "preferredDate", step: BookingStep.PreferredDate },
  { name: "time follows date", current: context({ serviceId: "service-cleaning", branchId: "branch-hamra", preferredDate: "2026-07-22" }), field: "preferredTime", step: BookingStep.PreferredTime },
  { name: "optional doctor is skipped", current: context({ serviceId: "service-cleaning", branchId: "branch-hamra", preferredDate: "2026-07-22", preferredTime: "10:00", doctorPreferenceRequired: false }), field: "patientName", step: BookingStep.PatientName },
  { name: "required doctor is included", current: context({ serviceId: "service-cleaning", branchId: "branch-hamra", preferredDate: "2026-07-22", preferredTime: "10:00", doctorPreferenceRequired: true }), field: "doctorId", step: BookingStep.DoctorPreference },
  { name: "patient name is collected last", current: context({ serviceId: "service-cleaning", branchId: "branch-hamra", preferredDate: "2026-07-22", preferredTime: "10:00", doctorPreferenceRequired: true, doctorId: "doctor-salim" }), field: "patientName", step: BookingStep.PatientName }
] as const) {
  const result = transition({ currentState: ConversationState.Booking, currentContext: testCase.current, currentBookingStep: null, proposedState: ConversationState.Booking });
  assert.equal(result.accepted, true, testCase.name);
  assert.equal(result.nextRequiredField, testCase.field, testCase.name);
  assert.equal(result.nextBookingStep, testCase.step, testCase.name);
}

const completeContext = context({
  serviceId: "service-cleaning", branchId: "branch-hamra", preferredDate: "2026-07-22", preferredTime: "10:00", doctorPreferenceRequired: false, patientName: "Maya"
});
const completeBooking = transition({ currentState: ConversationState.Booking, currentContext: completeContext, currentBookingStep: null, proposedState: ConversationState.Booking });
assert.equal(completeBooking.completedBookingInformation, true);
assert.equal(completeBooking.nextRequiredField, null);
assert.equal(completeBooking.nextBookingStep, BookingStep.Review);

const awaitingConfirmation = transition({
  currentState: ConversationState.Booking,
  currentContext: completeContext,
  currentBookingStep: null,
  proposedState: ConversationState.AwaitingConfirmation
});
assert.equal(awaitingConfirmation.accepted, true);
assert.equal(awaitingConfirmation.nextBookingStep, BookingStep.Review);

const bookingPause = transition({
  currentState: ConversationState.Booking,
  proposedState: ConversationState.AnsweringQuestions,
  allowBookingPause: true
});
assert.equal(bookingPause.accepted, true);

const originalContext = context({ branchId: "branch-hamra", notes: "Existing note" });
const originalSnapshot = { ...originalContext };
const patched = transition({
  currentState: ConversationState.Booking,
  currentContext: originalContext,
  currentBookingStep: null,
  proposedState: ConversationState.Booking,
  contextPatch: { serviceId: "service-cleaning" }
});
assert.equal(patched.accepted, true);
assert.equal(patched.updatedContext.serviceId, "service-cleaning");
assert.equal(patched.updatedContext.branchId, "branch-hamra");
assert.equal(patched.updatedContext.notes, "Existing note");
assert.deepEqual(originalContext, originalSnapshot);
assert.notEqual(patched.updatedContext, originalContext);

const completeFactPatch = transition({
  currentState: ConversationState.Booking,
  currentContext: context(),
  currentBookingStep: null,
  proposedState: ConversationState.Booking,
  contextPatch: {
    serviceId: "service-whitening",
    branchId: "branch-achrafieh",
    doctorId: "doctor-salim",
    doctorPreferenceRequired: true,
    preferredDate: "tomorrow",
    preferredTime: "14:00",
    patientName: "Maya",
    appointmentReason: "Whitening consultation",
    notes: "Asked about pricing"
  }
});
assert.equal(completeFactPatch.accepted, true);
assert.deepEqual(completeFactPatch.updatedContext, {
  bookingStep: BookingStep.Review,
  serviceId: "service-whitening",
  branchId: "branch-achrafieh",
  doctorId: "doctor-salim",
  doctorPreferenceRequired: true,
  preferredDate: "tomorrow",
  preferredTime: "14:00",
  patientName: "Maya",
  appointmentReason: "Whitening consultation",
  notes: "Asked about pricing"
});

const archived = transition({ currentState: ConversationState.Archived, proposedState: ConversationState.Booking });
assert.equal(archived.accepted, false);
assert.equal(archived.nextState, ConversationState.Archived);

const humanBlocked = transition({ currentState: ConversationState.WaitingForHuman, proposedState: ConversationState.Booking });
assert.equal(humanBlocked.accepted, false);
assert.match(humanBlocked.rejectionReason ?? "", /human-resume/);

const humanResumed = transition({
  currentState: ConversationState.WaitingForHuman,
  proposedState: ConversationState.AnsweringQuestions,
  allowHumanResume: true
});
assert.equal(humanResumed.accepted, true);

const rejectedInput = context({ serviceId: "service-cleaning" });
const rejectedSnapshot = { ...rejectedInput };
const rejected = transition({ currentContext: rejectedInput, currentBookingStep: null, proposedState: ConversationState.Archived });
assert.equal(rejected.accepted, false);
assert.equal(rejected.updatedContext, rejectedInput);
assert.deepEqual(rejectedInput, rejectedSnapshot);

console.log("Conversation state-machine tests passed.");
