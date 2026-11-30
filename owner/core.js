// Tija core: state, dates, priority, capacity, quick-add parsing, rhythms. No DOM here.
(function () {
  const DAY = 864e5;
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const parseDate = s => { if (!s) return null; if (s instanceof Date) return s; const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); if (m) return new Date(+m[1], +m[2] - 1, +m[3]); const d = new Date(s); return isNaN(d) ? null : d; };
  const daysUntil = s => { const d = parseDate(s); if (!d) return null; const x = new Date(d); x.setHours(0, 0, 0, 0); return Math.round((x - today0()) / DAY); };
  const fmtDue = s => {
    const n = daysUntil(s); if (n == null) return '—';
    if (n < -1) return `${-n}d late`; if (n === -1) return 'Yesterday'; if (n === 0) return 'Today'; if (n === 1) return 'Tomorrow';
    if (n < 7) return parseDate(s).toLocaleDateString(undefined, { weekday: 'short' });
    return parseDate(s).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  };
  const fmtTime = d => new Date(d).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });

  // Kenya public holidays (gazetted fixed dates + Easter; Eid dates are announced each year, so approximate)
  const HOLIDAYS = {
    '2026-01-01': "New Year's Day", '2026-03-20': 'Eid al-Fitr (approx.)', '2026-04-03': 'Good Friday', '2026-04-06': 'Easter Monday',
    '2026-05-01': 'Labour Day', '2026-06-01': 'Madaraka Day', '2026-10-10': 'Mazingira Day', '2026-10-20': 'Mashujaa Day',
    '2026-12-12': 'Jamhuri Day', '2026-12-25': 'Christmas Day', '2026-12-26': 'Boxing Day',
    '2027-01-01': "New Year's Day", '2027-03-10': 'Eid al-Fitr (approx.)', '2027-03-26': 'Good Friday', '2027-03-29': 'Easter Monday',
    '2027-05-01': 'Labour Day', '2027-06-01': 'Madaraka Day', '2027-10-10': 'Mazingira Day', '2027-10-20': 'Mashujaa Day',
    '2027-12-12': 'Jamhuri Day', '2027-12-25': 'Christmas Day', '2027-12-26': 'Boxing Day'
  };

  // Short NIV verses for prayer bells and rest moments
  const VERSES = [
    ['Be still, and know that I am God.', 'Psalm 46:10'],
    ['Come to me, all you who are weary and burdened, and I will give you rest.', 'Matthew 11:28'],
    ['Commit to the LORD whatever you do, and he will establish your plans.', 'Proverbs 16:3'],
    ['Whatever you do, work at it with all your heart, as working for the Lord, not for human masters.', 'Colossians 3:23'],
    ['Teach us to number our days, that we may gain a heart of wisdom.', 'Psalm 90:12'],
    ['My Presence will go with you, and I will give you rest.', 'Exodus 33:14'],
    ['Cast all your anxiety on him because he cares for you.', '1 Peter 5:7'],
    ['You will keep in perfect peace those whose minds are steadfast, because they trust in you.', 'Isaiah 26:3'],
    ['In peace I will lie down and sleep, for you alone, LORD, make me dwell in safety.', 'Psalm 4:8'],
    ['There is a time for everything, and a season for every activity under the heavens.', 'Ecclesiastes 3:1'],
    ['He makes me lie down in green pastures, he leads me beside quiet waters, he refreshes my soul.', 'Psalm 23:2-3'],
    ['Trust in the LORD with all your heart and lean not on your own understanding.', 'Proverbs 3:5'],
    ['Come with me by yourselves to a quiet place and get some rest.', 'Mark 6:31'],
    ['Because of the LORD’s great love we are not consumed, for his compassions never fail. They are new every morning.', 'Lamentations 3:22-23'],
    ['But those who hope in the LORD will renew their strength.', 'Isaiah 40:31'],
    ['Thus far the LORD has helped us.', '1 Samuel 7:12']
  ];

  // Bible App (YouVersion) deep links: bible.com universal links open the app when installed. NIV = version 111.
  const USFM = { 'Psalm': 'PSA', 'Matthew': 'MAT', 'Proverbs': 'PRO', 'Colossians': 'COL', 'Exodus': 'EXO', '1 Peter': '1PE', 'Isaiah': 'ISA', 'Ecclesiastes': 'ECC', 'Mark': 'MRK', 'Lamentations': 'LAM', '1 Samuel': '1SA' };
  function bibleUrl(ref, chapter) {
    const m = /^(.+?)\s+(\d+):(\d+(?:-\d+)?)$/.exec(ref); if (!m || !USFM[m[1]]) return 'https://www.bible.com/bible/111';
    return chapter ? `https://www.bible.com/bible/111/${USFM[m[1]]}.${m[2]}.NIV` : `https://www.bible.com/bible/111/${USFM[m[1]]}.${m[2]}.${m[3]}.NIV`;
  }
  const BELLS = [
    { id: 'morning', label: 'Morning offering', prompt: 'Offer today’s work before you start it.' },
    { id: 'midday', label: 'Midday pause', prompt: 'Breathe. Hand back what is heavy. Ask for clarity for the afternoon.' },
    { id: 'evening', label: 'Evening release', prompt: 'Name one thing you are grateful for. Release what is unfinished.' }
  ];
  const verseFor = (seed) => VERSES[Math.abs(hash(seed)) % VERSES.length];
  function hash(s) { let h = 0; s = String(s); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }

  const EFFORT = { logo: 12, business: 6, church: 3, youversion: 2, event: 4, social: 2, print: 4, video: 6, other: 3, personal: 1 };
  const CATS = ['church', 'youversion', 'logo', 'business', 'event', 'social', 'print', 'video', 'other'];
  const CAT_LABEL = { church: 'Church', youversion: 'YouVersion', logo: 'Logo', business: 'Business', event: 'Event', social: 'Social', print: 'Print', video: 'Video', other: 'Other', personal: 'Personal' };

  const DEFAULT_SETTINGS = {
    name: '', focusHours: 6, restDay: 0 /* Sunday */, workStart: '08:30', workEnd: '17:30', bufferDays: 1,
    bells: { morning: '06:30', midday: '12:30', evening: '21:00' }, bellsOn: true, notify: false,
    rates: { logo: 35000, business: 15000, church: 4000, youversion: 0, event: 6000, social: 3000, print: 5000, video: 12000, other: 5000 }, currency: 'KES', depositPct: 50,
    pinHash: '', lockAfterMin: 5, theme: 'auto', revisionLimit: 2,
    deliverTemplate: 'Hi {first}, your {title} is ready 🎉\n\nHere’s the link: {link}\n\nHave a look and let me know if you’d like any changes. Thank you for trusting me with it.\n\n— {me}'
  };

  // ---------- state ----------
  const KEY = 'selah.state.v1';
  const blank = () => ({ jobs: [], work: [], events: [], settings: { ...DEFAULT_SETTINGS }, journal: [], focusLog: [], voice: [], checkins: {}, bellsDone: {}, lastSync: null, phoneEvents: [], bookings: [], seenRequests: [] });
  let state = blank();
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) state = { ...blank(), ...s, settings: { ...DEFAULT_SETTINGS, ...s.settings, bells: { ...DEFAULT_SETTINGS.bells, ...(s.settings || {}).bells } } }; } catch {}
    return state;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} }

  // ---------- unified items ----------
  const WORK_STATUS = ['Not Started', 'In Progress', 'Ready for Review', 'Approved', 'Published'];
  const JOB_STATUS = ['new', 'accepted', 'in_progress', 'review', 'revisions', 'delivered', 'archived'];
  const JOB_LABEL = { new: 'New', accepted: 'Scheduled', in_progress: 'In progress', review: 'In review', revisions: 'Revisions', delivered: 'Delivered', archived: 'Archived' };

  // Title from the sheet: topic (minus inspo URLs), plus the copy's first real line when the topic is just a label like "Prayer"
  function workTitle(w) {
    const topic = (w.topic || '').replace(/\s*[-–—]?\s*(inspo:?\s*)?https?:\/\/\S+/gi, '').trim();
    const line = (w.copy || '').split('\n').map(s => s.replace(/^["“'‘]+|["”'’]+$/g, '').trim())
      .find(s => s && !/^(slide|frame|scene)\s*\d+\b/i.test(s) && !/^swipe/i.test(s)) || '';
    let t = topic && line && topic.split(/\s+/).length <= 2 && !line.toLowerCase().includes(topic.toLowerCase()) ? `${topic} · ${line}` : topic || line || 'Untitled post';
    return t.length > 70 ? t.slice(0, 68) + '…' : t;
  }
  function workEffort(w) { const t = (w.contentType || '').toLowerCase(); return /carousel/.test(t) ? 3 : /reel|video/.test(t) ? 3 : 2; }

  // Everything that needs doing, as one shape
  function items() {
    const out = [], pace = learnedPace();
    for (const j of state.jobs) {
      if (j.status === 'archived') continue;
      out.push({ kind: 'job', id: j.id, source: j.source || 'client', title: j.title, who: j.client || (j.contact && j.contact.name) || '', cat: j.category || 'other', due: j.due, urgency: j.urgency || 'standard', status: j.status, done: j.status === 'delivered', effort: j.effortHrs || Math.round((EFFORT[j.category] || 3) * ((pace[j.category || 'other'] || {}).ratio || 1) * 2) / 2, ref: j });
    }
    for (const w of state.work) {
      out.push({ kind: 'work', id: w.id, source: 'work', title: workTitle(w), who: w.contentType || 'YouVersion', cat: 'youversion', due: w.date, urgency: 'standard', status: w.status || 'Not Started', done: w.status === 'Published' || w.status === 'Approved', effort: workEffort(w), ref: w });
    }
    for (const it of out) it.score = score(it), it.p = tier(it.score);
    return out;
  }

  function internalDue(it) { const d = daysUntil(it.due); if (d == null) return 30; return it.source === 'client' ? d - state.settings.bufferDays : d; }
  function score(it) {
    if (it.done) return 0;
    const d = internalDue(it);
    let s = d < 0 ? 100 + Math.min(-d, 10) * 5 : 70 / (d + 1);
    s += { rush: 30, soon: 18, standard: 6, flexible: 0 }[it.urgency] || 0;
    const avail = Math.max(1, workdaysBetween(0, Math.max(0, d)) * state.settings.focusHours * .6);
    if (it.effort / avail > .8) s += 25;
    if (it.status === 'review' || it.status === 'Ready for Review') s -= 15;   // waiting on someone else
    if (it.status === 'new') s += 6;                                            // needs a yes/no
    if (it.status === 'revisions') s += 10;
    if (it.source === 'work') s += 4;
    return Math.max(0, Math.round(s));
  }
  const tier = s => s >= 70 ? 1 : s >= 38 ? 2 : s >= 18 ? 3 : 4;

  // ---------- capacity ----------
  function isRestDay(d) {
    const k = iso(d);
    if (d.getDay() === +state.settings.restDay) return 'Rest day';
    if (HOLIDAYS[k]) return HOLIDAYS[k];
    // all-day end dates are exclusive (ICS / Google convention)
    const ev = allEvents().find(e => (e.kind === 'rest' || e.kind === 'off') && e.allDay && e.start.slice(0, 10) <= k && (k < (e.end || '').slice(0, 10) || e.start.slice(0, 10) === k));
    return ev ? ev.title : '';
  }
  function workdaysBetween(a, b) { let n = 0; const t = today0(); for (let i = a; i <= b; i++) { const d = new Date(t.getTime() + i * DAY); if (!isRestDay(d)) n++; } return Math.max(n, 0); }
  function meetingHours(d) {
    const k = iso(d); let h = 0;
    for (const e of allEvents()) { if (e.allDay || iso(new Date(e.start)) !== k || e.kind === 'rest' || e.kind === 'off') continue; h += Math.max(0, (new Date(e.end) - new Date(e.start)) / 36e5); }
    return Math.min(h, 10);
  }
  // Spread each open item's effort across the workdays before its internal due date
  function capacity(days = 14) {
    const t = today0(); const cols = [];
    for (let i = 0; i < days; i++) { const d = new Date(t.getTime() + i * DAY); const rest = isRestDay(d); const cap = rest ? 0 : Math.max(1, state.settings.focusHours - meetingHours(d) * .7); cols.push({ date: d, rest, cap, load: 0, items: [] }); }
    for (const it of items()) {
      if (it.done) continue;
      const due = internalDue(it);
      let end = Math.min(days - 1, due < 0 ? 1 : due);   // overdue work is spread over today + tomorrow
      const slots = cols.slice(0, end + 1).filter(c => !c.rest);
      const target = slots.length ? slots : [cols.find(c => !c.rest) || cols[0]];
      const per = it.effort * (it.status === 'review' || it.status === 'Ready for Review' ? .2 : 1) / target.length;
      for (const c of target) { c.load += per; c.items.push(it.id); }
    }
    for (const c of cols) c.ratio = c.cap ? c.load / c.cap : (c.load ? 2 : 0);
    return cols;
  }

  // ---------- rest ----------
  function focusMinutes(dayIso) { return state.focusLog.filter(f => f.at.slice(0, 10) === dayIso).reduce((a, f) => a + f.min, 0); }
  function restReport() {
    const t = today0(); let since = 0;
    for (let i = 1; i <= 21; i++) { const d = new Date(t.getTime() - i * DAY); if (focusMinutes(iso(d)) === 0 && (isRestDay(d) || state.checkins[iso(d)]?.rested)) break; since++; }
    const week = [...Array(7)].reduce((a, _, i) => a + focusMinutes(iso(new Date(t.getTime() - i * DAY))), 0) / 60;
    const weekCap = state.settings.focusHours * 6;
    return { daysSinceRest: since, focusHoursWeek: Math.round(week * 10) / 10, weekCap, debt: Math.max(0, Math.round((since - 6) * 10 + Math.max(0, week - weekCap) * 4)) };
  }


  // ---------- week planner: front-load each open item into free capacity before its due date ----------
  function loggedHours(id) { return state.focusLog.filter(f => f.id === id).reduce((a, f) => a + f.min, 0) / 60; }
  function plan(days = 7) {
    const cols = capacity(days).map(c => ({ date: c.date, rest: c.rest, cap: c.cap, free: c.cap, blocks: [] }));
    const hour = new Date().getHours() + new Date().getMinutes() / 60;
    const [eh] = state.settings.workEnd.split(':').map(Number), [sh] = state.settings.workStart.split(':').map(Number);
    if (!cols[0].rest) cols[0].free = Math.max(0, cols[0].cap * Math.min(1, Math.max(0, (eh - hour) / Math.max(1, eh - sh))));
    const atRisk = [];
    const open = items().filter(i => !i.done && i.status !== 'review' && i.status !== 'Ready for Review' && !(i.status === 'new' && i.source === 'client')).sort((a, b) => b.score - a.score);
    for (const it of open) {
      let need = Math.max(0, it.effort - loggedHours(it.id)); if (need < .25) continue;
      const due = internalDue(it), last = Math.min(days - 1, Math.max(due, 0));
      for (let i = 0; i <= last && need > .01; i++) {
        const c = cols[i]; if (c.rest || c.free < .25) continue;
        const h = Math.min(need, c.free, 3);            // max 3h of one thing per day keeps eyes fresh
        c.blocks.push({ id: it.id, title: it.title, hrs: Math.round(h * 4) / 4, source: it.source, p: it.p }); c.free -= h; need -= h;
      }
      if (need > .25 && due < days) atRisk.push({ id: it.id, title: it.title, short: Math.round(need * 10) / 10, due: it.due });
      // Not finished by its day? It carries forward into the next free days instead of disappearing.
      for (let i = last + 1; i < days && need > .01; i++) {
        const c = cols[i]; if (c.rest || c.free < .25) continue;
        const h = Math.min(need, c.free, 3);
        c.blocks.push({ id: it.id, title: it.title, hrs: Math.round(h * 4) / 4, source: it.source, p: it.p, carried: true }); c.free -= h; need -= h;
      }
    }
    return { days: cols, atRisk };
  }

  // ---------- seasonal radar: church year + Kenyan holidays ahead, so seasonal design starts early ----------
  function easter(y) { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1; return new Date(y, mo - 1, da); }
  function seasons(lookDays = 75) {
    const t = today0(), out = [];
    for (const y of [t.getFullYear(), t.getFullYear() + 1]) {
      const E = easter(y), add = (d, n) => new Date(d.getTime() + n * DAY);
      const xmas = new Date(y, 11, 25), adv = add(xmas, -((xmas.getDay() || 7) + 21));
      [[add(E, -46), 'Ash Wednesday · Lent begins', 'Lent series graphics, devotional plans'], [add(E, -7), 'Palm Sunday', 'Holy Week series'], [add(E, -2), 'Good Friday', 'Service slides + social'], [E, 'Easter Sunday', 'Easter series, invites, social, slides'], [add(E, 49), 'Pentecost', 'Pentecost Sunday graphics'],
       [adv, 'Advent begins', 'Advent series, candle Sundays, social'], [new Date(y, 11, 24), 'Christmas Eve', 'Carols / service invites'], [xmas, 'Christmas Day', 'Christmas social + slides'], [new Date(y, 11, 31), 'Crossover night', 'New Year service graphics'], [new Date(y, 0, 1), 'New Year', 'Year verse, fasting & prayer series']]
        .forEach(([d, name, hint]) => { const n = Math.round((d - t) / DAY); if (n >= 0 && n <= lookDays) out.push({ date: iso(d), days: n, name, hint, startBy: iso(add(d, -21)) }); });
    }
    for (const [k, v] of Object.entries(HOLIDAYS)) { const n = daysUntil(k); if (n >= 0 && n <= 30 && !out.some(o => o.date === k)) out.push({ date: k, days: n, name: v, hint: 'Public holiday — plan around it', startBy: null }); }
    return out.sort((a, b) => a.days - b.days);
  }

  // ---------- learning: your real pace per kind of job, from focus time logged on delivered jobs ----------
  function learnedPace() {
    const by = {};
    for (const j of state.jobs) {
      if (j.status !== 'delivered' || j.effortHrs) continue;
      const act = loggedHours(j.id); if (act < 0.25) continue;
      (by[j.category || 'other'] ||= []).push(act / (EFFORT[j.category] || 3));
    }
    const pace = {};
    for (const [c, r] of Object.entries(by)) if (r.length >= 2) { const s = [...r].sort((a, b) => a - b); pace[c] = { ratio: Math.min(2.5, Math.max(0.4, s[Math.floor(s.length / 2)])), n: r.length }; }
    return pace;
  }
  // Messages you actually sent, so drafts sound like you.
  function rememberVoice(text) { if (!text || text.length < 20) return; (state.voice ||= []).push(text.slice(0, 600)); state.voice = state.voice.slice(-8); save(); }
  function learned() { return { pace: learnedPace(), focus: patterns(), voice: (state.voice || []).slice(-4) }; }

  // ---------- carried forward: missed delivery days roll into today as top priority ----------
  // (plan() already places overdue work first; this lists the client jobs whose person hasn't been told yet)
  function carried() {
    return items().filter(i => !i.done && daysUntil(i.due) < 0 && !['new', 'review', 'Ready for Review'].includes(i.status))
      .map(i => ({ ...i, needsNote: i.kind === 'job' && i.source === 'client' && i.ref.delayNoticeFor !== i.due }))
      .sort((a, b) => daysUntil(a.due) - daysUntil(b.due));
  }

  // ---------- patterns: when do you focus best? ----------
  function patterns() {
    const byHour = Array(24).fill(0); for (const f of state.focusLog) { const end = new Date(f.at); const h = new Date(end.getTime() - f.min * 6e4).getHours(); byHour[h] += f.min; }
    const total = byHour.reduce((a, b) => a + b, 0); if (total < 180) return null;
    let best = 0, bh = 9; for (let h = 5; h < 22; h++) { const w = byHour[h] + byHour[h + 1]; if (w > best) { best = w; bh = h; } }
    return { bestStart: bh, bestEnd: bh + 2, share: Math.round(best / total * 100) };
  }


  // ---------- client messages: warm, human, a few versions each (picked per job so repeat clients hear variety) ----------
  const MSG = {
    deliver: [
      "Hi {first}! Your {title} is ready 🎉\n\nHere are your files: {link}\n\nTake your time looking through them. If anything needs a tweak, just tell me and I'll sort it out.\n\nThank you for trusting me with this. It was a joy to work on.{me}",
      "Hello {first}, good news: your {title} is done.\n\nYou can download everything here: {link}\n\nHave a look when you get a moment and let me know what you think. I'm happy to adjust anything that doesn't feel quite right.\n\nThanks again for the opportunity.{me}",
      "Hi {first}, I hope your day is going well! 😊\n\nYour {title} is ready for you here: {link}\n\nI really enjoyed this one. If you'd like any changes, reply here and I'll take care of it.\n\nWith gratitude,{me}"
    ],
    accept: [
      "Hi {first}, thank you so much for sending through the brief for {title}! I've received it and set time aside for it, so you can expect it by {due}.{track}\n\nIf anything comes up on my side, I'll let you know straight away. Feel free to message me anytime.{me}",
      "Hello {first}, thank you for the brief! I'm glad to be working on {title} with you. It's in my schedule and I'm aiming to have it with you by {due}.{track}\n\nI'll reach out if I have any questions.{me}"
    ],
    decline: [
      "Hi {first}, thank you so much for thinking of me for {title}. I really appreciate it. My schedule around {due} is already full, and I'd rather be honest with you than rush your work.\n\nIf the date can move a little, I'd love to help. Either way, I hope it turns out beautifully.{me}"
    ],
    reschedule: [
      "Hi {first}, I hope you're well! I'm working on your {title} and I want to give it the care it deserves. Would {newdate} work for you instead?\n\nIf {due} is fixed, just let me know and I'll make it happen. Thank you for your patience and understanding.{me}"
    ],
    delay: [
      "Hi {first}, I hope you're well. I'm sorry, your {title} isn't ready yet. I want it to be right, so it's taking me a little longer than planned.\n\nIt will be with you by {newdate}. Thank you so much for your patience.{me}",
      "Hello {first}, a quick and honest update: your {title} needs a little more time than I promised. I'm sorry about that.\n\nI'm on it, and you'll have it by {newdate}. Thank you for understanding.{me}"
    ],
    nudge: [
      "Hi {first}, just checking in on the {title}. Have you had a chance to look through it? No rush at all. Whenever you're ready, send me your thoughts and I'll make the changes. If it's all good, I'll prepare the final files.{me}"
    ],
    thanks: [
      "Hi {first}, I hope the {title} is serving you well! If you have a minute, would you mind sharing a line or two about working together? It really helps others find me.\n\nAnd whenever you need something next, I'm here. Thank you!{me}"
    ]
  };
  function message(kind, job, extra = {}) {
    const list = MSG[kind] || MSG.deliver, t = list[Math.abs(hash(job.id || job.title || '')) % list.length];
    const first = ((job.contact && job.contact.name) || '').trim().split(/\s+/)[0] || 'there';
    const fmt = d => { const x = parseDate(d); return x ? x.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }) : 'the date we agreed'; };
    const me = (state.settings.name || '').trim();
    const v = { first, title: job.title || 'design', link: extra.link || job.link || '{link}', due: fmt(job.due), newdate: extra.newdate ? fmt(extra.newdate) : '', track: job.trackCode ? ` You can follow progress anytime with your code ${job.trackCode}.` : '', me: me ? `\n\n${me}` : '' };
    return t.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
  }

  // ---------- quick add parser ----------
  const DOW = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  function parseQuick(text) {
    let s = ' ' + text.trim() + ' '; const out = { title: '', due: null, urgency: 'standard', effortHrs: null, category: null, client: '' };
    const take = re => { const m = s.match(re); if (m) s = s.replace(m[0], ' '); return m; };
    const t = today0(); const plus = n => iso(new Date(t.getTime() + n * DAY));
    let m;
    if (take(/\b(whenever|flexible|no rush)\b/i)) out.urgency = 'flexible'; else if (take(/\b(rush|urgent|asap)\b|!!/i)) out.urgency = 'rush'; else if (take(/\b(soon|priority)\b|!/i)) out.urgency = 'soon';
    if ((m = take(/\b(\d+(?:\.\d+)?)\s?(h|hr|hrs|hours?)\b/i))) out.effortHrs = +m[1];
    else if ((m = take(/\b(\d+)\s?(m|min|mins)\b/i))) out.effortHrs = Math.round(+m[1] / 6) / 10;
    if (take(/\b(due\s+)?today\b/i)) out.due = plus(0);
    else if (take(/\b(due\s+)?(tomorrow|tmrw|tmr)\b/i)) out.due = plus(1);
    else if ((m = take(/\b(?:due\s+)?in\s+(\d+)\s+days?\b/i))) out.due = plus(+m[1]);
    else if (take(/\b(due\s+)?next week\b/i)) out.due = plus(7);
    else if ((m = take(/\b(?:due\s+)?(?:on\s+)?(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2,4}))?\b/))) { const y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : t.getFullYear(); let d = new Date(y, +m[2] - 1, +m[1]); if (!m[3] && d < t) d.setFullYear(y + 1); out.due = iso(d); }
    else if ((m = take(/\b(?:due\s+)?(?:on\s+|by\s+)?(sun|mon|tues?|wed|thu|thurs?|fri|sat)(?:day|nesday|rsday|urday)?\b/i))) { const target = DOW.indexOf(m[1].slice(0, 3).toLowerCase()); let n = (target - t.getDay() + 7) % 7; if (n === 0) n = 7; out.due = plus(n); }
    const cats = [[/\b(logo|brand(ing)?|identity|wordmark)\b/i, 'logo'], [/\b(church|sermon|series|sunday|ministry)\b/i, 'church'], [/\b(yv|youversion|bible app|plan promo)\b/i, 'youversion'], [/\b(poster|flyer|banner|brochure|print|business card)\b/i, 'print'], [/\b(reel|video|motion|edit)\b/i, 'video'], [/\b(carousel|post|story|social|ig|instagram)\b/i, 'social'], [/\b(event|conference|concert|wedding)\b/i, 'event']];
    for (const [re, c] of cats) if (re.test(s)) { out.category = c; break; }
    if ((m = take(/\bfor\s+([A-Z][\w&'.-]*(?:\s+[A-Z][\w&'.-]*)*)/))) out.client = m[1];
    out.title = s.replace(/\s+/g, ' ').replace(/\s+(due|by|on)\s*$/i, '').trim();
    if (out.title) out.title = out.title[0].toUpperCase() + out.title.slice(1);
    return out;
  }

  // ---------- first step suggestions (beat the blank page) ----------
  const FIRST = {
    logo: 'Write 20 words about the brand, then sketch 10 thumbnails in 15 minutes — no screen.',
    church: 'Pull the series title, scripture and dates into one frame and set the type hierarchy.',
    youversion: 'Open the copy in the calendar, grab the brand template, and drop the copy in.',
    social: 'Make the cover first. If the cover doesn’t stop you, nothing else matters.',
    print: 'Set the document to final size with bleed before anything else.',
    video: 'Watch the footage once at 2× and mark the 3 moments that matter.',
    event: 'List every must-have line (date, time, venue, RSVP) and lock the hierarchy.',
    business: 'Find 3 references you love and write why in one line each.',
    other: 'Spend 15 minutes on the roughest version possible.'
  };

  function greeting() { const h = new Date().getHours(); return h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 21 ? 'Good evening' : 'Rest well'; }

  // ---------- client memory: what working with this client has been like ----------
  const clientKey = j => String((j.contact && (j.contact.email || j.contact.whatsapp)) || j.client || '').toLowerCase().trim();
  function clientMemory(job) {
    const key = clientKey(job); if (!key) return null;
    const jobs = state.jobs.filter(j => !j.sample && j.id !== job.id && j.source !== 'personal' && clientKey(j) === key);
    if (!jobs.length) return { first: true };
    const done = jobs.filter(j => j.status === 'delivered'), avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
    const reply = avg(jobs.map(j => { const h = j.history || [], r = h.find(x => x.status === 'review'), n = r && h.find(x => x.at > r.at && ['revisions', 'delivered'].includes(x.status)); return n ? (new Date(n.at) - new Date(r.at)) / DAY : null; }).filter(x => x != null));
    return {
      jobs: jobs.length, delivered: done.length, revisions: avg(done.map(j => j.revisions || 0)), reply,
      via: jobs.some(j => j.origin === 'chat' || (j.contact && j.contact.whatsapp)) ? 'WhatsApp' : 'email',
      hours: Math.round(jobs.reduce((a, j) => a + loggedHours(j.id), 0) * 10) / 10,
      billed: done.reduce((a, j) => a + (+j.quote || 0), 0), last: jobs.map(j => j.createdAt).filter(Boolean).sort().pop() || ''
    };
  }

  // ---------- month in money: hours and value per client ----------
  function monthMoney(ym = iso(new Date()).slice(0, 7)) {
    const by = {}, name = j => j.client || (j.contact && j.contact.name) || 'Client';
    const row = k => (by[k] ||= { client: k, hours: 0, ids: new Set(), value: 0 });
    for (const f of state.focusLog) {
      if (!String(f.at).startsWith(ym) || !f.id) continue;
      const j = state.jobs.find(x => x.id === f.id); if (!j || j.sample || j.source === 'personal') continue;
      const r = row(name(j)); r.hours += f.min / 60; r.ids.add(j.id);
    }
    for (const j of state.jobs) {
      if (j.sample || j.source === 'personal' || j.status !== 'delivered') continue;
      const d = j.deliveredAt || ((j.history || []).filter(h => h.status === 'delivered').map(h => h.at).pop()) || '';
      if (!d.startsWith(ym)) continue;
      const r = row(name(j)); r.ids.add(j.id); r.value += +j.quote || +(state.settings.rates[j.category] ?? state.settings.rates.other) || 0;
    }
    const rows = Object.values(by).map(r => ({ client: r.client, hours: Math.round(r.hours * 10) / 10, jobs: r.ids.size, value: r.value })).sort((a, b) => b.value - a.value || b.hours - a.hours);
    return { month: ym, rows, hours: Math.round(rows.reduce((a, r) => a + r.hours, 0) * 10) / 10, value: rows.reduce((a, r) => a + r.value, 0), currency: state.settings.currency };
  }

  // ---------- fix my day: move the right job when today overflows ----------
  function fixDay() {
    const cols = capacity(21), today = cols[0]; if (!today || today.rest || today.ratio <= 1.1) return null;
    const pool = items().filter(i => !i.done && i.kind === 'job' && today.items.includes(i.id) && i.urgency !== 'rush' && !['review', 'revisions'].includes(i.status) && i.due)
      .sort((a, b) => (a.source === 'personal' ? -1 : 0) - (b.source === 'personal' ? -1 : 0) || a.score - b.score);
    const it = pool[0]; if (!it) return null;
    const from = Math.max(1, (daysUntil(it.due) ?? 0) + 1), slot = cols.findIndex((c, k) => k >= from && !c.rest && c.ratio < .7);
    if (slot < 0) return null;
    return { item: it, to: iso(cols[slot].date), over: Math.round((today.load - today.cap) * 10) / 10, needsNote: it.source === 'client' && !!it.ref.contact };
  }

  // ---------- where did this come from? ----------
  // Plain words from what Tija recorded when the item arrived. Never a guess.
  function origin(it) {
    const r = it.ref || it, when = r.createdAt ? ', ' + new Date(r.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '';
    if (r.sample) return 'Sample data from demo mode. Not a real job.';
    if (it.kind === 'work' || r.contentType !== undefined && r.topic !== undefined) return 'From the YouVersion content calendar sheet.';
    const [app, thread] = String(r.thread || '').split('|'), quote = (String(r.notes || '').match(/“([^”]+)”/) || [])[1];
    const said = quote ? ` They wrote: “${quote}”` : '';
    if (r.origin === 'chat') return `${r.heard === 'group' ? 'You were mentioned in' : 'Asked you directly in'} ${app || 'a chat'}${thread ? ' · ' + thread : ''}${when}.${said}`;
    if (r.origin === 'email') return `Asked you by email${thread ? ' · ' + thread : ''}${when}.${said}`;
    if (r.origin === 'brief' || r.trackCode) return `Brief sent through your link by ${(r.contact && r.contact.name) || r.client || 'a client'}${when}${r.trackCode ? ' · tracking ' + r.trackCode : ''}.`;
    return `Added by you${when}.`;
  }
  function clearSamples() {
    const keep = x => !x.sample;
    state.jobs = state.jobs.filter(keep); state.work = state.work.filter(keep); state.events = state.events.filter(keep); save();
  }

  // ---------- everything in one calendar ----------
  // Server calendars (Apps Script), the phone's own calendars (every Google account + Outlook on it)
  // and bookings found in Gmail, de-duplicated by title and start minute.
  function allEvents() {
    const seen = new Set(), out = [];
    const books = (state.bookings || []).filter(b => b.start).map(b => ({ id: 'bk-' + b.id, title: b.title, start: b.start, end: b.end || new Date(new Date(b.start).getTime() + 2 * 36e5).toISOString(), allDay: false, kind: 'booking', calendar: b.kind, where: b.where || '' }));
    for (const e of [...(state.events || []), ...(state.phoneEvents || []), ...books]) {
      const key = (e.title || '').trim().toLowerCase() + '|' + String(e.start).slice(0, 16);
      if (!seen.has(key)) { seen.add(key); out.push(e); }
    }
    return out;
  }
  // Phone calendar events: rest words mark days off; Exchange/Outlook accounts count as work.
  function phoneKind(title, account) {
    if (/\b(off|leave|sabbath|holiday|vacation|rest)\b/i.test(title || '')) return 'off';
    if (/church|service|worship/i.test(title || '')) return 'church';
    return /exchange|outlook|microsoft|office/i.test(account || '') ? 'work' : 'personal';
  }

  // Things that collide: two timed events at once, or a deadline on a rest day or a meeting-heavy day.
  function clashes(days = 7, now = new Date()) {
    const out = [], base = new Date(now); base.setHours(0, 0, 0, 0); const end = new Date(base.getTime() + days * DAY);
    const timed = allEvents().filter(e => !e.allDay && !['rest', 'off', 'prayer'].includes(e.kind))
      .map(e => ({ ...e, s: new Date(e.start), f: new Date(e.end || e.start) })).filter(e => e.f > now && e.s < end).sort((a, b) => a.s - b.s);
    for (let i = 0; i < timed.length; i++) for (let j = i + 1; j < timed.length && timed[j].s < timed[i].f; j++)
      out.push({ id: 'x-' + timed[i].id + '-' + timed[j].id, type: 'overlap', at: timed[j].s.toISOString(), day: iso(timed[j].s), text: `${timed[i].title} overlaps ${timed[j].title}` });
    for (const it of items().filter(i => !i.done && i.due)) {
      const d = parseDate(it.due), n = daysUntil(it.due); if (!d || n < 0 || n >= days) continue;
      const rest = isRestDay(d), busy = meetingHours(d);
      if (rest) out.push({ id: 'r-' + it.id, type: 'rest', at: d.toISOString(), day: iso(d), text: `${it.title} is due on a rest day (${rest})` });
      else if (busy >= 5) out.push({ id: 'b-' + it.id, type: 'busy', at: d.toISOString(), day: iso(d), text: `${it.title} is due on a day with ${Math.round(busy)} h of meetings` });
    }
    return out;
  }

  // ---------- sync between devices ----------
  // Jobs, work and server events already live in the backend sheet. This merges the rest.
  const SYNC_LISTS = { focusLog: f => f.at + '|' + (f.id || ''), journal: j => j.at || JSON.stringify(j), voice: v => v, seenRequests: v => v, bookings: b => b.id };
  function syncPayload() {
    const o = { stamp: state.stamp || 0, settings: { ...state.settings }, checkins: state.checkins, bellsDone: state.bellsDone, phoneEvents: state.phoneEvents, phoneEventsAt: state.phoneEventsAt || 0, aiPlan: state.aiPlan };
    for (const k of Object.keys(SYNC_LISTS)) o[k] = state[k] || [];
    return o;
  }
  // Lists are unioned (nothing logged on one device is lost); per-day records merge; settings: newest wins.
  function mergeSync(local, remote) {
    if (!remote) return local;
    const out = { ...local };
    for (const [k, key] of Object.entries(SYNC_LISTS)) {
      const m = new Map(); for (const x of [...(remote[k] || []), ...(local[k] || [])]) m.set(key(x), x);
      out[k] = [...m.values()].sort((a, b) => String(a.at || '').localeCompare(String(b.at || ''))).slice(k === 'focusLog' ? -2000 : -500);
    }
    for (const k of ['checkins', 'bellsDone']) { out[k] = { ...(remote[k] || {}) }; for (const [d, v] of Object.entries(local[k] || {})) out[k][d] = typeof v === 'object' && v ? { ...(out[k][d] || {}), ...v } : v; }
    const newer = (remote.stamp || 0) > (local.stamp || 0);
    if (newer && remote.settings) out.settings = { ...local.settings, ...remote.settings, pinHash: local.settings.pinHash || remote.settings.pinHash };
    if ((remote.phoneEventsAt || 0) > (local.phoneEventsAt || 0)) { out.phoneEvents = remote.phoneEvents || []; out.phoneEventsAt = remote.phoneEventsAt; }
    if (newer && remote.aiPlan) out.aiPlan = remote.aiPlan;
    out.stamp = Math.max(local.stamp || 0, remote.stamp || 0);
    return out;
  }
  function applySync(remote) { const m = mergeSync({ ...state, ...syncPayload() }, remote); Object.assign(state, m); save(); return state; }
  function touch() { state.stamp = Date.now(); save(); }

  // ---------- what to tell you, and when ----------
  // A list of { id, at (ms), title, text, channel } for the phone to schedule. Pure: no DOM, no clocks but `now`.
  function alerts(now = new Date(), hours = 48) {
    const out = [], horizon = now.getTime() + hours * 36e5, add = (id, at, title, text, channel) => { at = +at; if (at > now.getTime() && at <= horizon) out.push({ id, at, title, text, channel }); };
    const at = (d, h, m) => { const x = new Date(d); x.setHours(h, m, 0, 0); return x; };
    for (const e of allEvents()) {
      if (e.allDay || ['rest', 'off', 'prayer'].includes(e.kind)) continue;
      const s = new Date(e.start), flight = /flight|airline|airways|boarding|\b[A-Z]{2}\s?\d{2,4}\b/.test(e.title + ' ' + (e.calendar || ''));
      const lead = e.kind === 'booking' ? (flight ? 180 : 60) : 15;
      add('ev-' + (e.id || e.title + e.start), s - lead * 6e4, e.title, `${flight ? 'Flight' : e.kind === 'booking' ? 'Starts' : 'In'} ${lead >= 60 ? lead / 60 + ' h' : lead + ' min'}${flight ? '. Time to leave for the airport.' : ''}${e.where ? ' · ' + e.where : ''}`, e.kind === 'booking' ? 'bookings' : 'events');
    }
    const soon = clashes(3, now);
    for (const c of soon) add('cl-' + c.id, Math.max(now.getTime() + 6e4, +at(c.day + 'T00:00', 7, 0) - DAY), c.type === 'overlap' ? 'Clash' : 'Heads up', c.text, 'clashes');
    for (const it of items().filter(i => !i.done && i.due)) {
      const d = parseDate(it.due); if (!d) continue;
      add('dl1-' + it.id, at(d.getTime() - DAY, 9, 0), 'Due tomorrow', `${it.title}${it.who ? ' · ' + it.who : ''}`, 'deadlines');
      add('dl0-' + it.id, at(d, 9, 0), 'Due today', `${it.title}${it.who ? ' · ' + it.who : ''}`, 'deadlines');
    }
    // waiting on a client for 3+ days: a follow-up is already drafted
    for (const j of state.jobs) {
      if (j.sample || j.status !== 'review' || !j.contact) continue;
      const last = (j.history || []).slice(-1)[0], since = last ? (now - new Date(last.at)) / DAY : 0;
      if (since >= 3) add('wait-' + j.id + '-' + Math.floor(since / 3), Math.max(+at(now, 10, 0), now.getTime() + 6e4), 'Still waiting', `${j.title} has been with ${j.client || 'the client'} ${Math.floor(since)} days. A gentle follow-up is ready.`, 'deadlines');
    }
    // the evening before your rest day: what this week held
    for (let i = 0; i <= 2; i++) {
      const day = new Date(today0().getTime() + i * DAY); if (!isRestDay(new Date(day.getTime() + DAY))) continue;
      const wk = day.getTime() - 6 * DAY, done = state.jobs.filter(j => !j.sample && (j.deliveredAt || '') >= iso(new Date(wk))).length;
      const mins = state.focusLog.filter(f => new Date(f.at) >= wk).reduce((a, f) => a + f.min, 0);
      add('eb-' + iso(day), at(day, 18, 0), 'Ebenezer', `${done} piece${done === 1 ? '' : 's'} delivered, ${Math.round(mins / 60)} h of deep work this week. Thank God for it, then rest.`, 'digest');
    }
    for (let i = 0; i <= 2; i++) {
      const day = new Date(today0().getTime() + i * DAY), its = items().filter(x => !x.done && x.due), due = its.filter(x => x.due === iso(day)).length;
      const ev = allEvents().filter(e => !e.allDay && iso(new Date(e.start)) === iso(day)).length, cl = soon.filter(c => c.day === iso(day)).length;
      const parts = [due && `${due} due`, ev && `${ev} on the calendar`, cl && `${cl} clash${cl > 1 ? 'es' : ''}`].filter(Boolean);
      add('am-' + iso(day), at(day, 7, 0), 'Your day', parts.length ? parts.join(' · ') : 'A clear day. Pick one thing that matters.', 'digest');
      const tmr = new Date(day.getTime() + DAY), tdue = its.filter(x => x.due === iso(tmr)).length, tev = allEvents().filter(e => !e.allDay && iso(new Date(e.start)) === iso(tmr)).length;
      const tEvents = allEvents().filter(e => !e.allDay && iso(new Date(e.start)) === iso(tmr)).sort((a, b) => new Date(a.start) - new Date(b.start));
      const top = its.filter(x => x.due && daysUntil(x.due) <= i + 1).sort((a, b) => b.score - a.score)[0];
      const fl = tEvents.find(e => e.kind === 'booking'), tcl = soon.filter(c => c.day === iso(tmr)).length;
      const lines = [top && `First thing: ${top.title}`, tEvents.length && `${tev} on the calendar, first at ${fmtTime(new Date(tEvents[0].start))}`, fl && `${fl.title} at ${fmtTime(new Date(fl.start))}`, tcl && `${tcl} clash${tcl > 1 ? 'es' : ''} to sort`, tdue && `${tdue} due`].filter(Boolean);
      // shown when you plug the phone in after 9pm (the phone waits for charging)
      const g = { id: 'pm-' + iso(day), at: +at(day, 21, 0), title: 'Tomorrow', text: lines.join(' · ') || 'Nothing booked. Rest well.', channel: 'digest', charging: true };
      if (g.at > now.getTime() - 3 * 36e5 && g.at <= horizon) out.push({ ...g, at: Math.max(g.at, now.getTime() + 6e4) });
    }
    return out.sort((a, b) => a.at - b.at).slice(0, 60);
  }

  function uid(p = 'j') { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  window.SelahCore = {
    learned, learnedPace, rememberVoice, carried,
    DAY, iso, today0, parseDate, daysUntil, fmtDue, fmtTime, HOLIDAYS, VERSES, BELLS, verseFor, bibleUrl, EFFORT, CATS, CAT_LABEL,
    WORK_STATUS, JOB_STATUS, JOB_LABEL, DEFAULT_SETTINGS, FIRST,
    get state() { return state; }, set state(v) { state = v; }, load, save, blank, items, score, tier, capacity, isRestDay, restReport,
    focusMinutes, clientMemory, monthMoney, fixDay, origin, clearSamples, allEvents, phoneKind, clashes, syncPayload, mergeSync, applySync, touch, alerts, parseQuick, greeting, uid, workTitle, internalDue, message, plan, seasons, patterns, easter
  };
})();
