import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchRecentlyModifiedFiles } from "../lib/github";

test("recents spends its commit budget on distinct revisions within each browsable repo", async (t) => {
  const push = (repo: string, payload: object) => ({
    type: "PushEvent", repo: { name: repo }, payload,
  });
  const events = [
    ...Array.from({ length: 15 }, (_, i) => push("other/demo", { head: `foreign-${i}` })),
    push("AlanaGoyal/demo", { commits: [{ sha: "shared", distinct: true }] }),
    push("alanagoyal/demo", { head: "shared" }),
    push("alanagoyal/fork", { head: "shared" }),
  ];

  const commits: string[] = [];
  const date = "2026-12-01T00:00:00Z";
  t.mock.method(globalThis, "fetch", async (input: string) => {
    const { pathname } = new URL(input);
    if (pathname.endsWith("/events")) return Response.json(events);
    if (pathname.includes("/commits/")) {
      commits.push(pathname);
      return Response.json({
        commit: { author: { date } },
        files: [{ filename: "readme", status: "modified" }],
      });
    }
    assert.ok(pathname.endsWith("/git/trees/HEAD"));
    return Response.json({ tree: [{ path: "readme", type: "blob" }] });
  });

  const files = await fetchRecentlyModifiedFiles();
  assert.deepEqual(commits.sort(), [
    "/repos/alanagoyal/demo/commits/shared",
    "/repos/alanagoyal/fork/commits/shared",
  ]);
  assert.deepEqual(files, ["demo", "fork"].map(repo => ({ repo, path: "readme", modifiedAt: date })));
});
