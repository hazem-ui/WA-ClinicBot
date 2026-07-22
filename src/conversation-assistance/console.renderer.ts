/** Renders patient-facing Conversation Assistance as the existing development-console lines. */
import type { ConversationAssistanceRenderer } from "./conversation-assistance.renderer.js";
import type { ConversationAssistance } from "../types/index.js";

export class ConsoleRenderer implements ConversationAssistanceRenderer<readonly string[]> {
  render(assistance: ConversationAssistance): readonly string[] {
    return [
      "Suggestions:",
      ...assistance.quickReplies.map((quickReply, index) => `${index + 1}. ${quickReply.label}`)
    ];
  }
}
