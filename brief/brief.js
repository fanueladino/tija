// Selah — client brief flow. Vanilla JS, no build step.
// Reads the question bank from window.SelahQuestions and submits via window.Selah.submitBrief().
(function () {
  'use strict';
  const QB = window.SelahQuestions;
  const API = window.Selah;
  const DRAFT_KEY = 'selah.brief.draft';
  const RECENT_KEY = 'selah.track.recent';
  const MAX_STR = 4000;

  // ---------- tiny utils ----------
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clip = (s, n = MAX_STR) => String(s ?? '').slice(0, n);
  const pad = n => String(n).padStart(2, '0');
  const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const parseISO = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
  const daysUntil = iso => Math.round((parseISO(iso) - parseISO(todayISO())) / 86400000);
  const fmtDate = iso => { if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || ''; return parseISO(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }); };
  const shortOpt = v => String(v).split(' · ')[0];
  const finePointer = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
    del(k) { try { localStorage.removeItem(k); } catch {} }
  };
  const EMAIL_RE = /^[^\s@<>()[\]"',;:\\]+@[^\s@<>()[\]"',;:\\]+\.[A-Za-z]{2,}$/;   // same rule as the backend
  const SWATCHES = [
    ['Ember', '#FF6B2C'], ['Gold', '#F5B83D'], ['Terracotta', '#C4623F'], ['Blush', '#F2B8A8'],
    ['Forest', '#2F5D46'], ['Sage', '#8DA88A'], ['Navy', '#1F2E55'], ['Sky', '#7FB2E5'],
    ['Plum', '#6B3A6E'], ['Cream', '#F3E9D2'], ['Charcoal', '#3A3A3A'], ['Black', '#111111']
  ];

  // ---------- state ----------
  const params = new URLSearchParams(location.search);
  const paramType = (params.get('type') || '').toLowerCase();
  const validType = QB.CATEGORIES.some(c => c.id === paramType) ? paramType : '';
  const S = {
    profile: { studioName: 'Studio', intakeOpen: true, leadTimeDays: 5, rushFeePct: 50 },
    cat: validType || null,
    lockedCat: !!validType,
    clientId: clip(params.get('c') || '', 80),
    org: clip(params.get('org') || '', 120),
    answers: {},
    contact: { name: '', email: '', whatsapp: '', org: '', role: '' },
    consent: false,
    website: '',
    stepId: null,
    fromReview: false,
    autoRush: false,
    submitting: false,
    screen: 'flow'
  };
  S.contact.org = S.org;
  // Returning clients: details they chose to remember on this device fill in automatically
  const ME_KEY = 'selah.brief.me';
  S.remember = true;
  (() => { const me = store.get(ME_KEY); if (me && typeof me === 'object') { for (const k of ['name', 'email', 'whatsapp', 'role']) if (typeof me[k] === 'string') S.contact[k] = clip(me[k], 200); if (!S.org && typeof me.org === 'string') S.contact.org = clip(me.org, 160); S.returning = !!me.name; } })();

  // ---------- step model ----------
  const visible = q => !q.showIf || !!q.showIf(S.answers, S.cat);
  const allQs = () => S.cat ? [...QB.BANK[S.cat], ...QB.COMMON] : [];
  const visibleQs = () => allQs().filter(visible);
  function steps() {
    const out = [];
    if (!S.lockedCat) out.push({ id: 'cat', kind: 'cat' });
    if (S.cat) {
      visibleQs().forEach(q => out.push({ id: q.key, kind: 'q', q }));
      out.push({ id: 'contact', kind: 'contact' });
      out.push({ id: 'review', kind: 'review' });
    }
    return out;
  }
  const catMeta = id => QB.CATEGORIES.find(c => c.id === id);
  const optionsOf = q => {
    const list = (q.options || []).map(o => typeof o === 'string' ? { value: o, label: o } : { label: o.value, ...o });
    if (q.other) list.push({ value: 'Other', label: 'Other', other: true });
    return list;
  };
  const isEmpty = v => v == null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && v.filter(x => String(x).trim()).length === 0) ||
    (typeof v === 'object' && !Array.isArray(v) && !(v.sw && v.sw.length) && !(v.text || '').trim());

  // ---------- formatting answers ----------
  function fmt(q, v) {
    if (isEmpty(v)) return '';
    const other = S.answers[q.key + '_other'];
    const opt = val => { const o = optionsOf(q).find(x => x.value === val); if (val === 'Other') return other ? 'Other: ' + other : 'Other'; return o ? o.label : val; };
    switch (q.type) {
      case 'multi': return v.map(opt).join(', ');
      case 'choice': case 'yesno': return opt(v);
      case 'date': return fmtDate(v);
      case 'scale': { const s = q.scale; const n = Number(v); const lean = n < 3 ? s.lo : n > 3 ? s.hi : 'in between'; return `${n} of ${s.max} · ${n === 3 ? 'right in between' : 'leaning ' + lean}`; }
      case 'links': return v.filter(x => x.trim()).join('\n');
      case 'colour': return [...(v.sw || []), (v.text || '').trim()].filter(Boolean).join(', ');
      default: return String(v).trim();
    }
  }

  // ---------- completeness ----------
  function allLinks() {
    const out = [];
    visibleQs().filter(q => q.type === 'links').forEach(q => (S.answers[q.key] || []).forEach(l => { l = normUrl(l); try { l = new URL(l).href; } catch { l = ""; } if (l && !out.includes(l)) out.push(l); }));
    return out.slice(0, 20);
  }
  function completeness() {
    const qs = visibleQs();
    let tot = 0, got = 0;
    qs.forEach(q => { const w = q.required || q.hard ? 3 : 1; tot += w; if (!isEmpty(S.answers[q.key])) got += w; });
    let score = tot ? (got / tot) * 70 : 0;
    if (allLinks().length) score += 12;
    if (S.answers.due && /^\d{4}-\d{2}-\d{2}$/.test(S.answers.due)) score += 6;
    if (S.contact.name.trim() && EMAIL_RE.test(S.contact.email.trim())) score += 7;
    if (S.contact.whatsapp.trim()) score += 5;
    return Math.max(0, Math.min(100, Math.round(score)));
  }
  function hint() {
    if (!S.cat) return 'Pick what you need and the questions will shape themselves around it.';
    const qs = visibleQs();
    const idx = steps().findIndex(s => s.id === S.stepId);
    const seen = new Set(steps().slice(0, Math.max(idx, 0)).map(s => s.id));
    const missedReq = qs.find(q => q.required && seen.has(q.key) && isEmpty(S.answers[q.key]));
    if (missedReq) return `Add “${missedReq.label || missedReq.q}” — it’s one your designer will need.`;
    if (!allLinks().length && Object.keys(S.answers).length > 2) return 'Add a reference link to make this brief stronger.';
    const c = completeness();
    if (c >= 88) return 'This is a strong brief. Nothing important is missing.';
    const tone = qs.find(q => q.sec === 'tone' && seen.has(q.key) && isEmpty(S.answers[q.key]));
    if (tone) return `A word on “${tone.label}” will sharpen the direction.`;
    if (!S.contact.whatsapp.trim() && idx >= steps().length - 2) return 'Add your phone number so you get a text when it’s ready.';
    return 'Specific dates, sizes and links make the strongest briefs.';
  }

  // ---------- title + summary ----------
  function deliverableShorts() {
    for (const k of QB.DELIVERABLE_KEYS) {
      const q = visibleQs().find(x => x.key === k);
      if (!q) continue;
      const v = S.answers[k];
      if (isEmpty(v)) continue;
      const arr = (Array.isArray(v) ? v : [v]).map(x => x === 'Other' ? (S.answers[k + '_other'] || '') : shortOpt(x)).filter(Boolean);
      if (arr.length) return arr;
    }
    return [];
  }
  function makeTitle() {
    const base = (QB.TITLES[S.cat] || (() => 'Design request'))(S.answers).trim();
    let t = base;
    if (['church', 'youversion', 'business', 'event', 'social'].includes(S.cat)) {
      const d = deliverableShorts();
      if (d.length) t += ' — ' + d.slice(0, 2).join(' + ') + (d.length > 2 ? ' + more' : '');
    }
    return clip(t, 120);
  }
  function openQuestions() {
    return visibleQs().filter(q => q.required && isEmpty(S.answers[q.key]));
  }
  function makeSummary(title, score) {
    const cat = catMeta(S.cat);
    const c = S.contact;
    const urg = QB.URGENCY.find(u => u.value === S.answers.urgency);
    const L = [];
    L.push(`# ${title}`, '');
    const who = [c.org, [c.name, c.role ? `(${c.role})` : ''].filter(Boolean).join(' ')].filter(Boolean).join(' — ');
    L.push(`**Client:** ${who || '—'}  `);
    L.push(`**Contact:** ${[c.email, c.whatsapp ? 'WhatsApp ' + prettyWa(normWa(c.whatsapp)) : ''].filter(Boolean).join(' · ')}  `);
    L.push(`**Category:** ${cat ? cat.name : S.cat}  `);
    L.push(`**Due:** ${S.answers.due ? fmtDate(S.answers.due) : 'not set'} · ${urg ? urg.label : 'Standard'}  `);
    if (S.answers.budget && S.cat !== 'youversion') L.push(`**Budget:** ${fmt(QB.COMMON.find(q => q.key === 'budget'), S.answers.budget)}  `);
    L.push(`**Brief strength:** ${score}/100`, '');
    const bySec = {};
    visibleQs().forEach(q => {
      if (['due', 'urgency', 'budget', 'refs'].includes(q.key)) return;
      const v = fmt(q, S.answers[q.key]);
      if (!v || q.type === 'links') return;
      (bySec[q.sec || 'details'] ||= []).push([q.label || q.q, v]);
    });
    const order = ['deliverables', 'message', 'audience', 'tone', 'assets', 'details'];
    order.forEach(sec => {
      const rows = bySec[sec];
      if (!rows || !rows.length) return;
      L.push(`## ${QB.SECTIONS[sec]}`);
      rows.forEach(([k, v]) => {
        if (v.includes('\n') || v.length > 90) L.push(`- **${k}:**`, ...v.split('\n').map(x => `  ${x}`));
        else L.push(`- **${k}:** ${v}`);
      });
      L.push('');
    });
    const links = allLinks();
    if (links.length) { L.push('## References & files'); links.forEach(l => L.push(`- ${l}`)); L.push(''); }
    const open = openQuestions();
    if (open.length) { L.push('## Open questions'); open.forEach(q => L.push(`- ${q.q}`)); L.push(''); }
    if (S.clientId) L.push(`_Client link: ${S.clientId}_`);
    return clip(L.join('\n').trim());
  }
  function buildBrief() {
    const title = makeTitle();
    const score = completeness();
    const answers = visibleQs().slice(0, 60).map(q => ({ key: q.key, q: clip(q.q, 300), a: clip(fmt(q, S.answers[q.key])) }));
    const c = S.contact;
    const brief = {
      category: S.cat,
      title,
      contact: { name: clip(c.name.trim(), 120), email: clip(c.email.trim(), 200), whatsapp: normWa(c.whatsapp) || undefined, org: clip(c.org.trim(), 160) || undefined, role: clip(c.role.trim(), 120) || undefined },
      due: S.answers.due || '',
      urgency: S.answers.urgency || 'standard',
      answers,
      links: allLinks(),
      completeness: score,
      summary: makeSummary(title, score),
      website: S.website
    };
    if (S.clientId) brief.clientId = S.clientId;
    if (S.cat !== 'youversion' && S.answers.budget) brief.budget = clip(fmt(QB.COMMON.find(q => q.key === 'budget'), S.answers.budget), 200);
    return brief;
  }

  // ---------- normalisers ----------
  function normUrl(s) {
    s = String(s || '').trim();
    if (!s) return '';
    if (!/^[a-z]+:\/\//i.test(s) && /\.[a-z]{2,}/i.test(s)) s = 'https://' + s;
    return s;
  }
  const validUrl = s => { try { const u = new URL(s); return /^https?:$/.test(u.protocol) && u.hostname.includes('.'); } catch { return false; } };
  function normWa(s) {
    let d = String(s || '').replace(/[^\d+]/g, '');
    if (!d) return '';
    if (d.startsWith('00')) d = '+' + d.slice(2);
    if (d.startsWith('+')) return d;
    if (d.startsWith('254')) return '+' + d;
    if (d.startsWith('0') && d.length === 10) return '+254' + d.slice(1);
    if (/^[17]\d{8}$/.test(d)) return '+254' + d;
    return d;
  }
  const validWa = s => { const n = normWa(s); if (!n) return true; if (n.startsWith('+254')) return /^\+254[17]\d{8}$/.test(n); return /^\+\d{8,15}$/.test(n); };
  const prettyWa = n => /^\+254\d{9}$/.test(n) ? `+254 ${n.slice(4, 7)} ${n.slice(7, 10)} ${n.slice(10)}` : n;

  // ---------- draft ----------
  let saveT;
  function writeDraft() {
    clearTimeout(saveT);
    if (S.screen !== 'flow' || !S.cat) return;
    store.set(DRAFT_KEY, { v: 1, cat: S.cat, lockedCat: S.lockedCat, answers: S.answers, contact: S.contact, stepId: S.stepId, clientId: S.clientId, org: S.org, autoRush: S.autoRush, savedAt: Date.now() });
  }
  function saveDraft() { clearTimeout(saveT); saveT = setTimeout(writeDraft, 250); }
  window.addEventListener('pagehide', writeDraft);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') writeDraft(); });
  function loadDraft() {
    const d = store.get(DRAFT_KEY);
    if (!d || d.v !== 1 || !d.cat || !d.answers || !Object.keys(d.answers).length) return null;
    if (Date.now() - (d.savedAt || 0) > 30 * 86400000) return null;
    if (validType && d.cat !== validType) return null;
    if (!QB.BANK[d.cat]) return null;
    return d;
  }

  // ---------- DOM refs ----------
  const stage = $('#stage');
  const nav = $('#nav');
  const btnBack = $('#btn-back');
  const btnNext = $('#btn-next');
  const live = $('#live');

  // ---------- chrome (header, docket, ring) ----------
  function setRing(n) {
    $$('[data-ring-num]').forEach(el => el.textContent = n);
    $$('.ring-fill').forEach(el => el.style.strokeDasharray = `${n} 100`);
    const rm = $('#ring-mobile');
    rm.setAttribute('aria-label', `Brief strength ${n} out of 100. ${hint()}`);
  }
  function renderChrome() {
    const list = steps();
    const idx = list.findIndex(s => s.id === S.stepId);
    const counted = list.filter(s => s.kind !== 'cat');
    const cIdx = counted.findIndex(s => s.id === S.stepId);
    const inFlow = S.screen === 'flow';
    $('#step-count').textContent = inFlow && cIdx >= 0 ? `${pad(cIdx + 1)} / ${pad(counted.length)}` : '';
    const pct = !inFlow ? (S.screen === 'success' ? 100 : 0) : list.length > 1 ? Math.round((idx / (list.length - 1)) * 100) : 0;
    $('#progress-fill').style.transform = `scaleX(${pct / 100})`;
    $('#progress').setAttribute('aria-valuenow', pct);
    const score = completeness();
    setRing(score);
    $('#ring-mobile').hidden = !(inFlow && S.cat);
    // docket
    $('#docket-title').textContent = S.cat ? makeTitle() : 'Untitled request';
    $('#docket-hint').textContent = S.screen === 'success' ? 'Sent. Keep your track code handy.' : hint();
    const rows = [];
    if (S.cat) rows.push(['Category', catMeta(S.cat).name]);
    if (S.org) rows.push(['For', S.org]);
    visibleQs().forEach(q => { const v = fmt(q, S.answers[q.key]); if (v) rows.push([q.label || q.q, v]); });
    if (S.contact.name.trim()) rows.push(['Contact', [S.contact.name, S.contact.role].filter(Boolean).join(', ')]);
    $('#docket-list').innerHTML = rows.map(([k, v]) => `<div class="drow"><dt>${esc(k)}</dt><dd>${esc(v.length > 160 ? v.slice(0, 157) + '…' : v).replace(/\n/g, '<br>')}</dd></div>`).join('') ||
      '<div class="drow drow-empty"><dt>Nothing yet</dt><dd>Your answers will gather here, like a job ticket on the designer’s desk.</dd></div>';
  }

  // ---------- navigation ----------
  function go(id, dir = 1) {
    S.stepId = id;
    S.screen = 'flow';
    render(dir);
    saveDraft();
  }
  function currentStep() { return steps().find(s => s.id === S.stepId); }
  function next() {
    if (S.screen !== 'flow' || S.submitting) return;
    const st = currentStep();
    if (!st) return;
    if (st.kind === 'review') return submit();
    if (!validate(st)) return;
    if (S.fromReview && st.kind !== 'cat') { S.fromReview = false; return go('review', 1); }
    const list = steps();
    const i = list.findIndex(s => s.id === S.stepId);
    if (i < list.length - 1) go(list[i + 1].id, 1);
  }
  function back() {
    if (S.screen !== 'flow') return;
    const list = steps();
    const i = list.findIndex(s => s.id === S.stepId);
    if (i > 0) go(list[i - 1].id, -1);
  }
  btnNext.addEventListener('click', next);
  btnBack.addEventListener('click', back);

  // ---------- validation ----------
  function showErr(msg, focusEl) {
    const box = $('.field-err', stage);
    if (box) { box.textContent = msg; box.hidden = false; }
    if (focusEl) { focusEl.setAttribute('aria-invalid', 'true'); focusEl.focus(); }
    const sec = $('.step', stage);
    if (sec && !reduced()) { sec.classList.remove('shake'); void sec.offsetWidth; sec.classList.add('shake'); }
  }
  function validate(st) {
    if (st.kind === 'cat') { if (!S.cat) { showErr('Pick the closest one — you can explain the details next.'); return false; } return true; }
    if (st.kind === 'contact') return validateContact();
    const q = st.q;
    const v = S.answers[q.key];
    if (q.hard && isEmpty(v)) { showErr(q.type === 'date' ? 'Pick a date so it can be scheduled.' : 'This one’s needed to continue.', $('input,textarea', stage)); return false; }
    if (q.type === 'date' && v && daysUntil(v) < 0) { showErr('That date has already passed.', $('input', stage)); return false; }
    if (q.type === 'links' && Array.isArray(v)) {
      const ins = $$('.link-row input', stage);
      for (let i = 0; i < v.length; i++) {
        const raw = (v[i] || '').trim();
        if (!raw) continue;
        const u = normUrl(raw);
        if (!validUrl(u)) { showErr('That doesn’t look like a link. Paste the full address, e.g. https://drive.google.com/…', ins[i]); return false; }
        v[i] = u;
      }
    }
    return true;
  }
  function validateContact() {
    const c = S.contact;
    const f = id => $('#' + id, stage);
    let first = null;
    const set = (id, msg) => {
      const el = f(id); const e = f(id + '-err');
      if (!el) return;
      if (msg) { el.setAttribute('aria-invalid', 'true'); e.textContent = msg; e.hidden = false; first ||= el; }
      else { el.removeAttribute('aria-invalid'); e.hidden = true; }
    };
    set('c-name', c.name.trim() ? '' : 'Your name, so your designer knows who to reply to.');
    set('c-email', EMAIL_RE.test(c.email.trim()) ? '' : 'An email address that works — your track code goes here too.');
    set('c-wa', !c.whatsapp.trim() ? 'Your phone number, so you can get an SMS or WhatsApp when your designs are ready.' : validWa(c.whatsapp) ? '' : 'Check the number — e.g. 0712 345 678 or +254 712 345 678.');
    set('c-consent', S.consent ? '' : 'Please tick this so your details can be used for the request.');
    if (first) { first.focus(); const sec = $('.step', stage); if (sec && !reduced()) { sec.classList.remove('shake'); void sec.offsetWidth; sec.classList.add('shake'); } return false; }
    return true;
  }

  // ---------- answer setters ----------
  function setAnswer(key, val, opts = {}) {
    S.answers[key] = val;
    const err = $('.field-err', stage);
    if (err) err.hidden = true;
    $$('[aria-invalid]', stage).forEach(el => el.removeAttribute('aria-invalid'));
    if (key === 'due') onDue(val);
    if (key === 'urgency') S.autoRush = false;
    updateNextLabel();
    renderChrome();
    saveDraft();
    if (opts.advance) scheduleAdvance();
  }
  let advT;
  function scheduleAdvance() {
    clearTimeout(advT);
    const at = S.stepId;
    advT = setTimeout(() => { if (S.stepId === at && S.screen === 'flow') next(); }, reduced() ? 60 : 340);
  }
  function onDue(v) {
    const note = $('#due-note', stage);
    if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) { if (note) note.hidden = true; return; }
    const d = daysUntil(v);
    const lead = Number(S.profile.leadTimeDays) || 0;
    const pct = Number(S.profile.rushFeePct) || 0;
    let msg = '', tone = 'ok';
    if (d < 0) { msg = 'That date has already passed.'; tone = 'warn'; }
    else if (lead && d < lead) {
      if (S.answers.urgency !== 'rush') { S.answers.urgency = 'rush'; S.autoRush = true; }
      msg = `That’s inside the usual ${lead}-day lead time, so I’ve marked it as a rush.` +
        (S.cat !== 'youversion' && pct ? ` Rush work carries a ${pct}% fee — your designer will confirm before starting.` : ' Your designer will confirm it can be done in time.');
      tone = 'warn';
    } else {
      if (S.autoRush) { S.answers.urgency = 'standard'; S.autoRush = false; }
      if (!S.answers.urgency) S.answers.urgency = 'standard';
      msg = d === 0 ? 'Today.' : `${d} day${d === 1 ? '' : 's'} from today — comfortable.`;
    }
    if (note) { note.textContent = msg; note.dataset.tone = tone; note.hidden = false; }
  }

  // ---------- rendering ----------
  function updateNextLabel() {
    const st = currentStep();
    btnNext.classList.remove('btn-ember');
    btnNext.classList.add('btn-primary');
    btnNext.disabled = false;
    btnNext.hidden = !!st && st.kind === 'cat' && !S.cat;
    if (!st) return;
    let label = 'Continue';
    if (st.kind === 'review') { label = S.submitting ? 'Sending…' : 'Send brief'; btnNext.classList.replace('btn-primary', 'btn-ember'); btnNext.disabled = S.submitting; }
    else if (S.fromReview && st.kind !== 'cat') label = 'Back to review';
    else if (st.kind === 'q' && isEmpty(S.answers[st.q.key]) && !st.q.hard) label = st.q.required ? 'Skip for now' : 'Skip';
    else if (st.kind === 'contact') label = 'Review brief';
    btnNext.textContent = label;
  }

  function render(dir = 1) {
    clearTimeout(advT);
    const list = steps();
    let st = list.find(s => s.id === S.stepId);
    if (!st) { st = list[0]; S.stepId = st.id; }
    const idx = list.indexOf(st);
    let html = '';
    if (st.kind === 'cat') html = viewCat();
    else if (st.kind === 'contact') html = viewContact();
    else if (st.kind === 'review') html = viewReview();
    else html = viewQuestion(st.q, idx);
    stage.innerHTML = `<section class="step ${dir < 0 ? 'from-back' : 'from-next'} step-${st.kind}" data-step="${esc(st.id)}">${html}</section>`;
    nav.hidden = false;
    btnBack.hidden = idx === 0;
    $('#enter-hint').hidden = !(st.kind === 'q' || st.kind === 'contact');
    updateNextLabel();
    bind(st);
    renderChrome();
    // announce + focus
    const titleEl = $('.q-title', stage);
    const counted = list.filter(s => s.kind !== 'cat');
    const n = counted.indexOf(st);
    live.textContent = (n >= 0 ? `Step ${n + 1} of ${counted.length}. ` : '') + (titleEl ? titleEl.textContent : '');
    const firstInput = $('input:not([type=checkbox]):not([type=radio]):not([tabindex="-1"]), textarea', stage);
    if (finePointer() && firstInput && st.kind !== 'review') firstInput.focus({ preventScroll: true });
    else if (titleEl) titleEl.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' });
  }

  const eyebrow = (txt) => `<p class="eyebrow"><span class="dot" aria-hidden="true"></span>${esc(txt)}</p>`;

  function viewCat() {
    const intro = S.org ? `For ${esc(S.org)}` : 'New request';
    return `${eyebrow(intro)}
      <h1 class="q-title" id="q-title" tabindex="-1">What can I design for you?</h1>
      <p class="q-help">Pick the closest. Every question after this is shaped around it, so you’ll only be asked what matters.</p>
      <div class="cat-grid" role="list">
        ${QB.CATEGORIES.map(c => `
          <button type="button" role="listitem" class="cat-card${S.cat === c.id ? ' is-on' : ''}" data-cat="${c.id}" aria-pressed="${S.cat === c.id}">
            <svg class="cat-icon" viewBox="0 0 32 32" aria-hidden="true">${c.icon}</svg>
            <span class="cat-name">${esc(c.name)}</span>
            <span class="cat-blurb">${esc(c.blurb)}</span>
          </button>`).join('')}
      </div>
      <p class="field-err" role="alert" hidden></p>`;
  }

  function viewQuestion(q, idx) {
    const cat = catMeta(S.cat);
    const counted = steps().filter(s => s.kind !== 'cat');
    const n = counted.findIndex(s => s.id === q.key) + 1;
    const fid = 'f-' + q.key;
    const v = S.answers[q.key];
    const labelled = ['text', 'long', 'date'].includes(q.type);
    const title = labelled ? `<label for="${fid}">${esc(q.q)}</label>` : esc(q.q);
    let field = '';
    const otherVal = esc(S.answers[q.key + '_other'] || '');
    const kbd = i => `<kbd class="key" aria-hidden="true">${String.fromCharCode(65 + i)}</kbd>`;
    switch (q.type) {
      case 'text':
        field = `<input class="in-line" id="${fid}" type="${q.input || 'text'}" value="${esc(v || '')}" placeholder="${esc(q.placeholder || 'Type your answer')}" autocomplete="off" maxlength="400" aria-describedby="q-help-${q.key}">`;
        break;
      case 'long':
        field = `<textarea class="in-box" id="${fid}" rows="4" placeholder="${esc(q.placeholder || 'Type as much or as little as you like')}" maxlength="${MAX_STR}" aria-describedby="q-help-${q.key}">${esc(v || '')}</textarea>
          <p class="micro">Shift + Enter for a new line${finePointer() ? ' · ⌘/Ctrl + Enter to continue' : ''}</p>`;
        break;
      case 'date':
        field = `<input class="in-line in-date" id="${fid}" type="date" value="${esc(v || '')}" min="${todayISO()}" aria-describedby="q-help-${q.key} due-note">
          ${q.key === 'due' ? '<p class="due-note" id="due-note" role="status" hidden></p>' : ''}`;
        break;
      case 'choice': case 'yesno': {
        const opts = q.type === 'yesno' ? [{ value: 'Yes', label: 'Yes' }, { value: 'No', label: 'No' }, { value: 'Not sure', label: 'Not sure' }] : optionsOf(q);
        field = `<div class="opts${q.type === 'yesno' ? ' opts-row' : ''}" role="radiogroup" aria-labelledby="q-title">
          ${opts.map((o, i) => `<label class="opt${v === o.value ? ' is-on' : ''}">
            <input type="radio" name="${fid}" value="${esc(o.value)}"${v === o.value ? ' checked' : ''}>
            ${kbd(i)}<span class="opt-text"><span class="opt-label">${esc(o.label)}</span>${o.hint ? `<span class="opt-hint">${esc(o.hint)}</span>` : ''}</span>
            <span class="opt-mark" aria-hidden="true"></span></label>`).join('')}
          </div>
          ${q.other ? `<div class="other-wrap" ${v === 'Other' ? '' : 'hidden'}><label class="sr-only" for="${fid}-other">Other — please describe</label><input class="in-line in-sm" id="${fid}-other" value="${otherVal}" placeholder="Tell me more" maxlength="200"></div>` : ''}
          ${q.key === 'urgency' ? `<p class="due-note" id="urg-note" role="status" ${v === 'rush' && S.cat !== 'youversion' && S.profile.rushFeePct ? '' : 'hidden'} data-tone="warn">Rush work carries a ${Number(S.profile.rushFeePct) || 0}% fee. Your designer will confirm before starting.</p>` : ''}`;
        break;
      }
      case 'multi': {
        const arr = Array.isArray(v) ? v : [];
        const opts = optionsOf(q);
        const full = q.max && arr.length >= q.max;
        field = `<div class="opts opts-multi" role="group" aria-labelledby="q-title">
          ${opts.map((o, i) => { const on = arr.includes(o.value); const parts = o.label.split(' · ');
            return `<label class="opt opt-check${on ? ' is-on' : ''}">
              <input type="checkbox" value="${esc(o.value)}"${on ? ' checked' : ''}${full && !on ? ' disabled' : ''}>
              ${i < 26 ? kbd(i) : ''}<span class="opt-text"><span class="opt-label">${esc(parts[0])}</span>${parts[1] ? `<span class="opt-spec mono">${esc(parts[1])}</span>` : ''}${o.hint ? `<span class="opt-hint">${esc(o.hint)}</span>` : ''}</span>
              <span class="opt-mark" aria-hidden="true"></span></label>`; }).join('')}
          </div>
          ${q.max ? `<p class="micro" id="max-note" aria-live="polite">${arr.length} of ${q.max} chosen</p>` : ''}
          ${q.other ? `<div class="other-wrap" ${arr.includes('Other') ? '' : 'hidden'}><label class="sr-only" for="${fid}-other">Other — please describe</label><input class="in-line in-sm" id="${fid}-other" value="${otherVal}" placeholder="What else?" maxlength="200"></div>` : ''}`;
        break;
      }
      case 'scale': {
        const s = q.scale;
        const nums = []; for (let i = s.min; i <= s.max; i++) nums.push(i);
        field = `<div class="scale" role="radiogroup" aria-labelledby="q-title">
          <div class="scale-row">${nums.map(i => `<label class="scale-pt${String(v) === String(i) ? ' is-on' : ''}"><input type="radio" name="${fid}" value="${i}"${String(v) === String(i) ? ' checked' : ''} aria-label="${i}${i === s.min ? ' — ' + s.lo : i === s.max ? ' — ' + s.hi : ''}"><span>${i}</span></label>`).join('')}</div>
          <div class="scale-ends" aria-hidden="true"><span>${esc(s.lo)}</span><span>${esc(s.hi)}</span></div></div>`;
        break;
      }
      case 'links': {
        const arr = Array.isArray(v) && v.length ? v : [''];
        field = `<div class="links" id="${fid}">
          ${arr.map((l, i) => linkRow(l, i)).join('')}
          </div>
          <button type="button" class="btn btn-ghost btn-add" id="add-link"><span aria-hidden="true">+</span> Add another link</button>`;
        break;
      }
      case 'colour': {
        const val = v && typeof v === 'object' ? v : { sw: [], text: '' };
        const custom = (val.sw || []).filter(x => !SWATCHES.some(([n, h]) => `${n} ${h}` === x));
        field = `<div class="swatches" role="group" aria-labelledby="q-title">
          ${SWATCHES.map(([n, h]) => { const id = `${n} ${h}`; const on = (val.sw || []).includes(id);
            return `<button type="button" class="sw${on ? ' is-on' : ''}" data-sw="${esc(id)}" aria-pressed="${on}" style="--c:${h}"><span class="sw-dot" aria-hidden="true"></span><span class="sw-name">${n}</span></button>`; }).join('')}
          ${custom.map(id => `<button type="button" class="sw is-on" data-sw="${esc(id)}" aria-pressed="true" style="--c:${esc(id.split(' ').pop())}"><span class="sw-dot" aria-hidden="true"></span><span class="sw-name">${esc(id.split(' ').pop())}</span></button>`).join('')}
          <label class="sw sw-pick"><input type="color" id="${fid}-pick" value="#C4623F" aria-label="Pick a custom colour"><span class="sw-dot sw-plus" aria-hidden="true">+</span><span class="sw-name">Custom</span></label>
          </div>
          <label class="sub-label" for="${fid}-text">Or describe it</label>
          <input class="in-line in-sm" id="${fid}-text" value="${esc(val.text || '')}" placeholder="e.g. deep forest green, nothing neon" maxlength="300">`;
        break;
      }
    }
    return `${eyebrow(`${cat.name} — ${pad(n)}`)}
      <h1 class="q-title" id="q-title" tabindex="-1">${title}</h1>
      ${q.help ? `<p class="q-help" id="q-help-${q.key}">${esc(q.help)}</p>` : `<span id="q-help-${q.key}" hidden></span>`}
      <div class="field field-${q.type}">${field}</div>
      <p class="field-err" role="alert" hidden></p>`;
  }
  const linkRow = (l, i) => `<div class="link-row">
      <label class="sr-only" for="link-${i}">Link ${i + 1}</label>
      <svg class="link-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
      <input class="in-line in-sm" id="link-${i}" type="url" inputmode="url" value="${esc(l)}" placeholder="https://" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="600">
      <button type="button" class="link-x" data-i="${i}" aria-label="Remove link ${i + 1}">×</button>
    </div>`;

  function viewContact() {
    const c = S.contact;
    const wa = normWa(c.whatsapp);
    return `${eyebrow('Last step')}
      <h1 class="q-title" id="q-title" tabindex="-1">How do I reach you?</h1>
      <p class="q-help">Only used for this request. Your track code goes to this email.</p>
      <div class="form">
        <div class="frow">
          <label for="c-name">Your name <span class="req" aria-hidden="true">*</span></label>
          <input id="c-name" class="in-line in-sm" value="${esc(c.name)}" autocomplete="name" maxlength="120" required aria-describedby="c-name-err">
          <p class="ferr" id="c-name-err" hidden></p>
        </div>
        <div class="frow">
          <label for="c-email">Email <span class="req" aria-hidden="true">*</span></label>
          <input id="c-email" class="in-line in-sm" type="email" inputmode="email" value="${esc(c.email)}" autocomplete="email" maxlength="200" required aria-describedby="c-email-err" autocapitalize="off" spellcheck="false">
          <p class="ferr" id="c-email-err" hidden></p>
        </div>
        <div class="frow">
          <label for="c-wa">Phone number <span class="req" aria-hidden="true">*</span> <span class="opt-tag">for SMS / WhatsApp updates</span></label>
          <input id="c-wa" class="in-line in-sm" type="tel" inputmode="tel" value="${esc(c.whatsapp)}" autocomplete="tel" placeholder="0712 345 678" maxlength="24" required aria-describedby="c-wa-help c-wa-err">
          <p class="micro" id="c-wa-help">${wa && validWa(c.whatsapp) ? 'Saved as ' + esc(prettyWa(wa)) : 'Kenyan numbers become +254 automatically.'}</p>
          <p class="ferr" id="c-wa-err" hidden></p>
        </div>
        <div class="frow-2">
          <div class="frow">
            <label for="c-org">Organisation <span class="opt-tag">optional</span></label>
            <input id="c-org" class="in-line in-sm" value="${esc(c.org)}" autocomplete="organization" maxlength="160">
          </div>
          <div class="frow">
            <label for="c-role">Your role <span class="opt-tag">optional</span></label>
            <input id="c-role" class="in-line in-sm" value="${esc(c.role)}" autocomplete="organization-title" maxlength="120" placeholder="e.g. Comms lead">
          </div>
        </div>
        <div class="hp" aria-hidden="true"><label for="c-website">Website</label><input id="c-website" name="website" tabindex="-1" autocomplete="off" value=""></div>
        <div class="consent">
          <label class="check">
            <input type="checkbox" id="c-remember"${S.remember ? ' checked' : ''}>
            <span class="check-box" aria-hidden="true"></span>
            <span>Remember my details on this device for next time${S.returning ? ' <span class="micro">(filled in from last time)</span>' : ''}</span>
          </label>
          <label class="check">
            <input type="checkbox" id="c-consent"${S.consent ? ' checked' : ''} aria-describedby="c-consent-err">
            <span class="check-box" aria-hidden="true"></span>
            <span>I agree to my details and answers being used to handle this request, as set out in the <a href="privacy.html" target="_blank" rel="noopener">privacy notice</a>.</span>
          </label>
          <p class="ferr" id="c-consent-err" hidden></p>
        </div>
      </div>`;
  }

  function viewReview() {
    const score = completeness();
    const open = openQuestions();
    const bySec = {};
    visibleQs().forEach(q => {
      const v = fmt(q, S.answers[q.key]);
      (bySec[q.sec || 'details'] ||= []).push({ q, v });
    });
    const row = (key, label, v, empty) => `<button type="button" class="rrow${empty ? ' is-empty' : ''}" data-edit="${esc(key)}">
        <span class="rrow-k">${esc(label)}</span>
        <span class="rrow-v">${empty ? '<em>Not answered</em>' : esc(v.length > 220 ? v.slice(0, 217) + '…' : v).replace(/\n/g, '<br>')}</span>
        <span class="rrow-edit" aria-hidden="true">Edit</span>
        <span class="sr-only">— edit</span>
      </button>`;
    const order = ['deliverables', 'message', 'audience', 'tone', 'assets', 'details'];
    const c = S.contact;
    const brief = buildBrief();
    return `${eyebrow('Review')}
      <h1 class="q-title" id="q-title" tabindex="-1">Here’s your brief.</h1>
      <p class="q-help">Tap anything to change it. This is what your designer receives.</p>
      <div class="quality card">
        <div class="ring-lg" aria-hidden="true"><svg class="ring" viewBox="0 0 36 36"><circle class="ring-track" cx="18" cy="18" r="15"/><circle class="ring-fill" cx="18" cy="18" r="15" pathLength="100" style="stroke-dasharray:${score} 100"/></svg><span class="ring-num mono">${score}</span></div>
        <div><p class="quality-k">Brief strength <span class="sr-only">${score} out of 100</span></p><p class="quality-hint">${esc(hint())}</p></div>
      </div>
      <div class="ticket">
        <p class="ticket-title display">${esc(brief.title)}</p>
        <p class="ticket-meta mono">${esc(catMeta(S.cat).name)} · due ${esc(S.answers.due ? fmtDate(S.answers.due) : '—')} · ${esc((QB.URGENCY.find(u => u.value === S.answers.urgency) || { label: 'Standard' }).label)}</p>
      </div>
      ${open.length ? `<div class="openq"><p class="openq-k">Open questions <span class="chip">${open.length}</span></p><p class="micro">Skipped for now — your designer will ask. Answering them here saves a round of messages.</p>
        <ul>${open.map(q => `<li><button type="button" class="link-btn" data-edit="${esc(q.key)}">${esc(q.q)}</button></li>`).join('')}</ul></div>` : ''}
      ${order.map(sec => { const rows = (bySec[sec] || []); if (!rows.length) return '';
        return `<h2 class="rsec">${esc(QB.SECTIONS[sec])}</h2><div class="rlist">${rows.map(({ q, v }) => row(q.key, q.label || q.q, v, !v)).join('')}</div>`; }).join('')}
      <h2 class="rsec">Contact</h2>
      <div class="rlist">${row('contact', 'You', [c.name, c.role, c.org, c.email, c.whatsapp ? prettyWa(normWa(c.whatsapp)) : ''].filter(Boolean).join(' · '), !c.name)}</div>
      <details class="raw"><summary>See the written brief</summary><pre>${esc(brief.summary)}</pre></details>
      <div class="send-err" id="send-err" role="alert" hidden></div>`;
  }

  // ---------- binding ----------
  let pointerAt = 0;
  stage.addEventListener('pointerdown', () => { pointerAt = Date.now(); });
  function bind(st) {
    if (st.kind === 'cat') {
      $$('.cat-card', stage).forEach(b => b.addEventListener('click', () => {
        const id = b.dataset.cat;
        S.cat = id;
        $$('.cat-card', stage).forEach(x => { x.classList.toggle('is-on', x === b); x.setAttribute('aria-pressed', x === b); });
        renderChrome();
        updateNextLabel();
        saveDraft();
        setTimeout(() => { if (S.stepId === 'cat') next(); }, reduced() ? 40 : 220);
      }));
      return;
    }
    if (st.kind === 'contact') return bindContact();
    if (st.kind === 'review') {
      $$('[data-edit]', stage).forEach(b => b.addEventListener('click', () => { S.fromReview = true; go(b.dataset.edit, -1); }));
      return;
    }
    const q = st.q;
    const fid = 'f-' + q.key;
    const otherIn = $('#' + fid + '-other', stage);
    if (otherIn) otherIn.addEventListener('input', () => { S.answers[q.key + '_other'] = otherIn.value; renderChrome(); saveDraft(); });
    switch (q.type) {
      case 'text': case 'long': case 'date': {
        const el = $('#' + fid, stage);
        el.addEventListener('input', () => setAnswer(q.key, el.value));
        if (q.type === 'date') { el.addEventListener('change', () => setAnswer(q.key, el.value)); if (el.value) onDue(el.value); }
        if (q.type === 'long') { const grow = () => { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight + 2, 420) + 'px'; }; el.addEventListener('input', grow); requestAnimationFrame(grow); }
        break;
      }
      case 'choice': case 'yesno': case 'scale':
        $$('input[type=radio]', stage).forEach(r => r.addEventListener('change', () => {
          $$('.opt, .scale-pt', stage).forEach(l => l.classList.toggle('is-on', l.contains(r) && r.checked));
          const isOther = r.value === 'Other';
          if (otherIn) { otherIn.parentElement.hidden = !isOther; if (isOther) otherIn.focus(); }
          const urgNote = $('#urg-note', stage);
          if (urgNote) urgNote.hidden = !(r.value === 'rush' && S.cat !== 'youversion' && S.profile.rushFeePct);
          setAnswer(q.key, r.value, { advance: !isOther && Date.now() - pointerAt < 800 && !(q.key === 'urgency' && r.value === 'rush') });
        }));
        break;
      case 'multi':
        $$('input[type=checkbox]', stage).forEach(cb => cb.addEventListener('change', () => toggleMulti(q, cb)));
        break;
      case 'links': bindLinks(q); break;
      case 'colour': bindColour(q); break;
    }
  }
  function toggleMulti(q, cb) {
    const arr = Array.isArray(S.answers[q.key]) ? [...S.answers[q.key]] : [];
    const i = arr.indexOf(cb.value);
    if (cb.checked && i < 0) arr.push(cb.value);
    if (!cb.checked && i >= 0) arr.splice(i, 1);
    cb.closest('.opt').classList.toggle('is-on', cb.checked);
    if (q.max) {
      const full = arr.length >= q.max;
      $$('input[type=checkbox]', stage).forEach(x => { if (!x.checked) x.disabled = full; });
      const mn = $('#max-note', stage); if (mn) mn.textContent = `${arr.length} of ${q.max} chosen`;
    }
    const otherIn = $('#f-' + q.key + '-other', stage);
    if (otherIn && cb.value === 'Other') { otherIn.parentElement.hidden = !cb.checked; if (cb.checked) otherIn.focus(); }
    setAnswer(q.key, arr);
  }
  function bindLinks(q) {
    const wrap = $('#f-' + q.key, stage);
    const read = () => $$('input', wrap).map(i => i.value);
    const sync = () => setAnswer(q.key, read());
    const rebindRows = () => {
      $$('input', wrap).forEach(i => { i.oninput = sync; i.onblur = () => { const u = normUrl(i.value); if (u !== i.value.trim() && validUrl(u)) { i.value = u; sync(); } }; });
      $$('.link-x', wrap).forEach(b => b.onclick = () => {
        const vals = read(); vals.splice(Number(b.dataset.i), 1); if (!vals.length) vals.push('');
        wrap.innerHTML = vals.map((l, i) => linkRow(l, i)).join(''); rebindRows(); setAnswer(q.key, vals);
        $('input', wrap).focus();
      });
    };
    rebindRows();
    $('#add-link', stage).addEventListener('click', () => {
      const vals = read();
      if (vals.length >= 10) return;
      vals.push('');
      wrap.insertAdjacentHTML('beforeend', linkRow('', vals.length - 1));
      rebindRows();
      $$('input', wrap).pop().focus();
    });
  }
  function bindColour(q) {
    const get = () => { const v = S.answers[q.key]; return v && typeof v === 'object' ? { sw: [...(v.sw || [])], text: v.text || '' } : { sw: [], text: '' }; };
    const swClick = b => {
      const v = get(); const id = b.dataset.sw; const i = v.sw.indexOf(id);
      if (i >= 0) v.sw.splice(i, 1); else v.sw.push(id);
      b.classList.toggle('is-on', i < 0); b.setAttribute('aria-pressed', i < 0);
      setAnswer(q.key, v);
    };
    $$('.sw[data-sw]', stage).forEach(b => b.addEventListener('click', () => swClick(b)));
    const pick = $('#f-' + q.key + '-pick', stage);
    pick.addEventListener('change', () => {
      const hex = pick.value.toUpperCase(); const id = `Custom ${hex}`;
      const v = get(); if (v.sw.includes(id)) return;
      v.sw.push(id); setAnswer(q.key, v);
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'sw is-on'; btn.dataset.sw = id; btn.setAttribute('aria-pressed', 'true'); btn.style.setProperty('--c', hex);
      btn.innerHTML = `<span class="sw-dot" aria-hidden="true"></span><span class="sw-name">${hex}</span>`;
      btn.addEventListener('click', () => swClick(btn));
      pick.closest('.sw-pick').before(btn);
    });
    const t = $('#f-' + q.key + '-text', stage);
    t.addEventListener('input', () => { const v = get(); v.text = t.value; setAnswer(q.key, v); });
  }
  function bindContact() {
    const map = { 'c-name': 'name', 'c-email': 'email', 'c-wa': 'whatsapp', 'c-org': 'org', 'c-role': 'role' };
    Object.entries(map).forEach(([id, k]) => {
      const el = $('#' + id, stage);
      el.addEventListener('input', () => {
        S.contact[k] = el.value; el.removeAttribute('aria-invalid');
        const e = $('#' + id + '-err', stage); if (e) e.hidden = true;
        if (k === 'whatsapp') { const n = normWa(el.value); $('#c-wa-help', stage).textContent = n && validWa(el.value) ? 'Saved as ' + prettyWa(n) : 'Kenyan numbers become +254 automatically.'; }
        renderChrome(); saveDraft();
      });
    });
    $('#c-email', stage).addEventListener('blur', e => { const el = e.target; if (el.value.trim() && !EMAIL_RE.test(el.value.trim())) { el.setAttribute('aria-invalid', 'true'); const er = $('#c-email-err', stage); er.textContent = 'That email looks incomplete.'; er.hidden = false; } });
    $('#c-website', stage).addEventListener('input', e => { S.website = e.target.value; });
    const cc = $('#c-consent', stage);
    const cr = $('#c-remember', stage); if (cr) cr.addEventListener('change', () => { S.remember = cr.checked; if (!cr.checked) store.del(ME_KEY); });
    cc.addEventListener('change', () => { S.consent = cc.checked; cc.removeAttribute('aria-invalid'); $('#c-consent-err', stage).hidden = true; });
  }

  // ---------- keyboard ----------
  document.addEventListener('keydown', e => {
    if (S.screen !== 'flow' || e.isComposing) return;
    const st = currentStep();
    if (!st) return;
    const t = e.target;
    const tag = t.tagName;
    if (e.key === 'Enter') {
      if (st.kind === 'review' || st.kind === 'cat') return;
      if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return;
      if (tag === 'TEXTAREA' && !(e.metaKey || e.ctrlKey)) return;
      if (t.type === 'color') return;
      e.preventDefault();
      next();
      return;
    }
    // letter / number shortcuts for options (only when not typing)
    if (e.metaKey || e.ctrlKey || e.altKey || st.kind !== 'q') return;
    if ((tag === 'INPUT' && !['radio', 'checkbox'].includes(t.type)) || tag === 'TEXTAREA') return;
    const q = st.q;
    if (q.type === 'scale' && /^[1-9]$/.test(e.key)) {
      const r = $(`input[type=radio][value="${e.key}"]`, stage);
      if (r) { e.preventDefault(); r.checked = true; pointerAt = Date.now(); r.dispatchEvent(new Event('change')); r.focus(); }
      return;
    }
    if (!['choice', 'yesno', 'multi'].includes(q.type) || !/^[a-z]$/i.test(e.key)) return;
    const i = e.key.toUpperCase().charCodeAt(0) - 65;
    const inputs = $$('.opt input', stage);
    const inp = inputs[i];
    if (!inp || inp.disabled) return;
    e.preventDefault();
    if (inp.type === 'radio') { inp.checked = true; pointerAt = Date.now(); }
    else inp.checked = !inp.checked;
    inp.dispatchEvent(new Event('change'));
    inp.focus();
  });

  // ---------- mobile ring tap → hint toast ----------
  $('#ring-mobile').addEventListener('click', () => {
    let pop = $('.hint-pop');
    if (!pop) { pop = document.createElement('div'); pop.className = 'hint-pop'; pop.setAttribute('role', 'status'); document.body.appendChild(pop); }
    pop.innerHTML = `<strong>Brief strength ${completeness()}</strong><span>${esc(hint())}</span>`;
    pop.classList.add('show');
    clearTimeout(pop._t); pop._t = setTimeout(() => pop.classList.remove('show'), 4200);
  });

  // ---------- submit ----------
  async function submit() {
    if (S.submitting) return;
    // gate: contact + due must be valid before sending
    if (!S.contact.name.trim() || !EMAIL_RE.test(S.contact.email.trim()) || !S.contact.whatsapp.trim() || !validWa(S.contact.whatsapp) || !S.consent) { S.fromReview = true; return go('contact', -1); }
    if (!S.answers.due) { S.fromReview = true; return go('due', -1); }
    S.submitting = true;
    updateNextLabel();
    const errBox = $('#send-err', stage);
    if (errBox) errBox.hidden = true;
    const brief = buildBrief();
    try {
      const res = await API.submitBrief(brief);
      S.submitting = false;
      store.del(DRAFT_KEY);
      if (S.remember) { const c = S.contact; store.set(ME_KEY, { name: c.name.trim(), email: c.email.trim(), whatsapp: c.whatsapp.trim(), org: c.org.trim(), role: c.role.trim() }); } else store.del(ME_KEY);
      const recent = (store.get(RECENT_KEY) || []).filter(r => r.code !== res.trackCode);
      recent.unshift({ code: res.trackCode, title: brief.title, at: new Date().toISOString() });
      store.set(RECENT_KEY, recent.slice(0, 8));
      showSuccess(res.trackCode, brief);
    } catch (err) {
      S.submitting = false;
      updateNextLabel();
      if (errBox) {
        errBox.innerHTML = `<p><strong>That didn’t go through.</strong> ${esc(err && err.message ? err.message : 'The connection dropped.')}</p><p class="micro">Your answers are safe on this device. Check your connection and try again.</p><button type="button" class="btn btn-ember" id="retry">Try again</button>`;
        errBox.hidden = false;
        $('#retry', errBox).addEventListener('click', submit);
        errBox.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' });
      }
    }
  }

  function showSuccess(code, brief) {
    S.screen = 'success';
    nav.hidden = true;
    const who = S.profile.ownerFirstName && !/^your designer$/i.test(S.profile.ownerFirstName) ? S.profile.ownerFirstName : '';
    const first = (S.contact.name.trim().split(/\s+/)[0] || '');
    stage.innerHTML = `<section class="step step-done from-next">
      ${eyebrow('Sent')}
      <h1 class="q-title" tabindex="-1">Thank you${first ? ', ' + esc(first) : ''}. It’s on the desk.</h1>
      <p class="q-help">Keep this code to check progress any time — it’s like a parcel number for your design.</p>
      <div class="ticket ticket-code">
        <p class="micro">Track code</p>
        <p class="code mono" id="code" aria-label="Track code ${esc(code.split('').join(' '))}">${esc(code)}</p>
        <div class="perf" aria-hidden="true"></div>
        <p class="ticket-title display">${esc(brief.title)}</p>
        <p class="ticket-meta mono">Due ${esc(fmtDate(brief.due))} · ${esc((QB.URGENCY.find(u => u.value === brief.urgency) || {}).label || '')}</p>
      </div>
      <div class="done-actions">
        <button type="button" class="btn btn-primary" id="copy-code">Copy code</button>
        <a class="btn" href="track.html?code=${encodeURIComponent(code)}">Open tracker</a>
        <button type="button" class="btn btn-ghost" id="ics">Add due date to my calendar</button>
      </div>
      <p class="warm">Every good design starts with a clear brief, and yours is a gift. I’ll read it carefully and be in touch soon.${who ? `<span class="sig">— ${esc(who)}</span>` : ''}</p>
      <p class="micro"><a href="brief.html${S.lockedCat ? '?type=' + encodeURIComponent(S.cat) + (S.clientId ? '&c=' + encodeURIComponent(S.clientId) : '') + (S.org ? '&org=' + encodeURIComponent(S.org) : '') : ''}" id="another">Start another request</a></p>
      <p class="sr-only" role="status" id="copied"></p>
    </section>`;
    renderChrome();
    live.textContent = `Brief sent. Your track code is ${code.split('').join(' ')}.`;
    $('.q-title', stage).focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
    $('#copy-code', stage).addEventListener('click', async e => {
      const b = e.currentTarget;
      try { await navigator.clipboard.writeText(code); }
      catch { const r = document.createRange(); r.selectNodeContents($('#code', stage)); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); try { document.execCommand('copy'); } catch {} }
      b.textContent = 'Copied';
      $('#copied', stage).textContent = 'Code copied';
      setTimeout(() => { b.textContent = 'Copy code'; }, 1800);
    });
    $('#ics', stage).addEventListener('click', () => downloadIcs(code, brief));
  }

  function downloadIcs(code, brief) {
    const d = brief.due.replace(/-/g, '');
    const nd = parseISO(brief.due); nd.setDate(nd.getDate() + 1);
    const d2 = `${nd.getFullYear()}${pad(nd.getMonth() + 1)}${pad(nd.getDate())}`;
    const now = new Date();
    const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
    const trackUrl = new URL('track.html?code=' + code, location.href).href;
    const escI = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
    const studio = S.profile.studioName || 'Studio';
    const ics = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Selah//Brief//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      `UID:${code}-${d}@selah`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${d2}`,
      `SUMMARY:${escI('Design due: ' + brief.title)}`,
      `DESCRIPTION:${escI(`${studio} · track code ${code}\nCheck progress: ${trackUrl}`)}`,
      `URL:${trackUrl}`,
      'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', `DESCRIPTION:${escI('Design due tomorrow: ' + brief.title)}`, 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR'
    ].join('\r\n');
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `design-due-${code}.ics`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  // ---------- special screens ----------
  function showClosed() {
    S.screen = 'closed';
    nav.hidden = true;
    const p = S.profile;
    const when = p.nextFreeDate ? fmtDate(String(p.nextFreeDate).slice(0, 10)) : '';
    stage.innerHTML = `<section class="step step-calm from-next">
      ${eyebrow('A quiet season')}
      <h1 class="q-title" tabindex="-1">Not taking new requests right now.</h1>
      <p class="q-help">${esc(p.studioName || 'The studio')} is at capacity so that current work gets full attention.${when ? ` New requests open again around <strong>${esc(when)}</strong>.` : ' Please check back soon.'}</p>
      <div class="done-actions"><a class="btn" href="track.html">Track an existing request</a></div>
    </section>`;
    renderChrome();
    $('.q-title', stage).focus({ preventScroll: true });
  }
  function showResume(d) {
    S.screen = 'resume';
    nav.hidden = true;
    const count = Object.keys(d.answers).filter(k => !k.endsWith('_other') && !isEmpty(d.answers[k])).length;
    const ago = Date.now() - d.savedAt;
    const when = ago < 3600e3 ? 'earlier today' : ago < 86400e3 ? 'today' : ago < 2 * 86400e3 ? 'yesterday' : `${Math.floor(ago / 86400e3)} days ago`;
    stage.innerHTML = `<section class="step step-calm from-next">
      ${eyebrow('Welcome back')}
      <h1 class="q-title" tabindex="-1">Pick up where you left off?</h1>
      <p class="q-help">You answered ${count} question${count === 1 ? '' : 's'} for a ${esc(catMeta(d.cat).name.toLowerCase())} brief ${when}. It’s saved on this device only.</p>
      <div class="done-actions">
        <button type="button" class="btn btn-primary" id="resume">Resume where you left off</button>
        <button type="button" class="btn btn-ghost" id="fresh">Start fresh</button>
      </div>
    </section>`;
    renderChrome();
    $('.q-title', stage).focus({ preventScroll: true });
    $('#resume', stage).addEventListener('click', () => {
      Object.assign(S, { cat: d.cat, answers: d.answers, contact: { ...S.contact, ...d.contact }, autoRush: !!d.autoRush });
      if (!S.clientId && d.clientId) S.clientId = d.clientId;
      if (!S.org && d.org) { S.org = d.org; }
      if (S.org && !S.contact.org) S.contact.org = S.org;
      const ids = steps().map(s => s.id);
      go(ids.includes(d.stepId) ? d.stepId : ids[0], 1);
    });
    $('#fresh', stage).addEventListener('click', () => { store.del(DRAFT_KEY); start(); });
  }
  function start() {
    S.answers = {}; S.fromReview = false; S.autoRush = false;
    if (!S.lockedCat) S.cat = null;
    go(steps()[0].id, 1);
  }

  // ---------- boot ----------
  async function boot() {
    try {
      const p = await API.profile();
      if (p) S.profile = { ...S.profile, ...p };
    } catch (e) { /* offline or backend down: keep defaults, flow still works */ }
    const name = S.profile.studioName || 'Studio';
    $('#studio-name').textContent = name;
    document.title = `Brief · ${name}`;
    if (S.org) { const f = $('#brand-for'); f.textContent = 'for ' + S.org; f.hidden = false; }
    if (S.profile.intakeOpen === false) return showClosed();
    const d = loadDraft();
    if (d) return showResume(d);
    start();
  }
  boot();
})();
