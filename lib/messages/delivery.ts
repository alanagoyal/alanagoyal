import type { Conversation, Message } from "@/types/messages";
import { CHAT_MAX_MESSAGES, CHAT_MAX_MESSAGE_CHARS, CHAT_MAX_TOTAL_MESSAGE_CHARS } from "./chat-limits";

// Only send recent context. Keep the full transcript local.
export function deliveryContext(conversation: Conversation): Conversation {
  const messages: Message[] = [];
  let remaining = CHAT_MAX_TOTAL_MESSAGE_CHARS;
  for (let i = conversation.messages.length - 1; i >= 0; i--) {
    const message = conversation.messages[i];
    if (message.sender === "system") continue;
    if (message.content.length > CHAT_MAX_MESSAGE_CHARS) {
      if (!messages.length) throw new Error("Message exceeds the chat limit");
      continue;
    }
    if (messages.length === CHAT_MAX_MESSAGES || message.content.length > remaining) break;
    remaining -= message.content.length;
    const { id, sender, content, timestamp, reactions } = message;
    messages.push({ id, sender, content, timestamp, reactions });
  }
  return { ...conversation, messages: messages.reverse() };
}
