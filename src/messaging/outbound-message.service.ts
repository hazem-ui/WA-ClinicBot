/**
 * Provides the application-level boundary for sending outbound messages.
 * It delegates transport to the WhatsApp client without exposing Meta request details.
 * This service deliberately contains no reply selection, conversation, or retry behavior.
 */
import { whatsAppClient } from "../whatsapp/whatsapp.client.js";
import type {
  ReadMessageReceipt,
  SentTextMessage,
  TypingIndicatorReceipt,
  WhatsAppClientResult
} from "../whatsapp/whatsapp.types.js";
import { logger } from "../utils/logger.js";

function maskValue(value: string): string {
  if (value.length <= 4) return "****";
  return `${value.slice(0, 2)}***${value.slice(-2)}`;
}

class OutboundMessageService {
  private async execute<T>(
    operation: "text" | "read" | "typing_indicator",
    targetLabel: "recipient" | "message",
    target: string,
    request: () => Promise<WhatsAppClientResult<T>>
  ): Promise<WhatsAppClientResult<T>> {
    const startedAt = Date.now();
    logger.info(`Outbound message requested: type=${operation}, ${targetLabel}=${maskValue(target)}.`);

    try {
      const result = await request();
      const durationMs = Date.now() - startedAt;
      if (!result.ok) {
        logger.error(`Outbound message failed: type=${operation}, ${targetLabel}=${maskValue(target)}, outcome=${result.error.code}, duration=${durationMs}ms.`);
        return result;
      }

      logger.info(`Outbound message succeeded: type=${operation}, ${targetLabel}=${maskValue(target)}, outcome=sent, duration=${durationMs}ms.`);
      return result;
    } catch {
      const durationMs = Date.now() - startedAt;
      const result: WhatsAppClientResult<T> = {
        ok: false,
        error: { code: "unknown_error", message: "Outbound message failed unexpectedly.", statusCode: null }
      };
      logger.error(`Outbound message failed: type=${operation}, ${targetLabel}=${maskValue(target)}, outcome=unknown_error, duration=${durationMs}ms.`);
      return result;
    }
  }

  /** Sends provider-neutral plain text through the application's sole outbound API. */
  async sendText(recipientPhoneNumber: string, text: string): Promise<WhatsAppClientResult<SentTextMessage>> {
    return await this.execute("text", "recipient", recipientPhoneNumber, async () => await whatsAppClient.sendText(recipientPhoneNumber, text));
  }

  /** Requests a read receipt for an inbound message without exposing transport details. */
  async markAsRead(messageId: string): Promise<WhatsAppClientResult<ReadMessageReceipt>> {
    return await this.execute("read", "message", messageId, async () => await whatsAppClient.markAsRead(messageId));
  }

  /** Requests a message-bound typing indicator without exposing transport details. */
  async sendTypingIndicator(messageId: string): Promise<WhatsAppClientResult<TypingIndicatorReceipt>> {
    return await this.execute("typing_indicator", "message", messageId, async () => await whatsAppClient.sendTypingIndicator(messageId));
  }
}

/** The single application service for requesting outbound WhatsApp messages. */
export const outboundMessageService = new OutboundMessageService();
