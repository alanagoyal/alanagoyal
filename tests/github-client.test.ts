import assert from "node:assert/strict";
import { test } from "node:test";
import {
  fetchGitHubFileContent,
  fetchGitHubFileContentOrNull,
  fetchGitHubRepos,
  fetchGitHubRepoTree,
  getCachedRepoTrees,
} from "../lib/github-client";

test("overlapping repo list reads share cold loads and expired-cache retries", async (t) => {
  let now = 0;
  let response: () => Response = () => Response.json({ repos: ["first"] });
  const fetch = t.mock.method(globalThis, "fetch", async (url: string) => {
    assert.equal(url, "/api/github?type=repos");
    return response();
  });
  t.mock.method(Date, "now", () => now);

  const readTogether = () => Promise.all(Array.from({ length: 3 }, () => fetchGitHubRepos()));
  assert.deepEqual(await readTogether(), [["first"], ["first"], ["first"]]);
  assert.equal(fetch.mock.callCount(), 1);

  now += 5 * 60 * 1000 - 1;
  assert.deepEqual(await fetchGitHubRepos(), ["first"]);
  assert.equal(fetch.mock.callCount(), 1);

  now += 1;
  response = () => new Response(null, { status: 503 });
  assert.deepEqual(await readTogether(), [["first"], ["first"], ["first"]]);
  assert.equal(fetch.mock.callCount(), 2);

  response = () => Response.json({ repos: [] });
  assert.deepEqual(await readTogether(), [[], [], []]);
  assert.deepEqual(await fetchGitHubRepos(), []);
  assert.equal(fetch.mock.callCount(), 3);
});

test("file readers share pending requests per repository and path, including empty files", async (t) => {
  const urls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    urls.push(url);
    const query = new URL(url, "https://example.org").searchParams;
    const content = query.get("path") === "empty" ? "" : query.get("repo");
    return Response.json({ content });
  });

  const reads = Array.from({ length: 10 }, () => fetchGitHubFileContent("one", "a b.md"));
  assert.deepEqual(await Promise.all([
    ...reads,
    fetchGitHubFileContentOrNull("one", "a b.md"),
    fetchGitHubFileContent("two", "a b.md"),
    fetchGitHubFileContent("one", "empty"),
  ]), [...Array(11).fill("one"), "two", ""]);
  assert.equal(await fetchGitHubFileContent("one", "empty"), "");
  assert.deepEqual(urls, [
    "/api/github?type=file&repo=one&path=a%20b.md",
    "/api/github?type=file&repo=two&path=a%20b.md",
    "/api/github?type=file&repo=one&path=empty",
  ]);
});

test("shared file failures preserve caller error handling and allow retries", async (t) => {
  let status = 404;
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ content: "recovered" }, { status })
  );
  const read = () => fetchGitHubFileContent("retry", "readme");
  const readOrNull = () => fetchGitHubFileContentOrNull("retry", "readme");

  await Promise.all([
    assert.rejects(read(), /File not found/),
    readOrNull().then((value) => assert.equal(value, null)),
  ]);
  status = 503;
  await Promise.all([
    assert.rejects(read(), /Failed to fetch file/),
    assert.rejects(readOrNull(), /Failed to fetch file/),
  ]);
  status = 200;
  assert.equal(await readOrNull(), "recovered");
  assert.equal(await read(), "recovered");
  assert.equal(fetch.mock.callCount(), 3);
});

test("finder caches repository names that overlap with object properties", async (t) => {
  const repos = ["constructor", "toString", "__proto__"];
  const fetch = t.mock.method(globalThis, "fetch", async (url: string) => {
    const repo = new URL(url, "https://example.org").searchParams.get("repo");
    return Response.json({ tree: [{ path: repo + ".md", type: "blob" }] });
  });

  for (const repo of repos) {
    const expected = [{ path: repo + ".md", type: "blob" }];
    assert.deepEqual(await fetchGitHubRepoTree(repo), expected);
    assert.deepEqual(await fetchGitHubRepoTree(repo), expected);
    assert.ok(Object.keys(getCachedRepoTrees()).includes(repo));
  }
  assert.equal(fetch.mock.callCount(), repos.length);
});
