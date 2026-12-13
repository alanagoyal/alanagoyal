import assert from "node:assert/strict";
import { test } from "node:test";
import { parseJsonBodyWithLimit } from "../lib/server/request-security";

function streamRequest(body: ReadableStream<Uint8Array>) {
  const init = { method: "POST", body, duplex: "half" } as const;
  return new Request("https://example.org", init);
}

test("an oversized stream stops at the first chunk over budget", async () => {
  let chunksRead = 0;
  let cancelled = false;
  const chunk = new Uint8Array(1024);
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      controller.enqueue(chunk);
      if (++chunksRead === 1024) controller.close();
    },
    cancel() { cancelled = true; },
  }, { highWaterMark: 0 });

  assert.deepEqual(await parseJsonBodyWithLimit(streamRequest(body), 4096), {
    ok: false, reason: "too_large",
  });
  assert.equal(chunksRead, 5);
  assert.equal(cancelled, true);
  assert.equal(body.locked, false);
});

test("split utf-8 and a byte order mark parse at the exact wire limit", async () => {
  const bytes = new TextEncoder().encode('\ufeff"🍎"');
  function request() {
    return streamRequest(new ReadableStream({
      start(controller) {
        for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
        controller.close();
      },
    }));
  }

  assert.deepEqual(await parseJsonBodyWithLimit(request(), bytes.length), { ok: true, body: "🍎" });
  assert.deepEqual(await parseJsonBodyWithLimit(request(), bytes.length - 1), { ok: false, reason: "too_large" });
});

test("missing, malformed and interrupted bodies return invalid json", async () => {
  const interrupted = streamRequest(new ReadableStream({
    pull(controller) { controller.error(new Error("disconnected")); },
  }));
  for (const request of [new Request("https://example.org"), new Request("https://example.org", {
    method: "POST", body: "{",
  }), interrupted]) {
    assert.deepEqual(await parseJsonBodyWithLimit(request, 1024), { ok: false, reason: "invalid_json" });
  }
});
