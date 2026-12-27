/**
 * Entry point for svfaca/github-coauthors-action
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { discoverRepositories, fetchRepoCommits, fetchPrReviews } from './github.js';
import { aggregateStats, orgExcludePatterns } from './parser.js';
import { renderContributorTile, tileSlug } from './svg.js';
import { buildUnifiedList } from './rank.js';
import { assignProfileLinks, resolveMissingHumanLogins, keepResolvedGithubProfiles } from './identities.js';
import { fetchAvatarDataUri } from './avatars.js';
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
  const excludeOrgsRaw = getInput('exclude_orgs', '');
  const requireGithubProfile = getBoolInput('require_github_profile', true);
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

  const excludePatterns = [
    ...excludeReposRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    ...orgExcludePatterns(excludeOrgsRaw),
  ];

  console.log(`Discovering accessible repositories for @${username}...`);
  const { userDisplayName, repos } = await discoverRepositories({
    token,
    username,
    includePrivate,
    excludePatterns,
  });
  const privateCount = repos.filter((repo) => repo.isPrivate).length;
  const publicCount = repos.length - privateCount;
  console.log(`Found ${repos.length} accessible repositories (${publicCount} public, ${privateCount} private).`);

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

  const now = new Date();
  const updatedDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  await resolveMissingHumanLogins(stats.collaborators, { token });
  if (requireGithubProfile) {
    stats.collaborators = (stats.collaborators || []).filter((person) => person.login);
  }
  let items = assignProfileLinks(buildUnifiedList(stats, { maxAi, maxHumans }));
  if (requireGithubProfile) {
    items = await keepResolvedGithubProfiles(items, { token });
  }
  const usedSlugs = new Set();
  for (const item of items) item.slug = tileSlug(item, usedSlugs);

  const pathsToCommit = [readmePath];

  if (format === 'svg' || format === 'both') {
    let embedded = 0;
    await Promise.all(
      items.map(async (item) => {
        if (!item.login) return;
        const uri = await fetchAvatarDataUri(item.login);
        if (uri) {
          item.avatarDataUri = uri;
          embedded += 1;
        }
      })
    );
    console.log(`Embedded ${embedded} GitHub profile photo(s) as base64 data URIs.`);
    for (const item of items) {
      console.log(`${item.displayName} -> ${item.profileUrl || 'no profile link'} (${item.contribution})`);
    }

    const tilesDir = join(svgDir, 'tiles');
    mkdirSync(tilesDir, { recursive: true });
    const keep = new Set();
    for (const item of items) {
      const darkName = `${item.slug}-dark.svg`;
      const lightName = `${item.slug}-light.svg`;
      writeFileSync(join(tilesDir, darkName), renderContributorTile(item, { theme: 'dark' }), 'utf8');
      writeFileSync(join(tilesDir, lightName), renderContributorTile(item, { theme: 'light' }), 'utf8');
      keep.add(darkName);
      keep.add(lightName);
    }
    for (const name of readdirSync(tilesDir)) {
      if (!keep.has(name)) unlinkSync(join(tilesDir, name));
    }
    for (const stale of ['coauthors-dark.svg', 'coauthors-light.svg']) {
      const stalePath = join(svgDir, stale);
      if (existsSync(stalePath)) rmSync(stalePath);
    }
    pathsToCommit.push(svgDir);
  }

  const readmeRaw = readFileSync(readmePath, 'utf8');
  const section = renderSectionContent(stats, {
    format,
    svgDir,
    cardTitle,
    maxAi,
    maxHumans,
    updatedDate,
    items,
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
