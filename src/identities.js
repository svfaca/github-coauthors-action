/**
 * Resolve GitHub logins and profile links for AI co-authors and humans
 * whose commits are not linked to a GitHub account.
 */

export const AI_GITHUB_LOGINS = {
  'grok-bot': 'grokbot',
  claude: 'claude',
  'github-copilot': 'copilot-swe-agent',
  'openai-codex': 'codex',
  cursor: 'cursoragent',
  deepseek: 'deepseek-ai',
  chatgpt: 'openai',
  gemini: 'google-gemini',
  devin: 'devin-ai-integration[bot]',
  windsurf: 'windsurf',
  aider: 'Aider-AI',
  coderabbit: 'coderabbitai',
  lovable: 'lovable-dev',
  bolt: 'stackblitz',
  v0: 'vercel',
};

export function githubProfileUrl(login) {
  const handle = String(login || '').trim();
  if (!handle) return null;
  if (/\[bot\]$/i.test(handle)) {
    const app = handle.replace(/\[bot\]$/i, '');
    return `https://github.com/apps/${encodeURIComponent(app)}`;
  }
  return `https://github.com/${encodeURIComponent(handle)}`;
}

export function applyAiGithubIdentity(item) {
  const login = AI_GITHUB_LOGINS[item.id] || '';
  if (!login) return item;
  item.login = login;
  item.displayName = `@${login}`;
  item.profileUrl = githubProfileUrl(login);
  return item;
}

function normalizeName(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function namesRelated(commitName, profileName, login) {
  const commit = normalizeName(commitName);
  const profile = normalizeName(profileName);
  const handle = normalizeName(login);
  if (!commit) return false;
  if (profile && (profile.includes(commit) || commit.includes(profile))) return true;
  const first = commit.split(' ')[0];
  if (first && first.length >= 3 && (handle.includes(first) || profile.includes(first))) return true;
  return false;
}

async function githubJson(url, token, fetchImpl) {
  const res = await fetchImpl(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'svfaca-github-coauthors-action',
    },
  });
  if (!res.ok) return null;
  return res.json();
}

/**
 * If a collaborator has no GitHub login, look up commits by their email.
 * When those commits live on repositories owned by one account whose name
 * matches the commit author, use that owner's login.
 */
export async function resolveMissingHumanLogins(collaborators, { token, fetchImpl = fetch } = {}) {
  for (const person of collaborators || []) {
    if (person.login || !person.email || !token) continue;
    const email = String(person.email).trim();
    if (!email || /noreply\.github\.com$/i.test(email)) continue;
    try {
      const q = encodeURIComponent(`author-email:${email}`);
      const data = await githubJson(
        `https://api.github.com/search/commits?q=${q}&per_page=20`,
        token,
        fetchImpl
      );
      const owners = new Map();
      for (const item of data?.items || []) {
        const owner = item.repository?.owner?.login;
        if (!owner) continue;
        owners.set(owner, (owners.get(owner) || 0) + 1);
      }
      const ranked = [...owners.entries()].sort((a, b) => b[1] - a[1]);
      if (!ranked.length) continue;
      const [owner] = ranked[0];
      const profile = await githubJson(`https://api.github.com/users/${encodeURIComponent(owner)}`, token, fetchImpl);
      if (!profile?.login) continue;
      if (!namesRelated(person.name, profile.name, profile.login)) continue;
      person.login = profile.login;
      person.displayName = `@${profile.login}`;
      person.profileUrl = githubProfileUrl(profile.login);
    } catch {
      // Leave the collaborator without a handle; the tile falls back to a monogram.
    }
  }
}

export function assignProfileLinks(items) {
  for (const item of items || []) {
    if (item.kind === 'ai') applyAiGithubIdentity(item);
    if (item.login) {
      item.displayName = `@${item.login}`;
      item.profileUrl = githubProfileUrl(item.login);
    } else {
      item.profileUrl = null;
    }
  }
  return items;
}

/**
 * Keep only contributors whose login resolves to a real GitHub account.
 * Contributors without a login, or whose login returns 404, are dropped.
 */
export async function keepResolvedGithubProfiles(items, { token, fetchImpl = fetch } = {}) {
  const kept = [];
  for (const item of items || []) {
    const login = String(item.login || '').trim();
    if (!login) continue;
    try {
      const profile = await githubJson(
        `https://api.github.com/users/${encodeURIComponent(login)}`,
        token,
        fetchImpl
      );
      if (!profile?.login) continue;
      item.login = profile.login;
      item.displayName = `@${profile.login}`;
      item.profileUrl = githubProfileUrl(profile.login);
      kept.push(item);
    } catch {
      // Skip contributors whose GitHub account cannot be confirmed.
    }
  }
  return kept;
}
