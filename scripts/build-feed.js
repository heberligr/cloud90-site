#!/usr/bin/env node
/* Rebuilds the calendar feed from the private workspace data, with the same code the page uses (feed.js).
   Run by .github/workflows/weekly-feed.yml every Monday so next week's repeating events reach the phone
   even when nobody opens the site. This repo is public, so the log names no events and no file. */
'use strict';
const fs = require('fs');
const path = require('path');
const CNFeed = require('../feed.js');

async function main() {
  const token = process.env.DATA_TOKEN;
  const owner = process.env.OWNER;
  const repo = process.env.DATA_REPO || 'cloud90-data';
  if (!token) throw new Error('The CLOUD90_DATA_TOKEN secret is missing. Add it in Settings → Secrets and variables → Actions.');
  if (!owner) throw new Error('OWNER is not set.');
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/data/workspace.json`;
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github.raw+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'cloud90-feed' } });
  if (!r.ok) throw new Error(`Couldn’t read the workspace data (HTTP ${r.status}). Check that the token can read ${repo} and hasn’t expired.`);
  const data = JSON.parse(await r.text());
  const opt = Object.assign({}, CNFeed.FEED_DEFAULTS, data.feed && typeof data.feed === 'object' ? data.feed : {});
  if (!/^calendar-[a-z0-9]{8,}\.ics$/.test(opt.file || '')) throw new Error('The workspace has no feed file name yet. Open the site once and connect GitHub in Settings.');
  const today = CNFeed.bostonToday();
  const ics = CNFeed.buildICS(data, opt, today);
  const out = path.join(__dirname, '..', opt.file);
  const before = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : null;
  if (before === ics) { console.log(`Feed already up to date for ${today}.`); return; }
  fs.writeFileSync(out, ics);
  const n = (ics.match(/^BEGIN:VEVENT/gm) || []).length;
  console.log(`Feed rebuilt for ${today}: ${n} entries, filled in through ${CNFeed.winEnd(today)}.`);
}
main().catch(e => { console.error(e.message); process.exit(1); });
