import test from 'node:test';
import assert from 'node:assert/strict';
import { renderContributorTile, escapeXml, initials, tileSlug } from '../src/svg.js';
import { fetchAvatarDataUri, attachCollaboratorAvatars } from '../src/avatars.js';
import { resolveMissingHumanLogins, githubProfileUrl, keepResolvedGithubProfiles } from '../src/identities.js';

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

test('renderContributorTile draws a circular avatar tile without progress bars', () => {
  const human = {
    kind: 'human',
    login: 'joao',
    displayName: '@joao&dev',
    commits: 10,
    coauthored: 0,
    approvals: 2,
    reviews: 2,
    avatarDataUri: tinyPng,
  };
  const ai = { kind: 'ai', id: 'grok-bot', displayName: '@grokbot', color: '#38bdf8', commits: 45, contribution: 45, avatarDataUri: tinyPng };
  const mono = { kind: 'human', displayName: 'Israel', commits: 1, coauthored: 0, approvals: 0, reviews: 0 };

  const dark = renderContributorTile(human, { theme: 'dark' });
  const light = renderContributorTile(ai, { theme: 'light' });
  const monogram = renderContributorTile(mono, { theme: 'dark' });

  assert.match(dark, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(dark, /width="270"/);
  assert.match(dark, /height="64"/);
  assert.match(dark, /@joao&amp;dev/);
  assert.match(dark, /data:image\/png;base64,/);
  assert.match(dark, /<clipPath/);
  assert.match(dark, /<\/svg>\s*$/);
  assert.doesNotMatch(dark, /height="6"/);

  assert.match(light, /#ffffff/);
  assert.match(light, /@grokbot/);
  assert.match(light, /45 commits/);
  assert.match(light, /data:image\/png;base64,/);

  assert.match(monogram, /class="monogram">IS</);
  assert.equal(tileSlug({ login: 'Israelsoaresdasilva' }), 'israelsoaresdasilva');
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

test('resolveMissingHumanLogins uses a matching repository owner and skips unrelated owners', async () => {
  const fetchImpl = async (url) => {
    if (String(url).includes('/search/commits')) {
      return {
        ok: true,
        json: async () => ({
          items: [{ repository: { owner: { login: 'Israelsoaresdasilva' } } }],
        }),
      };
    }
    if (String(url).includes('/users/Israelsoaresdasilva')) {
      return { ok: true, json: async () => ({ login: 'Israelsoaresdasilva', name: 'israel soares' }) };
    }
    return { ok: false, json: async () => ({}) };
  };
  const people = [{ login: '', name: 'Israel', email: 'israel@example.com', displayName: 'Israel' }];
  await resolveMissingHumanLogins(people, { token: 'test', fetchImpl });
  assert.equal(people[0].login, 'Israelsoaresdasilva');
  assert.equal(people[0].displayName, '@Israelsoaresdasilva');
  assert.equal(githubProfileUrl('grokbot'), 'https://github.com/grokbot');
});

test('keepResolvedGithubProfiles drops contributors without a real GitHub account', async () => {
  const fetchImpl = async (url) => {
    if (String(url).includes('/users/alice')) {
      return { ok: true, json: async () => ({ login: 'alice' }) };
    }
    return { ok: false, json: async () => ({ message: 'Not Found' }) };
  };
  const kept = await keepResolvedGithubProfiles(
    [
      { login: 'alice', displayName: '@alice' },
      { login: '', displayName: 'Nosta', email: 'nosta@example.com' },
      { login: 'missing-user', displayName: '@missing-user' },
    ],
    { token: 'test', fetchImpl }
  );
  assert.deepEqual(kept.map((item) => item.login), ['alice']);
  assert.equal(kept[0].profileUrl, 'https://github.com/alice');
});
