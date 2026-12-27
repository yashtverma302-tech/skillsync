/* SkillSync — core utilities, API client, state, shell, shared UI helpers */

const state = {
  user: null,
  skillsCatalog: [],
  nextRoute: null,
  routeSeq: 0,
  explore: { q: '', skill: '', sort: 'match', users: [], popular: [], loaded: false },
  messages: { convs: [], activeId: null, messages: [], lastId: 0, poll: null, search: '', other: null },
  rooms: { list: [], loaded: false },
  sessions: { scope: 'upcoming', loaded: false },
  projects: { list: [], categories: [], filters: { q: '', category: '', status: '' }, loaded: false },
  roomModal: { roomId: null, room: null, lastId: 0, poll: null, isMember: false },
};

let pageTimers = [];

function $(sel, root = document) { return root.querySelector(sel); }
function $$(sel, root = document) { return Array.from(root.querySelectorAll(sel)); }

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function debounce(fn, wait = 250) {
  let t;
  return function (...args) {
    clearTimeout(t);
    t = setTimeout(() => fn.apply(this, args), wait);
  };
}

function cssAttr(value) { return esc(value).replace(/\n/g, ' '); }

function initialsOf(name) {
  const parts = String(name || 'User').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function hexToRgba(hex, alpha = 1) {
  let h = String(hex || '#7C3AED').replace('#', '');
  if (h.length === 3) h = h.split('').map((x) => x + x).join('');
  const num = parseInt(h, 16);
  if (Number.isNaN(num)) return `rgba(124,58,237,${alpha})`;
  const r = (num >> 16) & 255, g = (num >> 8) & 255, b = num & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

/* ---------------------------------------------------------------------------
   Formatting helpers
   --------------------------------------------------------------------------- */
function parseDate(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

function fmtDate(iso, opts = { month: 'short', day: 'numeric' }) {
  const d = parseDate(iso);
  return d ? d.toLocaleDateString(undefined, opts) : '—';
}

function fmtTime(iso) {
  const d = parseDate(iso);
  return d ? d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '—';
}

function fmtDateTime(iso) {
  const d = parseDate(iso);
  if (!d) return '—';
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + ' · ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function timeAgo(iso) {
  const d = parseDate(iso);
  if (!d) return '';
  const secs = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
  if (secs < 60) return 'just now';
  if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ago`;
  if (secs < 7 * 86400) return `${Math.floor(secs / 86400)}d ago`;
  return fmtDate(iso, { month: 'short', day: 'numeric' });
}

function dayLabel(iso) {
  const d = parseDate(iso);
  if (!d) return '';
  const today = new Date();
  const yesterday = new Date(Date.now() - 86400000);
  const sameDay = (a, b) => a.toDateString() === b.toDateString();
  if (sameDay(d, today)) return 'Today';
  if (sameDay(d, yesterday)) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
}

function shortMessageTime(iso) {
  const d = parseDate(iso);
  if (!d) return '';
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (now - d < 7 * 86400000) return d.toLocaleDateString(undefined, { weekday: 'short' });
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function toLocalDatetimeInput(date) {
  const d = date instanceof Date ? date : new Date(date);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function defaultSessionTime() {
  const d = new Date(Date.now() + 26 * 3600 * 1000);
  d.setMinutes(0, 0, 0);
  return toLocalDatetimeInput(d);
}

function defaultDeadline() {
  return new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
}

/* ---------------------------------------------------------------------------
   API client
   --------------------------------------------------------------------------- */
async function api(path, opts = {}) {
  const { method = 'GET', body, noRedirect = false } = opts;
  let res;
  try {
    res = await fetch('/api' + path, {
      method,
      credentials: 'same-origin',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (networkErr) {
    const e = new Error('Network error — is the server running?');
    e.status = 0;
    throw e;
  }
  let data = {};
  try { data = await res.json(); } catch (_) { data = {}; }
  if (!res.ok) {
    if (res.status === 401 && !noRedirect) {
      state.user = null;
      const cur = parseRoute().path;
      if (!['/', '/login', '/register'].includes(cur)) {
        state.nextRoute = cur + (location.hash.includes('?') ? '?' + location.hash.split('?')[1] : '');
        navigate('/login');
      }
    }
    const error = new Error(data.error || `Something went wrong (${res.status})`);
    error.status = res.status;
    error.data = data;
    throw error;
  }
  return data;
}

async function loadMe() {
  try {
    const data = await api('/auth/me', { noRedirect: true });
    state.user = data.user;
    return state.user;
  } catch (_) {
    state.user = null;
    return null;
  }
}

async function refreshMe() {
  const user = await loadMe();
  if (user) updateShellUser();
  return user;
}

async function ensureSkillCatalog() {
  if (state.skillsCatalog.length) return state.skillsCatalog;
  try {
    const data = await api('/skills', { noRedirect: true });
    state.skillsCatalog = (data.skills || []).map((s) => ({ name: s.name, category: s.category || 'Other' }));
  } catch (_) {
    state.skillsCatalog = [
      'Python', 'React', 'UI/UX Design', 'Figma', 'Machine Learning', 'Data Science', 'Public Speaking',
      'Web Development', 'JavaScript', 'Digital Marketing', 'Content Writing', 'Video Editing',
      'Graphic Design', 'Photography', 'Spanish', 'Physics', 'Calculus', 'Statistics', 'Excel',
    ].map((name) => ({ name, category: 'Skill' }));
  }
  return state.skillsCatalog;
}

/* ---------------------------------------------------------------------------
   Reusable fragments
   --------------------------------------------------------------------------- */
function avatarHTML(user, size = 'md', opts = {}) {
  const u = user || {};
  const name = u.name || 'User';
  const color = u.avatar_color || '#7C3AED';
  const style = `background: linear-gradient(145deg, ${color}, #161a3f);`;
  const inner = u.avatar_url
    ? `<img src="${esc(u.avatar_url)}" alt="${esc(name)}" loading="lazy">`
    : esc(initialsOf(name));
  const av = `<span class="avatar avatar-${size} ${opts.cls || ''}" style="${style}" title="${esc(name)}">${inner}</span>`;
  if (opts.online) {
    return `<span class="avatar-wrap">${av}<span class="online-dot" style="${u.online ? '' : 'background:#64748b;box-shadow:none'}"></span></span>`;
  }
  return av;
}

function avatarStackHTML(users, max = 4, size = 'xs') {
  const list = (users || []).slice(0, max);
  const extra = (users || []).length - list.length;
  return `<span class="avatar-stack">${list.map((u) => avatarHTML(u, size)).join('')}${extra > 0 ? `<span class="avatar avatar-${size}" style="background:#1e293b;color:#cbd5e1">+${extra}</span>` : ''}</span>`;
}

function skillChip(skill, variant = 'neutral', opts = {}) {
  const cls = `chip chip-${variant}${opts.clickable ? ' chip-clickable' : ''}`;
  if (opts.clickable) {
    return `<button type="button" class="${cls}" data-filter-skill="${esc(skill)}">${esc(skill)}</button>`;
  }
  return `<span class="${cls}">${esc(skill)}</span>`;
}

function starsHTML(rating, count = null) {
  const r = Math.round(Number(rating) || 0);
  const stars = [1, 2, 3, 4, 5].map((n) => `<span class="${n <= r ? '' : 'off'}">★</span>`).join('');
  return `<span class="stars" aria-label="${Number(rating || 0).toFixed(1)} out of 5">${stars}</span>${count !== null ? `<span class="count" style="font-size:.72rem;color:var(--muted-2);margin-left:4px">(${count})</span>` : ''}`;
}

function ratingInline(rating, count) {
  return `<span class="rating-inline">${icon('star')} ${Number(rating || 0) > 0 ? Number(rating).toFixed(1) : 'New'}${count !== undefined ? ` <span class="count">(${count})</span>` : ''}</span>`;
}

function ringHTML(score, size = '') {
  const s = Math.max(0, Math.min(99, Math.round(Number(score) || 0)));
  const c = 2 * Math.PI * 46;
  const offset = c * (1 - s / 100);
  const cls = size ? ` ${size}` : '';
  return `<div class="match-ring${cls}" role="img" aria-label="Match score ${s} percent">
    <svg viewBox="0 0 112 112">
      <defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#22d3ee"/><stop offset="1" stop-color="#a855f7"/></linearGradient></defs>
      <circle class="ring-bg" cx="56" cy="56" r="46"></circle>
      <circle class="ring-fg" cx="56" cy="56" r="46" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"></circle>
    </svg>
    <div class="ring-label"><b>${s}<small>%</small></b><span>Match</span></div>
  </div>`;
}

function dateBoxHTML(iso) {
  const d = parseDate(iso);
  if (!d) return `<div class="date-box"><span>—</span><b>--</b></div>`;
  return `<div class="date-box"><span>${d.toLocaleDateString(undefined, { month: 'short' })}</span><b>${d.getDate()}</b></div>`;
}

function statusPill(status) {
  const label = String(status || '').replace('_', ' ');
  const dot = ['live', 'upcoming', 'open', 'in_progress'].includes(status) ? '<span class="dot"></span>' : '';
  return `<span class="status-pill status-${esc(status)}">${dot}${esc(label)}</span>`;
}

function verifyIcon(user) {
  return user && user.is_verified ? `<span class="verified-ico" title="Verified student">${icon('shield-check')}</span>` : '';
}

function pageLoader(message = 'Loading…') {
  return `<div class="page-loader"><span class="spinner spinner-lg"></span><span>${esc(message)}</span></div>`;
}

function emptyState(ic, title, text, actionHTML = '') {
  return `<div class="empty-state"><div class="empty-icon">${icon(ic)}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${actionHTML}</div>`;
}

function errorState(message) {
  return `<div class="glass card">${emptyState('alert-circle', 'Could not load this page', message || 'Please try again.', `<button class="btn btn-outline btn-sm" onclick="window.location.reload()">${icon('refresh')} Retry</button>`)}</div>`;
}

/* Area chart for dashboard */
function areaChartHTML(series) {
  const data = Array.isArray(series) && series.length ? series : [];
  if (!data.length) return '';
  const W = 320, H = 118, padX = 10, padTop = 14, padBottom = 20;
  const max = Math.max(4, ...data.map((d) => d.count || 0));
  const stepX = (W - padX * 2) / Math.max(1, data.length - 1);
  const pts = data.map((d, i) => {
    const x = padX + i * stepX;
    const y = padTop + (1 - (d.count || 0) / max) * (H - padTop - padBottom);
    return [x, y];
  });
  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const area = `${line} L${pts[pts.length - 1][0].toFixed(1)},${H - padBottom} L${pts[0][0].toFixed(1)},${H - padBottom} Z`;
  const dots = pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${i === pts.length - 1 ? 3.6 : 2.4}" fill="${i === pts.length - 1 ? '#67e8f9' : '#a78bfa'}" stroke="#0b1230" stroke-width="1.4"></circle>`).join('');
  return `<div class="chart-wrap">
    <svg class="area-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Your weekly momentum">
      <defs>
        <linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#8b5cf6" stop-opacity="0.55"/><stop offset="1" stop-color="#22d3ee" stop-opacity="0.02"/>
        </linearGradient>
        <linearGradient id="areaStroke" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#a78bfa"/><stop offset="1" stop-color="#22d3ee"/>
        </linearGradient>
      </defs>
      <line x1="${padX}" y1="${H - padBottom}" x2="${W - padX}" y2="${H - padBottom}" stroke="rgba(148,163,255,0.14)" stroke-width="1"/>
      <path d="${area}" fill="url(#areaFill)"/>
      <path d="${line}" fill="none" stroke="url(#areaStroke)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      ${dots}
    </svg>
    <div class="chart-labels">${data.map((d) => `<span>${esc(d.label)}</span>`).join('')}</div>
  </div>`;
}

/* ---------------------------------------------------------------------------
   Toasts, modals, confirm
   --------------------------------------------------------------------------- */
function showToast(message, type = 'info', duration = 3800) {
  const root = $('#toast-root');
  if (!root) return;
  const ic = type === 'success' ? 'check-circle' : type === 'error' ? 'alert-circle' : 'info';
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `${icon(ic)}<div>${esc(message)}</div>`;
  root.appendChild(el);
  const remove = () => { el.classList.add('out'); setTimeout(() => el.remove(), 260); };
  const timer = setTimeout(remove, duration);
  el.addEventListener('click', () => { clearTimeout(timer); remove(); });
}

let confirmResolver = null;

function openModal(innerHTML, opts = {}) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-backdrop" data-modal-backdrop><div class="modal ${opts.modalClass || ''}" role="dialog" aria-modal="true">${innerHTML}</div></div>`;
  document.body.classList.add('modal-open');
  const backdrop = $('[data-modal-backdrop]', root);
  backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop) closeModal(); });
  const first = root.querySelector('input:not([type=hidden]):not([disabled]), textarea, select');
  if (first && opts.focus !== false) setTimeout(() => first.focus({ preventScroll: true }), 60);
}

