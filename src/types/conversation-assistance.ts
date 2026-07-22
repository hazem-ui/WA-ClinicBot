/**
 * Defines optional, transport-neutral suggestions that can accompany an AI receptionist reply.
 * The transport owns presentation and patients always retain the ability to send free text.
 */
import type { Nullable } from "./shared.js";

/** Identifies the conversational role of an optional suggested reply. */
export const quickReplyTypes = ["suggested_reply", "other"] as const;
export type QuickReplyType = (typeof quickReplyTypes)[number];

/** A concise patient response the transport may choose to present. */
export interface QuickReply {
  label: string;
  value: string;
  type: Nullable<QuickReplyType>;
}

/**
 * Between one and three quick replies. The tuple union makes the maximum of three part of the contract.
 * An assistance object is omitted when the AI has no useful suggestions.
 */
export type QuickReplies =
  | readonly [QuickReply]
  | readonly [QuickReply, QuickReply]
  | readonly [QuickReply, QuickReply, QuickReply];

/** Optional conversational suggestions accompanying a normal AI receptionist reply. */
export interface ConversationAssistance {
  quickReplies: QuickReplies;
  freeTextAvailable: true;
}
