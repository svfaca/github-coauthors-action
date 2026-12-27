import { buildUnifiedList } from './rank.js';
/**
 * Dark & Light GitHub-native SVG card generator.
 * Avatar-based layout: one unified grid of circular profile pictures and AI icon badges. No bar charts.
 */

export function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const THEMES = {
  dark: {
    bg: '#0d1117',
    surface: '#161b22',
    border: '#30363d',
    text: '#e6edf3',
    muted: '#8b949e',
    avatarRing: '#30363d',
    monogramBg: '#21262d',
    monogramText: '#e6edf3',
  },
  light: {
    bg: '#ffffff',
    surface: '#f6f8fa',
    border: '#d0d7de',
    text: '#1f2328',
    muted: '#656d76',
    avatarRing: '#d0d7de',
    monogramBg: '#eaeef2',
    monogramText: '#1f2328',
  },
};

function formatHumanBreakdown(h) {
  const parts = [];
  const totalCommits = (h.commits || 0) + (h.coauthored || 0);
  if (totalCommits > 0) {
    parts.push(`${totalCommits} ${totalCommits === 1 ? 'commit' : 'commits'}`);
  }
  if (h.approvals > 0) {
    parts.push(`${h.approvals} ${h.approvals === 1 ? 'approval' : 'approvals'}`);
  } else if (h.reviews > 0) {
    parts.push(`${h.reviews} ${h.reviews === 1 ? 'review' : 'reviews'}`);
  }
  return parts.join(' · ') || '0';
}

function truncate(str, maxLen) {
  const s = String(str || '');
  return s.length > maxLen ? `${s.slice(0, maxLen - 1)}…` : s;
}

