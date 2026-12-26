/**
 * Commit and push changes only when files actually changed.
 */

import { execFileSync } from 'node:child_process';

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

export function commitAndPush({ paths = [], message = 'chore: update co-authors & collaborators' }) {
  const status = git(['status', '--porcelain', ...paths]);
  if (!status) {
    console.log('No changes detected; skipping commit.');
    return false;
  }

  git(['config', 'user.name', 'github-actions[bot]']);
  git(['config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com']);
  git(['add', ...paths]);
  git(['commit', '-m', message]);
  git(['push']);
  console.log('Committed and pushed updated profile stats.');
  return true;
}
