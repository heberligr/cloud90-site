/* Cloud Ninety calendar: repeating events and the .ics feed.
   Shared by index.html (in the browser) and scripts/build-feed.js (the weekly GitHub job),
   so both build exactly the same feed. No DOM, no network. */
(function (root) {
  'use strict';
  const TZ = 'America/New_York';
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
  const validDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
  const validTime = s => typeof s === 'string' && /^\d{2}:\d{2}$/.test(s);
  /* Today's date in Boston, whatever the clock's own timezone is (the GitHub job runs in UTC). */
  const bostonToday = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

  /* ---- Repeating events ----
     An event may carry: repeat 'daily' | 'weekly' | '', days [0-6, Sunday = 0] for weekly,
     until 'YYYY-MM-DD' (optional), skip [dates], stopped true once the repeat was switched off.
     Weeks start on Monday. Dates are filled in one week ahead: through the Sunday that ends next week. */
  const winEnd = today => addDays(today, (7 - parseYmd(today).getDay()) % 7 + 7);
  const repDays = e => (e.days && e.days.length ? e.days : [parseYmd(e.date).getDay()]);
  function occursOn(e, day, today) {
    if (!e.repeat) return e.date === day;
    if (day < e.date || day > winEnd(today) || (e.until && day > e.until) || (e.skip && e.skip.includes(day))) return false;
    return e.repeat === 'daily' || repDays(e).includes(parseYmd(day).getDay());
  }
  function nextOcc(e, from, today) {
    if (!e.repeat) return e.date >= from ? e.date : null;
    const end = winEnd(today);
    for (let d = from < e.date ? e.date : from; d <= end; d = addDays(d, 1)) {
      if (e.until && d > e.until) return null;
      if (occursOn(e, d, today)) return d;
    }
    return null;
  }
  function occurrences(e, today) {
    if (!e.repeat) return validDate(e.date) ? [e.date] : [];
    const out = [], end = winEnd(today);
    for (let d = e.date; d <= end && !(e.until && d > e.until); d = addDays(d, 1)) if (occursOn(e, d, today)) out.push(d);
    return out;
  }

  /* ---- .ics ---- */
  const icsEsc = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  const redact = s => String(s || '').replace(/[^\s@<>(),;:]+@[^\s@<>(),;:]+\.[a-z]{2,}/gi, '[email removed]');
  const icsText = s => icsEsc(redact(s));
  const icsFold = l => {
    const en = new TextEncoder(); if (en.encode(l).length <= 75) return l;
    const out = []; let cur = '', n = 0;
    for (const ch of l) { const b = en.encode(ch).length; if (n + b > 75) { out.push(cur); cur = ' '; n = 1; } cur += ch; n += b; }
    out.push(cur); return out.join('\r\n');
  };
  const icsDate = s => s.replace(/-/g, '');
  const icsDT = (d, t) => icsDate(d) + 'T' + t.replace(':', '') + '00';
  const icsStamp = iso => { const d = new Date(iso || 0); return (isNaN(d) ? new Date(0) : d).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z'); };
  const VTIMEZONE = ['BEGIN:VTIMEZONE', 'TZID:America/New_York', 'X-LIC-LOCATION:America/New_York',
    'BEGIN:DAYLIGHT', 'TZOFFSETFROM:-0500', 'TZOFFSETTO:-0400', 'TZNAME:EDT', 'DTSTART:19700308T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU', 'END:DAYLIGHT',
    'BEGIN:STANDARD', 'TZOFFSETFROM:-0400', 'TZOFFSETTO:-0500', 'TZNAME:EST', 'DTSTART:19701101T020000', 'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU', 'END:STANDARD', 'END:VTIMEZONE'];
  const EVT_LABELS = { meeting: 'Team meeting', client: 'Client', deadline: 'Deadline', build: 'Build session', milestone: 'Milestone', interview: 'New member interview', returning: 'Returning member interview', other: 'Other' };
  const PRI_LABELS = { high: 'High', med: 'Medium', low: 'Low' };
  const FEED_DEFAULTS = { file: '', events: true, tasks: true, timed: '-PT1H', allday: '-PT15H' };

  /* Privacy: titles, dates, times, location and a short type/owner line only. Never notes, member data or contact details.
     A repeating event becomes one VEVENT per date that is filled in so far, each with its own stable UID,
     so a new week only adds entries and never rewrites the ones a phone already has. */
  function buildICS(data, opt, today, typeLabel) {
    const label = typeLabel || (k => EVT_LABELS[k] || 'Other');
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Generate TL workspace//Cloud Ninety//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'X-WR-CALNAME:Cloud Ninety', `X-WR-TIMEZONE:${TZ}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H', ...VTIMEZONE];
    const alarm = (trig, txt) => trig ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(txt)}`, `TRIGGER:${trig}`, 'END:VALARM'] : [];
    const byId = (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    const head = (x, uid) => [`UID:${uid || x.id}@generate-tl`, `DTSTAMP:${icsStamp(x.updatedAt)}`, `LAST-MODIFIED:${icsStamp(x.updatedAt)}`, `SEQUENCE:${Math.max(0, (x.seq || 1) - 1)}`];
    const events = (data.events || []).filter(e => e && validDate(e.date)).sort(byId);
    if (opt.events) events.forEach(e => occurrences(e, today).forEach(day => {
      L.push('BEGIN:VEVENT', ...head(e, e.repeat ? `${e.id}-${icsDate(day)}` : null), `SUMMARY:${icsText(e.title || 'Untitled event')}`);
      if (validTime(e.start)) {
        const end = validTime(e.end) ? e.end : (() => { const [h, m] = e.start.split(':').map(Number); return pad(Math.min(23, h + 1)) + ':' + pad(h >= 23 ? 59 : m); })();
        L.push(`DTSTART;TZID=${TZ}:${icsDT(day, e.start)}`);
        if (end > e.start) L.push(`DTEND;TZID=${TZ}:${icsDT(day, end)}`); else L.push('DURATION:PT1H');
      } else L.push(`DTSTART;VALUE=DATE:${icsDate(day)}`, `DTEND;VALUE=DATE:${icsDate(addDays(day, 1))}`);
      L.push(`DESCRIPTION:${icsText(label(e.type))}`); if (e.location) L.push(`LOCATION:${icsText(e.location)}`);
      L.push(...alarm(validTime(e.start) ? opt.timed : opt.allday, e.title || 'Cloud Ninety event'), 'END:VEVENT');
    }));
    if (opt.tasks) (data.tasks || []).filter(t => t && validDate(t.due) && t.status !== 'done').sort(byId).forEach(t => {
      L.push('BEGIN:VEVENT', ...head(t), `SUMMARY:${icsText('Due: ' + (t.title || 'Action item'))}`, `DTSTART;VALUE=DATE:${icsDate(t.due)}`, `DTEND;VALUE=DATE:${icsDate(addDays(t.due, 1))}`, 'TRANSP:TRANSPARENT');
      const pr = PRI_LABELS[t.priority] || 'Medium';
      L.push(`DESCRIPTION:${icsText([t.owner ? 'Owner: ' + t.owner : '', pr + ' priority'].filter(Boolean).join('\n'))}`, ...alarm(opt.allday, 'Due: ' + (t.title || 'Action item')), 'END:VEVENT');
    });
    L.push('END:VCALENDAR'); return L.map(icsFold).join('\r\n') + '\r\n';
  }

  const api = { TZ, FEED_DEFAULTS, bostonToday, winEnd, repDays, occursOn, nextOcc, occurrences, buildICS };
  root.CNFeed = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
