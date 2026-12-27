/**
 * Parsing, normalization, deduplication, and aggregation for commits & PR reviews.
 */

export const AI_TOOLS = [
  {
    id: 'grok-bot',
    label: 'Grok Bot',
    color: '#38bdf8',
    patterns: [/\bgrok[\s_-]?bot\b/i, /grokbot@users\.noreply\.github\.com/i],
  },
  {
    id: 'claude',
    label: 'Claude',
    color: '#d97757',
    patterns: [/\bclaude\b/i, /\banthropic\b/i, /noreply@anthropic\.com/i],
  },
  {
    id: 'github-copilot',
    label: 'GitHub Copilot',
    color: '#a371f7',
    patterns: [/\bcopilot\b/i, /copilot-swe-agent/i, /github-copilot/i],
  },
  {
    id: 'openai-codex',
    label: 'OpenAI Codex',
    color: '#10a37f',
    patterns: [/\bcodex\b/i, /openai-codex/i],
  },
  {
    id: 'cursor',
    label: 'Cursor',
    color: '#58a6ff',
    patterns: [/\bcursor\b/i, /cursoragent/i, /cursor-agent/i],
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    color: '#4d6bfe',
    patterns: [/\bdeepseek\b/i],
  },
  {
    id: 'chatgpt',
    label: 'ChatGPT',
    color: '#19c37d',
    patterns: [/\bchatgpt\b/i, /\bopenai\b/i],
  },
  {
    id: 'gemini',
    label: 'Gemini / Jules',
    color: '#4285f4',
    patterns: [/\bgemini\b/i, /\bjules\b/i, /google-labs-jules/i],
  },
  {
    id: 'devin',
    label: 'Devin',
    color: '#2dd4bf',
    patterns: [/\bdevin\b/i, /devin-ai-integration/i],
  },
  {
    id: 'windsurf',
    label: 'Windsurf',
    color: '#06b6d4',
    patterns: [/\bwindsurf\b/i, /\bcodeium\b/i],
  },
  {
    id: 'aider',
    label: 'Aider',
    color: '#22c55e',
    patterns: [/\baider\b/i],
  },
  {
    id: 'coderabbit',
    label: 'CodeRabbit',
    color: '#f97316',
    patterns: [/\bcoderabbit\b/i, /coderabbitai/i],
  },
  {
    id: 'lovable',
    label: 'Lovable',
    color: '#ec4899',
    patterns: [/\blovable\b/i, /gpt-engineer/i],
  },
  {
    id: 'bolt',
    label: 'Bolt',
    color: '#eab308',
    patterns: [/\bbolt\.new\b/i, /\bstackblitz\b/i],
  },
  {
    id: 'v0',
    label: 'v0',
    color: '#a1a1aa',
    patterns: [/\bv0\.dev\b/i, /\bvercel-v0\b/i, /^v0$/i],
  },
];

const IGNORED_COAUTHORS = [
  /^github$/i,
  /^web-flow$/i,
  /^github-actions(\[bot\])?$/i,
  /^dependabot(\[bot\])?$/i,
  /^renovate(\[bot\])?$/i,
  /^vercel(\[bot\])?$/i,
];

const IGNORED_EMAILS = [
  /^noreply@github\.com$/i,
  /^(?:\d+\+)?web-flow@users\.noreply\.github\.com$/i,
  /^(?:\d+\+)?github-actions\[bot\]@users\.noreply\.github\.com$/i,
  /^(?:\d+\+)?dependabot\[bot\]@users\.noreply\.github\.com$/i,
];

/**
 * Check if a repo matches any pattern in exclude_repos (owner/repo or owner/*).
 */

/**
 * Turn a comma-separated list of org logins into owner/* exclude patterns.
 * Matching is case-insensitive and happens before commit or pull-request reads.
 */
