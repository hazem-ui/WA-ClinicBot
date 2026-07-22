/**
 * Describes one WhatsApp conversation owned by a single patient.
 * Messages are intentionally separate records and are not embedded here.
 * Conversation state and intent coordinate future engine behavior without implementing it.
 */
import type { ConversationState } from "./conversation-state.js";
import type { Intent } from "./intent.js";
import type { IsoTimestamp, Language, Nullable, UUID } from "./shared.js";

/**
 * A database-agnostic conversation record.
 * Validation: patientId is required and must identify exactly one patient.
 * Timestamps use ISO 8601 strings; closedAt is null until the conversation closes.
 */
export interface Conversation {
  id: UUID;
  patientId: UUID;
  state: ConversationState;
  detectedLanguage: Nullable<Language>;
  activeIntent: Nullable<Intent>;
  assignedHumanHandoffId: Nullable<UUID>;
  startedAt: IsoTimestamp;
  lastMessageAt: Nullable<IsoTimestamp>;
  closedAt: Nullable<IsoTimestamp>;
}
