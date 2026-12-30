# cloud90-site

The Cloud Ninety technical-lead workspace, served by GitHub Pages, plus the calendar feed a phone subscribes to.

- `index.html`: the whole app (inline CSS and vanilla JavaScript, no build step).
- `feed.js`: repeating events and the `.ics` builder, shared by the page and the weekly job.
- `scripts/build-feed.js` and `.github/workflows/weekly-feed.yml`: the weekly job that adds next week's repeating events to the feed.
- `calendar-<random>.ics`: the live calendar feed. The app writes it through the GitHub API after every save. Its name is random on purpose: treat the URL like a password.

**This repo is public.** It holds only the page and the feed. The workspace data (tasks, events, roles, the architecture diagram, member review) lives in the private `cloud90-data` repo. Your GitHub token stays in your browser's storage and is never committed.

## GitHub Pages

Settings → Pages → Build and deployment → Deploy from a branch → `main`, `/ (root)`.
The site is then at `https://<username>.github.io/cloud90-site/`.

## How saving works

1. Each edit is saved to the browser's `localStorage` right away, which also works offline.
2. About 2 seconds after the last edit, the page writes `data/workspace.json` to the private data repo (`PUT /repos/{owner}/cloud90-data/contents/...`). If another device saved first, it re-reads the file, merges item by item (the newer `updatedAt` wins, and deletions leave dated tombstones), then retries.
3. It then rebuilds the `.ics` feed, and writes it to this repo only if the text changed.

The sidebar footer shows the sync state: synced, saving, offline or error. Settings has Test connection, the feed address, the reminder defaults, backups and import.

## Repeating events

An event can repeat every day, or every week on chosen weekdays, with an optional end date. Weeks start on Monday, and dates are filled in one week ahead: through the Sunday that ends next week. Unchecking Repeat ends the series and keeps the dates already filled in. In the feed, each date is its own entry with a stable UID, so a new week only adds entries.

## Weekly job

Every Monday just after midnight Boston time, GitHub Actions rebuilds the feed from the private data so next week's dates reach the phone even if nobody opens the site. Opening the site also rebuilds it. Setup, once:

1. Create a fine-grained token with **Contents: Read** on `cloud90-data` only (or reuse the site token).
2. In this repo: Settings → Secrets and variables → Actions → New repository secret, named `CLOUD90_DATA_TOKEN`.
3. Actions tab → Weekly calendar feed → Run workflow, to check it.

If the data repo has another name, add a repository variable `DATA_REPO`. The job's log is public, so it prints only counts and dates.

## Token

Create a fine-grained personal access token limited to `cloud90-site` and `cloud90-data`, with **Contents: Read and write** only and an expiry (90 days suggested). Paste it in Settings on each device.

## Safety check

The pre-commit hook blocks tokens, workspace data or backups, and email addresses in this repo:

```bash
git config core.hooksPath .githooks
```
