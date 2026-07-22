/**
 * Persists individual inbound and outbound message records for a conversation.
 * Incoming provider message IDs are unique for idempotent webhook delivery, while outgoing records remain append-only.
 * Recent history is queried newest-first for efficiency and returned in chronological conversational order.
 */
import type { Message, MessageDeliveryStatus, MessageSender, MessageType } from "../types/message.js";
import type { DatabaseClient, PersistenceResult } from "./database.types.js";
import { isUniqueConstraintError, persistenceErrorFor, persistenceFailure } from "./database.types.js";

interface MessageRow {
  id: string;
  conversation_id: string;
  provider_message_id: string | null;
  sender: MessageSender;
  message_type: MessageType;
  content: string | null;
  media_url: string | null;
  timestamp: string;
  delivery_status: MessageDeliveryStatus;
}

export interface PersistedMessage extends Message {
  providerMessageId: string | null;
}

export interface CreateIncomingMessageInput {
  conversationId: string;
  providerMessageId: string;
  messageType: MessageType;
  content: string | null;
  mediaUrl: string | null;
  timestamp: string;
}

export interface CreateOutgoingMessageInput {
  conversationId: string;
  providerMessageId: string | null;
  sender: Exclude<MessageSender, "patient">;
  messageType: MessageType;
  content: string | null;
  mediaUrl: string | null;
  timestamp: string;
  deliveryStatus: MessageDeliveryStatus;
}

export interface MessageInsertResult {
  message: PersistedMessage;
  created: boolean;
}

function mapMessage(row: MessageRow): PersistenceResult<PersistedMessage> {
  if (!row || typeof row.id !== "string" || typeof row.conversation_id !== "string") return persistenceFailure("invalid_data", "Database returned an invalid message record.");
  return {
    ok: true,
    data: {
      id: row.id,
      conversationId: row.conversation_id,
      providerMessageId: row.provider_message_id,
      sender: row.sender,
      messageType: row.message_type,
      content: row.content,
      mediaUrl: row.media_url,
      timestamp: row.timestamp,
      deliveryStatus: row.delivery_status
    }
  };
}

/** Focused immutable message-history persistence operations. */
export class MessageRepository {
  readonly #client: DatabaseClient;

  constructor(client: DatabaseClient) {
    this.#client = client;
  }

  async createIncomingMessage(input: CreateIncomingMessageInput): Promise<PersistenceResult<MessageInsertResult>> {
    if (!input.providerMessageId.trim()) return persistenceFailure("invalid_data", "Incoming provider message ID is required.");
    const response = await this.#client.from<MessageRow>("messages").insert({
      conversation_id: input.conversationId,
      provider_message_id: input.providerMessageId,
      sender: "patient",
      message_type: input.messageType,
      content: input.content,
      media_url: input.mediaUrl,
      timestamp: input.timestamp,
      delivery_status: "received"
    }).select("*").single();
    if (response.error && isUniqueConstraintError(response.error)) {
      const existing = await this.#client.from<MessageRow>("messages").select("*").eq("provider_message_id", input.providerMessageId).maybeSingle();
      if (existing.error) return persistenceErrorFor(existing.error, "Duplicate incoming message lookup failed.");
      if (!existing.data) return persistenceFailure("unexpected_error", "Duplicate incoming message could not be recovered.");
      const message = mapMessage(existing.data);
      return message.ok ? { ok: true, data: { message: message.data, created: false } } : message;
    }
    if (response.error) return persistenceErrorFor(response.error, "Incoming message creation failed.");
    if (!response.data) return persistenceFailure("unexpected_error", "Incoming message creation returned no record.");
    const message = mapMessage(response.data);
    return message.ok ? { ok: true, data: { message: message.data, created: true } } : message;
  }

  async createOutgoingMessage(input: CreateOutgoingMessageInput): Promise<PersistenceResult<PersistedMessage>> {
    const response = await this.#client.from<MessageRow>("messages").insert({
      conversation_id: input.conversationId,
      provider_message_id: input.providerMessageId,
      sender: input.sender,
      message_type: input.messageType,
      content: input.content,
      media_url: input.mediaUrl,
      timestamp: input.timestamp,
      delivery_status: input.deliveryStatus
    }).select("*").single();
    if (response.error) return persistenceErrorFor(response.error, "Outgoing message creation failed.");
    if (!response.data) return persistenceFailure("unexpected_error", "Outgoing message creation returned no record.");
    return mapMessage(response.data);
  }

  async getRecentMessages(conversationId: string, limit: number): Promise<PersistenceResult<readonly PersistedMessage[]>> {
    if (!Number.isInteger(limit) || limit < 1) throw new TypeError("Message history limit must be a positive integer.");
    const response = await this.#client.from<MessageRow>("messages").select("*").eq("conversation_id", conversationId).order("timestamp", { ascending: false }).limit(limit).many();
    if (response.error) return persistenceErrorFor(response.error, "Recent message lookup failed.");
    const rows = response.data ?? [];
    const mapped: PersistedMessage[] = [];
    for (const row of rows) {
      const message = mapMessage(row);
      if (!message.ok) return message;
      mapped.push(message.data);
    }
    return { ok: true, data: mapped.reverse() };
  }
}
