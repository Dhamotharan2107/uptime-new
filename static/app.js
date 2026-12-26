(function() {
'use strict';

/* ── Global state ── */
let state = { user: null, page: 'dashboard', locked: false, pinUnlocked: false };
const $ = (s, p) => (p || document).querySelector(s);
const $$ = (s, p) => [...(p || document).querySelectorAll(s)];

/* ── API helpers ── */
async function api(method, url, body) {
  const opts = { method, headers: {} };
  if (body && typeof body === 'object') {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const r = await fetch(url, opts);
  let data;
  try { data = await r.json(); } catch { data = { ok: false, error: await r.text() }; }
  return { ok: r.ok, status: r.status, data };
}
const get = (u) => api('GET', u);
const post = (u, b) => api('POST', u, b);
const put = (u, b) => api('PUT', u, b);
const del = (u) => api('DELETE', u);

/* ── Auth guard ── */
async function checkAuth() {
  const r = await get('/api/me');
  if (r.ok && r.data && r.data.username) {
    state.user = r.data;
    state.locked = false;
    return true;
  }
  window.APP_LOCKED = true;
  state.locked = true;
  return false;
}

/* ── Lock overlay ── */
function mountLock() {
  if (!state.locked && !document.querySelector('.lock-overlay')) return;
  const existing = document.querySelector('.lock-overlay');
  if (existing) existing.remove();
  const ov = document.createElement('div');
  ov.className = 'lock-overlay show';
  ov.innerHTML = `
    <div class="lock-card">
      <div class="auth-hero" style="width:100%;margin-bottom:0;text-align:left">
        <div class="kicker">🔒 App locked</div>
        <h2>Unlock your workspace</h2>
        <p>Enter your master PIN or use a backup code.</p>
      </div>
      <div class="mg" style="gap:12px">
        <div class="f"><label>Master PIN</label><input id="lock-pin" type="password" placeholder="Enter PIN"></div>
        <div class="f"><label>Backup code</label><input id="lock-backup" type="text" placeholder="Optional fallback code"></div>
      </div>
      <div class="lock-actions">
        <button class="btn btn-p" id="lock-unlock">Unlock</button>
        <button class="btn btn-s" id="lock-setup">Set PIN</button>
      </div>
      <div class="card-note" id="lock-note" style="margin-top:14px;display:none"></div>
    </div>`;
  document.body.appendChild(ov);
  $('#lock-unlock').onclick = () => unlock('pin');
  $('#lock-setup').onclick = setupPin;
  $('#lock-backup').onkeydown = (e) => { if (e.key === 'Enter') unlock('backup'); };
  $('#lock-pin').onkeydown = (e) => { if (e.key === 'Enter') unlock('pin'); };
}

async function unlock(mode) {
  const pin = $('#lock-pin')?.value?.trim() || '';
  const backup = $('#lock-backup')?.value?.trim() || '';
  const note = $('#lock-note');
  const url = (mode === 'backup' || backup) ? '/api/security/backup-codes/verify' : '/api/security/pin/verify';
  const body = url.includes('backup') ? { code: backup || pin } : { pin };
  if (!body.pin && !body.code) { note.style.display = 'block'; note.textContent = 'Enter a PIN or backup code.'; note.style.borderColor = 'rgba(248,113,113,.22)'; return; }
  const res = await post(url, body);
  if (res.ok && res.data?.ok) { location.reload(); return; }
  note.style.display = 'block'; note.textContent = res.data?.error || 'Unlock failed'; note.style.borderColor = 'rgba(248,113,113,.22)';
}

async function setupPin() {
  const pin = prompt('Create a master PIN:');
  if (!pin) return;
  const confirm = prompt('Confirm the master PIN:');
  if (confirm === null) return;
  const res = await post('/api/security/pin/setup', { pin, confirm, timeout: 5 });
  if (res.ok && res.data?.ok) { location.reload(); return; }
  alert(res.data?.error || 'Could not set PIN');
}

/* ── Copy helper with clipboard auto-clear ── */
async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    showToast('Copied! Clears in 30s', 'info');
    const r = await get('/api/settings/clipboard');
    const secs = r.data?.clear_secs || 30;
    setTimeout(() => { navigator.clipboard.writeText(''); showToast('Clipboard cleared', 'info'); }, secs * 1000);
  } catch { fallbackCopy(text); }
}
function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); showToast('Copied!', 'info'); } catch { showToast('Copy failed', 'error'); }
  document.body.removeChild(ta);
}

/* ── Toast system ── */
function showToast(msg, type) {
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => { t.classList.add('show'); }, 10);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 3000);
}

/* ── SPA Router ── */
function navigate(page) {
  history.pushState(null, '', `/${page}`);
  renderPage(page);
}

function renderPage(page) {
  if (state.locked) { mountLock(); return; }
  const main = $('#app-main');
  if (!main) return;
  const pages = {
    dashboard: renderDashboard,
    vault: renderVault,
    authenticator: renderAuthenticator,
    health: renderPasswordHealth,
    notes: renderNotes,
    daily: renderDaily,
    recovery: renderRecoveryCodes,
    sessions: renderSessions,
    travel: renderTravelMode,
    settings: renderSettings,
    darkweb: renderDarkWeb,
    sms: renderSmsWarnings,
    generator: renderPasswordGenerator,
    duress: renderDuress,
  };
  main.innerHTML = '';
  const fn = pages[page] || renderDashboard;
  fn(main);
  updateNav(page);
}

function updateNav(page) {
  $$('.nav-c a').forEach(a => {
    a.classList.toggle('active', a.dataset.page === page);
  });
  const ind = $('#travel-indicator');
  if (ind) ind.style.display = 'none';
}

function ensureNavShell() {
  if (document.querySelector('nav .nav-c')) return;
  const nav = document.createElement('nav');
  nav.innerHTML = `
    <div class="wrap">
      <div class="logo">UptimeWatch</div>
      <div class="nav-c">
        <a data-page="dashboard" href="/dashboard">Dashboard</a>
        <a data-page="vault" href="/vault">Vault</a>
        <a data-page="authenticator" href="/authenticator">Authenticator</a>
        <a data-page="health" href="/health">Password Health</a>
        <a data-page="notes" href="/notes">Notes</a>
        <a data-page="daily" href="/daily">Daily Follow</a>
        <a data-page="recovery" href="/recovery">Recovery Codes</a>
        <a data-page="sessions" href="/sessions">Sessions</a>
        <a data-page="travel" href="/travel">Travel Mode</a>
        <a data-page="settings" href="/settings">Settings</a>
      </div>
      <div class="nav-r">
        <div class="u">Logged in</div>
        <a class="lo" href="/logout">Logout</a>
      </div>
    </div>`;
  document.body.insertBefore(nav, document.body.firstChild);
}

/* ── Utility render helpers ── */
function el(tag, attrs, ...children) {
  const e = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (k === 'className') e.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const c of children) { if (c) e.append(typeof c === 'string' ? document.createTextNode(c) : c); }
  return e;
}

