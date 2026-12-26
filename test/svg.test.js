import test from 'node:test';
import assert from 'node:assert/strict';
import { renderSvgCard, escapeXml } from '../src/svg.js';

test('escapeXml escapes special XML characters', () => {
  assert.equal(escapeXml('A & B <C> "D" \'E\''), 'A &amp; B &lt;C&gt; &quot;D&quot; &apos;E&apos;');
});

test('renderSvgCard produces valid dark and light SVGs with escaped content', () => {
  const stats = {
    username: 'svfaca',
    totalUniqueCommits: 120,
    reposScanned: 6,
    aiCoauthors: [
      { id: 'grok-bot', label: 'Grok Bot', color: '#38bdf8', commits: 45 },
      { id: 'github-copilot', label: 'GitHub Copilot', color: '#a371f7', commits: 6 },
    ],
    collaborators: [
      { displayName: '@joao&dev', commits: 10, coauthored: 0, approvals: 2, reviews: 2, totalScore: 12 },
    ],
  };

  const dark = renderSvgCard(stats, { theme: 'dark', title: 'Co-authors & Collaborators', updatedDate: '2026-12-26' });
  const light = renderSvgCard(stats, { theme: 'light', title: 'Co-authors & Collaborators', updatedDate: '2026-12-26' });

  assert.match(dark, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(dark, /#0d1117/);
  assert.match(dark, /@joao&amp;dev/);
  assert.match(dark, /120 unique commits/);
  assert.match(dark, /Updated 2026-12-26/);
  assert.match(dark, /<\/svg>\s*$/);

  assert.match(light, /#ffffff/);
  assert.match(light, /Co-authors &amp; Collaborators/);
});