function closeModal() {
  if (confirmResolver) { const r = confirmResolver; confirmResolver = null; r(false); }
  const root = $('#modal-root');
  if (root) root.innerHTML = '';
  document.body.classList.remove('modal-open');
  stopRoomPolling();
}

function confirmDialog({ title = 'Are you sure?', text = '', confirmText = 'Confirm', cancelText = 'Cancel', danger = true }) {
  return new Promise((resolve) => {
    confirmResolver = resolve;
    openModal(`
      <div class="modal-head">
        <div><h2>${esc(title)}</h2></div>
        <button class="modal-close" type="button" onclick="closeModal()">${icon('x')}</button>
      </div>
      <div class="modal-body"><p class="confirm-text">${esc(text)}</p></div>
      <div class="modal-foot">
        <button class="btn btn-outline" type="button" onclick="closeModal()">${esc(cancelText)}</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" type="button" id="confirm-action-btn">${esc(confirmText)}</button>
      </div>
    `, { modalClass: 'modal-sm' });
    $('#confirm-action-btn').addEventListener('click', () => {
      const r = confirmResolver; confirmResolver = null;
      closeModal();
      if (r) r(true);
    });
  });
}

function modalShell({ title, subtitle = '', body = '', footer = '', size = '', id = '' }) {
  return `<div class="modal-head">
      <div><h2>${esc(title)}</h2>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}</div>
      <button class="modal-close" type="button" onclick="closeModal()" aria-label="Close">${icon('x')}</button>
    </div>
    <div class="modal-body"${id ? ` id="${id}"` : ''}>${body}</div>
    ${footer ? `<div class="modal-foot">${footer}</div>` : ''}`;
}