function card(title, ...body) {
  const c = el('div', { className: 'sp' });
  if (title) c.appendChild(el('div', { className: 't', style: { fontWeight: 700, marginBottom: 16 } }, title));
  body.forEach(b => c.appendChild(b));
  return c;
}

function inputField(label, id, opts = {}) {
  const div = el('div', { className: 'f' });
  div.appendChild(el('label', { htmlFor: id }, label));
  const inp = el('input', { id, type: opts.type || 'text', placeholder: opts.placeholder || '', value: opts.value || '' });
  div.appendChild(inp);
  return div;
}

/* ── ROUTE: Dashboard ── */
async function renderDashboard(main) {
  main.innerHTML = '<div style="text-align:center;padding:40px"><div class="spinner"></div><p style="margin-top:12px;color:#8a93b2">Loading dashboard...</p></div>';
  const healthR = await get('/api/passwords/health');
  const smsR = await get('/api/security/sms-warnings');
  const secR = await get('/api/security/summary');
  const sesR = await get('/api/sessions');
  const health = healthR.data || {};
  const sec = secR.data || {};
  const smsCount = smsR.data?.count || 0;
  const sessionCount = (sesR.data || []).length;

  const score = health.score ?? sec.score ?? 0;
  const scoreLabel = score >= 85 ? 'Strong' : score >= 65 ? 'Good' : score >= 45 ? 'Warning' : 'Critical';
  const scoreColor = score >= 85 ? '#34d399' : score >= 65 ? '#22d3ee' : score >= 45 ? '#fbbf24' : '#f87171';

  main.innerHTML = '';
  const header = el('div', { className: 'page-title' },
    el('div', {},
      el('h1', {}, 'Security Dashboard'),
      el('div', { className: 'sub' }, `Welcome back, ${state.user?.username || 'user'}. Here's your security overview.`)));
  main.appendChild(header);

  const row = el('div', { className: 'st', style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 14 } });
  const cards = [
    { label: 'HEALTH SCORE', value: `${score}/100`, cls: score >= 65 ? 'g' : score >= 45 ? '' : 'r', sub: scoreLabel },
    { label: 'WEAK PASSWORDS', value: `${health.weak?.count || 0}`, cls: (health.weak?.count || 0) > 0 ? 'r' : 'gr', sub: 'Fix them' },
    { label: 'REUSED', value: `${health.reused?.count || 0}`, cls: (health.reused?.count || 0) > 0 ? '' : 'gr', sub: 'Unique passwords' },
    { label: 'SMS 2FA', value: `${smsCount}`, cls: smsCount > 0 ? 'r' : 'gr', sub: smsCount > 0 ? 'Upgrade needed' : 'All secure' },
    { label: 'SESSIONS', value: `${sessionCount}`, cls: 'g', sub: 'Active devices' },
    { label: 'VAULT ITEMS', value: `${sec.vault_entries || 0}`, cls: 'g', sub: 'Stored passwords' },
  ];
  for (const c of cards) {
    const div = el('div', { className: 'c', onclick: c.onclick },
      el('div', { className: 'l' }, c.label),
      el('div', { className: `v ${c.cls}` }, c.value),
      el('div', { style: { color: '#7a84a5', fontSize: 12 } }, c.sub));
    row.appendChild(div);
  }
  main.appendChild(row);

  if (smsCount > 0) {
    main.appendChild(el('div', { className: 'card-note', style: { borderColor: 'rgba(248,113,113,.2)', background: 'rgba(248,113,113,.06)' } },
      '⚠️ ', smsCount, ' account(s) still use SMS 2FA — vulnerable to SIM swap. ', el('a', { href: '#', style: { color: '#22d3ee', cursor: 'pointer' }, onclick: (e) => { e.preventDefault(); navigate('sms'); } }, 'Upgrade now')));
  }

  const recentRow = el('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginTop: 20 } });
  recentRow.appendChild(card('Quick Actions',
    el('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 } },
      el('button', { className: 'btn btn-s', onclick: () => navigate('health') }, '🔍 Password Health'),
      el('button', { className: 'btn btn-s', onclick: () => navigate('darkweb') }, '🌐 Dark Web Scan'),
      el('button', { className: 'btn btn-s', onclick: () => navigate('generator') }, '🔑 Password Generator'),
      el('button', { className: 'btn btn-s', onclick: () => navigate('sessions') }, '📱 Manage Sessions'),
      el('button', { className: 'btn btn-s', onclick: () => navigate('travel') }, '✈️ Travel Mode'))));
  recentRow.appendChild(card('Security Tips',
    el('div', { style: { color: '#8a93b2', fontSize: 13, lineHeight: 1.6 } },
      '• Use 20+ char unique passwords everywhere\n• Enable TOTP 2FA on all accounts\n• Store recovery codes in the vault\n• Review active sessions regularly\n• Use Travel Mode when crossing borders')));
  main.appendChild(recentRow);
}

