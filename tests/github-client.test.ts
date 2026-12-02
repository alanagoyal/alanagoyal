import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchGitHubRepos } from "../lib/github-client";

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
