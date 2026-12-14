import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchRepoTree } from "../lib/github";

test("a cold repository tree takes one request and a repeat takes none", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async (url: string) => {
    assert.equal(url, "https://api.github.com/repos/alanagoyal/demo/git/trees/HEAD?recursive=1");
    return Response.json({ tree: [
      { path: "src", type: "tree" },
      { path: "src/index.ts", type: "blob" },
    ] });
  });

  const expected = [
    { name: "src", type: "dir", path: "src" },
    { name: "index.ts", type: "file", path: "src/index.ts" },
  ];
  assert.deepEqual(await fetchRepoTree("demo"), expected);
  assert.deepEqual(await fetchRepoTree("demo"), expected);
  assert.equal(fetchMock.mock.callCount(), 1);
});

test("overlapping tree reads share one request per repository and retry after failure", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.includes("/unavailable/")) return new Response(null, { status: 503 });
    const repo = new URL(url).pathname.split("/")[3];
    return Response.json({ tree: [{ path: repo, type: "blob" }] });
  });

  const reads = Array.from({ length: 12 }, () => fetchRepoTree("shared"));
  const [other, ...shared] = await Promise.all([fetchRepoTree("other"), ...reads]);
  assert.equal(fetchMock.mock.callCount(), 2);
  assert.equal(other[0].path, "other");
  for (const result of shared) assert.equal(result[0].path, "shared");

  const failures = await Promise.allSettled([fetchRepoTree("unavailable"), fetchRepoTree("unavailable")]);
  for (const failure of failures) {
    assert.equal(failure.status, "rejected");
    assert.match(failure.reason.message, /503/);
  }
  assert.equal(fetchMock.mock.callCount(), 3);

  fetchMock.mock.mockImplementation(async () => Response.json({ tree: [] }));
  assert.deepEqual(await fetchRepoTree("unavailable"), []);
  assert.deepEqual(await fetchRepoTree("unavailable"), []);
  assert.equal(fetchMock.mock.callCount(), 4);
});
