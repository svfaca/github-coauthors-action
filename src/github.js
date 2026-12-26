/**
 * GitHub GraphQL + REST client using built-in Node 20 fetch.
 * Gracefully skips repositories that return 403, 404, or 409.
 */

import { isRepoExcluded } from './parser.js';

const API_BASE = 'https://api.github.com';

async function githubFetch(url, token, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'svfaca-github-coauthors-action',
      ...(options.headers || {}),
    },
  });
  return res;
}

async function graphql(token, query, variables = {}) {
  const res = await githubFetch(`${API_BASE}/graphql`, token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`GitHub GraphQL error (${res.status}): ${text.slice(0, 300)}`);
  }
  const json = await res.json();
  if (json.errors && !json.data) {
    throw new Error(`GitHub GraphQL error: ${JSON.stringify(json.errors).slice(0, 300)}`);
  }
  return json.data;
}

/**
 * Discover all accessible repositories where username is owner/collaborator/member
 * or contributed commits/PRs.
 */
export async function discoverRepositories({
  token,
  username,
  includePrivate = true,
  excludePatterns = [],
}) {
  const repoMap = new Map();
  let userDisplayName = '';

  const ownedQuery = `
    query($login: String!, $cursor: String) {
      user(login: $login) {
        name
        repositories(
          first: 100
          after: $cursor
          ownerAffiliations: [OWNER, COLLABORATOR, ORGANIZATION_MEMBER]
        ) {
          pageInfo { hasNextPage endCursor }
          nodes {
            nameWithOwner
            isPrivate
            isFork
            isEmpty
            owner { login }
          }
        }
      }
    }
  `;

  let cursor = null;
  let pages = 0;
  while (pages < 10) {
    pages += 1;
    const data = await graphql(token, ownedQuery, { login: username, cursor });
    const user = data?.user;
    if (!user) break;
    if (!userDisplayName && user.name) userDisplayName = user.name;
    const conn = user.repositories;
    for (const node of conn?.nodes || []) {
      if (!node || node.isEmpty) continue;
      if (!includePrivate && node.isPrivate) continue;
      if (isRepoExcluded(node.nameWithOwner, excludePatterns)) continue;
      repoMap.set(node.nameWithOwner.toLowerCase(), {
        nameWithOwner: node.nameWithOwner,
        isPrivate: Boolean(node.isPrivate),
        isFork: Boolean(node.isFork),
        isOwned: node.owner?.login?.toLowerCase() === username.toLowerCase(),
      });
    }
    if (!conn?.pageInfo?.hasNextPage) break;
    cursor = conn.pageInfo.endCursor;
  }

  const contribQuery = `
    query($login: String!, $cursor: String) {
      user(login: $login) {
        repositoriesContributedTo(
          first: 100
          after: $cursor
          contributionTypes: [COMMIT, PULL_REQUEST]
          includeUserRepositories: false
        ) {
          pageInfo { hasNextPage endCursor }
          nodes {
            nameWithOwner
            isPrivate
            isFork
            isEmpty
            owner { login }
          }
        }
      }
    }
  `;

  cursor = null;
  pages = 0;
  while (pages < 10) {
    pages += 1;
    try {
      const data = await graphql(token, contribQuery, { login: username, cursor });
      const conn = data?.user?.repositoriesContributedTo;
      for (const node of conn?.nodes || []) {
        if (!node || node.isEmpty) continue;
        if (!includePrivate && node.isPrivate) continue;
        if (isRepoExcluded(node.nameWithOwner, excludePatterns)) continue;
        const key = node.nameWithOwner.toLowerCase();
        if (!repoMap.has(key)) {
          repoMap.set(key, {
            nameWithOwner: node.nameWithOwner,
            isPrivate: Boolean(node.isPrivate),
            isFork: Boolean(node.isFork),
            isOwned: node.owner?.login?.toLowerCase() === username.toLowerCase(),
          });
        }
      }
      if (!conn?.pageInfo?.hasNextPage) break;
      cursor = conn.pageInfo.endCursor;
    } catch (err) {
      console.warn(`[warn] Skipping repositoriesContributedTo page: ${err.message}`);
      break;
    }
  }

  return {
    userDisplayName,
    repos: Array.from(repoMap.values()),
  };
}

/**
 * Fetch commits for a repository.
 * - For non-fork repos owned by username: fetches all commits (up to maxPages) so we capture human collaborators too.
 * - For external or forked repos: filters by author=username.
 */
export async function fetchRepoCommits({ token, repo, username, maxPages = 10 }) {
  const commits = [];
  const filterByAuthor = !repo.isOwned || repo.isFork;

  for (let page = 1; page <= maxPages; page += 1) {
    const params = new URLSearchParams({ per_page: '100', page: String(page) });
    if (filterByAuthor) params.set('author', username);

    const url = `${API_BASE}/repos/${repo.nameWithOwner}/commits?${params.toString()}`;
    let res;
    try {
      res = await githubFetch(url, token);
    } catch (err) {
      console.warn(`[warn] Network error reading commits from a repo: ${err.message}`);
      break;
    }

    if ([403, 404, 409, 422].includes(res.status)) {
      // 409 = empty repo, 403/404 = restricted/inaccessible; never log private repo names
      break;
    }
    if (!res.ok) {
      console.warn(`[warn] HTTP ${res.status} while reading commits; skipping remaining pages.`);
      break;
    }

    const items = await res.json();
    if (!Array.isArray(items) || items.length === 0) break;

    for (const item of items) {
      commits.push({
        sha: item.sha,
        message: item.commit?.message || '',
        authorLogin: item.author?.login || '',
        authorName: item.commit?.author?.name || '',
        authorEmail: item.commit?.author?.email || '',
        isOwnedRepo: repo.isOwned && !repo.isFork,
      });
    }

    if (items.length < 100) break;
  }

  return commits;
}

/**
 * Fetch PR reviews on pull requests authored by username across accessible repos.
 */
export async function fetchPrReviews({
  token,
  username,
  includePrivate = true,
  excludePatterns = [],
}) {
  const reviews = [];
  const query = `
    query($login: String!, $cursor: String) {
      user(login: $login) {
        pullRequests(
          first: 100
          after: $cursor
          orderBy: { field: CREATED_AT, direction: DESC }
        ) {
          pageInfo { hasNextPage endCursor }
          nodes {
            id
            number
            repository {
              nameWithOwner
              isPrivate
            }
            reviews(first: 50) {
              nodes {
                state
                author {
                  login
                }
              }
            }
          }
        }
      }
    }
  `;

  let cursor = null;
  let pages = 0;
  while (pages < 5) {
    pages += 1;
    try {
      const data = await graphql(token, query, { login: username, cursor });
      const conn = data?.user?.pullRequests;
      for (const pr of conn?.nodes || []) {
        if (!pr || !pr.repository) continue;
        if (!includePrivate && pr.repository.isPrivate) continue;
        if (isRepoExcluded(pr.repository.nameWithOwner, excludePatterns)) continue;

        for (const rev of pr.reviews?.nodes || []) {
          if (!rev?.author?.login) continue;
          reviews.push({
            prId: pr.id,
            prNumber: pr.number,
            repo: pr.repository.nameWithOwner,
            state: rev.state,
            reviewerLogin: rev.author.login,
          });
        }
      }
      if (!conn?.pageInfo?.hasNextPage) break;
      cursor = conn.pageInfo.endCursor;
    } catch (err) {
      console.warn(`[warn] Skipping PR reviews page: ${err.message}`);
      break;
    }
  }

  return reviews;
}
