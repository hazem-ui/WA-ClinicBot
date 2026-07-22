/**
 * Describes one inbound or outbound communication in a conversation.
 * It remains independent from Conversation so messages can be persisted and queried separately.
 * Media fields allow future WhatsApp formats without adding transport behavior here.
 */
import type { IsoTimestamp, Nullable, UUID } from "./shared.js";

/** Origin of a message within a conversation. */
export type MessageSender = "patient" | "bot" | "human" | "system";

/** Supported message formats; extend deliberately when new transport formats are supported. */
export type MessageType = "text" | "image" | "audio" | "video" | "document" | "location" | "interactive" | "button" | "unknown";

/** Delivery state reported by the message transport. */
export type MessageDeliveryStatus = "pending" | "sent" | "delivered" | "read" | "failed" | "received";

/**
 * A database-agnostic message record belonging to exactly one conversation.
 * Validation: conversationId is required; timestamp uses an ISO 8601 string.
 * Content and mediaUrl may be null when the chosen message type does not use them.
 */
export interface Message {
  id: UUID;
  conversationId: UUID;
  sender: MessageSender;
  messageType: MessageType;
  content: Nullable<string>;
  mediaUrl: Nullable<string>;
  timestamp: IsoTimestamp;
  deliveryStatus: MessageDeliveryStatus;
}
