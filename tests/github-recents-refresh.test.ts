import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchRecentlyModifiedFiles } from "../lib/github";

test("overlapping recents reads share the refresh and retry after an upstream error", async (t) => {
  const events = Array.from({ length: 15 }, (_, i) => ({
    type: "PushEvent",
    repo: { name: "alanagoyal/demo" },
    payload: { head: String(i) },
  }));
  const date = "2026-12-01T00:00:00Z";
  let fail = true;
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  const requests = t.mock.method(globalThis, "fetch", async (input: string) => {
    const { pathname } = new URL(input);
    if (pathname.endsWith("/events")) {
      return fail ? new Response(null, { status: 503 }) : Response.json(events);
    }
    if (pathname.includes("/commits/")) {
      return Response.json({
        commit: { author: { date } },
        files: [{ filename: "readme", status: "modified" }],
      });
    }
    assert.ok(pathname.endsWith("/git/trees/HEAD"));
    return Response.json({ tree: [{ path: "readme", type: "blob" }] });
  });

  const burst = () => Promise.all(Array.from({ length: 4 }, () => fetchRecentlyModifiedFiles()));
  assert.deepEqual(await burst(), [[], [], [], []]);
  const failedRequests = requests.mock.callCount();

  fail = false;
  const expected = [{ repo: "demo", path: "readme", modifiedAt: date }];
  for (const result of await burst()) assert.deepEqual(result, expected);
  assert.equal(requests.mock.callCount() - failedRequests, 17, "cold burst");
  assert.equal(failedRequests, 1, "failed burst");

  assert.deepEqual(await fetchRecentlyModifiedFiles(), expected);
  assert.equal(requests.mock.callCount(), 18, "warm read");
  now += 16 * 60 * 1000;
  for (const result of await burst()) assert.deepEqual(result, expected);
  assert.equal(requests.mock.callCount(), 34, "expired recents with a warm tree");
});
