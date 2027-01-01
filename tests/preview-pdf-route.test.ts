import assert from "node:assert/strict";
import { test } from "node:test";
import { NextRequest } from "next/server";
import { GET } from "../app/api/preview/pdf/route";

const url = "https://example.org/sample.pdf";
const endpoint = "https://example.org/api/preview/pdf?url=/sample.pdf";
const mib = 1024 * 1024;

function pdf(body: BodyInit, init?: ResponseInit) {
  const response = new Response(body, init);
  return Object.defineProperty(response, "url", { value: url });
}

for (const headers of [undefined, { "content-length": "1024" }]) {
  test(`preview stops oversized downloads with ${headers ? "understated" : "missing"} length`, async (t) => {
    const chunk = new Uint8Array(mib);
    let sent = 0;
    let cancelled = false;
    const stream = new ReadableStream({
      pull(controller) {
        controller.enqueue(chunk);
        if (++sent === 100) controller.close();
      },
      cancel() { cancelled = true; },
    });
    t.mock.method(globalThis, "fetch", async () => pdf(stream, { headers }));

    const response = await GET(new NextRequest(endpoint));
    const reader = response.body!.getReader();
    for (let i = 0; i < 50; i++) {
      assert.equal((await reader.read()).value?.byteLength, mib);
    }
    await assert.rejects(reader.read(), /PDF too large/);
    assert.ok(cancelled);
    assert.ok(sent < 100);
  });
}

test("preview cancels oversized responses before streaming", async (t) => {
  const cancel = t.mock.fn();
  t.mock.method(globalThis, "fetch", async () => pdf(new ReadableStream({ cancel }), {
    status: 206,
    headers: { "content-range": `bytes 0-9/${50 * mib + 1}` },
  }));

  const response = await GET(new NextRequest(endpoint));
  assert.equal(response.status, 413);
  assert.equal(cancel.mock.callCount(), 1);
});

test("preview preserves range requests and bytes at the size limit", async (t) => {
  const bytes = Uint8Array.of(37, 80, 68, 70);
  const range = `bytes 0-3/${50 * mib}`;
  t.mock.method(globalThis, "fetch", async (_url: URL, init: RequestInit) => {
    assert.equal(new Headers(init.headers).get("range"), "bytes=0-3");
    return pdf(bytes, { status: 206, headers: { "content-range": range } });
  });

  const response = await GET(new NextRequest(endpoint, { headers: { range: "bytes=0-3" } }));
  assert.equal(response.status, 206);
  assert.equal(response.headers.get("content-range"), range);
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), bytes);
});

test("preview forwards a complete pdf without a declared size", async (t) => {
  const bytes = new TextEncoder().encode("%PDF-1.7\n%%EOF");
  t.mock.method(globalThis, "fetch", async () => pdf(bytes));

  const response = await GET(new NextRequest(endpoint));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/pdf");
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), bytes);
});
