// Tija API client. Talks to the Apps Script backend (see docs/CONTRACT.md).
// With no API_URL it falls back to a local demo store so every screen works offline.
(function () {
  const cfg = window.SELAH_CONFIG || {};
  const LS = 'selah.demo.';
  const apiUrl = () => (localStorage.getItem('selah.apiUrl') || cfg.API_URL || '').trim();

  async function get(action, params = {}) {
    const u = new URL(apiUrl());
    u.searchParams.set('action', action);
    for (const [k, v] of Object.entries(params)) if (v != null) u.searchParams.set(k, v);
    const r = await fetch(u, { method: 'GET', redirect: 'follow' });
    return unwrap(r);
  }
  async function post(action, body = {}) {
    const r = await fetch(apiUrl(), {
      method: 'POST', redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, ...body })
    });
    return unwrap(r);
  }
  async function unwrap(r) {
    if (!r.ok) throw new Error('Network error ' + r.status);
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || 'Something went wrong');
    return j;
  }

  // ---------- demo store ----------
  const demo = {
    read(k, d) { try { return JSON.parse(localStorage.getItem(LS + k)) ?? d; } catch { return d; } },
    write(k, v) { try { localStorage.setItem(LS + k, JSON.stringify(v)); } catch {} },
    code() { const a = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 6; i++) s += a[Math.floor(Math.random() * a.length)]; return s; }
  };
  const LABELS = { new: 'Received', accepted: 'Scheduled', in_progress: 'Being designed', review: 'Ready for your review', revisions: 'Revising', delivered: 'Delivered', archived: 'Closed' };

  const Selah = {
    LABELS,
    isDemo: () => !apiUrl(),
    apiUrl,
    apiUrl,
    setApiUrl(u) { localStorage.setItem('selah.apiUrl', u || ''); },

    async profile() {
      if (Selah.isDemo()) return { ok: true, studioName: 'Studio', ownerFirstName: 'your designer', intakeOpen: true, leadTimeDays: 5, rushFeePct: 50, tagline: 'Thoughtful design, delivered on time.', nextFreeDate: null, demo: true };
      return get('profile');
    },
    async submitBrief(brief) {
      if (Selah.isDemo()) {
        const now = new Date().toISOString();
        const job = { id: 'j' + Date.now(), source: 'client', title: brief.title, client: brief.contact.org || brief.contact.name, category: brief.category, status: 'new', due: brief.due, urgency: brief.urgency, contact: brief.contact, brief, trackCode: demo.code(), createdAt: now, updatedAt: now, history: [{ status: 'new', at: now }] };
        const jobs = demo.read('jobs', []); jobs.push(job); demo.write('jobs', jobs);
        return { ok: true, id: job.id, trackCode: job.trackCode, demo: true };
      }
      return post('submitBrief', { brief });
    },
    async track(code) {
      if (Selah.isDemo()) {
        const j = demo.read('jobs', []).find(x => x.trackCode === String(code).toUpperCase());
        if (!j) throw new Error('No request found with that code.');
        return { ok: true, title: j.title, status: j.status, statusLabel: LABELS[j.status], due: j.due, deliveredLink: j.status === 'delivered' ? j.link : undefined, updatedAt: j.updatedAt, history: j.history || [] };
      }
      return get('track', { code });
    },
    // ----- owner -----
    token: () => localStorage.getItem('selah.token') || '',
    setToken(t) { localStorage.setItem('selah.token', t || ''); },
    async sync() {
      if (Selah.isDemo()) return { ok: true, jobs: demo.read('jobs', []), work: demo.read('work', []), events: demo.read('events', []), serverTime: new Date().toISOString(), demo: true };
      return post('sync', { token: Selah.token() });
    },
    async upsertJob(job) {
      if (Selah.isDemo()) {
        const jobs = demo.read('jobs', []); const i = jobs.findIndex(x => x.id === job.id);
        job.updatedAt = new Date().toISOString();
        if (i >= 0) jobs[i] = job; else jobs.push(job);
        demo.write('jobs', jobs); return { ok: true, job };
      }
      return post('upsertJob', { token: Selah.token(), job });
    },
    async deliver(id, link, message, channels = ['email']) {
      if (Selah.isDemo()) {
        const jobs = demo.read('jobs', []); const j = jobs.find(x => x.id === id);
        if (!j) throw new Error('Job not found');
        const at = new Date().toISOString();
        Object.assign(j, { status: 'delivered', link, updatedAt: at }); (j.history ||= []).push({ status: 'delivered', at });
        demo.write('jobs', jobs); return { ok: true, job: j, emailed: false, demo: true };
      }
      return post('deliver', { token: Selah.token(), id, link, message, channels });
    },
    async setWorkStatus(workId, status, link) {
      if (Selah.isDemo()) {
        const w = demo.read('work', []); const it = w.find(x => x.id === workId);
        if (it) { it.status = status; if (link) it.link = link; demo.write('work', w); }
        return { ok: true, item: it, demo: true };
      }
      return post('setWorkStatus', { token: Selah.token(), workId, status, link });
    },
    // Device sync for everything that isn't a job (see SelahCore.syncPayload). op = 'get' | 'put'.
    state(op, data) { return Selah.isDemo() ? Promise.resolve({ ok: true }) : post('state', { token: Selah.token(), op, state: data }); },
    aiReady: () => !Selah.isDemo() && localStorage.getItem('selah.aiReady') === '1',
    async ai(task, input, learned) {
      if (!Selah.aiReady()) return { ok: false, error: 'Connect Google and add a Gemini key to use the assistant.' };
      return post('ai', { token: Selah.token(), task, input, learned });
    },
    icsUrl() { const t = localStorage.getItem('selah.icsToken'); return Selah.isDemo() || !t ? '' : apiUrl() + '?action=ics&token=' + encodeURIComponent(t); },
    _demo: demo
  };
  window.Selah = Selah;
})();
