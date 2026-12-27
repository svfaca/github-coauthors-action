import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCoAuthoredBy,
  matchAiTool,
  isCodexBranchCommit,
  isRepoExcluded,
  orgExcludePatterns,
  aggregateStats,
} from '../src/parser.js';

test('parseCoAuthoredBy extracts multiple case-insensitive trailers', () => {
  const msg = [
    'feat: add eval pipeline',
    '',
    'Co-authored-by: Grok Bot <grokbot@users.noreply.github.com>',
    'co-authored-by: Claude <noreply@anthropic.com>',
    'Co-Authored-By: Alice Silva <alice@example.com>',
  ].join('\n');

  const trailers = parseCoAuthoredBy(msg);
  assert.equal(trailers.length, 3);
  assert.deepEqual(trailers[0], { name: 'Grok Bot', email: 'grokbot@users.noreply.github.com' });
  assert.deepEqual(trailers[1], { name: 'Claude', email: 'noreply@anthropic.com' });
  assert.deepEqual(trailers[2], { name: 'Alice Silva', email: 'alice@example.com' });
});

test('matchAiTool normalizes major AI tools', () => {
  assert.equal(matchAiTool('Grok Bot', 'grokbot@users.noreply.github.com')?.id, 'grok-bot');
  assert.equal(matchAiTool('Claude', 'noreply@anthropic.com')?.id, 'claude');
  assert.equal(matchAiTool('Copilot', 'copilot@github.com')?.id, 'github-copilot');
  assert.equal(matchAiTool('cursoragent', '')?.id, 'cursor');
  assert.equal(matchAiTool('DeepSeek', '')?.id, 'deepseek');
  assert.equal(matchAiTool('Maria Souza', 'maria@example.com'), null);
});

test('isCodexBranchCommit detects codex/ merge messages', () => {
  assert.equal(isCodexBranchCommit('Merge pull request #12 from svfaca/codex/fix-auth'), true);
  assert.equal(isCodexBranchCommit("Merge branch 'codex/refactor-ui' into main"), true);
  assert.equal(isCodexBranchCommit('feat: regular commit'), false);
});

test('isRepoExcluded supports exact and wildcard org patterns', () => {
  assert.equal(isRepoExcluded('Acme-Org/secret-repo', ['acme-org/*']), true);
  assert.equal(isRepoExcluded('svfaca/Portifolio', ['acme-org/*', 'svfaca/Portifolio']), true);
  assert.equal(isRepoExcluded('svfaca/AtenaAi', ['acme-org/*']), false);
});

test('aggregateStats deduplicates SHAs, ignores self/web-flow, and counts reviews', () => {
  const stats = aggregateStats({
    username: 'svfaca',
    userDisplayName: 'Sávio Emmanuel',
    reposScanned: 3,
    includeCodexBranches: true,
    commits: [
      {
        sha: 'aaa111',
        message: 'feat: portfolio\n\nCo-authored-by: Grok Bot <grokbot@users.noreply.github.com>\nCo-authored-by: GitHub <noreply@github.com>',
        authorLogin: 'svfaca',
        authorName: 'Sávio Emmanuel',
        authorEmail: 'savio@example.com',
        isOwnedRepo: true,
      },
      // Duplicate SHA from another repo sharing git history
      {
        sha: 'aaa111',
        message: 'feat: portfolio\n\nCo-authored-by: Grok Bot <grokbot@users.noreply.github.com>',
        authorLogin: 'svfaca',
        authorName: 'Sávio Emmanuel',
        authorEmail: 'savio@example.com',
        isOwnedRepo: true,
      },
      // Codex branch merge without explicit trailer
      {
        sha: 'bbb222',
        message: 'Merge pull request #5 from svfaca/codex/add-tests',
        authorLogin: 'svfaca',
        authorName: 'Sávio Emmanuel',
        authorEmail: 'savio@example.com',
        isOwnedRepo: true,
      },
      // Self co-author should be ignored
      {
        sha: 'ccc333',
        message: 'fix: self\n\nCo-authored-by: Sávio Emmanuel <savio@example.com>',
        authorLogin: 'svfaca',
        authorName: 'Sávio Emmanuel',
        authorEmail: 'savio@example.com',
        isOwnedRepo: true,
      },
      // Human collaborator on owned repo
      {
        sha: 'ddd444',
        message: 'feat: ui polish',
        authorLogin: 'joaovitor',
        authorName: 'João Vitor',
        authorEmail: 'joao@example.com',
        isOwnedRepo: true,
      },
    ],
    reviews: [
      { prId: 'PR_1', state: 'APPROVED', reviewerLogin: 'joaovitor' },
      { prId: 'PR_1', state: 'APPROVED', reviewerLogin: 'joaovitor' }, // duplicate
      { prId: 'PR_2', state: 'COMMENTED', reviewerLogin: 'svfaca' }, // self-review ignored
      { prId: 'PR_2', state: 'APPROVED', reviewerLogin: 'miriam' },
    ],
  });

  assert.equal(stats.totalUniqueCommits, 4);
  assert.equal(stats.aiCoauthors.length, 2);
  assert.equal(stats.aiCoauthors.find((a) => a.id === 'grok-bot')?.commits, 1);
  assert.equal(stats.aiCoauthors.find((a) => a.id === 'openai-codex')?.commits, 1);

  assert.equal(stats.collaborators.length, 2);
  const joao = stats.collaborators.find((c) => c.login === 'joaovitor');
  assert.equal(joao.commits, 1);
  assert.equal(joao.approvals, 1);
  const miriam = stats.collaborators.find((c) => c.login === 'miriam');
  assert.equal(miriam.approvals, 1);
});

test('orgExcludePatterns skips whole orgs case-insensitively before repo reads', () => {
  const patterns = orgExcludePatterns('Monest-Eng, OtherOrg');
  assert.deepEqual(patterns, ['Monest-Eng/*', 'OtherOrg/*']);
  assert.equal(isRepoExcluded('monest-eng/secret-service', patterns), true);
  assert.equal(isRepoExcluded('MONEST-ENG/another', patterns), true);
  assert.equal(isRepoExcluded('svfaca/Prospe', patterns), false);
  assert.equal(isRepoExcluded('otherorg/tool', patterns), true);
});
