import { buildGroupTools } from "../lib/messages/group-chat-model";
import { deliveryContext, retryMessage } from "../lib/messages/delivery";
import assert from "node:assert/strict";
import { test } from "node:test";
import { MessageQueue } from "../lib/messages/message-queue";

test("disconnect cancels pending and active chats without replaying them", async (t) => {
  const request = t.mock.method(globalThis, "fetch", async () => Response.json({
    action: "respond", participant: "Ada", message: "Hello",
  }));
  const generated = t.mock.fn();
  const typing = t.mock.fn();
  const queue = new MessageQueue({
    onMessageGenerated: generated,
    onTypingStatusChange: typing,
    onError: assert.fail,
  });
  const chat = {
    id: "chat", recipients: [{ id: "ada", name: "Ada" }],
    messages: [], lastMessageTime: new Date().toISOString(), unreadCount: 0,
  };
  try {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    queue.enqueueUserMessage(chat);
    queue.cancelAll();
    t.mock.timers.tick(1000);
    assert.equal(request.mock.callCount(), 0);

    queue.enqueueUserMessage(chat);
    t.mock.timers.tick(1000);
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.deepEqual(typing.mock.calls.at(-1)?.arguments, ["chat", "Ada"]);
    queue.cancelAll();
    assert.equal(request.mock.calls[0].arguments[1]?.signal?.aborted, true);
    assert.deepEqual(typing.mock.calls.at(-1)?.arguments, [null, null]);
    t.mock.timers.tick(10000);
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(generated.mock.callCount(), 0);
    assert.equal(request.mock.callCount(), 1);
  } finally {
    queue.dispose();
  }
});

test("only explicitly retried bubbles enter subsequent chat requests", () => {
  const message = { sender: "me", timestamp: "2026-12-26", content: "private", failed: true };
  const chat = {
    id: "chat", recipients: [{ id: "ada", name: "Ada" }],
    messages: [
      { ...message, id: "first" },
      { ...message, id: "second" },
      { id: "third", sender: "me", content: "online", timestamp: message.timestamp },
    ],
    lastMessageTime: message.timestamp, unreadCount: 0,
  };
  assert.deepEqual(deliveryContext(chat).messages.map(m => m.id), ["third"]);
  assert.equal(retryMessage(chat, "first", false), null);
  const retried = retryMessage(chat, "first", true);
  assert.ok(retried);
  assert.deepEqual(retried.messages.map(m => m.id), ["second", "third", "first"]);
  assert.deepEqual(deliveryContext(retried).messages.map(m => m.id), ["third", "first"]);
  assert.equal(retryMessage(retried, "first", true), null);
});

test("the group can wait for a human only after a participant spoke", () => {
  const names = ["Guillermo Rauch", "Paul Copplestone"];
  const actions = (speaker: string) => buildGroupTools(names, speaker).map(tool => tool.function.name);
  assert.ok(!actions("me").includes("wait"));
  assert.ok(actions(names[0]).includes("wait"));
});

test("retrying hi waits for acknowledgement and starts a group reply after a transient outage", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const flush = () => new Promise<void>(resolve => setImmediate(resolve));
  const chat = {
    id: "chat", recipients: [{ id: "a", name: "Ada" }, { id: "b", name: "Bob" }],
    messages: [{ id: "hi", sender: "me", content: "hi", failed: true, timestamp: "2026-12-27" }],
    lastMessageTime: "2026-12-27", unreadCount: 0,
  };
  const retry = retryMessage(chat, "hi", true);
  assert.ok(retry?.messages[0].sending);
  const updated = t.mock.fn();
  const generated = t.mock.fn();
  const queue = new MessageQueue({
    onMessageGenerated: generated, onMessageUpdated: updated,
    onTypingStatusChange: () => {}, onError: assert.fail,
  });
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => Response.json(++calls === 1
    ? { degraded: true, reason: "upstream_unavailable", actions: [{ action: "wait" }] }
    : { actions: [{ action: "respond", participant: "Ada", messages: ["hey"] }] }));
  try {
    queue.enqueueUserMessage(retry);
    t.mock.timers.tick(500);
    await flush();
    assert.equal(updated.mock.callCount(), 0);
    t.mock.timers.tick(1000);
    await flush();
    assert.equal(calls, 2);
    assert.deepEqual(updated.mock.calls[0].arguments, ["chat", "hi", { sending: false, failed: false }]);
    t.mock.timers.tick(3100);
    await flush();
    assert.equal(generated.mock.calls[0].arguments[1].content, "hey");
  } finally { queue.dispose(); }
});

test("a disconnect or a rate-limited wait restores retry for each pending bubble", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  t.mock.method(console, "error", () => {});
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({
    degraded: true, reason: "rate_limited", actions: [{ action: "wait" }],
  }));
  const updated = t.mock.fn();
  const queue = new MessageQueue({
    onMessageGenerated: assert.fail, onMessageUpdated: updated,
    onTypingStatusChange: () => {}, onError: () => {},
  });
  const chat = {
    id: "chat", recipients: [{ id: "a", name: "Ada" }],
    messages: [{ id: "hi", sender: "me", content: "hi", sending: true, timestamp: "2026-12-27" }],
    lastMessageTime: "2026-12-27", unreadCount: 0,
  };
  try {
    queue.enqueueUserMessage(chat);
    queue.cancelAll();
    assert.equal(fetch.mock.callCount(), 0);
    queue.enqueueUserMessage(chat);
    queue.enqueueUserMessage({ ...chat, messages: [...chat.messages, { ...chat.messages[0], id: "?", content: "?" }] });
    t.mock.timers.tick(600);
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(fetch.mock.callCount(), 1);
    assert.deepEqual(updated.mock.calls.map(c => c.arguments),
      ["hi", "hi", "?"].map(id => ["chat", id, { sending: false, failed: true }]));
  } finally { queue.dispose(); }
});

test("long threads send the newest allowed context and leave local history intact", () => {
  const messages = Array.from({ length: 75 }, (_, index) => ({
    id: String(index), sender: "me", timestamp: "2026-12-27", content: "hi",
    htmlContent: "<p>hi</p>", failed: index === 73,
  }));
  const chat = { id: "thread", recipients: [], messages, lastMessageTime: "", unreadCount: 0 };
  const recent = deliveryContext(chat).messages;
  assert.equal(recent.length, 60);
  assert.equal(recent[0].id, "14");
  assert.deepEqual(recent.slice(-2).map(m => m.id), ["72", "74"]);
  assert.equal(recent.at(-1)?.htmlContent, undefined);
  assert.equal(chat.messages.length, 75);
  const long = messages.map(m => ({ ...m, content: "x".repeat(1200) }));
  const bounded = deliveryContext({ ...chat, messages: long }).messages;
  assert.equal(bounded.length, 10);
  assert.equal(bounded.at(-1)?.id, "74");
});