/* ---------------------------------------------------------------------------
   Skill picker component
   --------------------------------------------------------------------------- */
class SkillPicker {
  constructor(root, options = {}) {
    this.root = root;
    this.variant = options.variant || 'teach';
    this.max = options.max || 8;
    this.placeholder = options.placeholder || 'Type a skill and press Enter…';
    this.selected = [];
    this.onChange = options.onChange || null;
    const initial = Array.isArray(options.initial) ? options.initial : [];
    initial.forEach((s) => this.addSkill(s, false));
    this.render();
    this.bind();
    this._docClick = (e) => { if (!this.root.contains(e.target)) this.suggest.classList.remove('open'); };
    document.addEventListener('click', this._docClick);
  }

  render() {
    this.root.innerHTML = `
      <div class="picker-box ${this.variant === 'learn' ? 'learn' : ''}">
        <span class="picker-chips" data-picker-chips></span>
        <input type="text" class="picker-input" data-picker-input placeholder="${esc(this.selected.length >= this.max ? 'Limit reached' : this.placeholder)}" autocomplete="off" aria-label="${esc(this.placeholder)}" ${this.selected.length >= this.max ? 'disabled' : ''}>
      </div>
      <div class="picker-suggest" data-picker-suggest></div>`;
    this.box = $('.picker-box', this.root);
    this.chipsEl = $('[data-picker-chips]', this.root);
    this.input = $('[data-picker-input]', this.root);
    this.suggest = $('[data-picker-suggest]', this.root);
    this.renderChips();
  }

