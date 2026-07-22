/**
 * Defines the provider-neutral message shape emitted by WhatsApp normalization.
 * Downstream application code consumes these types instead of Meta's nested webhook fields.
 * They represent received data only and do not imply persistence or message processing.
 */
import type { IsoTimestamp, MessageType } from "../types/index.js";

export interface NormalizedMedia {
  id: string;
  mimeType: string | null;
  caption: string | null;
  fileName: string | null;
}

export interface NormalizedLocation {
  latitude: number;
  longitude: number;
  name: string | null;
  address: string | null;
}

export interface NormalizedMessageMetadata {
  source: "whatsapp";
  originalMessageType: string;
  contextMessageId: string | null;
}

export interface NormalizedMessage {
  messageId: string;
  phoneNumber: string;
  contactName: string | null;
  timestamp: IsoTimestamp;
  messageType: MessageType;
  text: string | null;
  media: NormalizedMedia | null;
  location: NormalizedLocation | null;
  metadata: NormalizedMessageMetadata;
}

/** A safe summary of one normalized webhook envelope. */
export interface NormalizedWebhookEvent {
  eventType: string;
  entryCount: number;
  changeCount: number;
  messages: NormalizedMessage[];
}

/** Represents a successful outbound text submission without exposing Meta's response shape. */
export interface SentTextMessage {
  messageId: string;
  recipientPhoneNumber: string;
}

/** Represents a successful read receipt request for one inbound WhatsApp message. */
export interface ReadMessageReceipt {
  messageId: string;
}

/** Represents a typing-indicator request associated with one inbound WhatsApp message. */
export interface TypingIndicatorReceipt {
  messageId: string;
}

/** Categorizes outbound failures without leaking provider error codes or response bodies. */
export type WhatsAppClientErrorCode =
  | "configuration_error"
  | "authentication_error"
  | "validation_error"
  | "network_error"
  | "provider_error"
  | "unknown_error";

/** Describes an outbound failure without leaking provider payloads, tokens, or headers. */
export interface WhatsAppClientError {
  code: WhatsAppClientErrorCode;
  message: string;
  statusCode: number | null;
}

/** Makes outbound client success and failure handling explicit for callers. */
export type WhatsAppClientResult<T> = { ok: true; data: T } | { ok: false; error: WhatsAppClientError };
