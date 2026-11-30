// Tija owner app — UI layer. Depends on shared/api.js (Selah) and owner/core.js (SelahCore).
(function () {
  const C = window.SelahCore, API = window.Selah;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const S = () => C.state;
  const I = {
    mark: '<svg viewBox="0 0 256 256" class="layers"><path class="p0" d="M128 122L212 164L128 206L44 164Z" fill="currentColor" stroke="currentColor" stroke-width="12" stroke-linejoin="round"/><g class="p1"><path d="M128 86L212 128L128 170L44 128Z" fill="var(--bg)" stroke="var(--bg)" stroke-width="40" stroke-linejoin="round"/><path d="M128 86L212 128L128 170L44 128Z" fill="currentColor" stroke="currentColor" stroke-width="12" stroke-linejoin="round"/></g><g class="p2"><path d="M128 50L212 92L128 134L44 92Z" fill="var(--bg)" stroke="var(--bg)" stroke-width="40" stroke-linejoin="round"/><path d="M128 50L212 92L128 134L44 92Z" fill="currentColor" stroke="currentColor" stroke-width="12" stroke-linejoin="round"/></g></svg>',
    today: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    work: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M8 13h5M8 16h8"/></svg>',
    focus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/></svg>',
    rhythm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M3 12h3l3-7 4 14 3-7h5"/></svg>',
    more: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    sync: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M20 11a8 8 0 0 0-14.3-4.9L4 8M4 13a8 8 0 0 0 14.3 4.9L20 16M4 4v4h4M20 20v-4h-4"/></svg>',
    pray: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M12 3c-1 3-1 6 0 9M12 3c1 3 1 6 0 9M7 21l3-9M17 21l-3-9M9 21h6"/></svg>'
  };

  let view = 'today', filter = 'all', sheetOpen = null, installPrompt = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; });
  const timer = { mode: 'pomodoro', phase: 'idle', endsAt: 0, startedAt: 0, total: 0, taskId: null, cycle: 0, int: null, sound: null };
  const MODES = {
    sprint: { label: 'Sprint 15', work: 15, rest: 3, why: 'Just start.' },
    pomodoro: { label: 'Pomodoro', work: 25, rest: 5, long: 15, why: '25 on · 5 off' },
    deep: { label: '52 / 17', work: 52, rest: 17, why: '52 on · 17 off' },
    ultradian: { label: 'Deep 90', work: 90, rest: 20, why: 'One deep block' },
    flow: { label: 'Flowtime', work: 0, rest: 0, why: 'Count up, rest a fifth' }
  };

  // ---------- boot ----------
  function boot() {
    C.load();
    applyTheme();
    if (API.isDemo() && !S().jobs.length && !S().work.length && !S().settings.samplesCleared) seedDemo();
    markOldSamples();
    if (location.hash === '#focus') view = 'focus';
    render();
    nativeConfigure();
    document.addEventListener('visibilitychange', () => { if (!document.hidden && window.SelahNative) { phoneRefresh(); if (view === 'more' || view === 'today') render(); } });
    phoneRefresh();
    if (location.hash === '#add') openQuickAdd();
    if (!S().settings.onboarded) welcome();
    if (S().settings.pinHash) lock();
    document.addEventListener('visibilitychange', () => { if (document.hidden) S()._hiddenAt = Date.now(); else { if (S().settings.pinHash && S()._hiddenAt && Date.now() - S()._hiddenAt > S().settings.lockAfterMin * 6e4) lock(); tick(); } });
    setInterval(tick, 30e3); tick();
    addEventListener('scroll', () => $('.compact-bar')?.classList.toggle('on', scrollY > 90), { passive: true });
    sync(true);
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
    window.addEventListener('keydown', e => { if (e.key === 'Escape') { $('.prayer')?.remove(); if (sheetOpen) closeSheet(); } if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); openQuickAdd(); } });
  }
  function applyTheme() { const t = S().settings.theme; if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = t; }

  // ---------- sync ----------
  let syncState = 'idle';
  async function sync(quiet) {
    syncState = 'busy'; paintSync();
    try {
      if (!API.isDemo()) await flushDirty();
      const r = await API.sync();
      if (!r.demo) {
        const st = S();
        const newOnes = (r.jobs || []).filter(j => j.status === 'new' && !st.seenRequests.includes(j.id));
        st.jobs = mergeJobs(st.jobs, r.jobs || []);
        if (r.icsToken) localStorage.setItem('selah.icsToken', r.icsToken); if ('aiReady' in r) localStorage.setItem('selah.aiReady', r.aiReady ? '1' : '0'); setTimeout(() => aiPlan(), 0);
        st.work = r.work || []; st.events = r.events || [];
        st.lastSync = r.serverTime;
        if (newOnes.length) { notify('New brief' + (newOnes.length > 1 ? 's' : ''), newOnes.map(j => j.title).join(', ')); st.seenRequests.push(...newOnes.map(j => j.id)); }
        C.save();
        await syncDevices();
      } else { const st = S(); const loc = r.jobs; if (loc.length) { const known = new Set(st.jobs.map(j => j.id)); for (const j of loc) if (!known.has(j.id)) st.jobs.push(j); C.save(); } }
      phoneRefresh(); syncState = 'ok'; if (!quiet) toast('Up to date');
      render();
    } catch (e) { syncState = 'err'; paintSync(); if (!quiet) toast(e.message); }
  }
  // Local edits that haven't reached the server are kept (dirty set) and retried before each sync.
  function pushJob(j) {
    const st = S(); j.updatedAt = new Date().toISOString(); (st.dirty ||= {})[j.id] = 1; C.save();
    return API.upsertJob(j).then(r => { delete st.dirty[j.id]; if (r.job && !r.demo) Object.assign(j, r.job); C.save(); })
      .catch(e => { if (!pushJob._warned) { pushJob._warned = 1; toast('Saved on this device; will sync when online.'); } });
  }
  async function flushDirty() {
    const st = S(); for (const id of Object.keys(st.dirty || {})) { const j = st.jobs.find(x => x.id === id); if (!j) { delete st.dirty[id]; continue; } try { const r = await API.upsertJob(j); delete st.dirty[id]; if (r.job) Object.assign(j, r.job); } catch { break; } } C.save();
  }
  function mergeJobs(local, server) {
    const dirty = S().dirty || {}, byId = new Map(local.map(j => [j.id, j])), ids = new Set(server.map(j => j.id));
    const merged = server.map(j => dirty[j.id] && byId.has(j.id) ? byId.get(j.id) : j);
    return [...merged, ...local.filter(j => !ids.has(j.id) && (j.source === 'personal' || dirty[j.id]))];
  }
  function paintSync() { const d = $('.sync-dot'); if (d) d.className = 'sync-dot ' + ({ busy: 'busy', ok: 'ok', err: 'err' }[syncState] || ''); }

  // ---------- render ----------
  let lastView = null;
  function render() {
    const app = $('#app'), entering = lastView !== view; lastView = view;
    app.innerHTML = `
      <div class="glow" aria-hidden="true"></div>
      <header class="top">
        <div class="brand"><span class="brand-mark" aria-hidden="true">${I.mark}</span><span>Tija</span></div>
        <div class="top-actions">
          <button class="pause-btn" data-act="pray">${I.pray}<span>Pause</span></button>
          <button class="icon-btn" data-act="sync" aria-label="Sync now">${I.sync}<span class="sync-dot" aria-hidden="true"></span></button>
        </div>
      </header>
      ${API.isDemo() ? `<div class="demo-banner" role="note">Demo · on this device only <button data-act="connect">Connect</button></div>` : ''}
      <main id="main" class="view">${VIEWS[view]()}</main>
      <nav class="nav" aria-label="Sections">
        ${navBtn('today', 'Today')}${navBtn('work', 'Work')}${navBtn('focus', 'Focus')}${navBtn('rhythm', 'Rhythm')}${navBtn('more', 'Studio')}
        ${view !== 'focus' ? `<button class="fab" data-act="quick" aria-label="Quick add (Ctrl K)">${I.plus}</button>` : ''}
      </nav>
      <div class="toasts" aria-live="polite"></div>
      <div class="compact-bar" aria-hidden="true">${{ today: 'Today', work: 'Work', focus: 'Focus', rhythm: 'Rhythm', more: 'Studio' }[view]}</div>`;
    paintSync();
    if (view === 'focus') paintTimer();
    choreograph(entering);
  }
  // Apple-style: stagger cards/rows on entry, rise headline words, count up stats, scroll-reveal the rest
  function choreograph(entering) {
    const main = $('#main'); if (!main) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const vh = innerHeight;
    main.querySelectorAll('.card, .section-h').forEach((c, i) => { c.style.setProperty('--i', Math.min(i, 8)); if (c.getBoundingClientRect().top > vh) c.classList.add('below'); });
    main.querySelectorAll('.card').forEach(card => card.querySelectorAll('.row-item').forEach((r, j) => r.style.setProperty('--j', Math.min(j, 8))));
    if (!entering || reduce) return;
    main.classList.add('enter'); setTimeout(() => main.classList.remove('enter'), 1400);
    const h = main.querySelector('.hero h1');
    if (h) { let w = 0; h.innerHTML = h.innerHTML.split(/(<[^>]+>|\s+)/).map(t => !t || /^</.test(t) ? t : /^\s+$/.test(t) ? t : `<span class="w" style="--w:${w++}">${t}</span>`).join(''); h.classList.add('words'); }
    main.querySelectorAll('.stat b, [data-count]').forEach(el => {
      const end = parseFloat(el.textContent); if (!(end > 0)) return; const t0 = performance.now(), dur = 700 + end * 30;
      const step = t => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(end * e); if (k < 1) requestAnimationFrame(step); };
      el.textContent = '0'; requestAnimationFrame(step);
    });
  }
  function go(v) {
    let ran = false; const fn = () => { if (ran) return; ran = true; view = v; closeSheet(true); render(); window.scrollTo({ top: 0 }); };
    if (!document.startViewTransition || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return fn();
    const t = document.startViewTransition(fn); [t.ready, t.finished, t.updateCallbackDone].forEach(p => p?.catch(() => {})); setTimeout(() => { if (!ran) { t.skipTransition?.(); fn(); } }, 400);   // never let a stalled transition block navigation
  }
  const navBtn = (v, l) => `<button data-nav="${v}" ${view === v ? 'aria-current="page"' : ''}>${I[v]}<span>${l}</span></button>`;

  const VIEWS = {
    today() {
      const st = S(), its = C.items(), open = its.filter(i => !i.done);
      const over = open.filter(i => C.daysUntil(i.due) < 0), dueToday = open.filter(i => C.daysUntil(i.due) === 0);
      const week = open.filter(i => { const d = C.daysUntil(i.due); return d >= 0 && d <= 7; });
      const top = [...open].sort((a, b) => b.score - a.score), carriedIds = new Set(C.carried().map(i => i.id)), one = top.find(i => !carriedIds.has(i.id));   // carried items already lead the page
      const name = st.settings.name ? `, <em>${esc(st.settings.name)}</em>` : '';
      const cap = C.capacity(7), pct = Math.round(cap.reduce((a, c) => a + c.load, 0) / Math.max(1, cap.reduce((a, c) => a + c.cap, 0)) * 100);
      const checkin = st.checkins[C.iso(new Date())] || {}, late = new Date().getHours() >= 16;
      const chip = (act, label) => `<button class="chip" data-act="${act}" style="min-height:36px;border:1px solid var(--line)">${label}</button>`;
      return `
      <div class="grid grid-2">
        <div class="grid">
          <section class="card hero">
            <p class="eyebrow">${new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
            <h1>${C.greeting()}${name}.</h1>
            <p class="sub">${summaryLine(over, dueToday, pct)}</p>
            <p class="statline"><span class="${over.length ? 'hot' : ''}"><b data-count>${over.length}</b> late</span><i>·</i><span><b data-count>${dueToday.length}</b> today</span><i>·</i><span><b data-count>${week.length}</b> this week</span></p>
            ${dayRibbon()}
            <div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap;align-items:center">
              ${API.aiReady() ? chip('ai-plan', '✦ Plan') : ''}${chip('ask', '✦ Ask')}${chip('brief-audio', '▶ Briefing')}${chip('overwhelm', 'Breathe')}${late ? chip('shutdown', 'Close the day') : ''}
              ${!checkin.energy && !late ? `<span class="tide-mini" role="group" aria-label="How is your energy?"><small>Energy</small>${[1, 2, 3, 4, 5].map(n => `<button data-energy="${n}" aria-label="Energy ${n} of 5">${['🌑', '🌘', '🌗', '🌖', '🌕'][n - 1]}</button>`).join('')}</span>` : ''}
            </div>
          </section>
          ${fixDayCard()}
          ${restGate()}
          ${carriedCard()}
          ${aiDayCard() || (one ? `
          <section class="card one" aria-label="Your one thing">
            <div class="one-top">${ring(one)}<div><p class="eyebrow">One thing</p><h3>${esc(one.title)}</h3></div></div>
            <div class="row"><span class="src src-${one.source}"></span><span class="muted">${esc(one.who)}</span><span class="due ${dueCls(one)}">${C.fmtDue(one.due)}</span></div>
            <div class="row"><button class="btn btn-ember" data-act="focus-on" data-id="${esc(one.id)}">Focus</button><button class="btn" data-open="${esc(one.id)}">Open</button></div>
          </section>` : '')}
          ${needsYouCard(its)}
          <div class="section-h"><h2>Next</h2><button class="link" data-nav="work">All →</button></div>
          <section class="card list">${top.slice(1).filter(i => !(i.status === 'new' && i.source === 'client')).slice(0, 4).map(rowItem).join('') || empty('All clear', 'Rest, or make something for joy.')}</section>
        </div>
        <div class="grid">
          <section class="card"><div class="timeline">${todayTimeline()}</div></section>
          ${dayReview()}
          ${weeklyCard()}
        </div>
      </div>`;
    },

    work() {
      const its = C.items();
      const f = { all: () => true, client: i => i.source === 'client', work: i => i.source === 'work', personal: i => i.source === 'personal', review: i => i.status === 'review' || i.status === 'Ready for Review', done: i => i.done }[filter];
      const list = its.filter(f).filter(i => filter === 'done' || !i.done);
      const groups = [['Overdue', i => C.daysUntil(i.due) < 0], ['Today', i => C.daysUntil(i.due) === 0], ['This week', i => { const d = C.daysUntil(i.due); return d > 0 && d <= 7; }], ['Later', i => C.daysUntil(i.due) > 7 || C.daysUntil(i.due) == null]];
      const sorted = [...list].sort((a, b) => (C.daysUntil(a.due) ?? 999) - (C.daysUntil(b.due) ?? 999) || b.score - a.score);
      const fb = (k, l) => `<button data-filter="${k}" aria-pressed="${filter === k}">${l}</button>`;
      return `
        <div class="section-h" style="margin-top:0"><h2 style="font-size:2.5rem">Work</h2><span class="muted num">${list.length}</span></div>
        <div class="filters" role="group" aria-label="Filter">${fb('all', 'All')}${fb('client', 'Clients')}${fb('work', 'YouVersion')}${fb('done', 'Done')}</div>
        ${filter === 'done' ? `<section class="card list">${sorted.map(rowItem).join('') || empty('Nothing finished yet', 'Your stones will gather here.')}</section>` :
        groups.map(([g, fn]) => { const rows = sorted.filter(fn); return rows.length ? `<div class="section-h"><h2>${g}</h2><span class="muted num">${rows.length}</span></div><section class="card list">${rows.map(rowItem).join('')}</section>` : ''; }).join('') || `<section class="card">${empty('All clear', 'Nothing here. Tap + to add something.')}</section>`}`;
    },

    focus() {
      const its = C.items().filter(i => !i.done).sort((a, b) => b.score - a.score);
      const energy = (S().checkins[C.iso(new Date())] || {}).energy;
      return `
      <div class="focus">
        <div class="modes" role="group" aria-label="Focus method">${Object.entries(MODES).map(([k, m]) => `<button data-mode="${k}" aria-pressed="${timer.mode === k}">${m.label}</button>`).join('')}</div>
        <p class="muted" style="margin:-6px 0 0;font-size:0.875rem" id="modeWhy">${timer.phase === 'idle' ? MODES[timer.mode].why : ''}</p>
        <div class="ring" id="ring">
          <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" fill="none" stroke="var(--line)" stroke-width="2"/><circle id="arc" cx="50" cy="50" r="46" fill="none" stroke="var(--sky)" stroke-width="3" stroke-linecap="round" stroke-dasharray="289" stroke-dashoffset="0"/></svg>
          <div><div class="time num" id="clock" role="timer" aria-live="off">25:00</div><div class="lbl" id="phase">Ready</div></div>
        </div>
        <div class="cycle-dots" aria-label="${timer.cycle % 4} of 4 sessions before a long break">${[0, 1, 2, 3].map(i => `<i class="${i < timer.cycle % 4 ? 'on' : ''}"></i>`).join('')}</div>
        <div class="focus-task">
          <label class="sr-only" for="ftask">What are you working on?</label>
          <select id="ftask" class="input"><option value="">Working on…</option>${its.map(i => `<option value="${esc(i.id)}" ${timer.taskId === i.id ? 'selected' : ''}>${esc(i.title)} · ${C.fmtDue(i.due)}</option>`).join('')}</select>
        </div>
        <div class="actions" style="justify-content:center">
          <button class="btn btn-primary" data-act="timer-toggle" id="tbtn">Begin</button>
          ${timer.phase !== 'idle' ? '<button class="btn" data-act="timer-stop">Stop</button>' : ''}
        </div>
        <div class="sounds"><button class="chip" data-act="sound-next" style="min-height:40px;padding:0 16px;border:1px solid var(--line)">♪ ${{ off: 'Silence', brown: 'Brown noise', rain: 'Rain', hum: 'Warm hum' }[timer.sound || 'off']}</button><span class="chip num" style="min-height:40px;padding:0 16px">${Math.round(C.focusMinutes(C.iso(new Date())))} min today</span></div>
      </div>`;
    },

    rhythm() {
      const cap = C.capacity(14), rr = C.restReport(), st = S();
      const maxR = Math.max(1.2, ...cap.map(c => c.ratio));
      const stones = C.items().filter(i => i.done && (C.parseDate(i.due) || new Date()).getFullYear() === new Date().getFullYear());
      const bells = C.BELLS.map(b => ({ ...b, at: st.settings.bells[b.id] }));
      const upcomingRest = cap.filter(c => c.rest).slice(0, 4);
      return `
        <div class="section-h" style="margin-top:0"><h2 style="font-size:2.5rem">Rhythm</h2></div>
        <div class="grid grid-2">
          <div class="grid">
            ${moneyCard()}
            <section class="card">
              <div class="pad" style="padding-bottom:0"><p class="eyebrow">Next 14 days</p></div>
              <div class="cap" role="img" aria-label="Fourteen day load chart">${cap.map((c, i) => `<div class="cap-col ${i === 0 ? 'today' : ''}" title="${c.date.toDateString()}: ${c.load.toFixed(1)}h of ${c.cap.toFixed(1)}h${c.rest ? ' · ' + esc(c.rest) : ''}"><div class="cap-bar ${c.rest ? 'rest' : c.ratio > 1 ? 'over' : c.ratio > .8 ? 'high' : ''}" style="height:${c.rest ? 100 : Math.max(6, Math.min(100, c.ratio / maxR * 100))}%">${c.rest ? '' : `<i style="height:100%"></i>`}</div><span>${'SMTWTFS'[c.date.getDay()]}</span><span>${c.date.getDate()}</span></div>`).join('')}</div>
              <div class="pad">${capInsight(cap)}</div>
            </section>
            ${weekPlanCard()}
            ${radarCard()}
            <section class="card">
              <div class="pad" style="padding-bottom:0"><p class="eyebrow">Ebenezer stones · <span class="num">${stones.length}</span></p></div>
              <div class="stones" aria-label="${stones.length} finished pieces" title="Thus far the LORD has helped us. 1 Samuel 7:12">${stones.map(s => `<span class="stone ${s.source === 'work' ? 'work' : ''}" title="${esc(s.title)}"></span>`).join('') || '<span class="muted" style="font-size:0.875rem">“Thus far the LORD has helped us.”</span>'}</div>
            </section>
          </div>
          <div class="grid">
            <section class="card pad">
              <p class="eyebrow">Rest</p>
              <p class="display" style="font-size:1.875rem;margin:8px 0 4px">${rr.daysSinceRest === 0 ? 'Rested.' : `${rr.daysSinceRest} day${rr.daysSinceRest > 1 ? 's' : ''} since rest`}</p>
              ${rr.focusHoursWeek ? `<p class="muted" style="margin:0 0 12px;font-size:.875rem">${rr.focusHoursWeek}h deep work this week</p>` : ''}
              <div class="meter" aria-label="Rest debt"><i style="width:${Math.min(100, rr.debt)}%"></i></div>
              
              ${rr.daysSinceRest ? '<button class="btn" style="margin-top:12px;width:100%" data-act="rested">I rested today</button>' : ''}
            </section>
            <section class="card">
              <div class="pad bells-head"><p class="eyebrow">Prayer bells</p><button class="switch" role="switch" aria-checked="${st.settings.bellsOn}" data-toggle="bellsOn" aria-label="Prayer bells"></button></div>
              <div class="bell-pills ${st.settings.bellsOn ? '' : 'off'}">${bells.map(b => `<label class="bell-pill"><span>${b.label}</span><input type="time" data-bell="${b.id}" value="${b.at}" aria-label="${b.label} time"></label>`).join('')}</div>
            </section>
            <section class="card pad">
              <p class="eyebrow">Reflections</p>
              ${st.journal.slice(-1).map(j => `<p style="margin:10px 0 0;font-size:0.875rem"><b>${new Date(j.at).toLocaleDateString(undefined, { weekday: 'short' })}:</b> ${esc(j.wins.filter(Boolean).join(' · ') || '—')}${j.thanks ? ` <span class="muted">· grateful for ${esc(j.thanks)}</span>` : ''}</p>`).join('') || '<p class="muted" style="font-size:0.875rem;margin:8px 0 0">Your shutdown notes will appear here.</p>'}
              <button class="btn" style="margin-top:12px;width:100%" data-act="shutdown">Close the day</button>
            </section>
          </div>
        </div>`;
    },

    more() {
      const st = S(), base = publicBase();
      const links = [['church', 'Church'], ['youversion', 'YouVersion'], ['logo', 'Logo'], ['business', 'Business'], ['event', 'Event'], ['social', 'Social'], ['print', 'Print'], ['video', 'Video'], ['', 'Any']];
      return `
        <div class="section-h" style="margin-top:0"><h2 style="font-size:2.5rem">Studio</h2></div>
        <div class="grid grid-2">
          <div class="grid">
            <section class="card">
              <div class="pad" style="padding-bottom:0"><p class="eyebrow">Brief links</p></div>
              ${!base ? '<p class="muted" style="font-size:.875rem;margin:8px 0 0">Ready once Tija is online.</p>' : `<div class="links-grid">${links.map(([k, l]) => `<button class="link-pill" data-share="${base}brief.html${k ? '?type=' + k : ''}" data-label="${l}">${l}<span aria-hidden="true">↗</span></button>`).join('')}</div>
              <div class="pad" style="padding-top:0"><button class="btn" style="width:100%" data-act="org-link">+ For a specific client</button></div>`}
            </section>
            <section class="card">
              <div class="pad" style="padding-bottom:0"><p class="eyebrow">Connections</p></div>
              <div class="set-group">
                <div class="set-row"><div class="l"><b>Sync</b><small>${API.isDemo() ? 'Off. Each device keeps its own copy.' : 'On. Your phone and Mac show the same thing.'}</small></div><button class="btn" data-act="connect">${API.isDemo() ? 'Set up' : 'Change'}</button></div>
                ${N() ? phoneRows() : ''}
                <div class="set-row"><div class="l"><b>Deadlines in your calendar app</b><small>Shows Tija deadlines in Google or Apple Calendar</small></div><button class="btn" data-act="ics" ${API.isDemo() ? 'disabled' : ''}>Copy link</button></div>
                ${[...st.jobs, ...st.work, ...st.events].some(x => x.sample) ? '<div class="set-row"><div class="l"><b>Sample data</b><small>Made-up jobs shown in demo mode</small></div><button class="btn" data-act="clear-samples">Clear</button></div>' : ''}
                <div class="set-row"><div class="l"><b>Notifications</b><small>Clashes, deadlines, bookings, morning and evening</small></div><button class="switch" role="switch" aria-checked="${st.settings.notify}" data-toggle="notify" aria-label="Notifications"></button></div>
              </div>
            </section>
          </div>
          <div class="grid">
            <section class="card">
              <div class="pad" style="padding-bottom:0"><p class="eyebrow">You</p></div>
              <div class="set-group">
                <div class="set-row"><div class="l"><b>Name</b></div><input class="input" style="width:150px" data-setting="name" value="${esc(st.settings.name)}" aria-label="First name"></div>
                <div class="set-row"><div class="l"><b>Deep-work hours</b></div><input class="input" type="number" min="1" max="12" style="width:84px" data-setting="focusHours" value="${st.settings.focusHours}" aria-label="Focus hours"></div>
                <div class="set-row"><div class="l"><b>Rest day</b></div><select class="input" style="width:140px" data-setting="restDay" aria-label="Rest day">${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d, i) => `<option value="${i}" ${+st.settings.restDay === i ? 'selected' : ''}>${d}</option>`).join('')}</select></div>
                <div class="set-row"><div class="l"><b>Buffer days</b></div><input class="input" type="number" min="0" max="5" style="width:84px" data-setting="bufferDays" value="${st.settings.bufferDays}" aria-label="Buffer days"></div>
                <div class="set-row"><div class="l"><b>App lock</b></div><button class="btn" data-act="pin">${st.settings.pinHash ? 'Change' : 'Set PIN'}</button></div>
              </div>
            </section>
            ${matchMedia('(display-mode: standalone)').matches || navigator.standalone ? '' : `<section class="card pad">
              <details class="install-d"><summary><span class="eyebrow" style="margin:0">Install Tija</span><span class="muted" style="margin-left:auto;font-size:.8125rem">How</span></summary>
              <dl class="kv" style="grid-template-columns:76px 1fr;margin:12px 0 0">
                <dt>iPhone</dt><dd>Safari → Share → <b>Add to Home Screen</b></dd>
                <dt>Android</dt><dd>Chrome → ⋮ → <b>Install app</b></dd>
                <dt>Mac</dt><dd>Safari → File → <b>Add to Dock</b></dd>
              </dl></details>
              ${installPrompt ? '<button class="btn btn-ember" style="width:100%;margin-top:12px" data-act="install">Install now</button>' : ''}
            </section>`}
            ${window.SelahNative ? catcherCard() : ''}
            <section class="card">
              <div class="pad" style="padding-bottom:0"><p class="eyebrow">Your data</p></div>
              <div class="set-group">
                <div class="set-row"><div class="l"><b>Export my data</b></div><button class="btn" data-act="export">Export</button></div>
                <div class="set-row"><div class="l"><b>Delete all my data</b></div><button class="btn" data-act="wipe" style="color:var(--rose-ink)">Delete</button></div>
                <div class="set-row"><div class="l"><b>Privacy</b></div><a class="btn" href="privacy.html">Read</a></div>
              </div>
            </section>
          </div>
        </div>`;
    }
  };

  // ---------- pieces ----------
  const empty = (h, p) => `<div class="empty"><p class="display">${h}</p><p>${p}</p></div>`;
  const dueCls = i => { const d = C.daysUntil(i.due); return i.done ? '' : d < 0 ? 'over' : d <= 1 ? 'soon' : ''; };
  const statusChip = i => { const lbl = i.kind === 'job' ? C.JOB_LABEL[i.status] : i.status; return `<span class="st st-${esc(String(i.status).split(' ')[0])}">${esc(lbl)}</span>`; };
  const LOUD = new Set(['new', 'review', 'revisions', 'Ready for Review']);
  function rowItem(i) {
    return `<button class="row-item" data-open="${esc(i.id)}">
      <span class="prio ${i.done ? '' : 'p' + i.p}" aria-label="${i.done ? 'Done' : 'Priority ' + i.p}">${i.done ? '✓' : 'P' + i.p}</span>
      <span><span class="t">${esc(i.title)}</span><span class="m"><span class="src src-${i.source}" aria-hidden="true"></span>${esc(i.who || (i.source === 'personal' ? 'Personal' : ''))}${i.ref && i.ref.sample ? '<span class="st st-sample">Sample</span>' : ''}${LOUD.has(i.status) && !(i.status === 'new' && i.source !== 'client') ? statusChip(i) : ''}</span></span>
      <span class="due ${dueCls(i)}">${C.fmtDue(i.due)}</span></button>`;
  }
  function summaryLine(over, today, pct) {
    if (over.length) return `${over.length} late. Start with the oldest.`;
    if (today.length) return `${today.length} due today. One at a time.`;
    if (pct > 100) return 'Week’s overfull. Move something.';
    return pct > 70 ? 'Full week. Guard your mornings.' : 'Spacious week. Work slowly.';
  }

  function tideAdvice(e, short) {
    const t = { 1: ['Running on empty. Do one small thing, then rest without guilt.', 'try Sprint 15'], 2: ['Low tide. Admin and easy wins first; save craft for tomorrow morning.', 'try Sprint 15'], 3: ['Steady. Pomodoros will carry you.', 'Pomodoro fits'], 4: ['Good energy. Put your hardest design first.', '52/17 fits'], 5: ['High tide. Protect a 90-minute deep block for the hardest piece.', 'Deep 90 fits'] }[e];
    return short ? t[1] : t[0];
  }
  function todayBlocks() {
    const st = S(), now = new Date(), k = C.iso(now), list = [];
    for (const e of C.allEvents()) if (!e.allDay && C.iso(new Date(e.start)) === k) list.push({ t: new Date(e.start), end: new Date(e.end), title: e.title, sub: '', kind: e.kind });
    if (st.settings.bellsOn) for (const b of C.BELLS) { const [h, m] = st.settings.bells[b.id].split(':'); const t = new Date(); t.setHours(+h, +m, 0, 0); list.push({ t, end: new Date(t.getTime() + 5 * 6e4), title: b.label, sub: '', kind: 'prayer' }); }
    for (const f of st.focusLog.filter(f => f.at.slice(0, 10) === k)) list.push({ t: new Date(new Date(f.at).getTime() - f.min * 6e4), end: new Date(f.at), title: `Focused ${f.min} min`, sub: f.title || '', kind: 'work' });
    return list.sort((a, b) => a.t - b.t);
  }
  function todayTimeline() {
    const now = new Date(), list = todayBlocks();
    let nowPlaced = false; const out = [];
    for (const x of list) {
      if (!nowPlaced && x.t > now) { out.push(`<div class="tl-item now" data-time="${C.fmtTime(now)}"><b>Now</b></div>`); nowPlaced = true; }
      out.push(`<div class="tl-item k-${x.kind} ${x.end < now ? 'past' : ''}" data-time="${C.fmtTime(x.t)}"><b>${esc(x.title)}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ''}</div>`);
    }
    if (!nowPlaced) out.push(`<div class="tl-item now" data-time="${C.fmtTime(now)}"><b>Now</b></div>`);
    return out.join('');
  }
  // The day as one horizon line: blocks grow in, a sand marker breathes at now.
  function dayRibbon() {
    const H0 = 7, H1 = 21, pos = d => Math.max(0, Math.min(100, ((d.getHours() + d.getMinutes() / 60) - H0) / (H1 - H0) * 100));
    const now = new Date(), blocks = todayBlocks().filter(x => x.end.getHours() >= H0 && x.t.getHours() < H1);
    const bars = blocks.map((x, k) => { const l = pos(x.t), w = Math.max(1.5, pos(x.end) - l); return `<i class="rb-b k-${x.kind} ${x.end < now ? 'past' : ''}" style="left:${l}%;width:${w}%;--k:${Math.min(k, 8)}" title="${esc(C.fmtTime(x.t) + ' ' + x.title)}"></i>`; }).join('');
    const hrs = [8, 10, 12, 14, 16, 18, 20].map(h => `<span style="left:${(h - H0) / (H1 - H0) * 100}%">${h > 12 ? h - 12 : h}</span>`).join('');
    const h = now.getHours(), nowMark = h >= H0 && h < H1 ? `<span class="rb-now" style="left:${pos(now)}%"><em>Now</em></span>` : '';
    if (!nowMark) return '';   // the day line only makes sense during the day (7am–9pm)
    return `<div class="ribbon" role="img" aria-label="Your day: ${blocks.length} blocks between 7am and 9pm">${'<div class="rb-track">' + bars + nowMark + '</div>'}<div class="rb-hours" aria-hidden="true">${hrs}</div></div>`;
  }
  // Focus logged on an item against its effort estimate
  function ring(it) {
    const done = S().focusLog.filter(f => f.id === it.id).reduce((a, f) => a + f.min, 0) / 60, p = it.effort ? Math.min(1, done / it.effort) : 0;
    return `<svg class="one-ring" viewBox="0 0 64 64" role="img" aria-label="${Math.round(p * 100)}% of the estimated time focused" style="--p:${p.toFixed(3)}"><circle class="trk" cx="32" cy="32" r="26"/><circle class="val" cx="32" cy="32" r="26"/></svg>`;
  }
  // ---------- day review: what you finished, one tip when it helps, one line of old wisdom ----------
  // Quotes are word for word from public-domain translations on Project Gutenberg (free to read in full).
  const BOOKS = { war: ['Sun Tzu', 'The Art of War', 'https://www.gutenberg.org/ebooks/132'], med: ['Marcus Aurelius', 'Meditations', 'https://www.gutenberg.org/ebooks/2680'], ench: ['Epictetus', 'The Enchiridion', 'https://www.gutenberg.org/ebooks/45109'] };
  const WISDOM = [
    ['plan', 'war', 'Ponder and deliberate before you make a move.'],
    ['overfull', 'war', 'He will win who knows when to fight and when not to fight.'],
    ['buffer', 'war', 'The good fighters of old first put themselves beyond the possibility of defeat, and then waited for an opportunity of defeating the enemy.'],
    ['prep', 'war', '…the victorious strategist only seeks battle after the victory has been won…'],
    ['clash', 'war', 'Water shapes its course according to the nature of the ground over which it flows…'],
    ['any', 'war', 'If you know the enemy and know yourself, you need not fear the result of a hundred battles.'],
    ['any', 'med', '…our life is short; we must endeavour to gain the present time with best discretion and justice.'],
    ['rest', 'med', '…it is in thy power to retire into thyself, and to be at rest, and free from all businesses.'],
    ['stress', 'ench', 'Men are disturbed not by things, but by the views which they take of things.'],
    ['start', 'ench', 'Begin therefore with little things.']
  ];
  function dayReview() {
    const now = new Date(); if (now.getHours() < 15) return '';
    const k = C.iso(now), st = S();
    const delivered = st.jobs.filter(j => (j.deliveredAt || '').slice(0, 10) === k).length, mins = C.focusMinutes(k);
    const open = C.items().filter(i => !i.done), late = open.filter(i => C.daysUntil(i.due) < 0).length;
    const cap = C.capacity(7), pct = cap.reduce((a, c) => a + c.load, 0) / Math.max(1, cap.reduce((a, c) => a + c.cap, 0));
    const tmr = C.iso(new Date(now.getTime() + C.DAY)), clash = C.clashes(2).find(c => c.day === tmr);
    const wins = [delivered && `You delivered ${delivered} piece${delivered > 1 ? 's' : ''}.`, mins >= 10 && `${mins} minutes of deep focus.`].filter(Boolean);
    const affirm = wins.length ? wins.join(' ') : st.checkins[k] ? 'You showed up and checked in. That counts.' : 'Rest counts too. Tomorrow is a new start.';
    const tip = late ? ['plan', 'Something slipped. A short, kind note to the client tonight keeps their trust.']
      : clash ? ['clash', `Tomorrow: ${clash.text}. Choose one now, while it is calm.`]
      : pct > 1 ? ['overfull', 'Your week is over capacity. Move or decline one thing tonight.']
      : mins < 45 && open.length ? ['prep', 'Protect one 52-minute focus block first thing tomorrow, before messages.']
      : !wins.length ? ['start', 'Pick the smallest next step for tomorrow and write it down.'] : null;
    const pool = WISDOM.filter(w => w[0] === (tip ? tip[0] : 'any')), all = pool.length ? pool : WISDOM.filter(w => w[0] === 'any');
    const [, bk, text] = all[(now.getDate() + now.getMonth()) % all.length], [who, book, url] = BOOKS[bk];
    return `<section class="card review" aria-label="Day review">
      <p class="eyebrow">Today, done</p>
      <h3>${esc(affirm)}</h3>
      ${tip ? `<p class="tip">${esc(tip[1])}</p>` : ''}
      <figure class="wisdom"><blockquote>${esc(text)}</blockquote><figcaption>${esc(who)} · <a href="${url}" target="_blank" rel="noopener">${esc(book)} ↗</a></figcaption></figure>
    </section>`;
  }
  // ---------- fix my day ----------
  function fixDayCard() {
    const f = C.fixDay(); if (!f) return '';
    const day = C.parseDate(f.to).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
    return `<section class="card fix" aria-label="Fix my day"><p class="eyebrow">Today is ${f.over} h over</p>
      <p class="fix-line">Move <b>${esc(f.item.title)}</b> to ${esc(day)}? That day has room.</p>
      <div class="actions"><button class="btn btn-ember" data-act="fix-day" data-id="${esc(f.item.id)}" data-to="${f.to}">${f.needsNote ? 'Move and tell them' : 'Move it'}</button></div></section>`;
  }
  // ---------- client memory ----------
  function memoryHtml(j) {
    const m = C.clientMemory(j); if (!m) return '';
    if (m.first) return '<p class="memory">First job with this client.</p>';
    const bits = [`${m.jobs} job${m.jobs > 1 ? 's' : ''} before`, m.revisions != null && `${m.revisions.toFixed(1).replace(/\.0$/, '')} revisions on average`,
      m.reply != null && `replies in about ${Math.max(1, Math.round(m.reply))} day${Math.round(m.reply) > 1 ? 's' : ''}`, `prefers ${m.via}`, m.hours && `${m.hours} h focused`,
      m.billed && `${S().settings.currency} ${m.billed.toLocaleString()} quoted`].filter(Boolean);
    return `<p class="memory"><span>Working with them</span>${bits.map(esc).join(' · ')}</p>`;
  }
  // ---------- month in money ----------
  function moneyCard() {
    const mm = C.monthMoney(); if (!mm.rows.length) return '';
    const label = new Date(mm.month + '-01').toLocaleDateString(undefined, { month: 'long' }), cur = mm.currency;
    const text = `${label} summary\n` + mm.rows.map(r => `${r.client}: ${r.jobs} job${r.jobs > 1 ? 's' : ''}, ${r.hours} h${r.value ? `, ${cur} ${r.value.toLocaleString()}` : ''}`).join('\n') + `\nTotal: ${mm.hours} h${mm.value ? `, ${cur} ${mm.value.toLocaleString()}` : ''}`;
    return `<section class="card"><div class="pad" style="padding-bottom:0"><p class="eyebrow">${esc(label)} in money</p>
      <p class="display" style="font-size:1.75rem;margin:6px 0 0">${mm.value ? `${esc(cur)} ${mm.value.toLocaleString()}` : `${mm.hours} h`}</p><p class="muted" style="margin:2px 0 0;font-size:.875rem">${mm.hours} h of client work · ${mm.rows.length} client${mm.rows.length > 1 ? 's' : ''}</p></div>
      <div class="list">${mm.rows.slice(0, 6).map(r => `<div class="row-item" style="cursor:default;grid-template-columns:1fr auto"><span><span class="t">${esc(r.client)}</span><span class="m">${r.jobs} job${r.jobs > 1 ? 's' : ''} · ${r.hours} h</span></span><span class="due">${r.value ? esc(cur) + ' ' + r.value.toLocaleString() : ''}</span></div>`).join('')}</div>
      <div class="pad" style="padding-top:8px"><button class="btn" style="width:100%" data-copy="${esc(text)}">Copy for invoices</button></div></section>`;
  }
  // ---------- quote in one tap ----------
  function quoteBase(j) {
    const st = S().settings, rate = st.rates[j.category] ?? st.rates.other, pace = (C.learnedPace()[j.category] || {}).ratio || 1;
    return Math.round(rate * pace / 500) * 500;   // your rate, adjusted by how long this kind of job really takes you
  }
  function quoteHint(j) { const b = quoteBase(j); return b ? `~${S().settings.currency} ${b.toLocaleString()}` : ''; }
  function capInsight(cap) {
    const over = cap.filter(c => !c.rest && c.ratio > 1);
    if (!over.length) return `<p style="margin:0;font-size:.9375rem">Room to breathe.</p>`;
    return `<p style="margin:0;font-size:.9375rem"><b>${over[0].date.toLocaleDateString(undefined, { weekday: 'long' })}</b> is overfull${over.length > 1 ? ` (+${over.length - 1} more)` : ''}. Start early or move something.</p>`;
  }

  function sayNoCard(top) {
    const cand = [...top].reverse().find(i => i.source === 'client' && i.status !== 'review' && i.ref.contact);
    if (!cand) return `<p class="muted" style="font-size:0.8125rem;margin:10px 0 0">You’re over capacity. Consider moving a personal task.</p>`;
    return `<p style="font-size:0.8125rem;margin:10px 0 0">You’re over capacity. The lowest-priority client piece is <b>${esc(cand.title)}</b>.</p><button class="btn" style="margin-top:8px;width:100%" data-act="reschedule" data-id="${esc(cand.id)}">Draft a kind reschedule message</button>`;
  }

  // Rest and Scripture support the work; they never block it. A slim note on rest days and at night.
  function restGate() {
    const k = C.iso(new Date()), h = new Date().getHours(), rest = C.isRestDay(C.today0()), night = h >= 22 || h < 5;
    if (!rest && !night) return '';
    const [v, ref] = night ? ['In peace I will lie down and sleep, for you alone, LORD, make me dwell in safety.', 'Psalm 4:8'] : C.verseFor(k + 'sabbath');
    return `<a class="card rest-note" href="${C.bibleUrl(ref)}" target="_blank" rel="noopener">
      <span class="eyebrow">${night ? 'Rest well' : esc(rest)}</span><span class="rest-verse">“${esc(v)}”</span><span class="muted rest-ref">${ref} · NIV</span></a>`;
  }

  // Loops to close: reviews waiting too long, delivered work to follow up (feedback + testimonial)
  function followUps() {
    const out = [], now = Date.now(), st = S();
    for (const j of st.jobs) {
      if (j.source === 'personal' || !j.contact) continue;
      const last = (j.history || []).slice(-1)[0], since = last ? (now - new Date(last.at)) / C.DAY : 0;
      const key = j.id + ':' + j.status;
      if ((st.followed || {})[key]) continue;
      if (j.status === 'review' && since >= 3) out.push({ j, key, kind: 'nudge', label: `In review ${Math.floor(since)} days`, msg: C.message('nudge', j) });
      if (j.status === 'delivered' && since >= 3 && since < 30) out.push({ j, key, kind: 'thanks', label: 'Delivered ' + Math.floor(since) + ' days ago', msg: C.message('thanks', j) });
    }
    return out;
  }
  const first = j => (j.contact?.name || '').split(' ')[0] || 'there';
  function needsYouCard(its) {
    const briefs = its.filter(i => i.status === 'new' && i.source === 'client').map(i => rowItem(i).replace('</button>', '') + `</button><div class="quick-quote"><button class="chip" data-act="quote" data-id="${esc(i.id)}">Quote ${esc(quoteHint(i.ref))}</button></div>`);
    const loops = followUps().map(x => `<div class="row-item" style="cursor:default"><span class="prio">${x.kind === 'nudge' ? '⏳' : '💌'}</span><span><span class="t">${esc(x.j.title)}</span><span class="m">${x.kind === 'nudge' ? 'Check in' : 'Say thanks'}</span></span><span style="display:flex;gap:6px">${x.j.contact.whatsapp ? `<a class="chip" data-followed="${esc(x.key)}" href="${smsHref(x.j.contact.whatsapp, x.msg)}">SMS</a><a class="chip" target="_blank" rel="noopener" data-followed="${esc(x.key)}" href="https://wa.me/${digits(x.j.contact.whatsapp)}?text=${encodeURIComponent(x.msg)}">WA</a>` : ''}<button class="chip" style="border:0" data-followed="${esc(x.key)}" aria-label="Dismiss">✕</button></span></div>`);
    const rows = [...briefs, ...loops].slice(0, 3); if (!rows.length) return '';
    return `<section class="card"><div class="pad" style="padding-bottom:4px"><p class="eyebrow">Needs you</p></div><div class="list">${rows.join('')}</div></section>`;
  }

  function weeklyCard() {
    const tmr = new Date(C.today0().getTime() + C.DAY);
    if (!C.isRestDay(tmr) || new Date().getHours() < 12) return '';
    const wk = Date.now() - 7 * C.DAY, st = S();
    const shipped = st.jobs.filter(j => j.status === 'delivered' && (j.history || []).some(h => h.status === 'delivered' && new Date(h.at) > wk));
    const pub = st.work.filter(w => (w.status === 'Published' || w.status === 'Approved') && C.daysUntil(w.date) >= -7 && C.daysUntil(w.date) <= 0);
    const mins = st.focusLog.filter(f => new Date(f.at) > wk).reduce((a, f) => a + f.min, 0);
    const next = C.items().filter(i => !i.done && C.daysUntil(i.due) >= 0 && C.daysUntil(i.due) <= 9).sort((a, b) => b.score - a.score).slice(0, 3);
    return `<section class="card pad" style="background:linear-gradient(160deg,color-mix(in srgb,var(--gold) 18%,var(--card)),var(--card) 70%)"><p class="eyebrow">Weekly Selah · before you rest</p>
      <p class="display" style="font-size:1.75rem;margin:8px 0">${shipped.length + pub.length} piece${shipped.length + pub.length === 1 ? '' : 's'} finished, ${Math.round(mins / 60)}h of deep work.</p>
      ${shipped.concat(pub).length ? `<p class="muted" style="font-size:0.875rem;margin:0">${[...shipped.map(j => j.title), ...pub.map(C.workTitle)].map(esc).join(' · ')}</p>` : ''}
      ${next.length ? `<p style="font-size:0.875rem;margin:12px 0 0"><b>Waiting after rest:</b> ${next.map(i => esc(i.title)).join(', ')}. They’ll keep.</p>` : ''}
      <p style="font-size:0.875rem;margin:12px 0 0;font-style:italic">Thank God for what was done. Hand Him what wasn’t. Then close the laptop.</p>
      <div class="actions" style="margin-top:12px"><button class="btn" data-act="share-week" data-text="${esc(`This week: ${shipped.length + pub.length} piece${shipped.length + pub.length === 1 ? '' : 's'} finished, ${Math.round(mins / 60)}h of deep work. Thank God for every one. Ebenezer: thus far the Lord has helped us.`)}">Share this week</button></div></section>`;
  }
  function todayPlanCard() {
    const p = C.plan(1).days[0];
    if (p.rest) return '';
    return `<section class="card"><div class="pad" style="padding-bottom:4px"><p class="eyebrow">Today’s plan · ${p.blocks.reduce((a, b) => a + b.hrs, 0)}h</p></div>
      ${p.blocks.length ? `<div class="list">${p.blocks.map(b => `<button class="row-item" data-open="${esc(b.id)}"><span class="prio p${b.p}">${b.hrs}h</span><span><span class="t">${esc(b.title)}</span></span><span class="src src-${b.source}"></span></button>`).join('')}</div>` : `<p class="muted pad" style="margin:0;font-size:0.875rem">${new Date().getHours() >= 17 ? 'The work day is done. What’s left can wait for tomorrow.' : 'Nothing planned. A good day to get ahead or rest.'}</p>`}</section>`;
  }
  function weekPlanCard() {
    const { days, atRisk } = C.plan(7), pat = C.patterns();
    return `<section class="card"><div class="pad" style="padding-bottom:0"><p class="eyebrow">Your week</p></div>
      ${atRisk.length ? `<div class="pad" style="padding-bottom:0"><p style="margin:0;font-size:0.875rem;color:var(--rose-ink)"><b>At risk:</b> ${atRisk.map(a => esc(a.title)).join(', ')}</p></div>` : ''}
      <div class="pad" style="display:grid;gap:12px">${days.map((d, i) => `<div><p style="margin:0 0 4px;font-weight:600;font-size:0.875rem">${i === 0 ? 'Today' : d.date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric' })} ${d.rest ? `<span class="chip" style="background:color-mix(in srgb,var(--sage) 22%,transparent);color:var(--sage-ink)">${esc(d.rest)}</span>` : `<span class="muted num" style="font-weight:400;font-size:0.75rem">${(d.cap - d.free).toFixed(1)}/${d.cap.toFixed(1)}h</span>`}</p>${d.blocks.map(b => `<button class="chip" data-open="${esc(b.id)}" style="margin:2px 4px 2px 0;border:0;min-height:30px"><span class="src src-${b.source}"></span>${esc(b.title.length > 34 ? b.title.slice(0, 32) + '…' : b.title)} · ${b.hrs}h</button>`).join('') || (d.rest ? '' : '<span class="muted" style="font-size:0.8125rem">Open space</span>')}</div>`).join('')}</div>
      ${pat ? `<div class="pad" style="padding-top:0"><p style="margin:0;font-size:0.875rem">You focus best around <b>${pat.bestStart}:00–${pat.bestEnd}:00</b> (${pat.share}% of deep work). Guard that window.</p></div>` : ''}</section>`;
  }
  function radarCard() {
    const r = C.seasons(75).slice(0, 4); if (!r.length) return '';
    return `<section class="card pad"><p class="eyebrow">Seasonal radar</p>${r.map(x => `<div style="display:flex;justify-content:space-between;gap:10px;margin-top:10px"><div><b style="font-weight:600">${esc(x.name)}</b><div class="muted" style="font-size:0.8125rem">${x.days === 0 || !x.startBy ? '' : C.daysUntil(x.startBy) >= 0 ? `Start by ${C.fmtDue(x.startBy)}` : '<span style="color:var(--ember-ink)">Start now</span>'}</div></div><span class="due num">${x.days === 0 ? 'Today' : 'in ' + x.days + 'd'}</span></div>`).join('')}</section>`;
  }
  function speakBriefing() {
    if (!('speechSynthesis' in window)) { toast('Speech isn’t available here'); return; }
    if (speechSynthesis.speaking) { speechSynthesis.cancel(); return; }
    const its = C.items().filter(i => !i.done).sort((a, b) => b.score - a.score), over = its.filter(i => C.daysUntil(i.due) < 0), today = its.filter(i => C.daysUntil(i.due) === 0);
    const plan = C.plan(1).days[0], ev = C.allEvents().filter(e => !e.allDay && C.iso(new Date(e.start)) === C.iso(new Date()) && new Date(e.start) > new Date());
    const [v, ref] = C.verseFor(C.iso(new Date()));
    const parts = [`${C.greeting()}${S().settings.name ? ', ' + S().settings.name : ''}.`, v + ' ' + ref.replace(':', ', verse ') + '.',
      C.isRestDay(C.today0()) ? 'Today is a rest day. Nothing on your list is more important than that.' : '',
      over.length ? `${over.length} item${over.length > 1 ? 's are' : ' is'} overdue, starting with ${over[0].title}.` : 'Nothing is overdue.',
      today.length ? `Due today: ${today.map(i => i.title).join(', ')}.` : '',
      its[0] ? `If you do one thing, make it ${its[0].title}.` : '',
      ev.length ? `You have ${ev.length} meeting${ev.length > 1 ? 's' : ''}, the next is ${ev[0].title} at ${C.fmtTime(ev[0].start)}.` : '',
      plan.blocks.length ? `Your plan holds ${plan.blocks.reduce((a, b) => a + b.hrs, 0)} focused hours.` : '', 'Go gently. You are not behind on being loved.'];
    const u = new SpeechSynthesisUtterance(parts.filter(Boolean).join(' ')); u.rate = .98; u.pitch = 1; speechSynthesis.speak(u);
  }
  function openOverwhelm() {
    const one = C.items().filter(i => !i.done).sort((a, b) => b.score - a.score)[0];
    openSheet(`<p class="eyebrow">Breathe first</p><h2>Only one thing exists right now.</h2>
      <div class="ring breathing" style="width:160px;margin:18px auto"><div class="lbl">in 4 · out 6</div></div>
      ${one ? `<p class="display" style="font-size:1.75rem;text-align:center;margin:0">${esc(one.title)}</p><p class="first-step" style="margin:14px auto;max-width:42ch">Smallest next step: ${esc(C.FIRST[one.cat] || C.FIRST.other)}</p>
      <div class="actions"><button class="btn btn-ember" data-act="focus-on" data-id="${esc(one.id)}">15 minutes on this</button><button class="btn" data-act="pray">Pray first</button></div>` : '<p style="text-align:center">Nothing is waiting. Rest.</p>'}
      <p class="muted" style="font-size:0.8125rem;text-align:center;margin-top:16px">Everything else is still safely written down. You don’t have to hold it.</p>`, 'overwhelm');
  }

  // ---------- sheets ----------
  // ---------- assistant (Gemini via your backend) ----------
  const aiCache = {};
  function aiBriefHtml(j) {
    const r = aiCache['b:' + j.id];
    if (!r) return `<button class="ai-chip" data-act="ai-brief" data-id="${esc(j.id)}">✦ Read this brief</button>`;
    if (r === 'busy') return '<p class="ai-busy">Reading…</p>';
    return `<p class="ai-sum">${esc(r.summary)}</p>
      ${r.missing.length ? `<ul class="ai-ask">${r.missing.map(q => `<li>${esc(q)}</li>`).join('')}</ul><button class="chip" data-copy="${esc(r.missing.join('\n'))}">Copy questions</button>` : ''}
      ${r.risk ? `<p class="ai-risk">${esc(r.risk)}</p>` : ''}
      ${r.hours && r.hours !== findItem(j.id)?.effort ? `<button class="chip" data-act="ai-hours" data-id="${esc(j.id)}" data-hours="${r.hours}">Use ${r.hours}h</button>` : ''}`;
  }
  async function aiBrief(id) {
    const it = findItem(id), j = it.ref, box = () => $('#aiBrief');
    aiCache['b:' + id] = 'busy'; if (box()) box().innerHTML = aiBriefHtml(j);
    const r = await API.ai('brief', { category: j.category, due: j.due, estimateHrs: C.EFFORT[j.category] || 3, brief: j.brief?.answers?.length ? Object.fromEntries(j.brief.answers.slice(0, 40).map(x => [x.q, x.a])) : { summary: j.brief?.summary } }, C.learned()).catch(e => ({ ok: false, error: e.message }));
    if (!r.ok) { delete aiCache['b:' + id]; toast(r.error); }
    else aiCache['b:' + id] = r;
    if (box()) box().innerHTML = aiBriefHtml(j);
  }
  async function aiWrite(d) {
    const j = findItem(d.id).ref, ta = $('#' + d.target), btn = $(`[data-act="ai-write"][data-target="${d.target}"]`);
    if (btn) { btn.disabled = true; btn.textContent = 'Writing…'; }
    const link = ($('#dlink')?.value || j.link || '').trim();
    const r = await API.ai('message', { kind: d.kind, first: (j.contact?.name || '').split(/\s+/)[0], title: j.title, link, date: j.due, sign: S().settings.name }, C.learned()).catch(e => ({ ok: false, error: e.message }));
    if (btn) { btn.disabled = false; btn.textContent = '✦ Write for me'; }
    if (!r.ok) return toast(r.error);
    const before = ta.value; ta.value = r.text; toast('Drafted. Edit anything.', { label: 'Undo', fn: () => { ta.value = before; } });
  }
  // AI is the planner: once a day (and whenever you ask) it reads your work, rest and calendar and sets the day.
  function aiDayCard() {
    const p = S().aiPlan; if (!API.aiReady() || !p || p.date !== C.iso(new Date())) return '';
    const f = findItem(p.focus), moves = (p.moves || []).filter(m => findItem(m.id) && !findItem(m.id).done);
    return `<section class="card one" aria-label="Your day">
      <p class="eyebrow">Your day <button class="chip" data-act="ai-plan" style="float:right;border:0;min-height:28px" aria-label="Re-plan">↻</button></p>
      <h3>${esc(p.note || 'Here’s your day.')}</h3>
      ${f && !f.done ? `<div class="row"><span class="src src-${f.source}"></span><span class="muted">Start with</span><b>${esc(f.title)}</b></div><div class="row"><button class="btn btn-ember" data-act="focus-on" data-id="${esc(f.id)}">Focus</button><button class="btn" data-open="${esc(f.id)}">Open</button></div>` : ''}
      ${moves.length ? `<div class="list" style="margin-top:10px">${moves.map(m => `<button class="row-item" data-open="${esc(m.id)}"><span class="prio">✦</span><span><span class="t">${esc(findItem(m.id).title)}</span><span class="m">${esc(m.say)}</span></span><span></span></button>`).join('')}</div>` : ''}
    </section>`;
  }
  let planBusy = false;
  async function aiPlan(force) {
    if (!API.aiReady() || planBusy) return;
    const today = C.iso(new Date()); if (!force && S().aiPlan?.date === today) return;
    planBusy = true; if (force) toast('Re-planning your day…');
    const pl = C.plan(7), open = C.items().filter(i => !i.done).sort((a, b) => b.score - a.score).slice(0, 20);
    const r = await API.ai('plan', { today, items: open.map(i => ({ id: i.id, title: i.title, due: i.due, hours: i.effort, p: i.p, status: C.daysUntil(i.due) < 0 ? 'LATE, carried forward' : i.status })), days: pl.days.map(d => ({ date: C.iso(d.date), rest: d.rest || '', cap: +(d.cap || 0).toFixed(1), load: +(d.cap - d.free || 0).toFixed(1) })) }, C.learned()).catch(e => ({ ok: false, error: e.message }));
    planBusy = false;
    if (!r.ok) { if (force) toast(r.error); return; }
    S().aiPlan = { date: today, focus: r.focus, note: r.note, moves: r.moves }; C.save(); if (view === 'today') render();
  }
  function carriedCard() {
    const c = C.carried(); if (!c.length) return '';
    return `<section class="card"><div class="pad" style="padding-bottom:4px"><p class="eyebrow">Carried forward · top priority</p></div><div class="list">${c.slice(0, 4).map(i => `<div class="row-item"><span class="prio p1">P1</span><button class="plain" data-open="${esc(i.id)}"><span class="t">${esc(i.title)}</span><span class="m">${esc(i.who)} · due ${-C.daysUntil(i.due) === 1 ? 'yesterday' : -C.daysUntil(i.due) + ' days ago'}</span></button>${i.needsNote ? `<button class="chip" data-act="delay" data-id="${esc(i.id)}" style="border:1px solid var(--line)">Let them know</button>` : '<span class="muted" style="font-size:.75rem">Told ✓</span>'}</div>`).join('')}</div></section>`;
  }
  function openDelay(id) {
    const j = findItem(id).ref, late = new Date().getHours() >= 15, nd = C.iso(new Date(Date.now() + (late ? 1 : 0) * C.DAY));
    const msg = C.message('delay', j, { newdate: nd }), c = j.contact || {};
    openSheet(`<p class="eyebrow">Carried forward</p><h2>A kind heads-up</h2>
      <div class="field"><label for="dnew">New delivery day</label><input id="dnew" class="input" type="date" value="${nd}" min="${C.iso(new Date())}"></div>
      <div class="field"><label for="dmsg2">Message</label><textarea id="dmsg2" class="input" style="min-height:150px">${esc(msg)}</textarea></div>
      <div class="actions">${c.whatsapp ? `<button class="btn btn-ember" data-act="delay-send" data-how="sms" data-id="${esc(id)}">SMS</button><button class="btn" data-act="delay-send" data-how="wa" data-id="${esc(id)}">WhatsApp</button>` : ''}${j.thread && window.SelahNative ? `<button class="btn ${c.whatsapp ? '' : 'btn-ember'}" data-act="delay-send" data-how="chat" data-id="${esc(id)}">Reply in ${esc(j.thread.split('|')[0])}</button>` : ''}${c.email ? `<button class="btn" data-act="delay-send" data-how="mail" data-id="${esc(id)}">${isWork(c.email) ? 'Outlook' : 'Email'}</button>` : ''}<button class="btn" data-act="delay-send" data-how="copy" data-id="${esc(id)}">Copy</button></div>`, 'delay');
    const d = $('#dnew'), m = $('#dmsg2'); d.addEventListener('change', () => { m.value = C.message('delay', j, { newdate: d.value }); });
  }


  // Client links must be the public web address; inside the phone app location is a private local origin.
  function publicBase() { const p = (window.SELAH_CONFIG || {}).PUBLIC_URL; return p ? p.replace(/\/?$/, '/') : location.host === 'appassets.androidplatform.net' ? '' : location.href.replace(/[^/]*$/, ''); }
  // Android back button: close a sheet, then go back to Today, then leave the app.
  window.selahBack = () => {
    if ($('.prayer')) { $('.prayer').remove(); return true; }
    if (sheetOpen) { closeSheet(); return true; }
    if (view !== 'today') { go('today'); return true; }
    return false;
  };

  // ---------- phone (personal edition): every calendar on the phone, Gmail bookings, scheduled alerts ----------
  const N = () => window.SelahNative && typeof SelahNative.calendars === 'function' ? SelahNative : null;
  function phoneRefresh() {
    const n = N(); if (!n) return; const st = S();
    try {
      if (n.calendarAccess()) {
        st.phoneEvents = JSON.parse(n.calendars(Date.now() - C.DAY, Date.now() + 30 * C.DAY)).map(e => ({ ...e, kind: C.phoneKind(e.title, e.account + ' ' + e.accountType) }));
        st.phoneEventsAt = Date.now();
      }
      const found = JSON.parse(n.bookings() || '[]');
      if (found.length) { const m = new Map((st.bookings || []).map(b => [b.id, b])); for (const b of found) m.set(b.id, b); st.bookings = [...m.values()].filter(b => !b.start || new Date(b.start) > Date.now() - 2 * C.DAY); }
      C.save();
    } catch {}
    scheduleAlerts();
  }
  // The phone owns the alarm clock; Tija hands it the next three days of alerts every time anything changes.
  function scheduleAlerts() { const n = N(); if (!n) return; try { n.schedule(S().settings.notify ? JSON.stringify(C.alerts(new Date(), 72)) : '[]'); } catch {} }
  async function askNotify() {
    if (N()) { N().askNotifications(); return true; }
    if (!('Notification' in window)) return false;
    return (await Notification.requestPermission()) === 'granted';
  }
  function phoneRows() {
    const n = N(); let acc = []; try { acc = JSON.parse(n.gmailAccounts()); } catch {}
    const cal = n.calendarAccess(), count = (S().phoneEvents || []).length;
    return `<div class="set-row"><div class="l"><b>Phone calendars</b><small>${cal ? `Every Google and Outlook calendar on this phone · ${count} events` : 'Bring every calendar on this phone into one view'}</small></div>${cal ? '<span class="chip">On</span>' : '<button class="btn btn-ember" data-act="cal-allow">Allow</button>'}</div>
      <div class="set-row"><div class="l"><b>Focus shield</b><small>${n.shieldReady && n.shieldReady() ? 'Do Not Disturb turns on during Focus' : 'Silence everything during Focus, then see what you missed'}</small></div>${n.shieldReady && n.shieldReady() ? '<span class="chip">On</span>' : '<button class="btn" data-act="shield-allow">Allow</button>'}</div>
      <div class="set-row"><div class="l"><b>Gmail</b><small>${acc.length ? acc.map(esc).join(', ') : 'Finds tickets, flights and bookings. Read only.'}</small></div><button class="btn" data-act="gmail-add">${acc.length ? 'Add another' : 'Add'}</button></div>`;
  }
  // Native calls back here after a permission dialog, a Gmail sign-in or a background scan.
  window.tijaNative = (ev, msg) => { if (msg) toast(msg); phoneRefresh(); if (['more', 'today'].includes(view) && !sheetOpen) render(); if (onb) onbPaint(); };
  // Everything that isn't a job (focus log, check-ins, settings, phone calendars, bookings) through your own backend.
  async function syncDevices() {
    if (API.isDemo()) return;
    try { const r = await API.state('get'); if (r && r.state) C.applySync(r.state); await API.state('put', C.syncPayload()); } catch {}
  }

  // ---------- request catcher (personal phone edition only: window.SelahNative exists) ----------
  function nativeConfigure() {
    if (!window.SelahNative) return;
    const names = [S().settings.name, ...(S().settings.aliases || '').split(',')].map(x => (x || '').trim()).filter(Boolean).join(',');
    try { SelahNative.configure(JSON.stringify({ api: API.isDemo() ? '' : API.apiUrl(), token: API.token() || '', names, notify: !!S().settings.notify })); } catch {}
  }
  function catcherCard() {
    let st = {}; try { st = JSON.parse(SelahNative.status()); } catch {}
    const on = SelahNative.hasAccess(), last = st.lastScan ? new Date(st.lastScan).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : '';
    return `<section class="card">
      <div class="pad" style="padding-bottom:0"><p class="eyebrow">Request catcher</p></div>
      <div class="set-group">
        <div class="set-row"><div class="l"><b>Chats & email</b><small>${on ? 'Watching. Scans every 3 hours.' : 'Off'}</small></div>${on ? '<span class="chip">On</span>' : '<button class="btn btn-ember" data-act="catcher-allow">Allow</button>'}</div>
        <div class="set-row"><div class="l"><b>Waiting to scan</b><small>${last ? 'Last scan ' + last : API.isDemo() ? 'Scans start once Google is connected' : 'No scan yet'}</small></div><span class="num">${st.pending || 0}</span></div>
        <div class="set-row"><div class="l"><b>Names people call you</b><small>Groups and emails count only when they use one of these</small></div><input class="input" style="width:150px;min-height:40px" data-setting="aliases" value="${esc(S().settings.aliases || '')}" placeholder="Name, full name, @username"></div>
        ${API.isDemo() ? '' : '<div class="set-row"><div class="l"><b>Scan now</b></div><button class="btn" data-act="catcher-scan">Scan</button></div>'}
      </div></section>`;
  }

  function openSheet(html, id) {
    closeSheet(true); sheetOpen = id || true;
    const wrap = document.createElement('div'); wrap.id = 'sheetWrap';
    wrap.innerHTML = `<div class="scrim" data-act="close"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="Details"><div class="grab" aria-hidden="true"></div><div class="sheet-head"><button class="sheet-close" data-act="close">Done</button></div>${html}</div>`;
    document.body.appendChild(wrap);
    dragToDismiss(wrap.querySelector('.sheet'));
    const f = wrap.querySelector('[autofocus], input, textarea, button.btn'); if (f) setTimeout(() => f.focus(), 50);
  }
  function closeSheet(instant) {
    const w = $('#sheetWrap'); sheetOpen = null; if (!w) return;
    if (instant || matchMedia('(prefers-reduced-motion: reduce)').matches) { w.remove(); return; }
    w.id = ''; w.querySelector('.sheet')?.classList.add('closing'); w.querySelector('.scrim')?.classList.add('closing'); setTimeout(() => w.remove(), 300);
  }
  function dragToDismiss(sheet) {
    let y0 = null, dy = 0;
    sheet.addEventListener('pointerdown', e => { if (sheet.scrollTop > 0 || e.target.closest('input,textarea,select,button,a')) return; y0 = e.clientY; dy = 0; });
    sheet.addEventListener('pointermove', e => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); if (dy > 4) { sheet.classList.add('dragging'); sheet.style.transform = `translateY(${dy}px)`; } });
    const end = () => { if (y0 == null) return; y0 = null; sheet.classList.remove('dragging'); sheet.style.transform = ''; if (dy > 110) closeSheet(); };
    sheet.addEventListener('pointerup', end); sheet.addEventListener('pointercancel', end);
  }

  function findItem(id) { return C.items().find(i => i.id === id); }

  function openItem(id) {
    const it = findItem(id); if (!it) return;
    if (it.kind === 'work') {
      const w = it.ref;
      openSheet(`
        <p class="eyebrow">YouVersion · ${esc(w.contentType || 'Post')} · ${C.parseDate(w.date)?.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' }) || ''}</p>
        <h2>${esc(it.title)}</h2>
        <p class="origin">${esc(C.origin(it))}</p>
        <div class="stepper" role="group" aria-label="Status">${C.WORK_STATUS.map(s => `<button data-wstatus="${s}" data-id="${esc(id)}" aria-pressed="${w.status === s}">${s}</button>`).join('')}</div>
        ${w.copy ? `<p class="eyebrow">Design copy</p><div class="brief-md">${esc(w.copy)}</div>` : ''}
        ${w.caption ? `<p class="eyebrow" style="margin-top:12px">Caption</p><div class="brief-md">${esc(w.caption)}</div>` : ''}
        ${w.visuals ? `<dl class="kv"><dt>Visuals</dt><dd>${esc(w.visuals)}</dd></dl>` : ''}
        <div class="field"><label for="wlink">Dropbox / Drive link</label><input id="wlink" class="input" type="url" inputmode="url" placeholder="https://www.dropbox.com/…" value="${esc(w.link || '')}"></div>
        <div class="actions"><button class="btn btn-ember" data-act="work-done" data-id="${esc(id)}">Done → Ready for Review</button><button class="btn" data-act="focus-on" data-id="${esc(id)}">Focus on this</button>${w.copy ? `<button class="btn" data-copy="${esc(w.copy)}">Copy text</button>` : ''}</div>
        <p class="muted" style="font-size:0.75rem;margin-top:10px">Updates the team calendar sheet (${esc(w.id)}).</p>`, id);
      return;
    }
    const j = it.ref, b = j.brief, c = j.contact || {}, lim = j.revisionLimit || S().settings.revisionLimit, client = j.source !== 'personal';
    const meta = [C.fmtDue(j.due), j.urgency && j.urgency !== 'standard' ? j.urgency : '', c.name].filter(Boolean).map(esc).join(' · ');
    openSheet(`
      <p class="eyebrow">${esc(C.CAT_LABEL[j.category] || 'Job')}${client && j.client ? ' · ' + esc(j.client) : ''}</p>
      <h2>${esc(j.title)}</h2>
      <p class="muted" style="margin:2px 0 6px"><span class="due ${dueCls(it)}" style="text-align:left">${meta}</span></p>
      <p class="origin">${esc(C.origin(it))}</p>
      ${client ? memoryHtml(j) : ''}
      <div class="stepper" role="group" aria-label="Status">${C.JOB_STATUS.filter(s => client || ['new', 'in_progress', 'delivered'].includes(s)).map(s => `<button data-jstatus="${s}" data-id="${esc(id)}" aria-pressed="${j.status === s}">${C.JOB_LABEL[s]}</button>`).join('')}</div>
      ${j.status === 'new' && client
        ? `<div class="actions"><button class="btn btn-ember" data-act="accept" data-id="${esc(id)}">Accept</button><button class="btn" data-act="decline" data-id="${esc(id)}">Decline</button></div>`
        : `<div class="actions"><button class="btn btn-ember" data-act="deliver" data-id="${esc(id)}">${client ? 'Done & deliver' : 'Mark done'}</button><button class="btn" data-act="focus-on" data-id="${esc(id)}">Focus</button></div>`}
      ${c.email || c.whatsapp ? `<div class="contact-row">${c.email ? `<a class="chip" target="_blank" rel="noopener" href="${mailHref(c.email, j.title, '')}">${isWork(c.email) ? 'Outlook' : 'Email'}</a>` : ''}${c.whatsapp ? `<a class="chip" href="sms:+${digits(c.whatsapp)}">SMS</a><a class="chip" target="_blank" rel="noopener" href="https://wa.me/${digits(c.whatsapp)}">WhatsApp</a>` : ''}</div>` : ''}
      ${j.ask ? `<div class="ai-box"><p class="eyebrow" style="margin:0 0 6px">${esc((j.thread || '').split('|')[0] || 'Chat')} · needs a quick question</p><textarea id="askmsg" class="input" style="min-height:90px">${esc(j.ask)}</textarea><div class="row" style="margin-top:8px"><button class="btn btn-ember" data-act="ask-send" data-id="${esc(id)}">Send question</button><button class="btn" data-act="ask-clear" data-id="${esc(id)}">It’s clear</button></div></div>` : ''}
      ${client && b && API.aiReady() ? `<div class="ai-box" id="aiBrief">${aiBriefHtml(j)}</div>` : ''}
      ${b && b.summary ? `<details class="disclose"><summary>Brief <span class="muted">${b.completeness || 0}%</span></summary><div class="brief-md">${esc(b.summary)}</div><button class="chip" data-copy="${esc(b.summary)}" style="margin-top:8px;border:1px solid var(--line)">Copy</button></details>` : ''}
      <details class="disclose"><summary>Details</summary>
        <dl class="kv">
          <dt>Effort</dt><dd><input class="input" type="number" min="0.5" step="0.5" style="width:90px;min-height:38px" data-effort="${esc(id)}" value="${it.effort}" aria-label="Effort hours"> h</dd>
          ${client ? `<dt>Revisions</dt><dd><span class="num">${j.revisions || 0}/${lim}</span> <button class="chip" data-act="revision" data-id="${esc(id)}" style="border:1px solid var(--line)">+1</button>${(j.revisions || 0) >= lim ? ' <span class="st st-revisions">extra now</span>' : ''}</dd>` : ''}
          ${j.trackCode ? `<dt>Code</dt><dd class="num">${esc(j.trackCode)}</dd>` : ''}
          ${j.link ? `<dt>Files</dt><dd><a href="${esc(safeUrl(j.link))}" target="_blank" rel="noopener">Open</a></dd>` : ''}
        </dl>
        <div style="display:flex;gap:8px;flex-wrap:wrap">${client && j.category !== 'youversion' ? `<button class="chip" data-act="quote" data-id="${esc(id)}" style="border:1px solid var(--line)">Quote</button>` : ''}<a class="chip" target="_blank" rel="noopener" href="https://www.pinterest.com/search/pins/?q=${encodeURIComponent(moodQuery(j))}" style="border:1px solid var(--line)">Moodboard</a></div>
      </details>
      <div class="field"><label for="jnotes" class="sr-only">Notes</label><textarea id="jnotes" class="input" style="min-height:72px" data-notes="${esc(id)}" placeholder="Notes">${esc(j.notes || '')}</textarea></div>`, id);
  }

  function moodQuery(j) {
    const a = (j.brief?.answers || []).filter(x => /tone|feel|personality|style|words|mood/i.test(x.key + ' ' + x.q)).map(x => x.a).join(' ');
    return `${C.CAT_LABEL[j.category] || ''} design ${a || j.title}`.replace(/\s+/g, ' ').slice(0, 90);
  }
  function openQuote(id) {
    const j = findItem(id).ref, st = S().settings, base = quoteBase(j);
    const mult = { rush: 1 + (+(S().settings.rushPct ?? 50)) / 100, soon: 1.2, standard: 1, flexible: .95 }[j.urgency] || 1;
    openSheet(`<p class="eyebrow">Quote</p><h2>${esc(j.title)}</h2>
      <div class="field"><label for="qbase">Base (${st.currency})</label><input id="qbase" class="input" type="number" min="0" step="500" value="${base}"></div>
      <div class="field"><label for="qmult">Urgency multiplier</label><input id="qmult" class="input" type="number" min="0.5" max="3" step="0.05" value="${mult}"></div>
      <div class="field"><label for="qrev">Revision rounds included</label><input id="qrev" class="input" type="number" min="0" max="6" value="${j.revisionLimit || st.revisionLimit}"></div>
      <p class="display" style="font-size:2.25rem;margin:8px 0" id="qtotal"></p>
      <div class="field"><label for="qmsg">Message</label><textarea id="qmsg" class="input" style="min-height:150px"></textarea></div>
      <div class="actions">${j.contact?.whatsapp ? `<button class="btn btn-ember" data-act="quote-wa" data-id="${esc(id)}">WhatsApp</button>` : ''}<button class="btn" data-copy-from="qmsg">Copy</button></div>
      <p class="muted" style="font-size:0.75rem">Starting points only — change the base for each job.</p>`, 'quote');
    const upd = () => {
      const total = Math.round(+$('#qbase').value * +$('#qmult').value / 100) * 100, rev = +$('#qrev').value, dep = Math.round(total * st.depositPct / 100);
      $('#qtotal').textContent = `${st.currency} ${total.toLocaleString()}`;
      $('#qmsg').value = `Hi ${first(j)}, thank you for the brief for ${j.title}.\n\nQuote: ${st.currency} ${total.toLocaleString()}\nIncludes: ${rev} revision round${rev === 1 ? '' : 's'} and final files.\nDelivery: ${C.parseDate(j.due)?.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }) || 'as agreed'}${j.urgency === 'rush' ? ' (rush timeline)' : ''}.\n\nA ${st.depositPct}% deposit (${st.currency} ${dep.toLocaleString()}) confirms your slot. Shall I go ahead?`;
      j.quote = total; j.revisionLimit = rev; C.save(); clearTimeout(openQuote._t); openQuote._t = setTimeout(() => pushJob(j), 800);
    };
    ['qbase', 'qmult', 'qrev'].forEach(x => $('#' + x).addEventListener('input', upd)); upd();
  }
  function openReply(id, accept) {
    const j = findItem(id).ref, due = C.parseDate(j.due)?.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    const plan = C.plan(14), fits = !plan.atRisk.length;
    const msg = C.message(accept ? 'accept' : 'decline', j);
    openSheet(`<p class="eyebrow">${accept ? 'Accept' : 'Decline'}</p><h2>${accept ? 'Say yes well' : 'Say no kindly'}</h2>
      ${accept && !fits ? `<p style="color:var(--rose-ink);font-size:0.875rem;margin:0">Heads up: your next two weeks already have work at risk. Accepting adds load.</p>` : ''}
      <div class="field"><label for="rmsg" class="label-row">Message${API.aiReady() ? `<button class="ai-chip" data-act="ai-write" data-target="rmsg" data-kind="${accept ? 'accept' : 'decline'}" data-id="${esc(id)}">✦ Write for me</button>` : ''}</label><textarea id="rmsg" class="input" style="min-height:150px">${esc(msg)}</textarea></div>
      <div class="actions">${j.contact?.whatsapp ? `<button class="btn btn-ember" data-act="reply-send" data-how="sms" data-ok="${accept ? 1 : 0}" data-id="${esc(id)}">SMS</button><button class="btn" data-act="reply-send" data-how="wa" data-ok="${accept ? 1 : 0}" data-id="${esc(id)}">WhatsApp</button>` : ''}${j.contact?.email ? `<button class="btn" data-act="reply-send" data-how="mail" data-ok="${accept ? 1 : 0}" data-id="${esc(id)}">Email</button>` : ''}<button class="btn" data-act="reply-send" data-how="copy" data-ok="${accept ? 1 : 0}" data-id="${esc(id)}">Copy</button></div>`, 'reply');
  }
  function openDeliver(id) {
    const it = findItem(id), j = it.ref;
    if (j.source === 'personal') { setJobStatus(j, 'delivered'); closeSheet(); celebrate(j.title); return; }
    const first = (j.contact?.name || '').split(' ')[0] || 'there';
    openSheet(`
      <h2>Deliver</h2>
      <div class="field"><label for="dlink">Files link</label><input id="dlink" class="input" type="url" inputmode="url" placeholder="https://www.dropbox.com/…" value="${esc(j.link || '')}" autofocus></div>
      <div class="field"><label for="dmsg" class="label-row">Message${API.aiReady() ? `<button class="ai-chip" data-act="ai-write" data-target="dmsg" data-kind="deliver" data-id="${esc(id)}">✦ Write for me</button>` : ''}</label><textarea id="dmsg" class="input" style="min-height:170px">${esc(C.message('deliver', j))}</textarea></div>
      <div class="actions"><button class="btn btn-ember" data-act="deliver-go" data-id="${esc(id)}">Mark done & send</button></div>
      <p class="muted" style="font-size:0.8125rem;margin-top:10px">${j.contact?.email && isWork(j.contact.email) ? 'Opens your work Outlook, then SMS/WhatsApp.' : j.contact?.email && !API.isDemo() ? 'Emails from Gmail, then SMS/WhatsApp.' : 'Then SMS/WhatsApp.'}</p>`, 'deliver');
    const l = $('#dlink'), m = $('#dmsg');
    l.addEventListener('input', () => { m.value = m.value.replace(/\{link\}|https?:\/\/\S+/, l.value || '{link}'); });
  }

  // Done → email goes out automatically (backend), then one tap each for SMS and WhatsApp from the owner's phone
  async function doDeliver(id) {
    const it = findItem(id), j = it.ref, link = $('#dlink').value.trim(), msg = $('#dmsg').value.replace('{link}', link); C.rememberVoice(msg);
    if (!link) { toast('Paste the link first'); $('#dlink').focus(); return; }
    if (!/^https?:\/\//i.test(link)) { toast('That link should start with https://'); return; }
    try {
      const wantEmail = !!j.contact?.email && !API.isDemo() && !isWork(j.contact.email);
      const r = await API.deliver(j.id, link, msg, wantEmail ? ['email'] : []);
      Object.assign(j, r.job || { status: 'delivered', link }); C.save();
      const first = (j.contact?.name || '').split(' ')[0] || 'them', phone = j.contact?.whatsapp;
      const outlook = j.contact?.email && isWork(j.contact.email);
      if (!phone && !outlook) { closeSheet(); celebrate(j.title, r.emailed ? 'Email sent.' : ''); return; }
      openSheet(`<p class="eyebrow">Delivered</p><h2>${r.emailed ? 'Email sent. ' : ''}Now tell ${esc(first)}.</h2>
        <p class="muted" style="margin-top:6px">Message ready. Just press send.</p>
        <div class="actions" style="flex-direction:column">
          ${outlook ? `<a class="btn btn-ember" target="_blank" rel="noopener" href="${mailHref(j.contact.email, 'Your ' + j.title + ' is ready', msg)}">Email from Outlook</a>` : ''}
          ${phone ? `<a class="btn ${outlook ? '' : 'btn-ember'}" href="${smsHref(phone, msg)}">SMS ${esc(prettyPhone(phone))}</a>
          <a class="btn" target="_blank" rel="noopener" href="https://wa.me/${digits(phone)}?text=${encodeURIComponent(msg)}">WhatsApp</a>` : ''}
          <button class="btn btn-ghost" data-act="close">Finish</button>
        </div>`, 'sent');
      celebrate(j.title, r.emailed ? 'Email sent.' : '');
    } catch (e) { toast(e.message); }
  }
  // sms: with ?&body= works on both iOS and Android; on a Mac it opens Messages (sent through the iPhone)
  // Email route: YouVersion / Come and See people get your work Outlook; everyone else your personal Gmail
  const WORK_DOMAINS = /@([\w-]+\.)*(youversion\.com|comeandsee\.com)$/i;
  const isWork = email => WORK_DOMAINS.test(String(email || '').trim());
  const mailHref = (email, subject, body) => isWork(email)
    ? `https://outlook.office.com/mail/deeplink/compose?to=${encodeURIComponent(email)}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
    : `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const smsHref = (phone, msg) => `sms:+${digits(phone)}?&body=${encodeURIComponent(msg)}`;
  const prettyPhone = p => { const d = digits(p); return /^254\d{9}$/.test(d) ? `+254 ${d.slice(3, 6)} ${d.slice(6, 9)} ${d.slice(9)}` : '+' + d; };

  function setJobStatus(j, s) {
    if (j.status === s) return;
    const at = new Date().toISOString(); j.status = s; j.updatedAt = at; (j.history ||= []).push({ status: s, at });
    pushJob(j);
  }

  async function setWork(id, status, link) {
    const it = findItem(id); if (!it) return; const w = it.ref; const prev = { ...w };
    w.status = status; if (link) w.link = link; C.save();
    try { await API.setWorkStatus(id, status, link); toast(`Sheet updated: ${status}`); }
    catch (e) { Object.assign(w, prev); C.save(); toast('Sheet not updated: ' + e.message); }
  }

  function openQuickAdd() {
    openSheet(`
      <h2>Add</h2>
      <div class="field"><label for="qa" class="sr-only">Describe the task</label><input id="qa" class="input" placeholder="Poster for Grace fri rush 3h" autocomplete="off" autofocus></div>
      <div class="parse-preview" id="qprev" aria-live="polite"></div>
      <div class="field"><label for="qsrc">Type</label><select id="qsrc" class="input"><option value="personal">Personal task</option><option value="client">Client job</option></select></div>
      <div class="actions"><button class="btn btn-ember" data-act="qa-save">Add</button></div>
      `, 'quick');
    const q = $('#qa'), prev = $('#qprev');
    q.addEventListener('input', () => {
      const p = C.parseQuick(q.value);
      if (p.client || p.category && p.category !== 'personal') $('#qsrc').value = 'client';
      prev.innerHTML = [p.due && `📅 ${C.fmtDue(p.due)}`, p.urgency !== 'standard' && `⚡ ${p.urgency}`, p.effortHrs && `⏱ ${p.effortHrs}h`, p.category && `🏷 ${C.CAT_LABEL[p.category]}`, p.client && `👤 ${esc(p.client)}`].filter(Boolean).map(s => `<span class="chip">${s}</span>`).join('');
    });
    q.addEventListener('keydown', e => { if (e.key === 'Enter') quickSave(); });
  }
  function quickSave() {
    const raw = $('#qa').value.trim(); if (!raw) return;
    const p = C.parseQuick(raw), src = $('#qsrc').value, now = new Date().toISOString();
    const job = { id: C.uid(src === 'personal' ? 'p' : 'j'), source: src, title: p.title || raw, client: p.client, category: p.category || (src === 'personal' ? 'personal' : 'other'), status: src === 'personal' ? 'new' : 'accepted', due: p.due || C.iso(new Date(Date.now() + 3 * C.DAY)), urgency: p.urgency, effortHrs: p.effortHrs || undefined, createdAt: now, updatedAt: now, history: [{ status: 'new', at: now }] };
    S().jobs.push(job); C.save(); closeSheet(); render(); toast('Added');
    pushJob(job);
  }

  function openShutdown() {
    const its = C.items().filter(i => !i.done).sort((a, b) => b.score - a.score).slice(0, 3);
    openSheet(`
      <p class="eyebrow">Shutdown ritual</p><h2>Close the day well</h2>
      <p class="muted" style="margin-top:0">Write it down so your mind can let go.</p>
      ${[1, 2, 3].map(n => `<div class="field"><label for="w${n}">Win ${n}</label><input id="w${n}" class="input" placeholder="${['Something you finished', 'Something you moved forward', 'Something you’re proud of'][n - 1]}"></div>`).join('')}
      <div class="field"><label for="thx">One thing I’m grateful for</label><input id="thx" class="input"></div>
      <p class="eyebrow" style="margin-top:16px">Tomorrow’s top three (suggested)</p>
      <ol style="margin:8px 0 0;padding-left:20px">${its.map(i => `<li style="margin:4px 0">${esc(i.title)} <span class="muted">· ${C.fmtDue(i.due)}</span></li>`).join('') || '<li>Nothing pressing. Rest.</li>'}</ol>
      <div class="actions"><button class="btn btn-primary" data-act="shutdown-save">Shutdown complete</button></div>`, 'shutdown');
  }

  // ---------- Ask Tija: questions about your own work, answered only from what Tija recorded ----------
  function askRecords() {
    return C.items().map(i => ({ title: i.title, who: i.who || '', due: i.due || '', status: i.status, done: !!i.done, from: C.origin(i) }))
      .concat(C.allEvents().filter(e => !e.allDay).slice(0, 60).map(e => ({ title: e.title, when: e.start, calendar: e.calendar || '', from: e.kind === 'booking' ? 'Booking found in Gmail' : e.sample ? 'Sample data' : 'Your calendar' })));
  }
  function localAnswer(q) {
    const words = q.toLowerCase().match(/[a-z0-9]{4,}/g) || [], stop = new Set(['what', 'where', 'when', 'which', 'this', 'that', 'from', 'with', 'come', 'came', 'about', 'there', 'have', 'does', 'they', 'mention']);
    const keys = words.filter(w => !stop.has(w)); if (!keys.length) return [];
    return C.items().map(i => ({ i, n: keys.filter(k => (i.title + ' ' + (i.who || '')).toLowerCase().includes(k)).length })).filter(x => x.n).sort((a, b) => b.n - a.n).slice(0, 3).map(x => x.i);
  }
  function openAsk() {
    openSheet(`<p class="eyebrow">Ask Tija</p><h2>What do you want to know?</h2>
      <p class="muted" style="margin-top:0">Answers come only from your own jobs, calendar and bookings.</p>
      <div class="field"><input id="askq" class="input" placeholder="Where did the youth conference come from?" autocomplete="off" enterkeyhint="send"></div>
      <div class="actions"><button class="btn btn-ember" data-act="ask-go">Ask</button></div><div id="askout" aria-live="polite"></div>`, 'ask');
    const q = $('#askq'); q?.addEventListener('keydown', e => { if (e.key === 'Enter') askTija(); });
  }
  async function askTija() {
    const q = ($('#askq')?.value || '').trim(), out = $('#askout'); if (!q || !out) return;
    const hits = localAnswer(q);
    const found = hits.length ? `<div class="ask-hits">${hits.map(i => `<button class="ask-hit" data-open="${esc(i.id)}"><b>${esc(i.title)}</b><span>${esc(C.origin(i))}</span></button>`).join('')}</div>` : '';
    if (!API.aiReady()) { out.innerHTML = found || '<p class="muted">I can’t find that in Tija.</p>'; return; }
    out.innerHTML = `<p class="muted">Thinking…</p>${found}`;
    const r = await API.ai('ask', { question: q, today: C.iso(new Date()), records: askRecords() }).catch(e => ({ ok: false, error: e.message }));
    out.innerHTML = (r.ok ? `<p class="ask-answer">${esc(r.answer)}</p>` : `<p class="muted">${esc(r.error)}</p>`) + found;
  }

  function openConnect() {
    openSheet(`
      <p class="eyebrow">Sync</p><h2>One Tija on every device</h2>
      <p class="muted" style="margin-top:0">Tija keeps your work in your own Google account, so your phone and Mac always match and clients can send you briefs. Set it up once on your Mac with the guide (about 15 minutes). It gives you two codes to paste here.</p>
      <div class="field"><label for="curl">Server link</label><input id="curl" class="input" type="url" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(API.apiUrl())}"></div>
      <div class="field"><label for="ctok">Secret key</label><input id="ctok" class="input" type="password" autocomplete="off" value="${esc(API.token())}"></div>
      <div class="actions"><button class="btn btn-ember" data-act="connect-save">Save and sync</button>${!API.isDemo() ? '<button class="btn" data-act="connect-clear">Turn off sync</button>' : ''}</div>`, 'connect');
  }

  function openReschedule(id, to) {
    const j = findItem(id).ref, first = (j.contact?.name || '').split(' ')[0] || 'there';
    const newDate = to ? C.parseDate(to) : new Date(C.parseDate(j.due).getTime() + 3 * C.DAY);
    const msg = C.message('reschedule', j, { newdate: C.iso(newDate) });
    openSheet(`<p class="eyebrow">Protect your capacity</p><h2>A kind reschedule</h2><div class="field"><label for="rmsg">Message</label><textarea id="rmsg" class="input" style="min-height:160px">${esc(msg)}</textarea></div>
      <div class="actions">${j.contact?.whatsapp ? `<a class="btn btn-ember" href="${smsHref(j.contact.whatsapp, msg)}">SMS</a><a class="btn" target="_blank" rel="noopener" href="https://wa.me/${digits(j.contact.whatsapp)}?text=${encodeURIComponent(msg)}">WhatsApp</a>` : ''}${j.contact?.email ? `<a class="btn" target="_blank" rel="noopener" href="${mailHref(j.contact.email, j.title, msg)}">${isWork(j.contact.email) ? 'Outlook' : 'Email'}</a>` : ''}<button class="btn" data-copy-from="rmsg">Copy</button></div>`, 'resched');
  }

  // ---------- prayer ----------
  // ---------- onboarding: full-screen steps, one idea and one button each (inspired by the Bible App's first run) ----------
  let onb = null;
  function welcome() {
    if (onb) return;
    onb = { steps: ['hello', 'name', 'rhythm', ...(N() ? ['calendars', 'gmail'] : []), 'notify', 'done'], i: 0, el: document.createElement('div') };
    Object.assign(onb.el, { className: 'onb' }); onb.el.setAttribute('role', 'dialog'); onb.el.setAttribute('aria-modal', 'true'); onb.el.setAttribute('aria-label', 'Welcome to Tija');
    document.body.appendChild(onb.el); onb.el.addEventListener('click', onbClick); onbPaint();
  }
  function onbPaint() {
    if (!onb) return;
    const st = S().settings, step = onb.steps[onb.i], n = N(), mark = `<span class="brand-mark onb-mark" aria-hidden="true">${I.mark}</span>`;
    let acc = []; try { acc = n ? JSON.parse(n.gmailAccounts()) : []; } catch {}
    const calOn = n && n.calendarAccess();
    const pg = {
      hello: { art: mark, h: 'Your studio, held together.', p: 'Briefs, deadlines and focus in one calm place.', main: 'Get started' },
      name: { h: 'What should Tija call you?', p: 'Just your first name.', body: `<input id="oname" class="input onb-input" autocomplete="given-name" placeholder="First name" value="${esc(st.name || '')}">`, main: 'Continue' },
      rhythm: { h: 'When do you work?', p: 'Tija plans around your real hours and keeps your rest day clear.', main: 'Continue',
        body: `<div class="onb-grid"><label>Start<input id="ostart" type="time" class="input" value="${st.workStart}"></label><label>Finish<input id="oend" type="time" class="input" value="${st.workEnd}"></label>
          <label>Rest day<select id="orest" class="input">${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d, i) => `<option value="${i}" ${+st.restDay === i ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
          <label>Deep-work hours<input id="ofocus" type="number" inputmode="numeric" min="1" max="12" class="input" value="${st.focusHours}"></label></div>` },
      calendars: { h: 'All your calendars, one view.', p: 'Every Google account and Outlook calendar on this phone. Tija warns you when things clash.', main: calOn ? 'Continue' : 'Allow calendars', act: calOn ? '' : 'cal', skip: !calOn, note: calOn ? `${(S().phoneEvents || []).length} events found` : '' },
      gmail: { h: 'Tickets and flights, caught.', p: 'Add Gmail and Tija finds bookings and reminds you in time. It only reads.', main: acc.length ? 'Continue' : 'Add Gmail', act: acc.length ? '' : 'gmail', skip: !acc.length, note: acc.map(esc).join(' · '), extra: acc.length ? '<button class="link" data-o="gmail">Add another account</button>' : '' },
      notify: { h: 'A step ahead, gently.', p: 'Clashes, deadlines and flights, plus one calm note each morning and evening.', main: st.notify ? 'Continue' : 'Turn on', act: st.notify ? '' : 'notify', skip: !st.notify },
      done: { art: mark, h: `You’re set${st.name ? ', ' + esc(st.name) : ''}.`, p: 'Work well. Rest well.', main: 'Open Today' }
    }[step];
    onb.el.innerHTML = `<div class="onb-top"><div class="onb-dots" aria-label="Step ${onb.i + 1} of ${onb.steps.length}">${onb.steps.map((_, k) => `<i class="${k <= onb.i ? 'on' : ''}"></i>`).join('')}</div>${pg.skip ? '<button class="link onb-skip" data-o="next">Not now</button>' : ''}</div>
      <div class="onb-page">${pg.art || ''}<h1>${pg.h}</h1><p>${pg.p}</p>${pg.body || ''}${pg.note ? `<p class="onb-note">${pg.note}</p>` : ''}</div>
      <div class="onb-foot"><button class="btn btn-ember onb-main" data-o="${pg.act || 'next'}">${pg.main}</button>${pg.extra || ''}${onb.i > 0 && step !== 'done' ? '<button class="link" data-o="back">Back</button>' : ''}</div>`;
  }
  async function onbClick(e) {
    const b = e.target.closest('[data-o]'); if (!b || !onb) return;
    const o = b.dataset.o, st = S().settings, step = onb.steps[onb.i], q = id => onb.el.querySelector('#' + id);
    if (o === 'back') { onb.i = Math.max(0, onb.i - 1); return onbPaint(); }
    if (step === 'name') st.name = q('oname').value.trim();
    if (step === 'rhythm') { st.workStart = q('ostart').value || st.workStart; st.workEnd = q('oend').value || st.workEnd; st.restDay = +q('orest').value; st.focusHours = Math.min(12, Math.max(1, +q('ofocus').value || 5)); }
    if (o === 'cal') { N()?.allowCalendars(); return; }      // the phone calls tijaNative() back, which repaints this step
    if (o === 'gmail') { N()?.addGmail(); return; }
    if (o === 'notify') { if (await askNotify()) st.notify = true; else toast('Notifications are blocked in settings'); }
    C.save(); C.touch();
    if (step === 'done') {
      st.onboarded = true; C.save(); const el = onb.el; onb = null; el.classList.add('out');
      setTimeout(() => { el.remove(); lastView = null; render(); nativeConfigure(); scheduleAlerts(); }, 380); return;
    }
    onb.i++; onbPaint();
  }
  function bellBanner(b, key) {
    $('.bell')?.remove(); const el = document.createElement('div'); el.className = 'bell'; el.setAttribute('role', 'alert');
    el.innerHTML = `<span class="orb" aria-hidden="true"></span><b>${esc(b.label)}</b><small>${esc(b.prompt)}</small><div class="acts"><button class="btn btn-primary" data-b="go">Begin · 1 min</button><button class="btn" data-b="later">In 10 min</button></div>`;
    document.body.appendChild(el); chime();
    el.addEventListener('click', e => { const x = e.target.closest('[data-b]'); if (!x) return; el.remove(); if (x.dataset.b === 'go') openPrayer(b); else { delete S().bellsDone[key]; (S().snooze ||= {})[key] = Date.now() + 10 * 6e4; C.save(); } });
    setTimeout(() => el.remove(), 5 * 6e4);
  }
  // Prayer pause in the Bible App's language: verse rises word by word, a highlight sweeps across it, then open it in the Bible App
  function openPrayer(bell) {
    const b = bell || { label: 'Selah', prompt: 'Pause. Breathe in for four, out for six. Hand it back.' };
    const [v, ref] = C.verseFor(C.iso(new Date()) + b.label);
    const words = v.split(' ').map((w, i) => `<span class="vw" style="--k:${i}">${esc(w)}</span>`).join(' ');
    const el = document.createElement('div'); el.className = 'prayer'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', b.label);
    el.innerHTML = `<div class="prayer-inner"><p class="eyebrow">${esc(b.label)}</p><div class="breath" aria-hidden="true"></div>
      <figure class="verse-card"><blockquote class="verse"><mark class="sweep" style="--n:${v.split(' ').length}">${words}</mark></blockquote>
      <figcaption class="ref">${esc(ref)} · NIV</figcaption></figure>
      <p class="prompt">${esc(b.prompt)}</p><p class="muted num" id="pcount" style="font-size:.8125rem">60</p>
      <div class="actions" style="justify-content:center"><button class="btn btn-primary" id="pdone">Amen</button><a class="btn" href="${C.bibleUrl(ref)}" target="_blank" rel="noopener">Open in Bible App</a></div>
      <p style="margin-top:10px"><a class="muted" style="font-size:.875rem" href="${C.bibleUrl(ref, true)}" target="_blank" rel="noopener">Read the whole chapter →</a></p></div>`;
    document.body.appendChild(el);
    let n = 60; const t = setInterval(() => { n--; const c = el.querySelector('#pcount'); if (c) c.textContent = n > 0 ? n : 'Take your time'; if (n <= 0) clearInterval(t); }, 1000);
    el.querySelector('#pdone').onclick = () => { clearInterval(t); el.remove(); };
    el.querySelector('#pdone').focus();
  }


  // ---------- focus timer ----------
  let wakeLock = null;
  function paintTimer() {
    const clock = $('#clock'), arc = $('#arc'), phase = $('#phase'), btn = $('#tbtn'), ring = $('#ring');
    if (!clock) return;
    const m = MODES[timer.mode]; let left, frac;
    if (timer.phase === 'idle') { left = m.work * 60; frac = 0; }
    else if (timer.mode === 'flow' && timer.phase === 'work') { left = (Date.now() - timer.startedAt) / 1000; frac = (left % 3600) / 3600; }
    else { left = Math.max(0, (timer.endsAt - Date.now()) / 1000); frac = 1 - left / timer.total; }
    // The 30-second breath before a session: keep the session length on the big clock, count the breath in the small label.
    const breathLeft = Math.ceil(left); if (timer.phase === 'breath') { left = m.work * 60; frac = 0; }
    const mm = Math.floor(left / 60), ss = Math.floor(left % 60);
    clock.textContent = `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
    arc.style.strokeDashoffset = String(289 * (1 - frac));
    arc.style.stroke = timer.phase === 'rest' ? 'var(--sage)' : timer.phase === 'breath' ? 'var(--gold)' : 'var(--sky)';
    phase.textContent = { idle: 'Ready', breath: `Breathe · focus starts in ${breathLeft}s`, work: 'Focus', rest: 'Rest your eyes' }[timer.phase];
    ring.classList.toggle('breathing', timer.phase === 'breath'); ring.classList.toggle('working', timer.phase === 'work');
    btn.textContent = timer.phase === 'idle' ? 'Begin' : timer.phase === 'breath' ? 'Start now' : timer.phase === 'rest' ? 'Skip break' : timer.mode === 'flow' ? 'Take a break' : 'Running…';
    document.title = timer.phase === 'idle' ? 'Tija' : timer.phase === 'breath' ? 'Breathe · Tija' : `${clock.textContent} · ${phase.textContent}`;
  }
  // Focus shield (phone): Do Not Disturb while you work, then a short "while you were focused" note.
  function shield(on) {
    const n = N(); if (!n || !n.focusStart) return;
    try {
      if (on) { n.focusStart(Math.max(30, (MODES[timer.mode].work || 120) + 10)); return; }
      const m = JSON.parse(n.focusEnd() || '{}'); if (!m.total) return;
      const apps = Object.entries(m.apps || {}).map(([a, k]) => `${k} from ${a}`).join(', ');
      toast(`While you focused: ${apps}${m.requests ? ` · ${m.requests} request${m.requests > 1 ? 's' : ''} caught` : ''}`);
    } catch {}
  }
  function startPhase(p, mins) {
    if (p === 'work') shield(true); else if (timer.phase === 'work') shield(false);
    timer.phase = p; timer.total = mins * 60; timer.startedAt = Date.now(); timer.endsAt = Date.now() + mins * 6e4;
    clearInterval(timer.int); timer.int = setInterval(timerTick, 500); paintTimer();
  }
  function timerTick() {
    paintTimer();
    if (timer.mode === 'flow' && timer.phase === 'work') return;
    if (Date.now() < timer.endsAt) return;
    const m = MODES[timer.mode];
    if (timer.phase === 'breath') { startPhase('work', m.work); chime(); return; }
    if (timer.phase === 'work') {
      logFocus(m.work); timer.cycle++; chime(2);
      const long = m.long && timer.cycle % 4 === 0;
      notify('Time to rest', long ? `Long break: ${m.long} minutes. Stand up, look far away.` : `${m.rest} minutes. Look out a window.`);
      startPhase('rest', long ? m.long : m.rest); return;
    }
    if (timer.phase === 'rest') { chime(); notify('Back to it', 'One more round when you’re ready.'); stopTimer(true); }
  }
  async function toggleTimer() {
    timer.taskId = $('#ftask')?.value || timer.taskId;
    if (timer.phase === 'idle') {
      try { wakeLock = await navigator.wakeLock?.request('screen'); } catch {}
      startPhase('breath', 0.5); return;
    }
    if (timer.phase === 'breath') { startPhase('work', MODES[timer.mode].work); chime(); return; }   // skip the breath
    if (timer.phase === 'rest') { stopTimer(true); return; }
    if (timer.mode === 'flow' && timer.phase === 'work') { const worked = (Date.now() - timer.startedAt) / 6e4; logFocus(Math.round(worked)); startPhase('rest', Math.max(2, Math.round(worked / 5))); }
  }
  function stopTimer(keepSound) {
    if (timer.phase === 'work') shield(false);
    if (timer.phase === 'work') { const worked = Math.round((Date.now() - timer.startedAt) / 6e4); if (worked >= 5) logFocus(worked); }
    clearInterval(timer.int); timer.phase = 'idle'; paintTimer(); document.title = 'Tija';
    try { wakeLock?.release(); } catch {} wakeLock = null;
    if (!keepSound) setSound('off');
  }
  function logFocus(min) {
    if (!min) return; const it = timer.taskId && findItem(timer.taskId);
    S().focusLog.push({ at: new Date().toISOString(), min, id: timer.taskId || null, title: it ? it.title : '' });
    if (it && it.kind === 'job' && ['new', 'accepted'].includes(it.status)) setJobStatus(it.ref, 'in_progress');
    if (it && it.kind === 'work' && (!it.status || it.status === 'Not Started')) setWork(it.id, 'In Progress');
    C.save();
  }

  // ---------- sound (generated, no files) ----------
  let audio = null;
  function setSound(kind) {
    timer.sound = kind;
    if (audio) { try { audio.ctx.close(); } catch {} audio = null; }
    document.querySelectorAll('[data-sound]').forEach(b => b.setAttribute('aria-pressed', b.dataset.sound === kind));
    if (kind === 'off') return;
    const ctx = new (window.AudioContext || window.webkitAudioContext)(); const out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination);
    out.gain.linearRampToValueAtTime(kind === 'hum' ? .08 : .22, ctx.currentTime + 2);
    if (kind === 'hum') {
      [110, 164.8, 220, 277.2].forEach((f, i) => { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; const g = ctx.createGain(); g.gain.value = .25 / (i + 1); const lfo = ctx.createOscillator(); lfo.frequency.value = .05 + i * .03; const lg = ctx.createGain(); lg.gain.value = .08; lfo.connect(lg).connect(g.gain); o.connect(g).connect(out); o.start(); lfo.start(); });
    } else {
      const len = ctx.sampleRate * 4, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0); let last = 0;
      for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; if (kind === 'brown') { last = (last + .02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w * .5; }
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = kind === 'rain' ? 'bandpass' : 'lowpass'; f.frequency.value = kind === 'rain' ? 1800 : 500; f.Q.value = kind === 'rain' ? .4 : .7;
      src.connect(f).connect(out); src.start();
    }
    audio = { ctx };
  }
  function chime(n = 1) {
    try { navigator.vibrate?.(Array(n).fill([180, 120]).flat()); } catch {}
    try { const ctx = new (window.AudioContext || window.webkitAudioContext)(); for (let k = 0; k < n; k++) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 660 + k * 220; o.type = 'sine'; g.gain.setValueAtTime(0, ctx.currentTime + k * .35); g.gain.linearRampToValueAtTime(.2, ctx.currentTime + k * .35 + .02); g.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + k * .35 + 1.6); o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + k * .35); o.stop(ctx.currentTime + k * .35 + 1.7); } setTimeout(() => ctx.close(), 3000); } catch {}
  }

  // ---------- periodic: bells + nudges ----------
  function tick() {
    const st = S(), now = new Date(), k = C.iso(now), hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (st.settings.bellsOn) for (const b of C.BELLS) {
      const at = st.settings.bells[b.id], key = k + b.id;
      const mins = now.getHours() * 60 + now.getMinutes(), [bh, bm] = at.split(':').map(Number), diff = (mins - (bh * 60 + bm) + 1440) % 1440;
      if (!st.bellsDone[key] && diff < 20 && !(st.snooze?.[key] > Date.now())) { st.bellsDone[key] = 1; C.save(); if (document.hidden) notify(b.label, b.prompt); else bellBanner(b, key); }
    }
    const nudgeKey = k + 'nudge';
    if (!st.bellsDone[nudgeKey] && now.getHours() >= 9) {
      const dueSoon = C.items().filter(i => !i.done && C.daysUntil(i.due) <= 0);
      if (dueSoon.length) { notify(`${dueSoon.length} due today or late`, dueSoon.slice(0, 3).map(i => i.title).join(' · ')); }
      st.bellsDone[nudgeKey] = 1; C.save();
    }
    // keep bellsDone small
    const keys = Object.keys(st.bellsDone); if (keys.length > 60) { for (const x of keys) if (x.slice(0, 10) < C.iso(new Date(Date.now() - 3 * C.DAY))) delete st.bellsDone[x]; C.save(); }
  }
  const addMin = (hm, m) => { const [h, mm] = hm.split(':').map(Number); const t = h * 60 + mm + m; return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };

  async function notify(title, body) {
    if (!S().settings.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
    try { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) reg.showNotification(title, { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: title }); else new Notification(title, { body }); } catch {}
  }

  // ---------- lock ----------
  async function sha(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
  function lock(setMode) {
    if ($('.lock')) return;
    let pin = '', first = '';
    const el = document.createElement('div'); el.className = 'lock';
    const draw = (msg) => { el.innerHTML = `<div><span class="brand-mark" style="width:48px;height:48px">${I.mark}</span><h1>${setMode ? (first ? 'Once more' : 'Choose a PIN') : 'Tija'}</h1><p class="muted">${msg || (setMode ? '4 digits' : 'Enter your PIN')}</p><div class="pin-dots">${[0, 1, 2, 3].map(i => `<i class="${i < pin.length ? 'on' : ''}"></i>`).join('')}</div><div class="pinpad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map(k => k === '' ? '<span></span>' : `<button data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>`).join('')}</div>${setMode ? '<button class="btn btn-ghost" data-k="x" style="margin-top:16px">Cancel</button>' : ''}</div>`; };
    draw(); document.body.appendChild(el);
    const press = async k => {
      if (k === 'x') { el.remove(); return; }
      if (k === '⌫') pin = pin.slice(0, -1); else if (pin.length < 4) pin += k;
      draw();
      if (pin.length < 4) return;
      const salt = 'selah:' + (S().settings.salt ||= crypto.getRandomValues(new Uint32Array(2)).join('-'));
      if (setMode) {
        if (!first) { first = pin; pin = ''; draw(); return; }
        if (first === pin) { S().settings.pinHash = await sha(salt + pin); C.save(); el.remove(); toast('PIN set'); render(); }
        else { first = ''; pin = ''; draw('PINs didn’t match. Try again.'); }
        return;
      }
      if (await sha(salt + pin) === S().settings.pinHash) el.remove();
      else { pin = ''; draw('Not quite. Try again.'); el.firstElementChild.classList.add('shake'); }
    };
    el.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) press(b.dataset.k); });
    el.addEventListener('keydown', e => { if (/^\d$/.test(e.key)) press(e.key); if (e.key === 'Backspace') press('⌫'); });
    el.tabIndex = -1; el.focus();
  }

  // ---------- utils ----------
  function toast(msg, action) {
    const t = $('.toasts'); if (!t) return; const d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status');
    const span = document.createElement('span'); span.textContent = msg; d.appendChild(span);
    if (action) { const b = document.createElement('button'); b.textContent = action.label; b.onclick = () => { action.fn(); d.remove(); }; d.appendChild(b); }
    t.appendChild(d); setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 300); }, action ? 5000 : 3000);
  }
  function celebrate(title, extra) {
    render(); chime(3);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) { const s = document.createElement('div'); s.className = 'drop-stone'; s.innerHTML = '<span class="stone" style="display:block;width:64px;height:52px"></span>'; document.body.appendChild(s); setTimeout(() => s.remove(), 1700); }
    toast(`Delivered: ${title}. Another stone. ${extra || ''}`.trim());
  }
  const digits = s => String(s || '').replace(/\D/g, '').replace(/^0/, '254');
  const fill = (t, o) => t.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
  const safeUrl = u => /^https?:\/\//i.test(u) ? u : '#';
  async function share(url, label) {
    if (navigator.share) { try { await navigator.share({ title: `${label} design brief`, text: 'Tell me about your project here:', url }); return; } catch {} }
    await navigator.clipboard.writeText(url).catch(() => {}); toast('Link copied');
  }

  // ---------- events ----------
  document.addEventListener('click', async e => {
    const fol = e.target.closest('[data-followed]'); if (fol) { (S().followed ||= {})[fol.dataset.followed] = 1; C.save(); setTimeout(render, 300); if (fol.tagName === 'BUTTON') return; }
    const t = e.target.closest('[data-nav],[data-act],[data-open],[data-filter],[data-energy],[data-mode],[data-sound],[data-jstatus],[data-wstatus],[data-toggle],[data-share],[data-copy],[data-copy-from]');
    if (!t) return;
    const d = t.dataset;
    if (d.nav) { if (d.nav !== view) go(d.nav); return; }
    if (d.open) { openItem(d.open); return; }
    if (d.filter) { filter = d.filter; render(); return; }
    if (d.energy) { S().checkins[C.iso(new Date())] = { ...(S().checkins[C.iso(new Date())] || {}), energy: +d.energy }; C.save(); render(); return; }
    if (d.mode) { if (timer.phase !== 'idle') { toast('Stop the current session first'); return; } timer.mode = d.mode; render(); return; }
    if (d.sound) { setSound(d.sound); return; }
    if (d.jstatus) {
      const it = findItem(d.id); if (d.jstatus === 'delivered') { openDeliver(d.id); return; }
      const prev = it.ref.status; setJobStatus(it.ref, d.jstatus); openItem(d.id); render();
      toast(`Moved to ${C.JOB_LABEL[d.jstatus]}`, { label: 'Undo', fn: () => { setJobStatus(it.ref, prev); render(); } }); return;
    }
    if (d.wstatus) { const prev = findItem(d.id).ref.status || 'Not Started'; await setWork(d.id, d.wstatus, $('#wlink')?.value.trim()); openItem(d.id); render(); toast(`Sheet: ${d.wstatus}`, { label: 'Undo', fn: async () => { await setWork(d.id, prev); render(); } }); return; }
    if (d.toggle) {
      const k = d.toggle, st = S();
      if (k === 'notify' && !st.settings.notify && !(await askNotify())) { toast('Notifications are blocked in settings'); return; }
      st.settings[k] = !st.settings[k]; C.save(); C.touch(); t.setAttribute('aria-checked', st.settings[k]); if (k === 'notify') { scheduleAlerts(); nativeConfigure(); } return;
    }
    if (d.share) { share(d.share, d.label); return; }
    if (d.copy) { await navigator.clipboard.writeText(d.copy).catch(() => {}); toast('Copied'); return; }
    if (d.copyFrom) { await navigator.clipboard.writeText($('#' + d.copyFrom).value).catch(() => {}); toast('Copied'); return; }
    switch (d.act) {
      case 'close': if (sheetOpen === 'welcome') { S().settings.onboarded = true; C.save(); } closeSheet(); break;
      case 'sync': sync(); break;
      case 'pray': closeSheet(); openPrayer(); break;
      case 'brief-audio': speakBriefing(); break;
      case 'delay': openDelay(d.id); break;
      case 'delay-send': {
        const j = findItem(d.id).ref, nd = $('#dnew').value, msg = $('#dmsg2').value; C.rememberVoice(msg);
        if (d.how === 'sms') location.href = smsHref(j.contact.whatsapp, msg);
        else if (d.how === 'wa') window.open(`https://wa.me/${digits(j.contact.whatsapp)}?text=${encodeURIComponent(msg)}`, '_blank');
        else if (d.how === 'mail') window.open(mailHref(j.contact.email, j.title, msg), '_blank');
        else if (d.how === 'chat' && window.SelahNative && SelahNative.reply(j.thread, msg)) toast('Sent in ' + j.thread.split('|')[0]);
        else { await navigator.clipboard.writeText(msg).catch(() => {}); if (d.how === 'chat' && window.SelahNative) SelahNative.openApp(j.thread.split('|')[0]); toast('Copied'); }
        if (nd) j.due = nd; j.delayNoticeFor = j.due; pushJob(j); closeSheet(); render(); break;
      }
      case 'ask-send': {
        const j = findItem(d.id).ref, msg = $('#askmsg').value.trim(); if (!msg) break; C.rememberVoice(msg);
        if (window.SelahNative && j.thread && SelahNative.reply(j.thread, msg)) toast('Asked in ' + j.thread.split('|')[0]);
        else { await navigator.clipboard.writeText(msg).catch(() => {}); if (window.SelahNative && j.thread) SelahNative.openApp(j.thread.split('|')[0]); toast('Question copied. Paste it in the chat.'); }
        j.ask = ''; j.notes = (j.notes ? j.notes + '\n' : '') + 'Asked: ' + msg; pushJob(j); closeSheet(); render(); break;
      }
      case 'ask-clear': { const j = findItem(d.id).ref; j.ask = ''; pushJob(j); closeSheet(); render(); break; }
      case 'catcher-allow': SelahNative.openAccess(); break;
      case 'catcher-scan': nativeConfigure(); SelahNative.scanNow(); toast('Scanning. New requests will appear after the next sync.'); break;
      case 'ai-brief': aiBrief(d.id); break;
      case 'ai-hours': { const j = findItem(d.id).ref; j.effortHrs = +d.hours; pushJob(j); toast('Effort set to ' + d.hours + 'h'); render(); break; }
      case 'ai-write': aiWrite(d); break;
      case 'ai-plan': aiPlan(true); break;
      case 'sound-next': { const order = ['off', 'brown', 'rain', 'hum']; setSound(order[(order.indexOf(timer.sound || 'off') + 1) % order.length]); render(); break; }
      case 'install': installPrompt?.prompt(); installPrompt = null; break;
      case 'overwhelm': openOverwhelm(); break;
      case 'peek': S()._peek = C.iso(new Date()); render(); break;
      case 'quick': openQuickAdd(); break;
      case 'qa-save': quickSave(); break;
      case 'connect': openConnect(); break;
      case 'cal-allow': N()?.allowCalendars(); break;
      case 'clear-samples': C.clearSamples(); S().settings.samplesCleared = true; C.save(); render(); toast('Sample data cleared'); break;
      case 'ask': openAsk(); break;
      case 'fix-day': { const it = findItem(d.id); if (!it) break; const from = it.ref.due; it.ref.due = d.to; it.ref.delayNoticeFor = ''; pushJob(it.ref); render();
        if (it.source === 'client' && it.ref.contact) openReschedule(d.id, d.to); else toast('Moved to ' + C.parseDate(d.to).toLocaleDateString(undefined, { weekday: 'long' })); break; }
      case 'share-week': if (navigator.share) navigator.share({ text: t.dataset.text }).catch(() => {}); else { await navigator.clipboard.writeText(t.dataset.text).catch(() => {}); toast('Copied'); } break;
      case 'ask-go': askTija(); break;
      case 'gmail-add': N()?.addGmail(); break;
      case 'shield-allow': N()?.allowShield(); break;
      case 'connect-save': API.setApiUrl($('#curl').value.trim()); API.setToken($('#ctok').value.trim()); if (!API.isDemo()) { C.clearSamples(); S().settings.samplesCleared = true; C.save(); } closeSheet(); render(); sync(); break;   // real data replaces the samples
      case 'connect-clear': API.setApiUrl(''); API.setToken(''); closeSheet(); render(); break;
      case 'focus-on': timer.taskId = d.id; if (sheetOpen === 'overwhelm' && timer.phase === 'idle') timer.mode = 'sprint'; view = 'focus'; closeSheet(); render(); break;
      case 'timer-toggle': await toggleTimer(); render(); break;
      case 'timer-stop': stopTimer(); render(); break;
      case 'deliver': openDeliver(d.id); break;
      case 'deliver-go': doDeliver(d.id); break;
      case 'quote': openQuote(d.id); break;
      case 'accept': openReply(d.id, true); break;
      case 'decline': openReply(d.id, false); break;
      case 'reply-send': {
        const j = findItem(d.id).ref, msg = $('#rmsg').value; C.rememberVoice(msg);
        if (d.how === 'sms') location.href = smsHref(j.contact.whatsapp, msg);
        if (d.how === 'wa') window.open(`https://wa.me/${digits(j.contact.whatsapp)}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
        if (d.how === 'mail') window.open(mailHref(j.contact.email, j.title, msg), '_blank', 'noopener');
        if (d.how === 'copy') await navigator.clipboard.writeText(msg).catch(() => {});
        setJobStatus(j, d.ok === '1' ? 'accepted' : 'archived'); closeSheet(); render(); toast(d.ok === '1' ? 'Accepted and scheduled' : 'Declined with grace'); break;
      }
      case 'quote-wa': { const j = findItem(d.id).ref; window.open(`https://wa.me/${digits(j.contact.whatsapp)}?text=${encodeURIComponent($('#qmsg').value)}`, '_blank', 'noopener'); pushJob(j); break; }
      case 'revision': { const j = findItem(d.id).ref; j.revisions = (j.revisions || 0) + 1; setJobStatus(j, 'revisions'); pushJob(j); openItem(d.id); render(); break; }
      case 'work-done': { const link = $('#wlink').value.trim(); if (link && !/^https?:\/\//i.test(link)) { toast('That link should start with https://'); break; } await setWork(d.id, 'Ready for Review', link); closeSheet(); render(); break; }
      case 'shutdown': openShutdown(); break;
      case 'shutdown-save': { S().journal.push({ at: new Date().toISOString(), wins: [1, 2, 3].map(n => $('#w' + n).value.trim()), thanks: $('#thx').value.trim() }); C.save(); closeSheet(); render(); toast('Shutdown complete. Go be a person.'); break; }
      case 'rested': { S().checkins[C.iso(new Date())] = { ...(S().checkins[C.iso(new Date())] || {}), rested: true }; C.save(); render(); toast('Rest recorded. Good.'); break; }
      case 'reschedule': openReschedule(d.id); break;
      case 'pin': lock(true); break;
      case 'ics': await navigator.clipboard.writeText(API.icsUrl()).catch(() => {}); toast('Link copied. In Google or Apple Calendar choose Add calendar → From URL and paste it.'); break;
      case 'org-link': openSheet(`<p class="eyebrow">Client link</p><h2>A link just for them</h2>
          <div class="field"><label for="olorg">Client or organisation</label><input id="olorg" class="input" autocomplete="organization" placeholder="e.g. Grace Fellowship" autofocus></div>
          <div class="field"><label for="oltype">Kind of work they usually need</label><select id="oltype" class="input">${C.CATS.map(c => `<option value="${c}">${C.CAT_LABEL[c]}</option>`).join('')}<option value="">Let them choose</option></select></div>
          <div class="actions"><button class="btn btn-ember" data-act="org-share">Share link</button></div>`, 'orglink'); break;
      case 'org-share': {
        const org = $('#olorg').value.trim(), type = $('#oltype').value; if (!org) { $('#olorg').focus(); toast('Add their name first'); break; }
        share(`${publicBase()}brief.html?${type ? 'type=' + type + '&' : ''}org=${encodeURIComponent(org)}&c=${encodeURIComponent(org.toLowerCase().replace(/\W+/g, '-').slice(0, 64))}`, org); closeSheet(); break;
      }
      case 'export': { const blob = new Blob([JSON.stringify(S(), null, 2)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `selah-export-${C.iso(new Date())}.json`; a.click(); break; }
      case 'wipe': openSheet(`<p class="eyebrow">Delete data</p><h2>Delete everything on this device?</h2><p class="muted">Jobs, notes, focus history, reflections and your PIN are removed from this device. This can’t be undone. Your Google sheets and emails are not touched.</p>
          <div class="actions"><button class="btn" data-act="close">Cancel</button><button class="btn" style="background:var(--rose-ink);color:#fff;border-color:var(--rose-ink)" data-act="wipe-yes">Delete</button></div>`, 'wipe'); break;
      case 'wipe-yes': Object.keys(localStorage).filter(k => k.startsWith('selah')).forEach(k => localStorage.removeItem(k)); location.reload(); break;
    }
  });
  document.addEventListener('change', e => {
    const t = e.target, st = S();
    if (t.dataset.setting) { const k = t.dataset.setting; st.settings[k] = t.type === 'number' ? +t.value : t.value; C.save(); C.touch(); if (k === 'theme') applyTheme(); if (k === 'name') render(); if (k === 'name' || k === 'aliases') nativeConfigure(); }
    if (t.dataset.bell) { st.settings.bells[t.dataset.bell] = t.value; C.save(); }
    if (t.dataset.effort) { const it = findItem(t.dataset.effort); if (it.kind === 'job') { it.ref.effortHrs = +t.value; pushJob(it.ref); } }
    if (t.dataset.notes) { const it = findItem(t.dataset.notes); it.ref.notes = t.value; if (it.kind === 'job') pushJob(it.ref); else C.save(); }
    if (t.id === 'ftask') timer.taskId = t.value;
  });

  // ---------- demo data (generic, for first run without a backend) ----------
  // Demo data seeded before samples were labelled: mark it once so it shows "Sample" and can be cleared.
  function markOldSamples() {
    const st = S(); if (st.settings.samplesMarked) return;
    const titles = new Set(['Advent sermon series — slides + socials', 'Logo for a coffee roastery', 'Youth conference poster', 'Wedding invitation suite', 'Renew domain + back up portfolio']);
    for (const j of st.jobs) if (titles.has(j.title) && !j.origin && !j.trackCode) j.sample = true;
    for (const w of st.work) if (String(w.id).startsWith('Demo!')) w.sample = true;
    for (const e of st.events) if (['e1', 'e2', 'e3'].includes(e.id)) e.sample = true;
    st.settings.samplesMarked = true; C.save();
  }
  function seedDemo() {
    const st = S(), now = new Date(), d = n => C.iso(new Date(now.getTime() + n * C.DAY)), at = new Date().toISOString();
    const job = (o) => ({ id: C.uid(), sample: true, source: 'client', status: 'accepted', urgency: 'standard', createdAt: at, updatedAt: at, history: [{ status: 'new', at }], revisions: 0, ...o });
    st.jobs = [
      job({ title: 'Advent sermon series — slides + socials', client: 'Grace Fellowship', category: 'church', due: d(2), status: 'in_progress', contact: { name: 'Pastor Daniel', email: 'office@example.org', whatsapp: '+254700000000' }, brief: { summary: '# Advent sermon series\n\nDeliverables: 16:9 slide set, 1080x1350 post, 1080x1920 story.\nScripture: Isaiah 9:6 (NIV)\nTone: hopeful, warm, modern.\n\nOpen questions: final speaker list.', completeness: 82 } }),
      job({ title: 'Logo for a coffee roastery', client: 'Highland Roasters', category: 'logo', due: d(9), urgency: 'standard', effortHrs: 14, contact: { name: 'Wanjiru', email: 'hello@example.com' }, brief: { summary: '# Highland Roasters — logo\n\nPersonality: warm, crafted, rooted.\nAvoid: generic coffee bean icons.\nUses: bag labels, signage, IG avatar.', completeness: 91 } }),
      job({ title: 'Youth conference poster', client: 'Kingdom Youth', category: 'event', due: d(-1), urgency: 'rush', status: 'revisions', revisions: 1, contact: { name: 'Brian', whatsapp: '+254711111111' } }),
      job({ title: 'Wedding invitation suite', client: 'A & J', category: 'print', due: d(15), status: 'new', urgency: 'flexible', contact: { name: 'Amani', email: 'amani@example.com' } }),
      { id: C.uid('p'), sample: true, source: 'personal', title: 'Renew domain + back up portfolio', category: 'personal', status: 'new', due: d(4), urgency: 'standard', effortHrs: 1, createdAt: at, updatedAt: at }
    ];
    st.work = [
      { sample: true, id: 'Demo!3', date: d(0), status: 'In Progress', topic: 'Prayer reel — refuge', contentType: 'Reel', copy: 'A Prayer for Refuge', caption: '', visuals: '', link: '' },
      { sample: true, id: 'Demo!4', date: d(1), status: 'Not Started', topic: '', contentType: 'Carousel', copy: 'The end of a matter is better than its beginning.', caption: '', visuals: '', link: '' },
      { sample: true, id: 'Demo!5', date: d(3), status: 'Ready for Review', topic: '5 questions before the year ends', contentType: 'Carousel', copy: '', caption: '', visuals: '', link: '' },
      { sample: true, id: 'Demo!6', date: d(-3), status: 'Published', topic: 'Verse of the Day collab', contentType: 'Reel', copy: '', caption: '', visuals: '', link: '' }
    ];
    const t = (h, m) => { const x = new Date(); x.setHours(h, m, 0, 0); return x.toISOString(); };
    st.events = [
      { sample: true, id: 'e1', title: 'Team stand-up', start: t(9, 0), end: t(9, 30), allDay: false, calendar: 'Work', kind: 'work' },
      { sample: true, id: 'e2', title: 'Design review', start: t(14, 0), end: t(15, 0), allDay: false, calendar: 'Work', kind: 'work' },
      { sample: true, id: 'e3', title: 'Day off', start: d(6), end: d(7), allDay: true, calendar: 'Personal', kind: 'off' }
    ];
    C.save();
  }

  window.addEventListener('DOMContentLoaded', boot);
})();
