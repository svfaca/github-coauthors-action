import test from 'node:test';
import assert from 'node:assert/strict';
import { renderSvgCard, escapeXml, initials } from '../src/svg.js';
import { fetchAvatarDataUri, attachCollaboratorAvatars } from '../src/avatars.js';

const tinyPng =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

test('escapeXml escapes special XML characters', () => {
  assert.equal(escapeXml('A & B <C> "D" \'E\''), 'A &amp; B &lt;C&gt; &quot;D&quot; &apos;E&apos;');
});

test('initials builds a monogram for contributors without a GitHub handle', () => {
  assert.equal(initials('Israel'), 'IS');
  assert.equal(initials('João Vitor'), 'JV');
  assert.equal(initials('@alice'), 'AL');
});

test('renderSvgCard uses circular avatars and no progress bars', () => {
  const stats = {
    username: 'svfaca',
    totalUniqueCommits: 120,
    reposScanned: 6,
    aiCoauthors: [
      { id: 'grok-bot', label: 'Grok Bot', color: '#38bdf8', commits: 45 },
      { id: 'claude', label: 'Claude', color: '#d97757', commits: 12 },
      { id: 'github-copilot', label: 'GitHub Copilot', color: '#a371f7', commits: 6 },
      { id: 'openai-codex', label: 'OpenAI Codex', color: '#10a37f', commits: 4 },
    ],
    collaborators: [
      {
        login: 'joao',
        displayName: '@joao&dev',
        commits: 10,
        coauthored: 0,
        approvals: 2,
        reviews: 2,
        totalScore: 12,
        avatarDataUri: tinyPng,
      },
      { displayName: 'Israel', commits: 1, coauthored: 0, approvals: 0, reviews: 0, totalScore: 1 },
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
  assert.match(dark, /<clipPath id="human-dark-0">/);
  assert.match(dark, /data:image\/png;base64,/);
  assert.match(dark, /class="monogram">IS</);
  assert.doesNotMatch(dark, /height="6"/);
  assert.doesNotMatch(dark, /<rect[^>]*rx="3"/);

  assert.match(light, /#ffffff/);
  assert.match(light, /Co-authors &amp; Collaborators/);
  assert.match(light, /<clipPath id="human-light-0">/);
});

test('fetchAvatarDataUri embeds image bytes and skips non-image responses', async () => {
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  );
  const okFetch = async () => ({
    ok: true,
    arrayBuffer: async () => png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength),
  });
  const uri = await fetchAvatarDataUri('octocat', { fetchImpl: okFetch });
  assert.match(uri, /^data:image\/png;base64,/);

  const htmlFetch = async () => ({
    ok: true,
    arrayBuffer: async () => Buffer.from('<html>not an image</html>'),
  });
  assert.equal(await fetchAvatarDataUri('copilot', { fetchImpl: htmlFetch }), null);
  assert.equal(await fetchAvatarDataUri('bad login!', { fetchImpl: okFetch }), null);
});

test('attachCollaboratorAvatars only fetches people with a login', async () => {
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  );
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    return {
      ok: true,
      arrayBuffer: async () => png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength),
    };
  };
  const people = [
    { login: 'alice', displayName: '@alice' },
    { login: '', displayName: 'Israel' },
  ];
  const embedded = await attachCollaboratorAvatars(people, { fetchImpl, maxHumans: 8 });
  assert.equal(embedded, 1);
  assert.equal(calls, 1);
  assert.match(people[0].avatarDataUri, /^data:image\/png;base64,/);
  assert.equal(people[1].avatarDataUri, undefined);
});