  renderChips() {
    this.chipsEl.innerHTML = this.selected.map((skill, idx) => `
      <span class="picker-chip">${esc(skill)}<button type="button" data-remove-skill="${idx}" aria-label="Remove ${esc(skill)}">${icon('x')}</button></span>`).join('');
  }

  bind() {
    this.box.addEventListener('click', (e) => { if (e.target === this.box) this.input.focus(); });
    this.chipsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-remove-skill]');
      if (!btn) return;
      this.selected.splice(Number(btn.dataset.removeSkill), 1);
      this.afterChange();
      this.input.focus();
    });
    this.input.addEventListener('focus', () => this.openSuggestions());
    this.input.addEventListener('input', () => this.openSuggestions());
    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ',') {
        e.preventDefault();
        const val = this.input.value.trim().replace(/,$/, '');
        if (val) { this.addSkill(val, true); }
      } else if (e.key === 'Backspace' && !this.input.value && this.selected.length) {
        this.selected.pop();
        this.afterChange();
      } else if (e.key === 'Escape') {
        this.suggest.classList.remove('open');
      }
    });
    this.suggest.addEventListener('mousedown', (e) => {
      const item = e.target.closest('[data-suggest]');
      if (e.target.closest('[data-suggest-raw]')) {
        e.preventDefault();
        const val = this.input.value.trim();
        if (val) this.addSkill(val, true);
      } else if (item) {
        e.preventDefault();
        this.addSkill(item.dataset.suggest, true);
      }
    });
  }

  openSuggestions() {
    if (this.selected.length >= this.max) { this.suggest.classList.remove('open'); return; }
    const q = this.input.value.trim().toLowerCase();
    const catalog = state.skillsCatalog || [];
    const filtered = catalog.filter((s) => !this.selected.some((x) => x.toLowerCase() === s.name.toLowerCase()) && (!q || s.name.toLowerCase().includes(q))).slice(0, 9);
    let html = filtered.map((s) => `<button type="button" class="suggest-item" data-suggest="${esc(s.name)}"><span>${esc(s.name)}</span><span class="suggest-cat">${esc(s.category || '')}</span></button>`).join('');
    if (q && !catalog.some((s) => s.name.toLowerCase() === q) && !this.selected.some((x) => x.toLowerCase() === q)) {
      html += `<button type="button" class="suggest-item" data-suggest-raw><span>Add “${esc(this.input.value.trim())}”</span><span class="suggest-cat">Custom skill</span></button>`;
    }
    if (!html) html = `<div class="picker-empty">No matching skills — press Enter to add your own.</div>`;
    this.suggest.innerHTML = html;
    this.suggest.classList.add('open');
  }

  addSkill(raw, notify = true) {
    const text = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 36);
    if (!text || this.selected.length >= this.max) return;
    if (this.selected.some((s) => s.toLowerCase() === text.toLowerCase())) { this.input.value = ''; return; }
    this.selected.push(text);
    if (notify) this.afterChange();
    else if (this.chipsEl) this.renderChips();
  }

  afterChange() {
    this.render();
    this.bindAgain();
    if (this.onChange) this.onChange(this.selected.slice());
    if (this.selected.length < this.max) this.input.focus();
  }

  bindAgain() {
    // Re-query freshly rendered elements and bind listeners to them.
    this.box = $('.picker-box', this.root);
    this.chipsEl = $('[data-picker-chips]', this.root);
    this.input = $('[data-picker-input]', this.root);
    this.suggest = $('[data-picker-suggest]', this.root);
    this.bind();
  }

  getValue() { return this.selected.slice(); }
}

