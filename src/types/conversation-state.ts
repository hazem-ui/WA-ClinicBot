/**
 * Enumerates the lifecycle stages of a patient conversation.
 * The enum belongs to reusable runtime code, not to any individual clinic.
 * Engine transition rules will be implemented separately in a later part.
 */
/** Current state of a conversation: new, collecting details, answering, booking, awaiting confirmation, human handoff, completed, or archived. */
export enum ConversationState {
  /** Conversation exists but has not yet progressed. */
  New = "new",
  /** The system is collecting details needed to continue. */
  CollectingInformation = "collecting_information",
  /** The system is answering a general patient question. */
  AnsweringQuestions = "answering_questions",
  /** The conversation is gathering or offering booking details. */
  Booking = "booking",
  /** A proposed appointment awaits the patient's response. */
  AwaitingConfirmation = "awaiting_confirmation",
  /** Clinic staff need to take over the conversation. */
  WaitingForHuman = "waiting_for_human",
  /** The patient interaction reached its intended outcome. */
  Completed = "completed",
  /** The conversation is retained but no longer active. */
  Archived = "archived"
}
