/**
 * Entry point for svfaca/github-coauthors-action
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { discoverRepositories, fetchRepoCommits, fetchPrReviews } from './github.js';
import { aggregateStats } from './parser.js';
import { renderSvgCard } from './svg.js';
import { attachCollaboratorAvatars } from './avatars.js';
import { renderSectionContent, replaceReadmeSection } from './markdown.js';
import { commitAndPush } from './git.js';

function getInput(name, fallback = '') {
  const key = `INPUT_${name.replace(/ /g, '_').toUpperCase()}`;
  const val = process.env[key];
  return val !== undefined && val !== '' ? val.trim() : fallback;
}

function getBoolInput(name, fallback = true) {
  const val = getInput(name, String(fallback)).toLowerCase();
  return !['false', '0', 'no', 'off'].includes(val);
}

async function run() {
  const username = getInput('username', process.env.GITHUB_REPOSITORY_OWNER || '');
  const token = getInput('token', process.env.GITHUB_TOKEN || '');
  const format = getInput('format', 'svg').toLowerCase();
  const includeReviews = getBoolInput('include_reviews', true);
  const includeCodexBranches = getBoolInput('include_codex_branches', true);
  const includePrivate = getBoolInput('include_private', true);
  const excludeReposRaw = getInput('exclude_repos', '');
  const maxAi = Number(getInput('max_ai', '8')) || 8;
  const maxHumans = Number(getInput('max_humans', '8')) || 8;
  const readmePath = getInput('readme_path', 'README.md');
  const svgDir = getInput('svg_dir', 'assets/coauthors');
  const cardTitle = getInput('card_title', 'Co-authors & Collaborators');
  const shouldCommit = getBoolInput('commit_changes', true);

  if (!username) {
    throw new Error('Input "username" is required.');
  }
  if (!token) {
    throw new Error('Input "token" is required.');
  }

  const excludePatterns = excludeReposRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  console.log(`Discovering accessible repositories for @${username}...`);
  const { userDisplayName, repos } = await discoverRepositories({
    token,
    username,
    includePrivate,
    excludePatterns,
  });
  console.log(`Found ${repos.length} accessible repositories.`);

  const allCommits = [];
  for (const repo of repos) {
    const repoCommits = await fetchRepoCommits({ token, repo, username });
    allCommits.push(...repoCommits);
  }

  let allReviews = [];
  if (includeReviews) {
    allReviews = await fetchPrReviews({
      token,
      username,
      includePrivate,
      excludePatterns,
    });
  }

  const stats = aggregateStats({
    username,
    userDisplayName,
    commits: allCommits,
    reviews: allReviews,
    includeCodexBranches,
    reposScanned: repos.length,
  });

  console.log(
    `Analyzed ${stats.totalUniqueCommits} unique commits across ${stats.reposScanned} repos. AI co-authors: ${stats.aiCoauthors.length}, Collaborators/Reviewers: ${stats.collaborators.length}.`
  );

  const updatedDate = new Date().toISOString().slice(0, 10);
  const pathsToCommit = [readmePath];

  if (format === 'svg' || format === 'both') {
    const embedded = await attachCollaboratorAvatars(stats.collaborators, { maxHumans });
    console.log(`Embedded ${embedded} profile avatar(s) as base64 data URIs.`);
    mkdirSync(svgDir, { recursive: true });
    const darkSvg = renderSvgCard(stats, {
      theme: 'dark',
      title: cardTitle,
      maxAi,
      maxHumans,
      updatedDate,
    });
    const lightSvg = renderSvgCard(stats, {
      theme: 'light',
      title: cardTitle,
      maxAi,
      maxHumans,
      updatedDate,
    });

    const darkPath = join(svgDir, 'coauthors-dark.svg');
    const lightPath = join(svgDir, 'coauthors-light.svg');
    writeFileSync(darkPath, darkSvg, 'utf8');
    writeFileSync(lightPath, lightSvg, 'utf8');
    pathsToCommit.push(darkPath, lightPath);
  }

  const readmeRaw = readFileSync(readmePath, 'utf8');
  const section = renderSectionContent(stats, {
    format,
    svgDir,
    cardTitle,
    maxAi,
    maxHumans,
    updatedDate,
  });
  const updatedReadme = replaceReadmeSection(readmeRaw, section);
  writeFileSync(readmePath, updatedReadme, 'utf8');

  if (shouldCommit) {
    commitAndPush({ paths: pathsToCommit });
  }
}

run().catch((err) => {
  console.error(`[error] ${err.message}`);
  process.exit(1);
});
