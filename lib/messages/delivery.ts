import type { Conversation, Message } from "@/types/messages";
import { CHAT_MAX_MESSAGES, CHAT_MAX_MESSAGE_CHARS, CHAT_MAX_TOTAL_MESSAGE_CHARS } from "./chat-limits";

// Only send recent context. Keep the full transcript and failed bubbles local.
export function deliveryContext(conversation: Conversation): Conversation {
  const messages: Message[] = [];
  let remaining = CHAT_MAX_TOTAL_MESSAGE_CHARS;
  for (let i = conversation.messages.length - 1; i >= 0; i--) {
    const message = conversation.messages[i];
    if (message.failed || message.sender === "system") continue;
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

export function retryMessage(conversation: Conversation, id: string, online: boolean) {
  const failed = conversation.messages.find((m) => m.id === id && m.failed);
  if (!online || !failed) return null;

  // Send at the current end of the conversation without duplicating the bubble.
  const message: Message = { ...failed, timestamp: new Date().toISOString() };
  delete message.failed;
  message.sending = true;
  return {
    ...conversation,
    lastMessageTime: message.timestamp,
    messages: [...conversation.messages.filter((m) => m.id !== id), message],
  };
}
