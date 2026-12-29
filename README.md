# cloud90-site

The Cloud Ninety technical-lead workspace, served by GitHub Pages, plus the calendar feed a phone subscribes to.

- `index.html`: the whole app (inline CSS and vanilla JavaScript, no build step).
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

## Token

Create a fine-grained personal access token limited to `cloud90-site` and `cloud90-data`, with **Contents: Read and write** only and an expiry (90 days suggested). Paste it in Settings on each device.

## Safety check

The pre-commit hook blocks tokens, workspace data or backups, and email addresses in this repo:

```bash
git config core.hooksPath .githooks
```
