/**
 * Markdown rendering and README marker replacement.
 */

export const START_MARKER = '<!-- COAUTHORS:START -->';
export const END_MARKER = '<!-- COAUTHORS:END -->';

export function renderSvgEmbed({ svgDir = 'assets/coauthors', cardTitle = 'Co-authors & Collaborators' }) {
  const dir = svgDir.replace(/^\/+|\/+$/g, '');
  const darkPath = `${dir}/coauthors-dark.svg`;
  const lightPath = `${dir}/coauthors-light.svg`;
  const alt = cardTitle.replace(/"/g, '&quot;');

  return [
    '<picture>',
    `  <source media="(prefers-color-scheme: dark)" srcset="${darkPath}">`,
    `  <source media="(prefers-color-scheme: light)" srcset="${lightPath}">`,
    `  <img alt="${alt}" src="${darkPath}" width="100%">`,
    '</picture>',
  ].join('\n');
}

export function renderMarkdownTables(stats, options = {}) {
  const maxAi = Math.max(1, Number(options.maxAi) || 8);
  const maxHumans = Math.max(1, Number(options.maxHumans) || 8);
  const updatedDate = options.updatedDate || new Date().toISOString().slice(0, 10);

  const aiItems = (stats.aiCoauthors || []).slice(0, maxAi);
  const humanItems = (stats.collaborators || []).slice(0, maxHumans);

  const sections = [];

  sections.push('#### AI Co-authors');
  if (aiItems.length > 0) {
    sections.push('| AI Tool | Commits |');
    sections.push('|---|---:|');
    for (const item of aiItems) {
      sections.push(`| ${item.label} | ${item.commits} |`);
    }
  } else {
    sections.push('_No AI co-authors detected yet._');
  }

  sections.push('');
  sections.push('#### Collaborators & PR Reviewers');
  if (humanItems.length > 0) {
    sections.push('| Collaborator | Commits | PR Approvals | PR Reviews |');
    sections.push('|---|---:|---:|---:|');
    for (const h of humanItems) {
      const commits = h.commits + h.coauthored;
      sections.push(`| ${h.displayName} | ${commits} | ${h.approvals} | ${h.reviews} |`);
    }
  } else {
    sections.push('_No collaborators or PR reviewers detected yet._');
  }

  sections.push('');
  sections.push(
    `<sub>${stats.totalUniqueCommits} unique commits · ${stats.reposScanned} ${stats.reposScanned === 1 ? 'repo' : 'repos'} scanned · Updated ${updatedDate}</sub>`
  );

  return sections.join('\n');
}

export function renderSectionContent(stats, options = {}) {
  const format = String(options.format || 'svg').toLowerCase();
  const blocks = [];

  if (format === 'svg' || format === 'both') {
    blocks.push(renderSvgEmbed({ svgDir: options.svgDir, cardTitle: options.cardTitle }));
  }
  if (format === 'markdown' || format === 'both') {
    blocks.push(renderMarkdownTables(stats, options));
  }
  if (blocks.length === 0) {
    blocks.push(renderSvgEmbed({ svgDir: options.svgDir, cardTitle: options.cardTitle }));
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
