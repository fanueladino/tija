// Selah — client tracker. Parcel-style timeline for a brief, by track code.
(function () {
  'use strict';
  const API = window.Selah;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RECENT_KEY = 'selah.track.recent';
  const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
  const STAGES = ['new', 'accepted', 'in_progress', 'review', 'delivered'];
  const NOTES = {
    new: 'Arrived safely.',
    accepted: 'On the calendar.',
    in_progress: 'Being designed.',
    review: 'Draft on its way to you.',
    revisions: 'Working in your feedback.',
    delivered: 'Your files are ready.'
  };
  const CODE_RE = /^[A-Z0-9]{6}$/;
  const fmtDate = iso => {
    if (!iso) return '';
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(iso);
    return isNaN(d) ? iso : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  };
  const fmtWhen = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };
  const safeLink = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };

  const form = $('#track-form'), input = $('#code'), err = $('#t-err'), result = $('#result'), go = $('#t-go');

  input.addEventListener('input', () => {
    const v = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (v !== input.value) input.value = v;
    err.hidden = true; input.removeAttribute('aria-invalid');
  });
  form.addEventListener('submit', e => { e.preventDefault(); lookup(input.value); });

  function renderRecent() {
    const r = (store.get(RECENT_KEY) || []).slice(0, 4);
    $('#recent').innerHTML = r.map(x => `<button type="button" data-code="${esc(x.code)}" title="${esc(x.title || '')}">${esc(x.code)}</button>`).join('');
    document.querySelectorAll('#recent button').forEach(b => b.addEventListener('click', () => { input.value = b.dataset.code; lookup(b.dataset.code); }));
  }

  async function lookup(raw) {
    const code = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!CODE_RE.test(code)) { showErr('Codes are 6 letters and numbers, like ABC234.'); return; }
    go.disabled = true; go.textContent = 'Looking…';
    result.innerHTML = '';
    try {
      const t = await API.track(code);
      render(code, t);
      $('#main').classList.add('has-result');
      const u = new URL(location.href); u.searchParams.set('code', code); history.replaceState(null, '', u);
      const recent = (store.get(RECENT_KEY) || []).filter(x => x.code !== code);
      recent.unshift({ code, title: t.title, at: new Date().toISOString() });
      store.set(RECENT_KEY, recent.slice(0, 8));
      renderRecent();
    } catch (e) {
      showErr(e && e.message ? e.message : 'Couldn’t reach the tracker. Check your connection and try again.');
    } finally {
      go.disabled = false; go.textContent = 'Track';
    }
  }
  function showErr(msg) { err.textContent = msg; err.hidden = false; input.setAttribute('aria-invalid', 'true'); input.focus(); }

  function render(code, t) {
    const status = t.status;
    const when = {};
    (t.history || []).forEach(h => { if (!when[h.status]) when[h.status] = h.at; });
    // where are we on the 5-stop line?
    let cur = STAGES.indexOf(status);
    if (status === 'revisions') cur = STAGES.indexOf('review');
    if (status === 'archived') cur = STAGES.length; // everything done
    if (cur < 0) cur = 0;
    const items = STAGES.map((s, i) => {
      const done = i < cur || (s === 'delivered' && (status === 'delivered' || status === 'archived'));
      const now = i === cur && !done;
      let label = (API.LABELS && API.LABELS[s]) || s;
      let note = '';
      if (now) { note = NOTES[status === 'revisions' ? 'revisions' : s] || ''; if (status === 'revisions') label = API.LABELS.revisions || 'Revising'; }
      if (done && s === 'delivered') note = NOTES.delivered;
      const at = when[s] || (s === 'review' && when.revisions) || '';
      return `<li class="tl${done ? ' done' : ''}${now ? ' now' : ''}"${now ? ' aria-current="step"' : ''}>
        <span class="tl-dot" aria-hidden="true"></span>
        <div><div class="tl-label">${esc(label)}<span class="sr-only">${done ? ' — done' : now ? ' — current' : ' — upcoming'}</span></div>
        ${at ? `<div class="tl-time">${esc(fmtWhen(at))}</div>` : ''}
        ${note ? `<div class="tl-note">${esc(note)}</div>` : ''}</div></li>`;
    }).join('');
    const link = t.deliveredLink ? safeLink(t.deliveredLink) : '';
    const statusLabel = t.statusLabel || (API.LABELS && API.LABELS[status]) || status;
    result.innerHTML = `<article class="t-card card">
      <p class="eyebrow"><span class="dot" aria-hidden="true"></span><span class="mono">${esc(code)}</span></p>
      <h2 class="t-title">${esc(t.title || 'Your request')}</h2>
      <div class="t-meta">
        <span>Status <b>${esc(statusLabel)}</b></span>
        ${t.due ? `<span>Due <b>${esc(fmtDate(t.due))}</b></span>` : ''}
      </div>
      <ol class="timeline" aria-label="Progress">${items}</ol>
      ${link ? `<div class="t-deliver"><a class="btn btn-ember" href="${esc(link)}" target="_blank" rel="noopener noreferrer">Open your files</a></div>` : ''}
    </article>`;
    $('#t-heading').textContent = status === 'delivered' || status === 'archived' ? 'It’s ready.' : 'Here’s where it is.';
  }

  async function boot() {
    try { const p = await API.profile(); if (p && p.studioName) { $('#studio-name').textContent = p.studioName; document.title = `Track · ${p.studioName}`; } } catch {}
    renderRecent();
    const code = new URLSearchParams(location.search).get('code');
    if (code) { input.value = code.toUpperCase().slice(0, 6); lookup(code); }
  }
  boot();
  // once a request is showing, hide the code entry; one tap brings it back
  document.addEventListener('click', e => { if (e.target.closest('#t-another')) { $('#main').classList.remove('has-result'); $('#code').value = ''; $('#code').focus(); } });
})();