/* ── ROUTE: Vault (existing, enhanced) ── */
async function renderVault(main) {
  main.innerHTML = '<div style="text-align:center;padding:40px"><div class="spinner"></div><p style="margin-top:12px;color:#8a93b2">Loading vault...</p></div>';
  const r = await get('/api/vault');
  const items = r.data || [];
  main.innerHTML = '';
  main.appendChild(el('div', { className: 'page-title' },
    el('div', {}, el('h1', {}, 'Password Vault'), el('div', { className: 'sub' }, `${items.length} entries`)),
    el('div', { className: 'actions' },
      el('button', { className: 'btn btn-p', onclick: () => vaultForm(null, main) }, '+ Add'))));
  if (!items.length) { main.appendChild(emptyState('🔐', 'No vault entries yet', 'Add your first password entry')); return; }
  for (const item of items) {
    const c = el('div', { className: 'vc', style: { padding: 16, marginBottom: 10 } });
    c.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <div><strong>${esc(item.name)}</strong><br><span style="color:#8a93b2;font-size:12px">${esc(item.username || '')}</span></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="btn btn-s" data-copy="${esc(item.password || '')}" style="padding:6px 12px;font-size:11px">📋 Copy</button>
          <button class="btn btn-s" onclick='navigate("generator")' style="padding:6px 12px;font-size:11px">🔄 Change</button>
          <button class="btn btn-s" data-share="${item.id}" style="padding:6px 12px;font-size:11px">🔗 Share</button>
        </div>
      </div>`;
    main.appendChild(c);
  }
  main.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-copy]');
    if (btn) { copyToClipboard(btn.dataset.copy); return; }
    const share = e.target.closest('[data-share]');
    if (share) {
      const res = await post(`/api/vault/${share.dataset.share}/share-secure`, { expires_in: '24h', max_views: 1 });
      if (res.data?.ok) { showToast(`Link: ${window.location.origin}${res.data.url}`, 'info'); } else { showToast('Share failed', 'error'); }
    }
  });
}

async function vaultForm(item, main) {
  /* Simple prompt-based form for adding vault items */
  const name = prompt('Site name:', item?.name || '');
  if (!name) return;
  const username = prompt('Username:', item?.username || '');
  const password = prompt('Password:', item?.password || '');
  const url = prompt('URL:', item?.url || '');
  const body = { name, username, password, url };
  if (item) {
    await put(`/api/vault/${item.id}`, body);
    showToast('Updated', 'success');
  } else {
    await post('/api/vault', body);
    showToast('Added', 'success');
  }
  renderVault(main);
}

/* ── ROUTE: Authenticator ── */
async function renderAuthenticator(main) {
  main.innerHTML = '<div style="text-align:center;padding:40px"><div class="spinner"></div><p style="margin-top:12px;color:#8a93b2">Loading authenticator...</p></div>';
  const r = await get('/api/authenticator');
  const items = r.data || [];
  main.innerHTML = '';
  main.appendChild(el('div', { className: 'page-title' },
    el('div', {}, el('h1', {}, 'Authenticator (TOTP)'), el('div', { className: 'sub' }, `${items.length} accounts`)),
    el('div', { className: 'actions' },
      el('button', { className: 'btn btn-p', onclick: async () => {
        const name = prompt('Account name:');
        if (!name) return;
        const secret = prompt('TOTP secret:');
        if (!secret) return;
        await post('/api/authenticator', { name, secret });
        showToast('Added', 'success');
        renderAuthenticator(main);
      } }, '+ Add TOTP'))));
  if (!items.length) { main.appendChild(emptyState('🔑', 'No authenticator accounts', 'Add your first TOTP account')); return; }
  for (const item of items) {
    const c = el('div', { className: 'ac-card', style: { marginBottom: 10 } });
    c.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <div><strong>${esc(item.name)}</strong><span style="color:#8a93b2;font-size:12px;margin-left:8px">${esc(item.issuer || '')}</span></div>
        <div style="font-size:clamp(24px,2.5vw,32px);letter-spacing:3px;font-weight:700;color:#22d3ee" data-code="${item.current_code || '---'}">${item.current_code || '---'}</div>
        <div style="display:flex;gap:6px">
          <button class="btn btn-s" data-copy="${item.current_code || ''}" style="padding:6px 12px;font-size:11px">📋 Copy</button>
        </div>
      </div>`;
    main.appendChild(c);
  }
  main.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-copy]');
    if (btn) copyToClipboard(btn.dataset.copy);
  });
}

/* ── ROUTE: Password Health ── */
async function renderPasswordHealth(main) {
  main.innerHTML = '<div style="text-align:center;padding:40px"><div class="spinner"></div><p style="margin-top:12px;color:#8a93b2">Analyzing passwords...</p></div>';
  const r = await get('/api/passwords/health');
  const h = r.data || {};
  main.innerHTML = '';

  main.appendChild(el('div', { className: 'page-title' },
    el('div', {}, el('h1', {}, 'Password Health Dashboard'), el('div', { className: 'sub' }, 'Review weak, reused, and old passwords'))));

  const score = h.score ?? 100;
  const scCls = score >= 80 ? '#34d399' : score >= 60 ? '#fbbf24' : '#f87171';
  const scoreRow = el('div', { className: 'st', style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: 14 } });
  const metrics = [
    { label: 'HEALTH', value: `${score}/100` },
    { label: 'WEAK', value: `${h.weak?.count || 0}` },
    { label: 'REUSED', value: `${h.reused?.count || 0}` },
    { label: 'OLD', value: `${h.old?.count || 0}` },
  ];
  for (const m of metrics) {
    scoreRow.appendChild(el('div', { className: 'c' },
      el('div', { className: 'l' }, m.label),
      el('div', { className: `v ${parseInt(m.value) > 0 ? 'r' : 'gr'}` }, m.value)));
  }
  main.appendChild(scoreRow);

  if (!h.weak?.count && !h.reused?.count && !h.old?.count) {
    main.appendChild(el('div', { className: 'card-note', style: { borderColor: 'rgba(52,211,153,.2)', background: 'rgba(52,211,153,.06)', marginTop: 16 } },
      '✅ All passwords are strong, unique, and recently updated!'));
    return;
  }

  for (const [key, label, color] of [['weak', 'Weak Passwords', '#f87171'], ['reused', 'Reused Passwords', '#fbbf24'], ['old', 'Old Passwords', '#8a93b2']]) {
    const items = h[key]?.items || h[key] || [];
    if (!items.length) continue;
    main.appendChild(el('h3', { style: { color, margin: '16px 0 8px' } }, `${label} (${items.length})`));
    for (const item of items) {
      const c = el('div', { className: 'vc', style: { padding: 12, marginBottom: 6, borderLeft: `3px solid ${color}` } });
      c.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <div><strong>${esc(item.name)}</strong><br><span style="color:#8a93b2;font-size:11px">${esc(item.username || '')}</span></div>
        <div style="display:flex;gap:6px">
          <button class="btn btn-s" onclick='navigate("generator")' style="padding:6px 10px;font-size:10px">🔧 Fix Now</button>
        </div>
      </div>`;
      main.appendChild(c);
    }
  }
}

/* ── ROUTE: Notes ── */
async function renderNotes(main) {
  main.innerHTML = '<div style="text-align:center;padding:40px"><div class="spinner"></div><p style="margin-top:12px;color:#8a93b2">Loading notes...</p></div>';
  const r = await get('/api/notes');
  const items = r.data || [];
  main.innerHTML = '';
  main.appendChild(el('div', { className: 'page-title' },
    el('div', {}, el('h1', {}, 'Secure Notes'), el('div', { className: 'sub' }, `${items.length} notes`)),
    el('div', { className: 'actions' },
      el('button', { className: 'btn btn-s', onclick: () => navigate('daily') }, 'Daily Follow'),
      el('button', { className: 'btn btn-p', onclick: async () => {
        const title = prompt('Note title:');
        if (!title) return;
        const content = prompt('Note content:');
        await post('/api/notes', { title, content: content || '' });
        showToast('Note added', 'success');
        renderNotes(main);
      } }, '+ Add'))));
  if (!items.length) { main.appendChild(emptyState('📝', 'No notes yet', 'Create your first secure note')); return; }
  for (const item of items) {
    const c = el('div', { className: 'vc', style: { padding: 14, marginBottom: 8 } });
    c.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
      <div><strong>${esc(item.title)}</strong><br><span style="color:#8a93b2;font-size:12px">${esc((item.content||'').slice(0,80))}</span></div>
      <button class="btn btn-s" style="padding:4px 10px;font-size:10px" onclick='del("/api/notes/${item.id}").then(()=>{showToast("Deleted","info");renderNotes(main)})'>✕</button>
    </div>`;
    main.appendChild(c);
  }
}

