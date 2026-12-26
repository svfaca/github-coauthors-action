import test from 'node:test';
import assert from 'node:assert/strict';
import {
  START_MARKER,
  END_MARKER,
  renderSectionContent,
  replaceReadmeSection,
} from '../src/markdown.js';

const sampleStats = {
  username: 'svfaca',
  totalUniqueCommits: 50,
  reposScanned: 4,
  aiCoauthors: [{ id: 'grok-bot', label: 'Grok Bot', color: '#38bdf8', commits: 20 }],
  collaborators: [{ displayName: '@alice', commits: 5, coauthored: 1, approvals: 2, reviews: 3, totalScore: 9 }],
};

test('renderSectionContent supports svg, markdown, and both', () => {
  const svgOut = renderSectionContent(sampleStats, { format: 'svg', svgDir: 'assets/coauthors' });
  assert.match(svgOut, /<picture>/);
  assert.match(svgOut, /assets\/coauthors\/coauthors-dark\.svg/);
  assert.match(svgOut, /assets\/coauthors\/coauthors-light\.svg/);

  const mdOut = renderSectionContent(sampleStats, { format: 'markdown', updatedDate: '2026-12-26' });
  assert.match(mdOut, /\| Grok Bot \| 20 \|/);
  assert.match(mdOut, /\| @alice \| 6 \| 2 \| 3 \|/);

  const bothOut = renderSectionContent(sampleStats, { format: 'both', updatedDate: '2026-12-26' });
  assert.match(bothOut, /<picture>/);
  assert.match(bothOut, /\| Grok Bot \| 20 \|/);
});

test('replaceReadmeSection replaces only content between markers', () => {
  const readme = `# Hi\n\n${START_MARKER}\nold stuff\n${END_MARKER}\n\nFooter`;
  const updated = replaceReadmeSection(readme, 'NEW CONTENT');
  assert.equal(updated, `# Hi\n\n${START_MARKER}\nNEW CONTENT\n${END_MARKER}\n\nFooter`);
});

test('replaceReadmeSection throws when markers are missing', () => {
  assert.throws(() => replaceReadmeSection('# No markers here', 'x'), /Could not find/);
});
