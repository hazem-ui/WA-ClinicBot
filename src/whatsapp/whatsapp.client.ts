/**
 * Encapsulates all outbound communication with Meta's WhatsApp Cloud API.
 * Callers receive provider-neutral results and never construct Graph API requests themselves.
 * This client sends transport requests only; it contains no conversation or reply logic.
 */
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";
import type {
  ReadMessageReceipt,
  SentTextMessage,
  TypingIndicatorReceipt,
  WhatsAppClientError,
  WhatsAppClientResult
} from "./whatsapp.types.js";

type MetaMessageResponse = { messages?: Array<{ id?: unknown }> };
type MetaErrorResponse = {
  error?: {
    message?: unknown;
    type?: unknown;
    code?: unknown;
    error_subcode?: unknown;
    fbtrace_id?: unknown;
  };
};

const messagesEndpoint = `https://graph.facebook.com/${env.whatsappGraphApiVersion}/${env.whatsappPhoneNumberId}/messages`;
const REQUEST_TIMEOUT_MS = 10_000;

function failure(code: WhatsAppClientError["code"], message: string, statusCode: number | null = null): WhatsAppClientResult<never> {
  return { ok: false, error: { code, message, statusCode } };
}

function errorCodeForHttpStatus(statusCode: number): WhatsAppClientError["code"] {
  if (statusCode === 401 || statusCode === 403) return "authentication_error";
  if (statusCode === 400 || statusCode === 404 || statusCode === 422) return "validation_error";
  return "provider_error";
}

function safeDiagnosticString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length > 0 ? normalized.slice(0, 500) : null;
}

function safeDiagnosticNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

async function logProviderFailure(statusCode: number, response: Response): Promise<void> {
  if (env.nodeEnv === "production") return;

  try {
    const payload = (await response.json()) as MetaErrorResponse;
    const error = payload.error;
    if (!error) return;

    const providerType = safeDiagnosticString(error.type) ?? "unavailable";
    const providerCode = safeDiagnosticNumber(error.code);
    const providerSubcode = safeDiagnosticNumber(error.error_subcode);
    const providerMessage = safeDiagnosticString(error.message) ?? "unavailable";
    const traceId = safeDiagnosticString(error.fbtrace_id) ?? "unavailable";
    logger.warn(
      `Outbound provider diagnostic: status=${statusCode}, providerType=${providerType}, providerCode=${providerCode ?? "unavailable"}, providerSubcode=${providerSubcode ?? "unavailable"}, providerMessage="${providerMessage}", traceId=${traceId}.`
    );
  } catch {
    logger.warn(`Outbound provider diagnostic: status=${statusCode}, responseDetails=unavailable.`);
  }
}

function normalizeRecipient(phoneNumber: string): string | null {
  const normalized = phoneNumber.trim().replace(/^\+/, "");
  return /^\d{7,15}$/.test(normalized) ? normalized : null;
}

function hasText(value: string): boolean {
  return value.trim().length > 0;
}

async function postMessage(payload: Record<string, unknown>): Promise<WhatsAppClientResult<MetaMessageResponse>> {
  let response: Response;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    response = await fetch(messagesEndpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.whatsappAccessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return failure("network_error", "Outbound request timed out before the provider responded.");
    }

    return failure("network_error", "Outbound request failed because the network was unavailable.");
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    await logProviderFailure(response.status, response);
    return failure(errorCodeForHttpStatus(response.status), `Outbound request was rejected with HTTP status ${response.status}.`, response.status);
  }

  try {
    return { ok: true, data: (await response.json()) as MetaMessageResponse };
  } catch {
    return failure("unknown_error", "Outbound request succeeded but returned an unreadable response.");
  }
}

function getSentMessageId(response: MetaMessageResponse): string | null {
  const messageId = response.messages?.[0]?.id;
  return typeof messageId === "string" && messageId.length > 0 ? messageId : null;
}

class WhatsAppClient {
  /** Sends a plain-text WhatsApp message to a valid E.164-style phone number. */
  async sendText(recipientPhoneNumber: string, text: string): Promise<WhatsAppClientResult<SentTextMessage>> {
    const recipient = normalizeRecipient(recipientPhoneNumber);
    if (!recipient) return failure("validation_error", "A recipient phone number must contain 7 to 15 digits, optionally prefixed with '+'.");
    if (!hasText(text)) return failure("validation_error", "A WhatsApp text message cannot be empty.");

    const result = await postMessage({
      messaging_product: "whatsapp",
      to: recipient,
      type: "text",
      text: { body: text.trim() }
    });

    if (!result.ok) return result;

    const messageId = getSentMessageId(result.data);
    if (!messageId) {
      return failure("unknown_error", "Outbound request succeeded but did not return a message ID.");
    }

    return { ok: true, data: { messageId, recipientPhoneNumber: recipient } };
  }

  /** Marks one inbound WhatsApp message as read without exposing Meta's status payload. */
  async markAsRead(messageId: string): Promise<WhatsAppClientResult<ReadMessageReceipt>> {
    if (!hasText(messageId)) return failure("validation_error", "A WhatsApp message ID is required to mark a message as read.");

    const result = await postMessage({ messaging_product: "whatsapp", status: "read", message_id: messageId.trim() });
    if (!result.ok) return result;

    return { ok: true, data: { messageId: messageId.trim() } };
  }

  /**
   * Sends Meta's supported text typing indicator, which must be tied to an inbound message ID.
   * Meta combines this signal with a read status; no artificial delay is introduced here.
   */
  async sendTypingIndicator(messageId: string): Promise<WhatsAppClientResult<TypingIndicatorReceipt>> {
    if (!hasText(messageId)) return failure("validation_error", "A WhatsApp message ID is required to send a typing indicator.");

    const result = await postMessage({
      messaging_product: "whatsapp",
      status: "read",
      message_id: messageId.trim(),
      typing_indicator: { type: "text" }
    });
    if (!result.ok) return result;

    return { ok: true, data: { messageId: messageId.trim() } };
  }
}

/** The single public client instance for outbound WhatsApp communication. */
export const whatsAppClient = new WhatsAppClient();