/* â”€â”€ ROUTE: Daily Follow â”€â”€ */
function isoDateLocal(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function monthLabel(d) {
  return d.toLocaleString(undefined, { month: 'long', year: 'numeric' });
}

async function renderDaily(main) {
  const today = new Date();
  let selected = isoDateLocal(today);
  let view = new Date(today.getFullYear(), today.getMonth(), 1);

  async function load() {
    const qR = await get('/api/daily/questions');
    const questions = qR.data || [];
    const cR = await get(`/api/daily/checkins?date=${encodeURIComponent(selected)}`);
    const dayRows = cR.data || [];
    draw(questions, dayRows);
  }

  function draw(questions, dayRows) {
    const byId = new Map(dayRows.map(r => [String(r.question_id), r]));
    main.innerHTML = '';
    main.appendChild(el('div', { className: 'page-title' },
      el('div', {}, el('h1', {}, 'Daily Follow'), el('div', { className: 'sub' }, 'Set questions once, then check each calendar day with yes or no.')),
      el('div', { className: 'actions' },
        el('button', { className: 'btn btn-s', onclick: () => navigate('notes') }, 'Secure Notes'),
        el('button', { className: 'btn btn-p', onclick: async () => {
          const question = prompt('Daily question:');
          if (!question) return;
          await post('/api/daily/questions', { question });
          showToast('Question added', 'success');
          load();
        } }, '+ Add Question'))));

    const wrap = el('div', { style: { display: 'grid', gridTemplateColumns: '1.1fr .9fr', gap: '16px', alignItems: 'start' } });
    const calCard = el('div', { className: 'sp' });
    const detailCard = el('div', { className: 'sp' });

    const calHead = el('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' } },
      el('button', { className: 'btn btn-s', onclick: () => { view = new Date(view.getFullYear(), view.getMonth() - 1, 1); renderMonth(); } }, '‹'),
      el('div', { style: { fontWeight: 700 } }, monthLabel(view)),
      el('button', { className: 'btn btn-s', onclick: () => { view = new Date(view.getFullYear(), view.getMonth() + 1, 1); renderMonth(); } }, '›'));
    calCard.appendChild(calHead);

    const monthHost = el('div');
    calCard.appendChild(monthHost);

    function renderMonth() {
      monthHost.innerHTML = '';
      const first = new Date(view.getFullYear(), view.getMonth(), 1);
      const start = new Date(first);
      start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
      const grid = el('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0,1fr))', gap: '8px' } });
      for (const d of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']) {
        grid.appendChild(el('div', { style: { color: '#8a93b2', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '.08em', textAlign: 'center' } }, d));
      }
      for (let i = 0; i < 42; i++) {
        const day = new Date(start);
        day.setDate(start.getDate() + i);
        const iso = isoDateLocal(day);
        const active = iso === selected;
        const inMonth = day.getMonth() === view.getMonth();
        const cell = el('button', { className: 'btn', style: {
          padding: '12px 8px', minHeight: '56px',
          borderRadius: '16px', background: active ? 'linear-gradient(135deg, rgba(34,211,238,.24), rgba(51,216,243,.1))' : 'rgba(255,255,255,.03)',
          color: inMonth ? '#eef2ff' : '#6a7299', border: active ? '1px solid rgba(34,211,238,.45)' : '1px solid rgba(255,255,255,.06)'
        }, onclick: () => { selected = iso; load(); } });
        cell.innerHTML = `<div style="font-size:12px;font-weight:700">${day.getDate()}</div>
          <div style="font-size:10px;color:#8a93b2;margin-top:4px">${active ? 'Selected' : inMonth ? 'Day' : ''}</div>`;
        grid.appendChild(cell);
      }
      monthHost.appendChild(grid);
    }

    renderMonth();

    detailCard.appendChild(el('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' } },
      el('div', {}, el('div', { style: { fontWeight: 700 } }, selected), el('div', { className: 'sub', style: { marginTop: '4px' } }, 'Daily checklist')),
      el('button', { className: 'btn btn-s', onclick: async () => {
        const rows = questions.map(q => ({ question_id: q.id, answer: ($(`#ans-${q.id}`)?.value || 'yes') }));
        await post('/api/daily/checkins', { date: selected, answers: rows });
        showToast('Saved', 'success');
        load();
      } }, 'Save day')));

    if (!questions.length) {
      detailCard.appendChild(emptyState('📅', 'No daily questions yet', 'Add your first question to start tracking by date'));
    } else {
      for (const q of questions) {
        const row = byId.get(String(q.id)) || {};
        const answer = (row.answer || 'yes').toLowerCase();
        const line = el('div', { className: 'vc', style: { padding: 12, marginBottom: 8 } });
        line.innerHTML = `<div style="font-weight:600;margin-bottom:8px">${esc(q.question)}</div>`;
        const controls = el('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } },
          el('select', { id: `ans-${q.id}`, style: 'min-width:120px;padding:10px;border-radius:12px;background:rgba(255,255,255,.04);color:#eef2ff;border:1px solid rgba(255,255,255,.08)' },
            el('option', { value: 'yes', selected: answer === 'yes' }, 'Yes'),
            el('option', { value: 'no', selected: answer === 'no' }, 'No')),
          el('span', { style: { color: '#8a93b2', fontSize: '12px' } }, row.checkin_id ? `Saved: ${answer}` : 'Not saved yet'));
        line.appendChild(controls);
        detailCard.appendChild(line);
      }
    }

    wrap.appendChild(calCard);
    wrap.appendChild(detailCard);
    main.appendChild(wrap);
  }

  await load();
}

/* ── ROUTE: Recovery Codes ── */
async function renderRecoveryCodes(main) {
  main.innerHTML = '<div style="text-align:center;padding:40px"><div class="spinner"></div><p style="margin-top:12px;color:#8a93b2">Loading recovery codes...</p></div>';
  const r = await get('/api/recovery-codes');
  const items = r.data || [];
  main.innerHTML = '';
  main.appendChild(el('div', { className: 'page-title' },
    el('div', {}, el('h1', {}, '🔐 Recovery Codes'), el('div', { className: 'sub' }, `${items.length} accounts — Store backup codes for your 2FA accounts`)),
    el('div', { className: 'actions' },
      el('button', { className: 'btn btn-p', onclick: async () => {
        const name = prompt('Account name:');
        if (!name) return;
        const codes = prompt('Recovery codes (one per line):');
        if (!codes) return;
        await post('/api/recovery-codes', { account_name: name, codes });
        showToast('Saved', 'success');
        renderRecoveryCodes(main);
      } }, '+ Add'))));
  if (!items.length) { main.appendChild(emptyState('🔐', 'No recovery codes stored', 'Add recovery codes for your 2FA accounts')); return; }
  for (const item of items) {
    const codeLines = (item.codes || '').split('\n');
    const c = el('div', { className: 'vc', style: { padding: 14, marginBottom: 8 } });
    let codesHtml = codeLines.map((code, i) => {
      const used = code.includes('[USED]');
      return `<div style="display:flex;align-items:center;gap:8px;margin:4px 0;${used ? 'opacity:.4;text-decoration:line-through' : ''}">
        <code style="background:rgba(255,255,255,.04);padding:4px 8px;border-radius:6px;font-size:12px">${esc(code.replace('[USED] ',''))}</code>
        <button class="btn btn-s" style="padding:2px 8px;font-size:10px" data-mark="${item.id}:${i}">${used ? '↩' : '✓'}</button>
      </div>`;
    }).join('');
    c.innerHTML = `<div><strong>${esc(item.account_name)}</strong> <span style="color:#8a93b2;font-size:11px">${item.date_saved || ''}</span></div>
      <div style="margin-top:8px">${codesHtml}</div>
      <div style="margin-top:8px;display:flex;gap:6px">
        <button class="btn btn-s" style="padding:4px 10px;font-size:10px" onclick='del("/api/recovery-codes/${item.id}").then(()=>{showToast("Deleted","info");renderRecoveryCodes(main)})'>🗑 Delete</button>
      </div>`;
    main.appendChild(c);
  }
  main.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-mark]');
    if (!btn) return;
    const [rcId, idx] = btn.dataset.mark.split(':');
    await post(`/api/recovery-codes/${rcId}/mark-used/${idx}`, {});
    showToast('Updated', 'info');
    renderRecoveryCodes(main);
  });
}

