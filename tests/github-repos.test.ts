import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchUserRepos, getRepoNames } from "../lib/github";

test("concurrent repository requests share pagination, retry failures and cache complete lists", async (t) => {
  const first = "https://api.github.com/users/alanagoyal/repos?sort=updated&per_page=100";
  const second = first + "&page=2";
  const third = first + "&page=3";
  const requests: string[] = [];
  let failSecondPage = true;
  const names = Array.from({ length: 201 }, (_, index) => `repo-${index}`);
  t.mock.method(globalThis, "fetch", async (url: string) => {
    requests.push(url);
    const page = [first, second, third].indexOf(url);
    assert.ok(page >= 0);
    if (page === 1 && failSecondPage) return new Response(null, { status: 503 });
    const links = [
      `<${third}>; rel="last", <${second}>; rel="next"`,
      `<${third}>; rel="next", <${first}>; rel="prev"`,
      `<${second}>; rel="prev"`,
    ];
    return Response.json(names.slice(page * 100, (page + 1) * 100).map(name => ({ name })), {
      headers: { link: links[page] },
    });
  });

  const burst = () => Array.from({ length: 12 }, () => fetchUserRepos());
  await Promise.all(burst().map(request => assert.rejects(request, /503/)));
  failSecondPage = false;
  const results = await Promise.all(burst());
  for (const repos of results) assert.deepEqual(getRepoNames(repos), names);
  assert.deepEqual(getRepoNames(await fetchUserRepos()), names);
  assert.deepEqual(requests, [first, second, first, second, third]);
});
