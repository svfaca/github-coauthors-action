import test from 'node:test';
import assert from 'node:assert/strict';
import {
  START_MARKER,
  END_MARKER,
  renderSectionContent,
  replaceReadmeSection,
} from '../src/markdown.js';
import { buildUnifiedList } from '../src/rank.js';
import { assignProfileLinks } from '../src/identities.js';

const sampleStats = {
  username: 'svfaca',
  totalUniqueCommits: 50,
  reposScanned: 4,
  aiCoauthors: [
    { id: 'grok-bot', label: 'Grok Bot', color: '#38bdf8', commits: 20 },
    { id: 'claude', label: 'Claude', color: '#d97757', commits: 6 },
  ],
  collaborators: [
    { login: 'alice', displayName: '@alice', commits: 5, coauthored: 1, approvals: 2, reviews: 3, totalScore: 9 },
    { login: 'bob', displayName: '@bob', commits: 6, coauthored: 0, approvals: 0, reviews: 0, totalScore: 6 },
    { login: '', displayName: 'Israel', name: 'Israel', commits: 1, coauthored: 0, approvals: 0, reviews: 0, totalScore: 1 },
  ],
};

test('buildUnifiedList merges AI and humans by contribution count, then name', () => {
  const list = buildUnifiedList(sampleStats);
  assert.deepEqual(
    list.map((item) => [item.displayName, item.contribution]),
    [
      ['Grok Bot', 20],
      ['@alice', 9],
      ['@bob', 6],
      ['Claude', 6],
      ['Israel', 1],
    ]
  );
});

test('svg format renders clickable tiles in one unified order', () => {
  const items = assignProfileLinks(buildUnifiedList(sampleStats));
  const svgOut = renderSectionContent(sampleStats, {
    format: 'svg',
    svgDir: 'assets/coauthors',
    cardTitle: 'Co-authors & Collaborators',
    updatedDate: '2026-12-26',
    items,
  });
  assert.match(svgOut, /### Co-authors & Collaborators/);
  assert.match(svgOut, /<a href="https:\/\/github\.com\/grokbot">/);
  assert.match(svgOut, /<a href="https:\/\/github\.com\/claude">/);
  assert.match(svgOut, /<a href="https:\/\/github\.com\/alice">/);
  assert.match(svgOut, /assets\/coauthors\/tiles\/grokbot-dark\.svg/);
  assert.match(svgOut, /assets\/coauthors\/tiles\/grokbot-light\.svg/);
  assert.doesNotMatch(svgOut, /AI Co-authors/);
  assert.doesNotMatch(svgOut, /Collaborators & PR Reviewers/);
  const israelIdx = svgOut.indexOf('tiles/israel-dark.svg');
  assert.ok(israelIdx !== -1);
  const beforeIsrael = svgOut.slice(Math.max(0, israelIdx - 80), israelIdx);
  assert.doesNotMatch(beforeIsrael, /<a href=/);
  const grok = svgOut.indexOf('@grokbot') === -1 ? svgOut.indexOf('grokbot-dark') : svgOut.indexOf('grokbot-dark');
  const alice = svgOut.indexOf('alice-dark');
  const bob = svgOut.indexOf('bob-dark');
  const claude = svgOut.indexOf('tiles/claude-dark');
  assert.ok(grok < alice && alice < bob && bob < claude);
});

test('markdown format uses one unified table sorted by contributions', () => {
  const items = assignProfileLinks(buildUnifiedList(sampleStats));
  const mdOut = renderSectionContent(sampleStats, { format: 'markdown', updatedDate: '2026-12-26', items });
  assert.doesNotMatch(mdOut, /AI Co-authors/);
  assert.doesNotMatch(mdOut, /Collaborators & PR Reviewers/);
  const grok = mdOut.indexOf('@grokbot');
  const alice = mdOut.indexOf('@alice');
  const bob = mdOut.indexOf('@bob');
  const claude = mdOut.indexOf('@claude');
  assert.ok(grok !== -1 && alice > grok && bob > alice && claude > bob);
});

test('replaceReadmeSection replaces only content between markers', () => {
  const readme = `# Hi\n\n${START_MARKER}\nold stuff\n${END_MARKER}\n\nFooter`;
  const updated = replaceReadmeSection(readme, 'NEW CONTENT');
  assert.equal(updated, `# Hi\n\n${START_MARKER}\nNEW CONTENT\n${END_MARKER}\n\nFooter`);
});

test('replaceReadmeSection throws when markers are missing', () => {
  assert.throws(() => replaceReadmeSection('# No markers here', 'x'), /Could not find/);
});
