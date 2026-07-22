/**
 * Defines the transport-neutral boundary for presenting Conversation Assistance.
 * Renderers transform suggestions only; they do not know how an AI reply was generated or delivered.
 */
import type { ConversationAssistance } from "../types/index.js";

export interface ConversationAssistanceRenderer<TRendered> {
  render(assistance: ConversationAssistance): TRendered;
}