export function orgExcludePatterns(excludeOrgs = '') {
  return String(excludeOrgs || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((org) => `${org.replace(/\/+$/, '')}/*`);
}

export function isRepoExcluded(nameWithOwner, excludePatterns = []) {
  const target = String(nameWithOwner || '').toLowerCase();
  for (const raw of excludePatterns) {
    const pattern = String(raw || '').trim().toLowerCase();
    if (!pattern) continue;
    if (pattern.endsWith('/*')) {
      const prefix = pattern.slice(0, -1); // "owner/"
      if (target.startsWith(prefix)) return true;
    } else if (target === pattern) {
      return true;
    }
  }
  return false;
}

/**
 * Parse Co-authored-by trailers from a commit message.
 * Returns array of { name, email }.
 */
export function parseCoAuthoredBy(message) {
  if (!message || typeof message !== 'string') return [];
  const results = [];
  const regex = /^co-authored-by:\s*(.+)$/gim;
  let match;
  while ((match = regex.exec(message)) !== null) {
    const raw = match[1].trim();
    if (!raw) continue;
    const emailMatch = raw.match(/^(.*?)<([^>]+)>$/);
    if (emailMatch) {
      const name = emailMatch[1].trim();
      const email = emailMatch[2].trim();
      if (name || email) {
        results.push({ name: name || email.split('@')[0], email });
      }
    } else {
      results.push({ name: raw, email: '' });
    }
  }
  return results;
}

/**
 * Match a name/email against known AI tools.
 * Returns { id, label, color } or null.
 */
export function matchAiTool(name = '', email = '') {
  const combined = `${name} ${email}`.trim();
  if (!combined) return null;
  for (const tool of AI_TOOLS) {
    for (const pattern of tool.patterns) {
      if (pattern.test(combined)) {
        return { id: tool.id, label: tool.label, color: tool.color };
      }
    }
  }
  return null;
}

/**
 * Check if a commit message indicates an OpenAI Codex branch merge.
 */
export function isCodexBranchCommit(message) {
  if (!message || typeof message !== 'string') return false;
  return (
    /Merge pull request #\d+ from [^\s/]+\/codex\//i.test(message) ||
    /Merge (?:remote-tracking )?branch ['"]?(?:origin\/)?codex\//i.test(message)
  );
}

/**
 * Check if a co-author or contributor should be ignored (GitHub web-flow, infra bots).
 */
export function isIgnoredActor(name = '', email = '', login = '') {
  const n = String(name || '').trim();
  const e = String(email || '').trim();
  const l = String(login || '').trim();
  if (IGNORED_EMAILS.some((re) => re.test(e))) return true;
  if (n && IGNORED_COAUTHORS.some((re) => re.test(n))) return true;
  if (l && IGNORED_COAUTHORS.some((re) => re.test(l))) return true;
  return false;
}

/**
 * Check if an identity belongs to the target user (self-attribution).
 */
export function isSelfIdentity(identity, selfSet) {
  const checks = [identity.login, identity.name, identity.email]
    .map((v) => String(v || '').trim().toLowerCase())
    .filter(Boolean);
  for (const c of checks) {
    if (selfSet.has(c)) return true;
    // Match GitHub noreply emails like 12345+username@users.noreply.github.com
    const noreplyMatch = c.match(/^(?:\d+\+)?([^@]+)@users\.noreply\.github\.com$/);
    if (noreplyMatch && selfSet.has(noreplyMatch[1])) return true;
  }
  return false;
}

/**
 * Normalize a human collaborator key so same person isn't duplicated.
 */
function humanKey({ login, name, email }) {
  if (login) return `login:${login.toLowerCase()}`;
  if (email) {
    const noreply = email.toLowerCase().match(/^(?:\d+\+)?([^@]+)@users\.noreply\.github\.com$/);
    if (noreply) return `login:${noreply[1]}`;
    return `email:${email.toLowerCase()}`;
  }
  return `name:${String(name || 'unknown').trim().toLowerCase()}`;
}

/**
 * Aggregate commits and PR reviews into deduplicated stats.
 */
export function aggregateStats({
  username,
  userDisplayName = '',
  commits = [],
  reviews = [],
  includeCodexBranches = true,
  reposScanned = 0,
}) {
  const selfSet = new Set([username.toLowerCase()]);
  if (userDisplayName) selfSet.add(userDisplayName.toLowerCase());

  // First pass: collect user's own commit emails/names so we don't self-attribute
  for (const c of commits) {
    if (c.authorLogin && c.authorLogin.toLowerCase() === username.toLowerCase()) {
      if (c.authorEmail) selfSet.add(c.authorEmail.toLowerCase());
      if (c.authorName) selfSet.add(c.authorName.toLowerCase());
    }
  }

  const seenShas = new Set();
  const aiMap = new Map();
  const humanMap = new Map();

  let totalUniqueCommits = 0;
  let userCommits = 0;

  function addAi(tool, sha) {
    if (!aiMap.has(tool.id)) {
      aiMap.set(tool.id, { id: tool.id, label: tool.label, color: tool.color, commits: new Set() });
    }
    aiMap.get(tool.id).commits.add(sha);
  }

  function getOrCreateHuman({ login = '', name = '', email = '' }) {
    const key = humanKey({ login, name, email });
    if (!humanMap.has(key)) {
      humanMap.set(key, {
        key,
        login: login || '',
        name: name || login || email.split('@')[0] || 'Unknown',
        email: email || '',
        commits: 0,
        coauthored: 0,
        approvals: 0,
        reviews: 0,
      });
    } else if (login && !humanMap.get(key).login) {
      humanMap.get(key).login = login;
    }
    return humanMap.get(key);
  }

  for (const c of commits) {
    if (!c.sha || seenShas.has(c.sha)) continue;
    seenShas.add(c.sha);
    totalUniqueCommits += 1;

    const authoredByUser = isSelfIdentity(
      { login: c.authorLogin, name: c.authorName, email: c.authorEmail },
      selfSet
    );

    if (authoredByUser) {
      userCommits += 1;
      const trailers = parseCoAuthoredBy(c.message);
      let foundAiOnCommit = false;

      for (const t of trailers) {
        if (isIgnoredActor(t.name, t.email)) continue;
        if (isSelfIdentity({ name: t.name, email: t.email }, selfSet)) continue;

        const ai = matchAiTool(t.name, t.email);
        if (ai) {
          addAi(ai, c.sha);
          foundAiOnCommit = true;
        } else {
          const human = getOrCreateHuman({ name: t.name, email: t.email });
          human.coauthored += 1;
        }
      }

      if (includeCodexBranches && !foundAiOnCommit && isCodexBranchCommit(c.message)) {
        const codex = AI_TOOLS.find((t) => t.id === 'openai-codex');
        addAi(codex, c.sha);
      }
    } else if (c.isOwnedRepo) {
      // Another contributor committed directly to one of username's repos
      if (isIgnoredActor(c.authorName, c.authorEmail, c.authorLogin)) continue;
      const ai = matchAiTool(c.authorName || c.authorLogin, c.authorEmail);
      if (ai) {
        addAi(ai, c.sha);
      } else {
        const human = getOrCreateHuman({
          login: c.authorLogin,
          name: c.authorName,
          email: c.authorEmail,
        });
        human.commits += 1;
      }
    }
  }

  // Aggregate PR reviews (deduplicated per reviewer per PR)
  const seenPrReviews = new Set();
  for (const r of reviews) {
    const login = String(r.reviewerLogin || '').trim();
    if (!login) continue;
    if (isIgnoredActor(login, '', login)) continue;
    if (isSelfIdentity({ login }, selfSet)) continue;

    const state = String(r.state || '').toUpperCase();
    if (!['APPROVED', 'CHANGES_REQUESTED', 'COMMENTED'].includes(state)) continue;

    const prKey = `${r.prId || r.repo + '#' + r.prNumber}:${login.toLowerCase()}:${state}`;
    if (seenPrReviews.has(prKey)) continue;
    seenPrReviews.add(prKey);

    const human = getOrCreateHuman({ login, name: login });
    if (state === 'APPROVED') {
      human.approvals += 1;
      human.reviews += 1;
    } else {
      human.reviews += 1;
    }
  }

  const aiCoauthors = Array.from(aiMap.values())
    .map((a) => ({
      id: a.id,
      label: a.label,
      color: a.color,
      commits: a.commits.size,
    }))
    .sort((a, b) => b.commits - a.commits || a.label.localeCompare(b.label));

  const collaborators = Array.from(humanMap.values())
    .map((h) => ({
      ...h,
      displayName: h.login ? `@${h.login}` : h.name,
      totalScore: h.commits + h.coauthored + h.reviews,
    }))
    .filter((h) => h.totalScore > 0)
    .sort((a, b) => b.totalScore - a.totalScore || a.displayName.localeCompare(b.displayName));

  return {
    username,
    totalUniqueCommits,
    userCommits,
    reposScanned,
    aiCoauthors,
    collaborators,
  };
}
