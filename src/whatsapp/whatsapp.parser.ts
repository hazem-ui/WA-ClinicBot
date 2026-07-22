/**
 * Normalizes Meta WhatsApp webhook envelopes into provider-neutral internal messages.
 * Meta field names and nesting are contained in this module and never exposed downstream.
 * This module validates and transforms payloads only; it does not route, persist, or reply.
 */
import type { MessageType } from "../types/index.js";
import type {
  NormalizedLocation,
  NormalizedMedia,
  NormalizedMessage,
  NormalizedWebhookEvent
} from "./whatsapp.types.js";

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireRecord(value: unknown, description: string): JsonRecord {
  if (!isRecord(value)) throw new Error(`Invalid WhatsApp webhook payload: ${description} must be an object.`);
  return value;
}

function requireArray(value: unknown, description: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`Invalid WhatsApp webhook payload: ${description} must be an array.`);
  return value;
}

function requireString(value: unknown, description: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Invalid WhatsApp webhook payload: ${description} must be a non-empty string.`);
  }
  return value;
}

function optionalString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function normalizePhoneNumber(value: string): string {
  return value.startsWith("+") ? value : `+${value}`;
}

function normalizeTimestamp(value: unknown): string {
  const seconds = Number(requireString(value, "message timestamp"));
  const timestamp = new Date(seconds * 1000);
  if (!Number.isFinite(seconds) || Number.isNaN(timestamp.getTime())) {
    throw new Error("Invalid WhatsApp webhook payload: message timestamp must be Unix seconds.");
  }
  return timestamp.toISOString();
}

function normalizeMedia(value: unknown, fileName: string | null = null): NormalizedMedia {
  const media = requireRecord(value, "message media");
  return {
    id: requireString(media.id, "message media id"),
    mimeType: optionalString(media.mime_type),
    caption: optionalString(media.caption),
    fileName
  };
}

function normalizeLocation(value: unknown): NormalizedLocation {
  const location = requireRecord(value, "message location");
  const latitude = Number(location.latitude);
  const longitude = Number(location.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new Error("Invalid WhatsApp webhook payload: location coordinates must be numbers.");
  }
  return {
    latitude,
    longitude,
    name: optionalString(location.name),
    address: optionalString(location.address)
  };
}

function interactiveText(value: JsonRecord): string | null {
  const interactive = requireRecord(value.interactive, "interactive message");
  const reply = interactive.type === "button_reply" ? interactive.button_reply : interactive.list_reply;
  if (!reply) throw new Error("Invalid WhatsApp webhook payload: interactive message has no supported reply.");
  return optionalString(requireRecord(reply, "interactive reply").title);
}

function contactName(contacts: readonly unknown[], phoneNumber: string): string | null {
  for (const value of contacts) {
    if (!isRecord(value) || value.wa_id !== phoneNumber || !isRecord(value.profile)) continue;
    return optionalString(value.profile.name);
  }
  return null;
}

function normalizeMessage(value: unknown, contacts: readonly unknown[]): NormalizedMessage {
  const message = requireRecord(value, "message");
  const originalMessageType = requireString(message.type, "message type");
  const sender = requireString(message.from, "message sender");
  const context = isRecord(message.context) ? optionalString(message.context.id) : null;
  const normalized: Omit<NormalizedMessage, "messageType" | "text" | "media" | "location"> = {
    messageId: requireString(message.id, "message id"),
    phoneNumber: normalizePhoneNumber(sender),
    contactName: contactName(contacts, sender),
    timestamp: normalizeTimestamp(message.timestamp),
    metadata: { source: "whatsapp", originalMessageType, contextMessageId: context }
  };

  let messageType: MessageType = "unknown";
  let text: string | null = null;
  let media: NormalizedMedia | null = null;
  let location: NormalizedLocation | null = null;

  switch (originalMessageType) {
    case "text":
      messageType = "text";
      text = requireString(requireRecord(message.text, "text message").body, "text message body");
      break;
    case "image":
    case "audio":
    case "video":
      messageType = originalMessageType;
      media = normalizeMedia(message[originalMessageType]);
      text = media.caption;
      break;
    case "document": {
      messageType = "document";
      const document = requireRecord(message.document, "document message");
      media = normalizeMedia(document, optionalString(document.filename));
      text = media.caption;
      break;
    }
    case "location":
      messageType = "location";
      location = normalizeLocation(message.location);
      text = location.name ?? location.address;
      break;
    case "interactive":
      messageType = "interactive";
      text = interactiveText(message);
      break;
    case "button":
      messageType = "button";
      text = optionalString(requireRecord(message.button, "button message").text);
      break;
    default:
      break;
  }

  return { ...normalized, messageType, text, media, location };
}

/** Normalizes one Meta webhook envelope and returns all message-bearing changes in file order. */
export function normalizeWhatsAppWebhookPayload(payload: unknown): NormalizedWebhookEvent {
  const envelope = requireRecord(payload, "webhook envelope");
  const eventType = requireString(envelope.object, "webhook object");
  const entries = requireArray(envelope.entry, "webhook entry");
  const messages: NormalizedMessage[] = [];
  let changeCount = 0;

  for (const entryValue of entries) {
    const entry = requireRecord(entryValue, "webhook entry item");
    const changes = requireArray(entry.changes, "webhook changes");
    changeCount += changes.length;

    for (const changeValue of changes) {
      const change = requireRecord(changeValue, "webhook change item");
      const value = requireRecord(change.value, "webhook change value");
      if (value.messages === undefined) continue;
      const contacts = value.contacts === undefined ? [] : requireArray(value.contacts, "webhook contacts");
      for (const message of requireArray(value.messages, "webhook messages")) {
        messages.push(normalizeMessage(message, contacts));
      }
    }
  }

  return { eventType, entryCount: entries.length, changeCount, messages };
}
