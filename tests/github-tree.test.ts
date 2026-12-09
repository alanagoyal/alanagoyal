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