function mountSkillPicker(selector, options = {}) {
  const root = typeof selector === 'string' ? $(selector) : selector;
  if (!root) return null;
  root._skillPicker = new SkillPicker(root, options);
  return root._skillPicker;
}

function skillDatalistHTML(id = 'skill-options') {
  return `<datalist id="${id}">${(state.skillsCatalog || []).map((s) => `<option value="${esc(s.name)}"></option>`).join('')}</datalist>`;
}

/* ---------------------------------------------------------------------------
   Route helpers + app shell
   --------------------------------------------------------------------------- */
function parseRoute() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [pathPart, queryPart = ''] = raw.split('?');
  const path = pathPart.startsWith('/') ? pathPart : '/' + pathPart;
  const parts = path.split('/').filter(Boolean);
  const query = {};
  new URLSearchParams(queryPart).forEach((v, k) => { query[k] = v; });
  return { path, parts, query, raw };
}

function navigate(path, replace = false) {
  const target = '#' + (path.startsWith('/') ? path : '/' + path);
  if (location.hash === target) { renderCurrentRoute(); return; }
  if (replace) {
    history.replaceState(null, '', target);
    renderCurrentRoute();
  } else {
    location.hash = target;
  }
}

function addPageTimer(id) { pageTimers.push(id); return id; }
function clearPageTimers() {
  pageTimers.forEach((id) => { clearInterval(id); clearTimeout(id); });
  pageTimers = [];
}

