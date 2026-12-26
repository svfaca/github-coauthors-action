/**
 * Dark & Light GitHub-native SVG card generator.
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
    track: '#21262d',
    accent: '#58a6ff',
    humanBar: '#3fb950',
    badgeBg: '#1f2937',
  },
  light: {
    bg: '#ffffff',
    surface: '#f6f8fa',
    border: '#d0d7de',
    text: '#1f2328',
    muted: '#656d76',
    track: '#eaeef2',
    accent: '#0969da',
    humanBar: '#1a7f37',
    badgeBg: '#eef2f6',
  },
};

function formatHumanBreakdown(h) {
  const parts = [];
  const totalCommits = h.commits + h.coauthored;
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

export function renderSvgCard(stats, options = {}) {
  const themeName = options.theme === 'light' ? 'light' : 'dark';
  const theme = THEMES[themeName];
  const title = options.title || 'Co-authors & Collaborators';
  const maxAi = Math.max(1, Number(options.maxAi) || 8);
  const maxHumans = Math.max(1, Number(options.maxHumans) || 8);
  const updatedDate = options.updatedDate || new Date().toISOString().slice(0, 10);

  const aiItems = (stats.aiCoauthors || []).slice(0, maxAi);
  const humanItems = (stats.collaborators || []).slice(0, maxHumans);

  const width = 820;
  const pad = 24;
  const colGap = 20;
  const colWidth = (width - pad * 2 - colGap) / 2; // 376
  const headerHeight = 56;
  const sectionHeaderHeight = 32;
  const rowHeight = 40;
  const footerHeight = 40;

  const maxRows = Math.max(aiItems.length, humanItems.length, 1);
  const panelHeight = sectionHeaderHeight + maxRows * rowHeight + 16;
  const height = headerHeight + panelHeight + footerHeight + 12;

  const maxAiCount = Math.max(...aiItems.map((a) => a.commits), 1);
  const maxHumanCount = Math.max(...humanItems.map((h) => h.totalScore), 1);

  const leftX = pad;
  const rightX = pad + colWidth + colGap;
  const panelY = headerHeight;
  const barMaxWidth = colWidth - 32;

  const aiRowsSvg = aiItems.length
    ? aiItems
        .map((item, idx) => {
          const y = panelY + sectionHeaderHeight + idx * rowHeight + 14;
          const barW = Math.max(6, Math.round((item.commits / maxAiCount) * barMaxWidth));
          const countText = `${item.commits} ${item.commits === 1 ? 'commit' : 'commits'}`;
          return `
    <g transform="translate(${leftX + 16}, ${y})">
      <circle cx="5" cy="-4" r="4.5" fill="${escapeXml(item.color)}" />
      <text x="16" y="0" class="row-label">${escapeXml(truncate(item.label, 24))}</text>
      <text x="${barMaxWidth}" y="0" text-anchor="end" class="row-count">${escapeXml(countText)}</text>
      <rect x="0" y="9" width="${barMaxWidth}" height="6" rx="3" fill="${theme.track}" />
      <rect x="0" y="9" width="${barW}" height="6" rx="3" fill="${escapeXml(item.color)}" />
    </g>`;
        })
        .join('')
    : `
    <text x="${leftX + 16}" y="${panelY + sectionHeaderHeight + 24}" class="empty-text">No AI co-authors detected yet</text>`;

  const humanRowsSvg = humanItems.length
    ? humanItems
        .map((item, idx) => {
          const y = panelY + sectionHeaderHeight + idx * rowHeight + 14;
          const barW = Math.max(6, Math.round((item.totalScore / maxHumanCount) * barMaxWidth));
          const breakdown = formatHumanBreakdown(item);
          return `
    <g transform="translate(${rightX + 16}, ${y})">
      <circle cx="5" cy="-4" r="4.5" fill="${theme.humanBar}" />
      <text x="16" y="0" class="row-label">${escapeXml(truncate(item.displayName, 22))}</text>
      <text x="${barMaxWidth}" y="0" text-anchor="end" class="row-count">${escapeXml(breakdown)}</text>
      <rect x="0" y="9" width="${barMaxWidth}" height="6" rx="3" fill="${theme.track}" />
      <rect x="0" y="9" width="${barW}" height="6" rx="3" fill="${theme.humanBar}" />
    </g>`;
        })
        .join('')
    : `
    <text x="${rightX + 16}" y="${panelY + sectionHeaderHeight + 24}" class="empty-text">No collaborators or PR reviewers yet</text>`;

  const footerY = panelY + panelHeight + 28;
  const footerLeft = `${stats.totalUniqueCommits} unique commits · ${stats.reposScanned} ${stats.reposScanned === 1 ? 'repo' : 'repos'} scanned`;
  const footerRight = `Updated ${updatedDate}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(title)}">
  <title>${escapeXml(title)}</title>
  <style>
    .title { font: 600 17px -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; fill: ${theme.text}; }
    .subtitle { font: 400 12px -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; fill: ${theme.muted}; }
    .section-title { font: 600 12px -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; fill: ${theme.muted}; letter-spacing: 0.4px; text-transform: uppercase; }
    .row-label { font: 600 13px -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; fill: ${theme.text}; }
    .row-count { font: 400 12px ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace; fill: ${theme.muted}; }
    .empty-text { font: 400 12.5px -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; fill: ${theme.muted}; }
    .footer { font: 400 11.5px -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; fill: ${theme.muted}; }
  </style>

  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="12" fill="${theme.bg}" stroke="${theme.border}" />

  <text x="${pad}" y="35" class="title">${escapeXml(title)}</text>
  <text x="${width - pad}" y="35" text-anchor="end" class="subtitle">@${escapeXml(stats.username)}</text>

  <!-- Left Panel: AI Co-authors -->
  <rect x="${leftX}" y="${panelY}" width="${colWidth}" height="${panelHeight}" rx="8" fill="${theme.surface}" stroke="${theme.border}" />
  <text x="${leftX + 16}" y="${panelY + 23}" class="section-title">AI Co-authors</text>
  ${aiRowsSvg}

  <!-- Right Panel: Collaborators & PR Reviewers -->
  <rect x="${rightX}" y="${panelY}" width="${colWidth}" height="${panelHeight}" rx="8" fill="${theme.surface}" stroke="${theme.border}" />
  <text x="${rightX + 16}" y="${panelY + 23}" class="section-title">Collaborators &amp; PR Reviewers</text>
  ${humanRowsSvg}

  <!-- Footer -->
  <text x="${pad}" y="${footerY}" class="footer">${escapeXml(footerLeft)}</text>
  <text x="${width - pad}" y="${footerY}" text-anchor="end" class="footer">${escapeXml(footerRight)}</text>
</svg>
`;
}
