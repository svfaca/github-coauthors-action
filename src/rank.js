/**
 * Unified ranking of AI co-authors and human collaborators.
 * Sorted by contribution count descending, ties broken alphabetically by display name.
 */

export function contributionCount(item) {
  if (item.kind === 'ai') return Number(item.commits) || 0;
  if (typeof item.totalScore === 'number') return item.totalScore;
  return (Number(item.commits) || 0) + (Number(item.coauthored) || 0) + (Number(item.reviews) || 0);
}

export function buildUnifiedList(stats, options = {}) {
  const maxAi = Math.max(1, Number(options.maxAi) || 8);
  const maxHumans = Math.max(1, Number(options.maxHumans) || 8);

  const ai = (stats.aiCoauthors || []).slice(0, maxAi).map((item) => ({
    ...item,
    kind: 'ai',
    displayName: item.label,
    contribution: Number(item.commits) || 0,
  }));

  const humans = (stats.collaborators || []).slice(0, maxHumans).map((item) => ({
    ...item,
    kind: 'human',
    displayName: item.displayName || (item.login ? `@${item.login}` : item.name || 'Unknown'),
    contribution: contributionCount({ ...item, kind: 'human' }),
  }));

  return [...ai, ...humans].sort((a, b) => {
    if (b.contribution !== a.contribution) return b.contribution - a.contribution;
    return String(a.displayName).localeCompare(String(b.displayName), 'en', { sensitivity: 'base' });
  });
}
