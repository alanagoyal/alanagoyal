import assert from "node:assert/strict";
import { test } from "node:test";
import { NextRequest } from "next/server";
import { GET } from "../app/api/github/route";

function readFile(path: string) {
  const url = new URL("https://example.org/api/github");
  url.search = new URLSearchParams({ type: "file", repo: "demo", path }).toString();
  return GET(new NextRequest(url));
}

test("file reads preserve literal path segments through both urls", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async (url: string) => {
    const expected = "https://api.github.com/repos/alanagoyal/demo/contents/%20notes/a%23b%3Fc%2520%C3%A9.md%20";
    if (new URL(url).href !== expected) return new Response(null, { status: 404 });
    return Response.json({ encoding: "base64", content: Buffer.from("café").toString("base64") });
  });

  const response = await readFile(" notes/a#b?c%20é.md ");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { content: "café" });
  assert.equal(fetch.mock.callCount(), 1);
});

test("two reads of an empty file need one upstream request", async (t) => {
  const download = "https://example.org/empty";
  const fetch = t.mock.method(globalThis, "fetch", async (url: string) =>
    url === download
      ? new Response("")
      : Response.json({ encoding: "base64", content: "", download_url: download })
  );

  for (let i = 0; i < 2; i++) {
    assert.deepEqual(await (await readFile("empty")).json(), { content: "" });
  }
  assert.equal(fetch.mock.callCount(), 1);
});

test("a failed large-file download can be retried and the recovered text is cached", async (t) => {
  const download = "https://example.org/large";
  let status = 503;
  const fetch = t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url !== download) return Response.json({ encoding: "none", download_url: download });
    return new Response(status === 200 ? "document" : "unavailable", { status });
  });

  assert.equal((await readFile("large")).status, 500);
  status = 404;
  assert.equal((await readFile("large")).status, 404);
  status = 200;
  for (let i = 0; i < 2; i++) {
    assert.deepEqual(await (await readFile("large")).json(), { content: "document" });
  }
  assert.equal(fetch.mock.callCount(), 6);
});
