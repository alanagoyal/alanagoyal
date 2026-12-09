import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchRecentlyModifiedFiles } from "../lib/github";

test("the newest 50 files are independent of commit response order", async (t) => {
  const paths = Array.from({ length: 50 }, (_, i) => `file-${String(i).padStart(2, "0")}`);
  const dates = {
    old: "2026-12-01T00:00:00Z",
    middle: "2026-12-02T00:00:00Z",
    tied: "2026-12-02T00:00:00Z",
    newest: "2026-12-03T00:00:00Z",
  };
  type Revision = keyof typeof dates;
  const revisions: Revision[] = ["newest", "middle", "tied", "old"];
  const pending = new Map<string, (response: Response) => void>();
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  t.mock.method(globalThis, "fetch", async (input: string) => {
    const { pathname } = new URL(input);
    if (pathname.endsWith("/events")) {
      return Response.json(revisions.map(head => ({
        type: "PushEvent", repo: { name: "alanagoyal/demo" }, payload: { head },
      })));
    }
    if (pathname.includes("/commits/")) {
      return new Promise<Response>(resolve => pending.set(pathname.split("/").pop()!, resolve));
    }
    if (pathname.endsWith("/git/trees/HEAD")) {
      return Response.json({ tree: ["readme", ...paths].map(path => ({ path, type: "blob" })) });
    }
    throw new Error(`unexpected github request: ${pathname}`);
  });

  for (const order of [revisions.slice().reverse(), revisions]) {
    now += 16 * 60 * 1000;
    const result = fetchRecentlyModifiedFiles();
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(pending.size, 4);
    for (const revision of order) {
      let filenames = ["readme"];
      if (revision === "middle") filenames = paths.slice(1);
      if (revision === "tied") filenames = paths.slice(0, 1);
      pending.get(revision)!(Response.json({
        commit: { author: { date: dates[revision] } },
        files: filenames.map(filename => ({ filename, status: "modified" })),
      }));
      pending.delete(revision);
      await new Promise<void>(resolve => setImmediate(resolve));
    }
    const files = await result;
    assert.deepEqual(files[0], { repo: "demo", path: "readme", modifiedAt: dates.newest });
    assert.deepEqual(files.slice(1).map(file => file.path), paths.slice(0, 49));
  }
});
