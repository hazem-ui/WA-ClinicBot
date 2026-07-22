/**
 * Exposes the application-facing outbound messaging boundary.
 * Callers request replies here instead of depending on any WhatsApp transport details.
 * Future messaging capabilities can extend this surface without changing dispatcher ownership.
 */
export { outboundMessageService } from "./outbound-message.service.js";
export type {
  ReadMessageReceipt,
  SentTextMessage,
  TypingIndicatorReceipt,
  WhatsAppClientError as OutboundMessageError,
  WhatsAppClientErrorCode as OutboundMessageErrorCode,
  WhatsAppClientResult as OutboundMessageResult
} from "../whatsapp/whatsapp.types.js";
