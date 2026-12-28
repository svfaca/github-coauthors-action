# Co-authors & Collaborators

![Views](https://visitor-badge.laobi.icu/badge?page_id=svfaca.github-coauthors-action&left_text=Views)

![Co-authors & Collaborators preview](docs/preview-dark.png)

Automatically display your **AI co-authors** (Grok Bot, Claude, GitHub Copilot, OpenAI Codex, Cursor, DeepSeek, Gemini, and more), **human collaborators**, and **PR reviewers/approvers** on your GitHub profile `README.md`.

- **Zero dependencies** — runs natively on Node.js 20 in seconds.
- **Clickable profile tiles** — one dark/light SVG tile per contributor, with the real GitHub `@login`, a base64-embedded GitHub avatar, and a link to `https://github.com/<login>`. AI co-authors and human collaborators share one list, ordered by contribution count.
- **Automatic repo discovery** — scans all accessible repositories you own or contributed to via GitHub's GraphQL API and deduplicates shared commit SHAs.
- **Privacy-first** — optionally aggregates accessible private repos using a PAT **without ever exposing private repo names or commit contents**.

---

## Quick Start (Copy & Paste)

### 1. Add markers to your profile `README.md`

```markdown
<!-- COAUTHORS:START -->
<!-- COAUTHORS:END -->
```

### 2. Add `.github/workflows/update-coauthors.yml`

```yaml
name: Update Co-authors & Collaborators

on:
  schedule:
    - cron: '0 6 * * *'
  workflow_dispatch:

permissions:
  contents: write

jobs:
  update:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: svfaca/github-coauthors-action@v1
```

That's it! Trigger the workflow manually from the **Actions** tab or wait for the daily schedule.

---

## Inputs

| Input | Default | Description |
|---|---|---|
| `username` | `${{ github.repository_owner }}` | GitHub username to analyze |
| `token` | `${{ github.token }}` | GitHub token (default scans public repos; pass a PAT to include private repos) |
| `format` | `svg` | Output format: `svg`, `markdown`, or `both` |
| `include_reviews` | `true` | Count PR reviewers & approvers on PRs authored by `username` |
| `include_codex_branches` | `true` | Infer OpenAI Codex from `codex/` branch merges when no explicit trailer exists |
| `include_private` | `true` | Include accessible private repos in totals (never exposes private repo names) |
| `exclude_repos` | `''` | Comma-separated `owner/repo` or `owner/*` patterns to skip |
| `exclude_orgs` | `''` | Comma-separated org logins to skip before any commit or pull-request reads (case-insensitive) |
| `require_github_profile` | `true` | Skip contributors whose GitHub login cannot be resolved to a real GitHub account |
| `max_ai` | `8` | Maximum AI co-authors to display |
| `max_humans` | `8` | Maximum human collaborators & PR reviewers to display |
| `readme_path` | `README.md` | Path to the README file to update |
| `svg_dir` | `assets/coauthors` | Output directory for dark and light tiles in `tiles/<slug>-dark.svg` and `tiles/<slug>-light.svg` |
| `card_title` | `Co-authors & Collaborators` | Card header title |
| `commit_changes` | `true` | Commit and push updates only when files change |

---

## Including Private Repositories (Optional)

With the default `GITHUB_TOKEN`, the action scans all **public** repositories you own or contributed to.

If you also want to include counts from your **private** repositories:

1. Create a Personal Access Token (Fine-Grained PAT with read-only **Contents** and **Pull requests** on your personal repos, or Classic PAT with `repo` scope).
2. Add it as a repository secret (e.g. `COAUTHORS_TOKEN`) in your `<username>/<username>` repo.
3. Pass it to the action:

```yaml
      - uses: svfaca/github-coauthors-action@v1
        with:
          token: ${{ secrets.COAUTHORS_TOKEN }}
          exclude_orgs: 'some-org'
          require_github_profile: 'true'
```

> **Privacy guarantee:** Private repository names, file paths, and commit messages are **never** written to your README, SVG cards, or workflow logs — only aggregated totals per co-author or collaborator.

---

## Recognized AI Co-authors

Automatically normalizes `Co-authored-by:` trailers for:
**Grok Bot**, **Claude / Claude Code**, **GitHub Copilot**, **OpenAI Codex** (trailer + optional `codex/` branch merges), **Cursor**, **DeepSeek**, **ChatGPT / OpenAI**, **Gemini / Jules**, **Devin**, **Windsurf**, **Aider**, **CodeRabbit**, **Lovable**, **Bolt**, and **v0**.

## License

MIT © [Sávio Emmanuel](https://savioemmanuel.com.br)