function openSidebar() {
  $('#sidebar')?.classList.add('open');
  $('#sidebar-scrim')?.classList.add('open');
}
function closeSidebar() {
  $('#sidebar')?.classList.remove('open');
  $('#sidebar-scrim')?.classList.remove('open');
}

function navItem(href, label, ic, active, badge = '') {
  return `<a class="nav-item ${active ? 'active' : ''}" href="#${href}">
    ${icon(ic)}<span>${esc(label)}</span>${badge}
  </a>`;
}

function shellHTML(active, contentHTML) {
  const u = state.user || {};
  const unread = u.stats?.unread_messages || 0;
  const isAdmin = u.role === 'admin';
  return `<div class="app-shell">
    <div class="sidebar-scrim" id="sidebar-scrim"></div>
    <aside class="sidebar" id="sidebar" aria-label="Primary navigation">
      <div class="sidebar-brand">
        ${brandHTML({ href: '#/dashboard', subtitle: '' })}
        <button class="sidebar-close" id="sidebar-close" type="button" aria-label="Close menu">${icon('x')}</button>
      </div>
      <div class="side-label">Workspace</div>
      <nav class="side-nav">
        ${navItem('/dashboard', 'Dashboard', 'dashboard', active === 'dashboard')}
        ${navItem('/explore', 'Explore', 'compass', active === 'explore')}
        ${navItem('/matches', 'AI Matches', 'sparkles', active === 'matches', '<span class="nav-badge hot">AI</span>')}
        ${navItem('/messages', 'Messages', 'message-square', active === 'messages', `<span class="nav-badge" data-unread-nav>${unread || ''}</span>`)}
      </nav>
      <div class="side-label">Learn &amp; build</div>
      <nav class="side-nav">
        ${navItem('/sessions', 'Sessions', 'video', active === 'sessions')}
        ${navItem('/rooms', 'Rooms', 'users', active === 'rooms')}
        ${navItem('/projects', 'Project Hub', 'folder', active === 'projects')}
        ${navItem('/credits', 'Credits & Badges', 'award', active === 'credits')}
      </nav>
      <div class="side-label">Account</div>
      <nav class="side-nav">
        ${navItem('/profile', 'My Profile', 'user', active === 'profile')}
        ${isAdmin ? navItem('/admin', 'Admin Panel', 'shield', active === 'admin') : ''}
      </nav>
      <div class="side-bottom">
        <a class="credit-mini" href="#/credits" style="text-decoration:none">
          <span class="credit-mini-icon">${icon('coins')}</span>
          <span><span>Credit balance</span><b data-shell-credits>${u.credits ?? 0} credits</b></span>
        </a>
        <div class="side-user">
          ${avatarHTML(u, 'sm')}
          <div class="side-user-info"><b data-shell-name>${esc(u.name || '')}</b><span data-shell-role>${isAdmin ? 'Administrator' : esc(u.university || 'Student')}</span></div>
          <button class="btn-icon" id="logout-btn" type="button" title="Sign out" aria-label="Sign out">${icon('log-out')}</button>
        </div>
      </div>
    </aside>
    <div class="app-main">
      <header class="topbar">
        <button class="mobile-menu" id="mobile-menu" type="button" aria-label="Open menu">${icon('menu')}</button>
        <div class="topbar-search">
          <form id="topbar-search-form" role="search">
            ${icon('search')}
            <input id="topbar-search-input" type="search" placeholder="Search students, skills, projects…" autocomplete="off" aria-label="Search SkillSync">
          </form>
        </div>
        <div class="topbar-actions">
          <span class="topbar-chip"><span class="dot"></span> AI matching live</span>
          <a class="btn btn-ghost btn-sm" href="#/matches">${icon('sparkles')} Find match</a>
          <a class="btn-icon" href="#/messages" title="Messages" aria-label="Messages">${icon('message-square')}<span class="count-dot" data-unread-dot>${unread || ''}</span></a>
          <a class="btn-icon" href="#/profile" title="My profile" aria-label="My profile">${icon('user')}</a>
        </div>
      </header>
      <main class="page" id="page-content">${contentHTML}</main>
    </div>
  </div>`;
}

