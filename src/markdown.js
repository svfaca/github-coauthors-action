import { buildUnifiedList } from './rank.js';
import { tileSlug } from './svg.js';

/**
 * Markdown rendering and README marker replacement.
 */

export const START_MARKER = '<!-- COAUTHORS:START -->';
export const END_MARKER = '<!-- COAUTHORS:END -->';

function footerLine(stats, updatedDate) {
  return `<sub>${stats.totalUniqueCommits} unique commits · ${stats.reposScanned} ${stats.reposScanned === 1 ? 'repo' : 'repos'} scanned · Updated ${updatedDate}</sub>`;
}

export function renderTileEmbed(item, { svgDir = 'assets/coauthors' } = {}) {
  const dir = svgDir.replace(/^\/+|\/+$/g, '');
  const slug = item.slug || tileSlug(item);
  const darkPath = `${dir}/tiles/${slug}-dark.svg`;
  const lightPath = `${dir}/tiles/${slug}-light.svg`;
  const alt = String(item.displayName || item.label || 'contributor').replace(/"/g, '&quot;');
  const picture = [
    '<picture>',
    `<source media="(prefers-color-scheme: dark)" srcset="${darkPath}">`,
    `<source media="(prefers-color-scheme: light)" srcset="${lightPath}">`,
    `<img alt="${alt}" src="${darkPath}" width="270" height="64">`,
    '</picture>',
  ].join('');
  if (item.profileUrl) {
    return `<a href="${item.profileUrl}">${picture}</a>`;
  }
  return picture;
}

export function renderSvgEmbed(stats, options = {}) {
  const updatedDate = options.updatedDate || new Date().toISOString().slice(0, 10);
  const title = options.cardTitle || 'Co-authors & Collaborators';
  const items = options.items || buildUnifiedList(stats, options);
  const used = new Set();
  for (const item of items) {
    if (!item.slug) item.slug = tileSlug(item, used);
  }
  const tiles = items.map((item) => renderTileEmbed(item, { svgDir: options.svgDir }));
  const lines = [`### ${title}`, ''];
  if (tiles.length) lines.push(tiles.join('\n'));
  else lines.push('_No co-authors or collaborators detected yet._');
  lines.push('', footerLine(stats, updatedDate));
  return lines.join('\n');
}

export function renderMarkdownTables(stats, options = {}) {
  const updatedDate = options.updatedDate || new Date().toISOString().slice(0, 10);
  const items = options.items || buildUnifiedList(stats, options);

  const sections = [];
  if (items.length > 0) {
    sections.push('| Contributor | Contributions |');
    sections.push('|---|---:|');
    for (const item of items) {
      const name = item.profileUrl ? `[${item.displayName}](${item.profileUrl})` : item.displayName;
      sections.push(`| ${name} | ${item.contribution} |`);
    }
  } else {
    sections.push('_No co-authors or collaborators detected yet._');
  }

  sections.push('');
  sections.push(footerLine(stats, updatedDate));
  return sections.join('\n');
}

export function renderSectionContent(stats, options = {}) {
  const format = String(options.format || 'svg').toLowerCase();
  const blocks = [];

  if (format === 'svg' || format === 'both') {
    blocks.push(renderSvgEmbed(stats, options));
  }
  if (format === 'markdown' || format === 'both') {
    blocks.push(renderMarkdownTables(stats, options));
  }
  if (blocks.length === 0) {
    blocks.push(renderSvgEmbed(stats, options));
  }

  return blocks.join('\n\n');
}

export function replaceReadmeSection(readmeContent, newSection) {
  const startIdx = readmeContent.indexOf(START_MARKER);
  const endIdx = readmeContent.indexOf(END_MARKER);

  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error(`Could not find ${START_MARKER} ... ${END_MARKER} markers in README.`);
  }

  const before = readmeContent.slice(0, startIdx + START_MARKER.length);
  const after = readmeContent.slice(endIdx);
  return `${before}\n${newSection}\n${after}`;
}