/* ── ROUTE: Sessions ── */
async function renderSessions(main) {
  main.innerHTML = '<div style="text-align:center;padding:40px"><div class="spinner"></div><p style="margin-top:12px;color:#8a93b2">Loading sessions...</p></div>';
  const r = await get('/api/sessions');
  const sessions = r.data || [];
  main.innerHTML = '';
  main.appendChild(el('div', { className: 'page-title' },
    el('div', {}, el('h1', {}, '📱 Active Sessions'), el('div', { className: 'sub' }, `${sessions.length} device(s) connected`)),
    sessions.length > 1 ? el('div', { className: 'actions' },
      el('button', { className: 'btn btn-s', onclick: async () => {
        const pw = prompt('Enter master password to revoke all other sessions:');
        if (!pw) return;
        const res = await post('/api/sessions/revoke-all', { password: pw });
        if (res.data?.ok) { showToast('Other sessions revoked', 'success'); renderSessions(main); }
        else showToast(res.data?.error || 'Failed', 'error');
      } }, 'Revoke all others')) : null));
  if (!sessions.length) { main.appendChild(emptyState('📱', 'No active sessions', 'Sessions appear when you log in from a new device')); return; }
  for (const s of sessions) {
    const c = el('div', { className: 'vc', style: { padding: 14, marginBottom: 8 } });
    c.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
      <div>
        <strong>${esc(s.device_name || s.os || 'Unknown device')}</strong>
        ${s.is_current ? '<span style="background:rgba(34,211,238,.15);color:#22d3ee;padding:2px 8px;border-radius:999px;font-size:10px;margin-left:6px">This device</span>' : ''}
        <br><span style="color:#8a93b2;font-size:11px">${esc(s.os)} · ${esc(s.browser)} · ${esc(s.ip)}</span>
        <br><span style="color:#6a7299;font-size:10px">Last active: ${s.last_active || s.created_at || ''}</span>
      </div>
      ${!s.is_current ? el('button', { className: 'btn btn-s', style: 'padding:6px 12px;font-size:11px', onclick: async () => {
        const pw = prompt('Enter master password to revoke this session:');
        if (!pw) return;
        const res = await post(`/api/sessions/revoke/${s.id}`, { password: pw });
        if (res.data?.ok) { showToast('Session revoked', 'success'); renderSessions(main); }
        else showToast(res.data?.error || 'Failed', 'error');
      } }, 'Revoke').outerHTML : ''}
    </div>`;
    main.appendChild(c);
  }
}

/* ── ROUTE: Travel Mode ── */
async function renderTravelMode(main) {
  const r = await get('/api/travel-mode');
  const tm = r.data || {};
  const active = tm.active;

  main.innerHTML = '';
  main.appendChild(el('div', { className: 'page-title' },
    el('div', {}, el('h1', {}, '✈️ Travel Mode'), el('div', { className: 'sub' }, active ? 'Travel Mode is ON — selected vaults are hidden' : 'Hide sensitive vaults when traveling'))));

  if (active) {
    const vR = await get('/api/vault');
    const allVaults = vR.data || [];
    const hiddenIds = (tm.hidden_vault_ids || []).map(Number);

    main.appendChild(el('div', { className: 'card-note', style: { borderColor: 'rgba(248,113,113,.2)', background: 'rgba(248,113,113,.06)', fontSize: 14 } },
      '🔒 Travel Mode is ACTIVE. Hidden vaults are invisible in the UI.'));

    if (allVaults.length) {
      main.appendChild(el('h3', { style: { marginTop: 16, color: '#8a93b2' } }, 'Hidden Vault Items'));
      for (const v of allVaults) {
        if (!hiddenIds.includes(v.id)) continue;
        main.appendChild(el('div', { className: 'vc', style: { padding: 12, marginBottom: 6, opacity: 0.5 } },
          el('div', {}, el('strong', {}, v.name), el('span', { style: { color: '#8a93b2', fontSize: 11, marginLeft: 8 } }, '(hidden)'))));
      }
    }

    main.appendChild(el('button', { className: 'btn btn-s', style: { marginTop: 16, width: '100%', padding: 14 }, onclick: async () => {
      const pin = prompt('Enter Travel Mode PIN to disable:');
      if (!pin) return;
      const res = await post('/api/travel-mode/disable', { pin });
      if (res.data?.ok) { showToast('Travel Mode disabled', 'success'); renderTravelMode(main); }
      else showToast(res.data?.error || 'Wrong PIN', 'error');
    } }, '🔓 Disable Travel Mode'));
  } else {
    main.appendChild(card('Enable Travel Mode',
      el('div', { style: { display: 'flex', flexDirection: 'column', gap: 12 } },
        inputField('Travel PIN (4-6 digits)', 'tm-pin', { type: 'password' }),
        inputField('Auto-disable after hours (0 = manual)', 'tm-expiry', { type: 'number', value: '0' }),
        el('button', { className: 'btn btn-p', onclick: async () => {
          const pin = $('#tm-pin')?.value?.trim();
          const expiry = parseInt($('#tm-expiry')?.value || '0');
          if (!pin || pin.length < 4) { showToast('PIN must be 4+ digits', 'error'); return; }
          const vR = await get('/api/vault');
          const allVaults = vR.data || [];
          if (!allVaults.length) { showToast('No vault items to hide', 'info'); return; }
          const hideIds = allVaults.map(v => v.id);
          const res = await post('/api/travel-mode/enable', { pin, hidden_ids: hideIds, expiry_hours: expiry });
          if (res.data?.ok) { showToast('Travel Mode enabled', 'success'); renderTravelMode(main); }
          else showToast(res.data?.error || 'Failed', 'error');
        } }, 'Enable Travel Mode'),
        el('div', { style: { color: '#8a93b2', fontSize: 12, lineHeight: 1.5 } },
          'When Travel Mode is active:\n• All vault entries become invisible\n• A subtle indicator shows in the header\n• Enter your Travel PIN to disable'))));
  }
}

/* ── ROUTE: Settings ── */
async function renderSettings(main) {
  main.innerHTML = '<div style="text-align:center;padding:40px"><div class="spinner"></div><p style="margin-top:12px;color:#8a93b2">Loading settings...</p></div>';
  const [autoR, clipR, bioR, screenR, hibpR, duressR] = await Promise.all([
    get('/api/settings/auto-lock'), get('/api/settings/clipboard'),
    get('/api/settings/biometric'), get('/api/settings/screenshot-prevention'),
    get('/api/hibp/status'), get('/api/duress/status')]);
  const al = autoR.data || {};
  const cl = clipR.data || {};
  const bio = bioR.data || {};
  const scr = screenR.data || {};
  const hibp = hibpR.data || {};
  const dur = duressR.data || {};

  main.innerHTML = '';
  main.appendChild(el('div', { className: 'page-title' },
    el('div', {}, el('h1', {}, '⚙️ Settings'), el('div', { className: 'sub' }, 'Configure your security preferences'))));

  // Auto-lock
  const s1 = card('🔒 Auto-Lock Timeout',
    el('div', { style: { display: 'flex', flexDirection: 'column', gap: 12 } },
      el('label', { style: { color: '#8a93b2', fontSize: 12 } }, 'Mobile (seconds):'),
      el('input', { id: 'al-mobile', type: 'number', value: al.mobile ?? 60, style: { padding: 8, borderRadius: 8, border: '1px solid rgba(255,255,255,.1)', background: 'rgba(255,255,255,.03)', color: '#eef2ff' } }),
      el('label', { style: { color: '#8a93b2', fontSize: 12 } }, 'Desktop (seconds):'),
      el('input', { id: 'al-desktop', type: 'number', value: al.desktop ?? 300, style: { padding: 8, borderRadius: 8, border: '1px solid rgba(255,255,255,.1)', background: 'rgba(255,255,255,.03)', color: '#eef2ff' } }),
      el('button', { className: 'btn btn-p', onclick: async () => {
        const m = parseInt($('#al-mobile').value); const d = parseInt($('#al-desktop').value);
        await put('/api/settings/auto-lock', { mobile: m, desktop: d }); showToast('Saved', 'success');
      } }, 'Save')));
  main.appendChild(s1);

  // Clipboard
  const s2 = card('📋 Clipboard Auto-Clear',
    el('div', { style: { display: 'flex', flexDirection: 'column', gap: 12 } },
      el('label', { style: { color: '#8a93b2', fontSize: 12 } }, 'Clear after (seconds, 0 = off):'),
      el('input', { id: 'clip-secs', type: 'number', value: cl.clear_secs ?? 30, style: { padding: 8, borderRadius: 8, border: '1px solid rgba(255,255,255,.1)', background: 'rgba(255,255,255,.03)', color: '#eef2ff' } }),
      el('button', { className: 'btn btn-p', onclick: async () => {
        const v = parseInt($('#clip-secs').value); await put('/api/settings/clipboard', { clear_secs: v }); showToast('Saved', 'success');
      } }, 'Save')));
  main.appendChild(s2);

  // Biometric
  const s3 = card('🔐 Biometric Enforcement',
    el('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 } },
      ['Required', 'For Copy', 'For Notes'].map((l, i) => {
        const key = ['biometric_required', 'biometric_for_copy', 'biometric_for_notes'][i];
        return el('label', { style: { display: 'flex', alignItems: 'center', gap: 8, color: '#c7cfe7' } },
          el('input', { type: 'checkbox', checked: bio[key] ? 'checked' : '', style: { width: 18, height: 18 }, dataset: { key } }), ` ${l}`);
      }),
      el('button', { className: 'btn btn-p', onclick: async () => {
        const body = {};
        $$('[data-key]').forEach(cb => body[cb.dataset.key] = cb.checked);
        await put('/api/settings/biometric', body); showToast('Saved', 'success');
      } }, 'Save')));
  main.appendChild(s3);

  // Screenshot prevention
  const s4 = card('🖼️ Screenshot Prevention',
    el('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 } },
      el('label', { style: { display: 'flex', alignItems: 'center', gap: 8, color: '#c7cfe7' } },
        el('input', { type: 'checkbox', checked: scr.screenshot_prevent ? 'checked' : '', id: 'ss-prevent' }), ' Block screenshots (mobile)'),
      el('label', { style: { display: 'flex', alignItems: 'center', gap: 8, color: '#c7cfe7' } },
        el('input', { type: 'checkbox', checked: scr.blur_on_focus_loss ? 'checked' : '', id: 'ss-blur' }), ' Blur on focus loss (desktop)'),
      el('button', { className: 'btn btn-p', onclick: async () => {
        await put('/api/settings/screenshot-prevention', { screenshot_prevent: $('#ss-prevent').checked, blur_on_focus_loss: $('#ss-blur').checked });
        showToast('Saved', 'success');
      } }, 'Save')));
  main.appendChild(s4);

  // HIBP API key
  const s5 = card('🌐 Dark Web Monitor API Key',
    el('div', { style: { display: 'flex', flexDirection: 'column', gap: 12 } },
      el('div', { style: { color: '#8a93b2', fontSize: 12 } }, 'Enter your HaveIBeenPwned API key (get one at haveibeenpwned.com/API/Key)'),
      el('input', { id: 'hibp-key', type: 'text', placeholder: 'HIBP API key', value: '', style: { padding: 8, borderRadius: 8, border: '1px solid rgba(255,255,255,.1)', background: 'rgba(255,255,255,.03)', color: '#eef2ff' } }),
      el('div', { style: { color: '#6a7299', fontSize: 11 } }, hibp.has_key ? '✅ API key is set' : '❌ No API key configured'),
      el('button', { className: 'btn btn-p', onclick: async () => {
        const k = $('#hibp-key').value.trim(); if (!k) { showToast('Enter an API key', 'error'); return; }
        await put('/api/settings/hibp-key', { api_key: k }); showToast('Key saved', 'success');
      } }, 'Save')));
  main.appendChild(s5);

  // Duress setup
  const s6 = card('🚨 Fake Decoy Vault (Duress Password)',
    el('div', { style: { display: 'flex', flexDirection: 'column', gap: 12 } },
      el('div', { style: { color: '#8a93b2', fontSize: 12 } }, dur.has_duress ? '✅ Duress password is configured' : 'Set a duress password. When entered, a fake vault shows instead.'),
      el('input', { id: 'duress-pw', type: 'password', placeholder: 'Duress password', style: { padding: 8, borderRadius: 8, border: '1px solid rgba(255,255,255,.1)', background: 'rgba(255,255,255,.03)', color: '#eef2ff' } }),
      el('button', { className: 'btn btn-p', onclick: async () => {
        const pw = $('#duress-pw').value.trim(); if (!pw) { showToast('Enter a password', 'error'); return; }
        await post('/api/duress/setup', { duress_password: pw, decoy_items: [{ name: 'Fake Email', username: 'fake@example.com', password: 'fakepass123' }] });
        showToast('Duress password set', 'success');
      } }, 'Save Duress Password')));
  main.appendChild(s6);
}

/* ── ROUTE: Dark Web Monitor ── */
async function renderDarkWeb(main) {
  main.innerHTML = '<div style="text-align:center;padding:40px"><div class="spinner"></div><p style="margin-top:12px;color:#8a93b2">Loading dark web monitor...</p></div>';
  const [scanR, statusR] = await Promise.all([get('/api/hibp/scans'), get('/api/hibp/status')]);
  const scans = scanR.data || [];
  const status = statusR.data || {};

  main.innerHTML = '';
  main.appendChild(el('div', { className: 'page-title' },
    el('div', {}, el('h1', {}, '🌐 Dark Web Monitor'), el('div', { className: 'sub' }, status.has_key ? `Last scan: ${status.last_scan || 'Never'} ` : '⚠️ Set HIBP API key in Settings')),
    el('div', { className: 'actions' },
      el('button', { className: 'btn btn-p', onclick: async () => {
        if (!status.has_key) { showToast('Set HIBP API key first', 'error'); return; }
        showToast('Scanning...', 'info');
        const res = await post('/api/hibp/scan', {});
        if (res.data?.ok) { showToast(`Scan complete: ${res.data.results?.length || 0} emails checked`, 'success'); renderDarkWeb(main); }
        else showToast(res.data?.error || 'Scan failed', 'error');
      } }, '🔍 Run Scan Now'))));

  if (!scans.length) {
    main.appendChild(emptyState('🌐', 'No scans yet', 'Run a scan to check if your emails appear in known data breaches'));
    return;
  }

  for (const scan of scans) {
    const breaches = scan.breaches || [];
    if (typeof breaches === 'string') try { breaches = JSON.parse(breaches); } catch { breaches = []; }
    const c = el('div', { className: 'vc', style: { padding: 14, marginBottom: 8 } });
    c.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
      <div><strong>${esc(scan.email)}</strong><br><span style="color:#8a93b2;font-size:12px">${scan.scan_date || ''}</span></div>
      <div><span style="color:${breaches.length > 0 ? '#f87171' : '#34d399'};font-weight:700">${breaches.length} breach(es)</span></div>
    </div>`;
    if (breaches.length > 0) {
      const list = el('div', { style: { marginTop: 8 } });
      for (const b of breaches) {
        const dataTypes = (b.DataClasses || []).join(', ');
        list.appendChild(el('div', { style: { background: 'rgba(255,255,255,.03)', borderRadius: 8, padding: 8, marginBottom: 4, fontSize: 12 } },
          el('strong', {}, b.Name || 'Unknown'),
          el('span', { style: { color: '#8a93b2', marginLeft: 8 } }, `${b.BreachDate || ''} — ${dataTypes}`)));
      }
      c.appendChild(list);
      if (!scan.reviewed) {
        c.appendChild(el('button', { className: 'btn btn-s', style: { marginTop: 8, padding: '6px 12px', fontSize: 11 }, onclick: async () => {
          await post(`/api/hibp/review/${scan.id}`, {}); showToast('Marked reviewed', 'info'); renderDarkWeb(main);
        } }, '✓ Mark Reviewed'));
      }
    }
    main.appendChild(c);
  }
}

