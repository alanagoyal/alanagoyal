import { wifiFetch } from "@/lib/wifi";
import type { fetchRepoTree, RecentlyModifiedFile } from "@/lib/github";

const CACHE_TTL_REPOS = 5 * 60 * 1000; // 5 minutes

export type GitHubTreeItem = Awaited<ReturnType<typeof fetchRepoTree>>[number];

export type GitHubRecentFile = RecentlyModifiedFile;

interface GitHubClientCache {
  repos: string[] | null;
  reposFetchedAt: number;
  repoTrees: Record<string, GitHubTreeItem[]>;
  fileContents: Map<string, Promise<string>>;
}

const cache: GitHubClientCache = {
  repos: null,
  reposFetchedAt: 0,
  repoTrees: Object.create(null),
  fileContents: new Map(),
};
let repoListRequest: Promise<string[]> | null = null;
const repoTreeRequests = new Map<string, Promise<GitHubTreeItem[]>>();
let prefetchAllRepoTreesRequest: Promise<void> | null = null;

interface FetchJsonOptions {
  signal?: AbortSignal;
  errorMessage: string;
  notFoundMessage?: string;
}

async function fetchGitHubJson<T>(url: string, options: FetchJsonOptions): Promise<T> {
  const { signal, errorMessage, notFoundMessage } = options;
  const response = await wifiFetch(url, { signal });
  if (!response.ok) {
    if (response.status === 404 && notFoundMessage) {
      throw new Error(notFoundMessage);
    }
    throw new Error(errorMessage);
  }
  return (await response.json()) as T;
}

export async function fetchGitHubRepos(): Promise<string[]> {
  if (cache.repos && Date.now() - cache.reposFetchedAt < CACHE_TTL_REPOS) {
    return cache.repos;
  }

  if (!repoListRequest) {
    repoListRequest = fetchGitHubJson<{ repos?: string[] }>("/api/github?type=repos", {
      errorMessage: "Failed to fetch repos",
    })
      .then((data) => {
        cache.repos = data.repos ?? [];
        cache.reposFetchedAt = Date.now();
        return cache.repos;
      })
      .catch(() => cache.repos ?? [])
      .finally(() => {
        repoListRequest = null;
      });
  }
  return repoListRequest;
}

export async function fetchGitHubRepoTree(repo: string): Promise<GitHubTreeItem[]> {
  if (cache.repoTrees[repo]) {
    return cache.repoTrees[repo];
  }

  const inFlight = repoTreeRequests.get(repo);
  if (inFlight) return inFlight;

  const request = (async () => {
    try {
      const data = await fetchGitHubJson<{ tree?: GitHubTreeItem[] }>(
        `/api/github?type=tree&repo=${encodeURIComponent(repo)}`,
        { errorMessage: "Failed to fetch tree" }
      );
      const tree = data.tree ?? [];
      cache.repoTrees[repo] = tree;
      return tree;
    } catch {
      return [];
    } finally {
      repoTreeRequests.delete(repo);
    }
  })();

  repoTreeRequests.set(repo, request);
  return request;
}

async function runPrefetchAllRepoTrees(): Promise<void> {
  const repos = await fetchGitHubRepos();
  const concurrency = 6;
  let i = 0;

  async function next(): Promise<void> {
    while (i < repos.length) {
      const repo = repos[i++];
      await fetchGitHubRepoTree(repo);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, repos.length) }, () => next()));
}

export function fetchGitHubFileContent(repo: string, path: string): Promise<string> {
  const cacheKey = `${repo}/${path}`;
  const cached = cache.fileContents.get(cacheKey);
  if (cached) return cached;

  const request = fetchGitHubJson<{ content?: string }>(
    `/api/github?type=file&repo=${encodeURIComponent(repo)}&path=${encodeURIComponent(path)}`,
    {
      errorMessage: "Failed to fetch file",
      notFoundMessage: "File not found",
    }
  )
    .then((data) => data.content ?? "")
    .catch((error) => {
      cache.fileContents.delete(cacheKey);
      throw error;
    });

  cache.fileContents.set(cacheKey, request);
  return request;
}

export async function fetchGitHubFileContentOrNull(
  repo: string,
  path: string
): Promise<string | null> {
  try {
    return await fetchGitHubFileContent(repo, path);
  } catch (error) {
    if (error instanceof Error && error.message === "File not found") {
      return null;
    }
    throw error;
  }
}

export function getCachedRepoTrees(): Record<string, GitHubTreeItem[]> {
  return cache.repoTrees;
}

export async function prefetchAllRepoTrees(): Promise<void> {
  if (!prefetchAllRepoTreesRequest) {
    prefetchAllRepoTreesRequest = runPrefetchAllRepoTrees().finally(() => {
      prefetchAllRepoTreesRequest = null;
    });
  }
  await prefetchAllRepoTreesRequest;
}

export async function fetchGitHubRecentFiles(signal?: AbortSignal): Promise<GitHubRecentFile[]> {
  const data = await fetchGitHubJson<{ files?: GitHubRecentFile[] }>(
    "/api/github?type=recent-files",
    {
      signal,
      errorMessage: "Failed to fetch recent files",
    }
  );
  return data.files ?? [];
}
