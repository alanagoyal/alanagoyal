import assert from "node:assert/strict";
import { test } from "node:test";
import { deliveryContext } from "../lib/messages/delivery";

test("long threads send the newest allowed context and leave local history intact", () => {
  const messages = Array.from({ length: 75 }, (_, index) => ({
    id: String(index), sender: "me", timestamp: "2026-12-27", content: "hi",
    htmlContent: "<p>hi</p>",
  }));
  const chat = { id: "thread", recipients: [], messages, lastMessageTime: "", unreadCount: 0 };
  const recent = deliveryContext(chat).messages;
  assert.equal(recent.length, 60);
  assert.equal(recent[0].id, "15");
  assert.deepEqual(recent.slice(-2).map(m => m.id), ["73", "74"]);
  assert.equal(recent.at(-1)?.htmlContent, undefined);
  assert.equal(chat.messages.length, 75);
  const long = messages.map(m => ({ ...m, content: "x".repeat(1200) }));
  const bounded = deliveryContext({ ...chat, messages: long }).messages;
  assert.equal(bounded.length, 10);
  assert.equal(bounded.at(-1)?.id, "74");
});
