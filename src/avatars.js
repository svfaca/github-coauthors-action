/**
 * Fetch GitHub profile pictures and embed them as base64 data URIs.
 * GitHub's image proxy (camo) strips external URLs inside SVGs, so avatars
 * must be inlined for them to render on github.com.
 */

const LOGIN_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})(?:\[bot\])?$/;

function sniffImageType(buf) {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.length >= 6 && buf.toString('ascii', 0, 3) === 'GIF') return 'image/gif';
  return null;
}

/**
 * Download one GitHub user's avatar. Returns a data URI or null.
 */
export async function fetchAvatarDataUri(login, { fetchImpl = fetch, size = 96 } = {}) {
  const handle = String(login || '').trim();
  if (!LOGIN_RE.test(handle)) return null;

  const urls = [
    `https://github.com/${encodeURIComponent(handle)}.png?size=${size}`,
    `https://avatars.githubusercontent.com/${encodeURIComponent(handle)}?s=${size}`,
  ];

  for (const url of urls) {
    try {
      const res = await fetchImpl(url, {
        redirect: 'follow',
        headers: { 'User-Agent': 'svfaca-github-coauthors-action', Accept: 'image/*' },
      });
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 32 || buf.length > 500_000) continue;
      const type = sniffImageType(buf);
      if (!type) continue;
      return `data:${type};base64,${buf.toString('base64')}`;
    } catch {
      // Network failure: fall through to the next URL, then to a monogram.
    }
  }
  return null;
}

/**
 * Attach avatarDataUri to collaborators that have a GitHub login.
 * Collaborators without a handle keep no avatar and render as a monogram.
 */
export async function attachCollaboratorAvatars(collaborators, options = {}) {
  const limit = Math.max(1, Number(options.maxHumans) || 8);
  const targets = (collaborators || []).slice(0, limit);
  let embedded = 0;

  await Promise.all(
    targets.map(async (person) => {
      if (!person.login) return;
      const uri = await fetchAvatarDataUri(person.login, options);
      if (uri) {
        person.avatarDataUri = uri;
        embedded += 1;
      }
    })
  );

  return embedded;
}