function bindShell() {
  $('#mobile-menu')?.addEventListener('click', openSidebar);
  $('#sidebar-close')?.addEventListener('click', closeSidebar);
  $('#sidebar-scrim')?.addEventListener('click', closeSidebar);
  $('#logout-btn')?.addEventListener('click', async () => {
    try { await api('/auth/logout', { method: 'POST', noRedirect: true }); } catch (_) {}
    state.user = null;
    closeSidebar();
    navigate('/');
    showToast('Signed out. See you soon!', 'success');
  });
  $('#topbar-search-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = ($('#topbar-search-input')?.value || '').trim();
    navigate('/explore' + (q ? `?q=${encodeURIComponent(q)}` : ''));
  });
}

function mountShell(active, contentHTML = '') {
  setApp(shellHTML(active, contentHTML));
  bindShell();
}

function setPageContent(html) {
  const el = $('#page-content');
  if (el) el.innerHTML = html;
}

function setApp(html) { $('#app').innerHTML = html; }

function updateShellUser() {
  const u = state.user;
  if (!u) return;
  const credits = $('[data-shell-credits]');
  if (credits) credits.textContent = `${u.credits ?? 0} credits`;
  const name = $('[data-shell-name]');
  if (name) name.textContent = u.name;
  updateUnreadUI(u.stats?.unread_messages || 0);
}

function updateUnreadUI(total) {
  const n = Number(total) || 0;
  if (state.user) {
    state.user.stats = state.user.stats || {};
    state.user.stats.unread_messages = n;
  }
  $$('[data-unread-nav]').forEach((el) => { el.textContent = n > 0 ? n : ''; });
  $$('[data-unread-dot]').forEach((el) => { el.textContent = n > 0 ? (n > 9 ? '9+' : n) : ''; });
}

function updateUnreadFromConvs(convs) {
  const total = (convs || []).reduce((sum, c) => sum + (c.unread_count || 0), 0);
  updateUnreadUI(total);
  return total;
}

/* Escape key closes modals + sidebar */
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if ($('#modal-root')?.innerHTML.trim()) closeModal();
    closeSidebar();
  }
});