export function initials(name) {
  const cleaned = String(name || '')
    .replace(/^@/, '')
    .replace(/[^\p{L}\p{N} ]+/gu, ' ')
    .trim();
  if (!cleaned) return '?';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Inline vector marks drawn in a 24x24 box, centered on (12, 12).
 * Kept as simple geometry so they stay sharp at avatar size and never need the network.
 */
const AI_MARKS = {
  'grok-bot': `
    <rect x="5" y="7" width="14" height="11" rx="3.2" fill="none" stroke="#fff" stroke-width="1.7"/>
    <path d="M12 4.2v2.8" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/>
    <circle cx="12" cy="3.4" r="1.15" fill="#fff"/>
    <circle cx="9.3" cy="12.2" r="1.25" fill="#fff"/>
    <circle cx="14.7" cy="12.2" r="1.25" fill="#fff"/>
    <path d="M9.4 15.4h5.2" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/>
  `,
  claude: `
    <g fill="#fff">
      <rect x="11.15" y="3.2" width="1.7" height="17.6" rx="0.85"/>
      <rect x="11.15" y="3.2" width="1.7" height="17.6" rx="0.85" transform="rotate(45 12 12)"/>
      <rect x="11.15" y="3.2" width="1.7" height="17.6" rx="0.85" transform="rotate(90 12 12)"/>
      <rect x="11.15" y="3.2" width="1.7" height="17.6" rx="0.85" transform="rotate(135 12 12)"/>
    </g>
  `,
  'openai-codex': `
    <path d="M12 3.4 19.2 7.5v8.9L12 20.6 4.8 16.4V7.5L12 3.4Z" fill="none" stroke="#fff" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M12 7.2 16.2 9.6v4.8L12 16.8 7.8 14.4V9.6L12 7.2Z" fill="#fff"/>
  `,
  'github-copilot': `
    <rect x="3.6" y="8.2" width="7.2" height="6.4" rx="3.1" fill="none" stroke="#fff" stroke-width="1.7"/>
    <rect x="13.2" y="8.2" width="7.2" height="6.4" rx="3.1" fill="none" stroke="#fff" stroke-width="1.7"/>
    <path d="M10.8 11.2h2.4" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/>
    <circle cx="7.2" cy="11.4" r="1.15" fill="#fff"/>
    <circle cx="16.8" cy="11.4" r="1.15" fill="#fff"/>
  `,
  cursor: `
    <path d="M7 4.6 18.2 12 12.4 13.3 10.2 19.2 7 4.6Z" fill="#fff"/>
  `,
  deepseek: `
    <path d="M4.2 13.2c1.6-4.4 5.2-6.6 9.2-6.2 2.6.3 4.6 1.8 5.6 3.6.4.7.2 1.4-.5 1.6l-1.8.5c.3 1.6-.4 3.2-2 4.1-2.4 1.4-5.8 1-7.8-1.1-.7.8-1.8 1.3-2.9 1.2.6-1.1.7-2.3.2-3.7Z" fill="#fff"/>
    <circle cx="14.6" cy="10.4" r="0.9" fill="#0b3a6e"/>
  `,
  chatgpt: `
    <circle cx="12" cy="12" r="7.2" fill="none" stroke="#fff" stroke-width="1.7"/>
    <path d="M12 6.4v11.2M7.2 9.2l9.6 5.6M7.2 14.8l9.6-5.6" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/>
  `,
  gemini: `
    <path d="M12 3.2c.5 4.2 2.6 6.3 6.8 6.8-4.2.5-6.3 2.6-6.8 6.8-.5-4.2-2.6-6.3-6.8-6.8 4.2-.5 6.3-2.6 6.8-6.8Z" fill="#fff"/>
  `,
  devin: `
    <path d="M6.2 7.2h11.6v9.6H6.2z" fill="none" stroke="#fff" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M9 10.4 7.4 12 9 13.6M15 10.4 16.6 12 15 13.6M13.1 9.6l-2.2 4.8" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  `,
  windsurf: `
    <path d="M4.4 15.6c3.2-1 5.2-3.4 6.2-7.4 1.2 3.2 3.2 5.2 6.4 6.2-2.2.4-3.8 1.6-4.8 3.6-.8-1.8-2.4-2.8-4.6-2.4 1.4-.8 2.2-2 2.4-3.6-1.6 1.8-3.4 2.8-5.6 3.6Z" fill="#fff"/>
  `,
  aider: `
    <path d="M7.2 17.6 12 5.6l4.8 12" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M9.1 13.4h5.8" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>
  `,
  coderabbit: `
    <ellipse cx="9" cy="7.2" rx="1.7" ry="3.4" fill="#fff"/>
    <ellipse cx="15" cy="7.2" rx="1.7" ry="3.4" fill="#fff"/>
    <circle cx="12" cy="14.2" r="5" fill="#fff"/>
    <circle cx="10.2" cy="13.6" r="0.85" fill="#9a3412"/>
    <circle cx="13.8" cy="13.6" r="0.85" fill="#9a3412"/>
  `,
  lovable: `
    <path d="M12 18.6 5.6 12.4a3.5 3.5 0 0 1 5-4.9L12 8.8l1.4-1.3a3.5 3.5 0 0 1 5 4.9L12 18.6Z" fill="#fff"/>
  `,
  bolt: `
    <path d="M13.4 3.6 6.6 13.2h4.4l-.8 7.2 7.2-10.2h-4.6l.6-6.6Z" fill="#fff"/>
  `,
  v0: `
    <path d="M6.2 7.2 12 17.2 17.8 7.2" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  `,
};

function aiMark(id) {
  return AI_MARKS[id] || `
    <circle cx="12" cy="12" r="3.2" fill="#fff"/>
  `;
}

function renderAiAvatar(item, cx, cy, r, clipId) {
  const color = item.color || '#58a6ff';
  const scale = (r * 1.15) / 24;
  const tx = cx - 12 * scale;
  const ty = cy - 12 * scale;
  return `
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="${escapeXml(color)}"/>
    <g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${scale.toFixed(3)})">${aiMark(item.id)}</g>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="1"/>
  `;
}

function renderHumanAvatar(item, cx, cy, r, clipId, theme) {
  const ring = `<circle cx="${cx}" cy="${cy}" r="${r + 0.6}" fill="none" stroke="${theme.avatarRing}" stroke-width="1.2"/>`;
  if (item.avatarDataUri && /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(item.avatarDataUri)) {
    return `
    <clipPath id="${clipId}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>
    <image href="${item.avatarDataUri}" x="${cx - r}" y="${cy - r}" width="${r * 2}" height="${r * 2}" clip-path="url(#${clipId})" preserveAspectRatio="xMidYMid slice"/>
    ${ring}
  `;
  }
  const label = initials(item.displayName || item.name || item.login);
  return `
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="${theme.monogramBg}"/>
    <text x="${cx}" y="${cy + 4.5}" text-anchor="middle" class="monogram">${escapeXml(label)}</text>
    ${ring}
  `;
}


function formatAiCount(item) {
  const n = item.contribution ?? item.commits ?? 0;
  return `${n} ${n === 1 ? 'commit' : 'commits'}`;
}

export function renderSvgCard(stats, options = {}) {
  const themeName = options.theme === 'light' ? 'light' : 'dark';
  const theme = THEMES[themeName];
  const title = options.title || 'Co-authors & Collaborators';
  const updatedDate = options.updatedDate || new Date().toISOString().slice(0, 10);

  const items = buildUnifiedList(stats, options);

  const width = 840;
  const pad = 20;
  const headerHeight = 52;
  const rowHeight = 54;
  const avatarR = 19;
  const footerHeight = 36;
  const innerPad = 8;

  const rows = Math.max(1, Math.ceil(items.length / 2));
  const panelX = pad;
  const panelY = headerHeight;
  const panelW = width - pad * 2;
  const panelHeight = innerPad + rows * rowHeight + innerPad;
  const height = headerHeight + panelHeight + footerHeight;
  const colWidth = panelW / 2;

  const cells = items.length
    ? items
        .map((item, idx) => {
          const col = idx % 2;
          const row = Math.floor(idx / 2);
          const cellX = panelX + col * colWidth;
          const rowTop = panelY + innerPad + row * rowHeight;
          const cy = rowTop + rowHeight / 2;
          const cx = cellX + 16 + avatarR;
          const countText = item.kind === 'ai' ? formatAiCount(item) : formatHumanBreakdown(item);
          const avatar =
            item.kind === 'ai'
              ? renderAiAvatar(item, cx, cy, avatarR, `ai-${themeName}-${idx}`)
              : renderHumanAvatar(item, cx, cy, avatarR, `human-${themeName}-${idx}`, theme);
          return `
    <g>
      ${avatar}
      <text x="${cx + avatarR + 12}" y="${cy + 5}" class="row-label">${escapeXml(truncate(item.displayName, 22))}</text>
      <text x="${cellX + colWidth - 16}" y="${cy + 4.5}" text-anchor="end" class="row-count">${escapeXml(countText)}</text>
    </g>`;
        })
        .join('')
    : `
    <text x="${panelX + 16}" y="${panelY + innerPad + 32}" class="empty-text">No co-authors or collaborators detected yet</text>`;

  const footerY = panelY + panelHeight + 24;
  const footerLeft = `${stats.totalUniqueCommits} unique commits · ${stats.reposScanned} ${stats.reposScanned === 1 ? 'repo' : 'repos'} scanned`;
  const footerRight = `Updated ${updatedDate}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(title)}">
  <title>${escapeXml(title)}</title>
  <style>
    .title { font: 600 17px -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; fill: ${theme.text}; }
    .subtitle { font: 400 12px -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; fill: ${theme.muted}; }
    .row-label { font: 600 13.5px -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; fill: ${theme.text}; }
    .row-count { font: 400 12px ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace; fill: ${theme.muted}; }
    .monogram { font: 600 12px -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; fill: ${theme.monogramText}; }
    .empty-text { font: 400 12.5px -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; fill: ${theme.muted}; }
    .footer { font: 400 11.5px -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; fill: ${theme.muted}; }
  </style>

  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="12" fill="${theme.bg}" stroke="${theme.border}" />

  <text x="${pad}" y="33" class="title">${escapeXml(title)}</text>
  <text x="${width - pad}" y="33" text-anchor="end" class="subtitle">@${escapeXml(stats.username)}</text>

  <rect x="${panelX}" y="${panelY}" width="${panelW}" height="${panelHeight}" rx="8" fill="${theme.surface}" stroke="${theme.border}" />
  ${cells}

  <text x="${pad}" y="${footerY}" class="footer">${escapeXml(footerLeft)}</text>
  <text x="${width - pad}" y="${footerY}" text-anchor="end" class="footer">${escapeXml(footerRight)}</text>
</svg>
`;
}

function formatTileCount(item) {
  if (item.kind === 'ai') {
    const n = item.contribution ?? item.commits ?? 0;
    return `${n} ${n === 1 ? 'commit' : 'commits'}`;
  }
  return formatHumanBreakdown(item);
}

/**
 * One compact contributor tile. Avatars are circular; photos are base64 data URIs.
 */
export function renderContributorTile(item, options = {}) {
  const themeName = options.theme === 'light' ? 'light' : 'dark';
  const theme = THEMES[themeName];
  const width = 270;
  const height = 64;
  const r = 20;
  const cx = 34;
  const cy = 32;
  const clipId = `tile-${themeName}`;
  const name = item.displayName || item.label || item.login || 'Unknown';
  const count = formatTileCount(item);

  const avatar = item.avatarDataUri
    ? renderHumanAvatar(item, cx, cy, r, clipId, theme)
    : item.kind === 'ai'
      ? renderAiAvatar(item, cx, cy, r, clipId)
      : renderHumanAvatar(item, cx, cy, r, clipId, theme);

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(name)}">
  <title>${escapeXml(name)}</title>
  <style>
    .name { font: 600 14px -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; fill: ${theme.text}; }
    .count { font: 400 12px ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace; fill: ${theme.muted}; }
    .monogram { font: 600 12px -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; fill: ${theme.monogramText}; }
  </style>
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="10" fill="${theme.bg}" stroke="${theme.border}" />
  ${avatar}
  <text x="64" y="28" class="name">${escapeXml(truncate(name, 22))}</text>
  <text x="64" y="46" class="count">${escapeXml(count)}</text>
</svg>
`;
}

export function tileSlug(item, used = new Set()) {
  const raw = item.login || item.id || item.displayName || 'contributor';
  let slug = String(raw)
    .toLowerCase()
    .replace(/^@/, '')
    .replace(/\[bot\]/g, '-bot')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'contributor';
  let unique = slug;
  let n = 2;
  while (used.has(unique)) {
    unique = `${slug}-${n}`;
    n += 1;
  }
  used.add(unique);
  return unique;
}