/* ── ROUTE: SMS 2FA Warnings ── */
async function renderSmsWarnings(main) {
  main.innerHTML = '<div style="text-align:center;padding:40px"><div class="spinner"></div><p style="margin-top:12px;color:#8a93b2">Checking for SMS 2FA...</p></div>';
  const r = await get('/api/security/sms-warnings');
  const data = r.data || {};
  const accounts = data.sms_accounts || [];

  main.innerHTML = '';
  main.appendChild(el('div', { className: 'page-title' },
    el('div', {}, el('h1', {}, '📱 SMS 2FA Upgrade'), el('div', { className: 'sub' }, 'SMS-based 2FA is vulnerable to SIM swap attacks. Switch to TOTP or passkeys.'))));

  if (!accounts.length) {
    main.appendChild(el('div', { className: 'card-note', style: { borderColor: 'rgba(52,211,153,.2)', background: 'rgba(52,211,153,.06)' } },
      '✅ No SMS-based 2FA detected. All your accounts use secure methods.'));
    return;
  }

  main.appendChild(el('div', { className: 'card-note', style: { borderColor: 'rgba(248,113,113,.2)', background: 'rgba(248,113,113,.06)', marginBottom: 16 } },
    '⚠️ SIM swap attacks let attackers take over your phone number. Use app-based 2FA (TOTP) or a hardware key instead of SMS.'));

  for (const acct of accounts) {
    const c = el('div', { className: 'vc', style: { padding: 14, marginBottom: 8, borderLeft: '3px solid #f87171' } });
    c.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
      <div><strong>${esc(acct.name)}</strong><br><span style="color:#8a93b2;font-size:11px">${esc(acct.username || '')} ${acct.phone_detected ? '📞 Phone detected' : ''}</span></div>
      <div style="display:flex;gap:6px">
        <button class="btn btn-s" style="padding:6px 12px;font-size:11px" onclick='navigate("authenticator")'>➕ Add TOTP</button>
        <button class="btn btn-s" style="padding:6px 12px;font-size:11px" data-resolve="${acct.id}">✓ Resolved</button>
      </div>
    </div>`;
    main.appendChild(c);
  }

  main.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-resolve]');
    if (!btn) return;
    await post(`/api/security/sms-resolve/${btn.dataset.resolve}`, {});
    showToast('Marked as resolved', 'info');
    renderSmsWarnings(main);
  });
}

/* ── ROUTE: Advanced Password Generator ── */
async function renderPasswordGenerator(main) {
  const historyR = await get('/api/password/history');
  const history = historyR.data || [];

  main.innerHTML = '';
  main.appendChild(el('div', { className: 'page-title' },
    el('div', {}, el('h1', {}, '🔑 Password Generator'), el('div', { className: 'sub' }, 'Generate strong, unique passwords with advanced options'))));

  const genCard = card('',

    el('div', { style: { display: 'flex', flexDirection: 'column', gap: 12 } },
      el('div', { style: { display: 'flex', gap: 8, alignItems: 'center' } },
        el('span', { style: { color: '#8a93b2', fontSize: 12 } }, 'Mode:'),
        el('select', { id: 'gen-mode', style: { padding: '6px 10px', borderRadius: 8, border: '1px solid rgba(255,255,255,.1)', background: 'rgba(255,255,255,.03)', color: '#eef2ff' } },
          el('option', { value: 'random' }, 'Random'),
          el('option', { value: 'passphrase' }, 'Passphrase'))),
      el('div', { id: 'random-options', style: { display: 'flex', flexDirection: 'column', gap: 8 } },
        el('div', { style: { display: 'flex', gap: 8, alignItems: 'center' } },
          el('span', { style: { color: '#8a93b2', fontSize: 12 } }, 'Length:'),
          el('input', { id: 'gen-length', type: 'number', value: 20, min: 8, max: 64, style: { width: 80, padding: 6, borderRadius: 8, border: '1px solid rgba(255,255,255,.1)', background: 'rgba(255,255,255,.03)', color: '#eef2ff' } })),
        ['Upper', 'Lower', 'Digits', 'Symbols'].map(l => {
          const key = l.toLowerCase();
          return el('label', { style: { display: 'flex', alignItems: 'center', gap: 8, color: '#c7cfe7', fontSize: 12 } },
            el('input', { type: 'checkbox', checked: 'checked', id: `gen-${key}` }), ` ${l}`);
        })),
      el('div', { id: 'passphrase-options', style: { display: 'none', flexDirection: 'column', gap: 8 } },
        el('div', { style: { display: 'flex', gap: 8, alignItems: 'center' } },
          el('span', { style: { color: '#8a93b2', fontSize: 12 } }, 'Words:'),
          el('input', { id: 'gen-words', type: 'number', value: 4, min: 3, max: 8, style: { width: 80, padding: 6, borderRadius: 8, border: '1px solid rgba(255,255,255,.1)', background: 'rgba(255,255,255,.03)', color: '#eef2ff' } })),
        el('label', { style: { display: 'flex', alignItems: 'center', gap: 8, color: '#c7cfe7', fontSize: 12 } },
          el('input', { type: 'checkbox', checked: 'checked', id: 'gen-capitalize' }), ' Capitalize')),
      el('button', { className: 'btn btn-p', onclick: generatePassword }, '🔑 Generate'),
      el('div', { id: 'gen-result', style: { background: 'rgba(255,255,255,.03)', borderRadius: 12, padding: 14, minHeight: 40, wordBreak: 'break-all', fontFamily: 'monospace', fontSize: 14, color: '#22d3ee', display: 'none' } }),
      el('div', { id: 'gen-strength', style: { fontSize: 12, marginTop: 4, display: 'none' } }),
      el('button', { id: 'gen-copy', className: 'btn btn-s', style: { display: 'none' }, onclick: () => {
        const pw = $('#gen-result')?.textContent;
        if (pw) copyToClipboard(pw);
      } }, '📋 Copy')));

  main.appendChild(genCard);

  if (history.length) {
    const hCard = card('📜 Recent History',
      el('div', { style: { display: 'flex', flexDirection: 'column', gap: 4 } },
        ...history.map(pw => el('div', { style: { background: 'rgba(255,255,255,.03)', padding: '8px 12px', borderRadius: 8, fontFamily: 'monospace', fontSize: 12, wordBreak: 'break-all', display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
          el('span', {}, pw),
          el('button', { className: 'btn btn-s', style: { padding: '2px 8px', fontSize: 10 }, onclick: () => copyToClipboard(pw) }, '📋')))));
    main.appendChild(hCard);
  }

  $('#gen-mode').onchange = () => {
    const mode = $('#gen-mode').value;
    $('#random-options').style.display = mode === 'random' ? 'flex' : 'none';
    $('#passphrase-options').style.display = mode === 'passphrase' ? 'flex' : 'none';
  };

  async function generatePassword() {
    const mode = $('#gen-mode').value;
    let body;
    if (mode === 'random') {
      body = { mode: 'random', length: parseInt($('#gen-length')?.value || '20'), upper: $('#gen-upper')?.checked, lower: $('#gen-lower')?.checked, digits: $('#gen-digits')?.checked, symbols: $('#gen-symbols')?.checked };
    } else {
      body = { mode: 'passphrase', word_count: parseInt($('#gen-words')?.value || '4'), capitalize: $('#gen-capitalize')?.checked };
    }
    const r = await post('/api/password/generate-advanced', body);
    if (r.data?.password) {
      $('#gen-result').textContent = r.data.password;
      $('#gen-result').style.display = 'block';
      $('#gen-copy').style.display = 'inline-flex';
      const strengthR = await get(`/api/password/strength-advanced?password=${encodeURIComponent(r.data.password)}`);
      const s = strengthR.data || {};
      const strLabel = s.label || 'Good';
      const strColor = strLabel === 'Strong' ? '#34d399' : strLabel === 'Good' ? '#22d3ee' : strLabel === 'Fair' ? '#fbbf24' : '#f87171';
      $('#gen-strength').textContent = `Strength: ${strLabel} — Time to crack: ${s.time_to_crack || 'unknown'}`;
      $('#gen-strength').style.display = 'block';
      $('#gen-strength').style.color = strColor;
    }
  }
}

/* ── ROUTE: Duress / Decoy Vault (display only - config is in settings) ── */
async function renderDuress(main) {
  const r = await get('/api/duress/status');
  const dur = r.data || {};
  main.innerHTML = '';
  main.appendChild(el('div', { className: 'page-title' },
    el('div', {}, el('h1', {}, '🚨 Duress / Decoy Vault'), el('div', { className: 'sub' }, 'Configure in Settings > Duress Password'))));
  if (dur.has_duress) {
    main.appendChild(el('div', { className: 'card-note', style: { borderColor: 'rgba(52,211,153,.2)', background: 'rgba(52,211,153,.06)' } },
      '✅ Duress password is configured. Enter it instead of your master password to show a decoy vault.'));
  } else {
    main.appendChild(el('div', { className: 'card-note' }, '❌ No duress password set. Go to Settings to configure one.'));
    main.appendChild(el('button', { className: 'btn btn-p', onclick: () => navigate('settings') }, '⚙️ Go to Settings'));
  }
}

/* ── Empty state ── */
function emptyState(icon, title, desc) {
  return el('div', { className: 'sp empty', style: { textAlign: 'center', padding: '40px 20px' } },
    el('div', { style: { fontSize: 48, marginBottom: 12 } }, icon),
    el('h3', { style: { color: '#c7cfe7', marginBottom: 8 } }, title),
    el('p', { style: { color: '#8a93b2', fontSize: 13 } }, desc));
}

/* ── Escape HTML ── */
function esc(s) {
  if (!s) return '';
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

/* ── Init ── */
async function init() {
  if (!document.body.classList.contains('app-shell')) return;
  const authed = await checkAuth();
  if (!authed && state.locked) {
    mountLock();
    document.getElementById('lock-unlock')?.addEventListener('click', () => unlock('pin'));
    document.getElementById('lock-setup')?.addEventListener('click', setupPin);
    return;
  }

  ensureNavShell();

  // Session registration
  await post('/api/sessions/register', { device_name: navigator.userAgent || 'Web App' });

  // Route handler
  const path = location.pathname.slice(1) || 'dashboard';
  renderPage(path);

  // Sidebar nav clicks
  document.querySelector('.nav-c')?.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-page]');
    if (a) { e.preventDefault(); navigate(a.dataset.page); }
  });

  // Popstate
  window.addEventListener('popstate', () => {
    const p = location.pathname.slice(1) || 'dashboard';
    renderPage(p);
  });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();

window.AppLock = { unlock, setupPin };
window.copyToClipboard = copyToClipboard;

})();
