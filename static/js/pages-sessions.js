/* SkillSync — Learning sessions page, session actions and booking modal */

const SESSION_TABS = [
  { key: 'upcoming', label: 'Upcoming & live', icon: 'calendar' },
  { key: 'completed', label: 'Completed', icon: 'check-circle' },
  { key: 'cancelled', label: 'Cancelled', icon: 'x' },
];

async function showSessions(seq) {
  mountShell('sessions', pageLoader('Loading your sessions…'));
  try {
    const [up, past] = await Promise.all([api('/sessions?scope=upcoming'), api('/sessions?scope=past')]);
    if (seq !== state.routeSeq) return;
    state.sessions.upcoming = up.sessions || [];
    state.sessions.past = past.sessions || [];
    if (!state.sessions.tab) state.sessions.tab = 'upcoming';
    setPageContent(sessionsPageHTML());
    bindSessionsPage();
    window.scrollTo(0, 0);
  } catch (err) {
    if (seq === state.routeSeq) setPageContent(errorState(err.message));
  }
}

async function reloadSessions() {
  try {
    const [up, past] = await Promise.all([api('/sessions?scope=upcoming'), api('/sessions?scope=past')]);
    state.sessions.upcoming = up.sessions || [];
    state.sessions.past = past.sessions || [];
    if ($('#sessions-list')) {
      setPageContent(sessionsPageHTML());
      bindSessionsPage();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function sessionGroups() {
  const up = state.sessions.upcoming || [];
  const past = state.sessions.past || [];
  return {
    upcoming: up,
    completed: past.filter((s) => s.status === 'completed'),
    cancelled: past.filter((s) => s.status === 'cancelled'),
  };
}

function sessionCardHTML(s) {
  const d = parseDate(s.scheduled_at);
  const month = d ? d.toLocaleDateString(undefined, { month: 'short' }) : '—';
  const day = d ? d.getDate() : '--';
  const time = d ? d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '--';
  const actions = [];

  if (s.can_join) actions.push(`<button class="btn btn-primary btn-sm" type="button" data-session-join="${s.id}">${icon('user-plus')} Join as learner</button>`);
  if (s.can_start) actions.push(`<button class="btn btn-primary btn-sm" type="button" data-session-start="${s.id}">${icon('play')} Start session</button>`);
  if (s.can_complete) actions.push(`<button class="btn btn-success btn-sm" type="button" data-session-complete="${s.id}" data-session-credits="${s.credits}">${icon('check-circle')} Mark complete</button>`);
  if (s.room_id && (s.is_host || s.is_guest)) actions.push(`<button class="btn btn-outline btn-sm" type="button" data-open-room="${s.room_id}">${icon('users')} Open room</button>`);
  if (s.meeting_link && (s.status === 'live' || s.status === 'upcoming') && (s.is_host || s.is_guest)) {
    actions.push(`<a class="btn btn-cyan btn-sm" href="${esc(s.meeting_link)}" target="_blank" rel="noopener">${icon('video')} ${s.status === 'live' ? 'Join meeting' : 'Video link'}</a>`);
  }
  if (s.status === 'completed') {
    const other = s.is_host ? s.guest : (s.is_guest ? s.host : null);
    if (other) actions.push(`<button class="btn btn-outline btn-sm" type="button" data-review-user="${other.id}" data-review-name="${esc(other.name)}">${icon('star')} Review ${esc(String(other.name).split(' ')[0])}</button>`);
  }
  if (s.can_cancel) actions.push(`<button class="btn btn-danger btn-sm" type="button" data-session-cancel="${s.id}">${icon('x')} Cancel</button>`);

  const host = s.host || {};
  const guest = s.guest;
  const people = `
    <span class="session-people">${avatarHTML(host, 'xs')} <b style="color:#dbe3ff;font-weight:600">${esc(host.name || 'Host')}</b> <span style="color:var(--muted-2)">· host</span></span>
    ${guest
      ? `<span class="session-people">${avatarHTML(guest, 'xs')} <b style="color:#dbe3ff;font-weight:600">${esc(guest.name)}</b> <span style="color:var(--muted-2)">· learner</span></span>`
      : `<span class="session-people" style="color:var(--muted-2)">${icon('user-plus', 'icon-sm')} ${s.can_join ? 'Open — be the first learner to join' : 'Waiting for a learner'}</span>`}`;

  return `<article class="glass session-card ${s.status === 'live' ? 'live' : ''}">
    <div class="session-date">
      <span>${esc(month)}</span>
      <b>${day}</b>
      <small>${esc(time)}</small>
    </div>
    <div class="session-main">
      <div class="session-title-row">
        <h3>${esc(s.title)}</h3>
        ${statusPill(s.status)}
        ${s.is_host ? `<span class="chip chip-purple">${icon('graduation-cap')} You host</span>` : ''}
        ${s.is_guest ? `<span class="chip chip-teach">${icon('book-open')} You learn</span>` : ''}
        ${s.is_open && !s.is_host ? `<span class="chip chip-amber">Open to join</span>` : ''}
      </div>
      <div class="session-meta">
        <span>${icon('clock')} ${esc(fmtDateTime(s.scheduled_at))} · ${s.duration_minutes} min</span>
        <span>${icon('book-open')} ${esc(s.skill)}</span>
        <span class="session-credit">${icon('coins')} ${s.credits} credit${s.credits === 1 ? '' : 's'}</span>
      </div>
      <div class="session-meta" style="margin-top:6px">${people}</div>
      ${s.description ? `<p class="session-desc">${esc(s.description)}</p>` : ''}
    </div>
    <div class="session-actions">${actions.join('')}</div>
  </article>`;
}

function sessionsListHTML(tab, groups) {
  const list = groups[tab] || [];
  if (!list.length) {
    const copy = {
      upcoming: ['calendar', 'No sessions scheduled', 'Book a session to teach something you love, or join an open session as a learner.'],
      completed: ['check-circle', 'No completed sessions yet', 'Once you finish a session it shows up here — along with credits earned and reviews to leave.'],
      cancelled: ['x', 'No cancelled sessions', 'Cancelled sessions will be listed here for your records.'],
    }[tab];
    return `<div class="glass card">${emptyState(copy[0], copy[1], copy[2], tab === 'upcoming' ? `<button class="btn btn-primary btn-sm" type="button" data-book-session>${icon('calendar-plus')} Book a session</button>` : '')}</div>`;
  }
  return list.map(sessionCardHTML).join('');
}

function sessionsPageHTML() {
  const groups = sessionGroups();
  const tab = state.sessions.tab || 'upcoming';
  const tabs = SESSION_TABS.map((t) => `<button class="tab ${tab === t.key ? 'active' : ''}" type="button" data-session-tab="${t.key}">${icon(t.icon, 'icon-sm')} ${esc(t.label)} <span class="count">${(groups[t.key] || []).length}</span></button>`).join('');
  return `
  <div class="page-head">
    <div>
      <div class="eyebrow-sm">Learning sessions</div>
      <h1>Learn together, live</h1>
      <p class="page-sub">Book 1-on-1 sessions, join open ones as a learner and meet in a private prep room with a built-in video link. When a session completes, credits move from learner to mentor automatically.</p>
    </div>
    <div class="page-actions">
      <a class="btn btn-outline" href="#/rooms">${icon('users')} Collaboration rooms</a>
      <button class="btn btn-primary" type="button" data-book-session>${icon('calendar-plus')} Book a session</button>
    </div>
  </div>

  <div class="info-banner">
    <span class="info-banner-icon">${icon('lightbulb')}</span>
    <div class="info-banner-text"><b>How sessions work:</b> book or join → meet with your partner → mark complete → credits transfer and both sides can leave a review.</div>
    <div class="info-banner-steps">
      <span><span class="num">1</span> Schedule</span>
      <span><span class="num">2</span> Learn</span>
      <span><span class="num">3</span> Complete</span>
      <span><span class="num">4</span> Review</span>
    </div>
  </div>

  <div class="tabs" id="session-tabs">${tabs}</div>
  <div id="sessions-list">${sessionsListHTML(tab, groups)}</div>`;
}

function bindSessionsPage() {
  $('#session-tabs')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-session-tab]');
    if (!btn) return;
    state.sessions.tab = btn.dataset.sessionTab;
    $$('#session-tabs .tab').forEach((t) => t.classList.toggle('active', t === btn));
    $('#sessions-list').innerHTML = sessionsListHTML(state.sessions.tab, sessionGroups());
  });
}

function setBtnLoading(btn, label) {
  if (!btn) return;
  if (!btn.dataset.originalHtml) btn.dataset.originalHtml = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `<span class="spinner"></span> ${esc(label)}`;
}

function resetBtn(btn) {
  if (!btn) return;
  btn.disabled = false;
  if (btn.dataset.originalHtml) btn.innerHTML = btn.dataset.originalHtml;
}

async function afterSessionChange() {
  await refreshMe();
  const p = parseRoute().path;
  if (p === '/sessions') {
    await reloadSessions();
  } else if (p === '/dashboard') {
    renderCurrentRoute();
  }
}

async function handleSessionJoin(id, btn) {
  setBtnLoading(btn, 'Joining…');
  try {
    const res = await api(`/sessions/${id}/join`, { method: 'POST' });
    showToast(res.message || "You're in!", 'success');
    await afterSessionChange();
  } catch (err) {
    showToast(err.message, 'error');
    resetBtn(btn);
  }
}

async function handleSessionStart(id, btn) {
  setBtnLoading(btn, 'Starting…');
  try {
    const res = await api(`/sessions/${id}/status`, { method: 'POST', body: { status: 'live' } });
    showToast(res.message || 'Session is live!', 'success');
    await afterSessionChange();
  } catch (err) {
    showToast(err.message, 'error');
    resetBtn(btn);
  }
}

async function handleSessionComplete(id, credits, btn) {
  const amount = Number(credits) || 0;
  const ok = await confirmDialog({
    title: 'Mark session as complete?',
    text: `This closes the session and transfers ${amount} credit${amount === 1 ? '' : 's'} from the learner to the host. Both of you can leave a review afterwards.`,
    confirmText: 'Complete session',
    danger: false,
  });
  if (!ok) return;
  setBtnLoading(btn, 'Completing…');
  try {
    const res = await api(`/sessions/${id}/status`, { method: 'POST', body: { status: 'completed' } });
    showToast(res.message || 'Session completed!', 'success');
    (res.new_badges || []).forEach((name) => showToast(`Badge unlocked: ${name} 🏆`, 'success', 5200));
    await afterSessionChange();
  } catch (err) {
    showToast(err.message, 'error');
    resetBtn(btn);
  }
}

async function handleSessionCancel(id, btn) {
  const ok = await confirmDialog({
    title: 'Cancel this session?',
    text: 'The session will be marked as cancelled for both you and your partner. No credits will be transferred. You can always book a new one.',
    confirmText: 'Cancel session',
    danger: true,
  });
  if (!ok) return;
  setBtnLoading(btn, 'Cancelling…');
  try {
    const res = await api(`/sessions/${id}/status`, { method: 'POST', body: { status: 'cancelled' } });
    showToast(res.message || 'Session cancelled.', 'success');
    await afterSessionChange();
  } catch (err) {
    showToast(err.message, 'error');
    resetBtn(btn);
  }
}

/* --------------------------------------------------------------------------
   Book a session modal
   -------------------------------------------------------------------------- */
async function openBookSessionModal(opts = {}) {
  let users = [];
  try {
    const data = await api('/users?sort=name');
    users = (data.users || []).filter((u) => u.id !== state.user?.id);
  } catch (_) { users = []; }

  const me = state.user || {};
  const defaultSkill = opts.skill || (me.teach_skills || [])[0] || '';
  const guestId = opts.guestId ? Number(opts.guestId) : null;
  // If a guest was preset but is not in the list (e.g. stale), still include them as an option.
  if (guestId && !users.some((u) => u.id === guestId)) {
    users.unshift({ id: guestId, name: opts.guestName || 'Invited student' });
  }
  const durations = [30, 45, 60, 90, 120];

  openModal(modalShell({
    title: 'Book a learning session',
    subtitle: `You'll host this session${opts.guestName ? ` for ${opts.guestName}` : ''}. A private prep room and video link are created automatically.`,
    size: 'modal-lg',
    body: `
      <div class="form-error" id="book-session-error" role="alert">${icon('alert-circle')}<span></span></div>
      <form id="book-session-form" novalidate>
        <div class="field">
          <label for="book-title">Session title</label>
          <input class="input" type="text" id="book-title" maxlength="110" placeholder="e.g. Python loops & functions — from zero to confident" value="${esc(opts.title || '')}" required>
        </div>
        <div class="form-row">
          <div class="field">
            <label for="book-skill">Skill covered</label>
            <input class="input" type="text" id="book-skill" list="book-skill-options" maxlength="40" placeholder="e.g. Python" value="${esc(defaultSkill)}" autocomplete="off" required>
            ${skillDatalistHTML('book-skill-options')}
          </div>
          <div class="field">
            <label for="book-guest">Learner</label>
            <select class="select" id="book-guest">
              <option value="">Open to any learner</option>
              ${users.map((u) => `<option value="${u.id}" ${Number(u.id) === guestId ? 'selected' : ''}>${esc(u.name)}${u.university ? ` · ${esc(u.university)}` : ''}</option>`).join('')}
            </select>
            <span class="hint">Pick someone specific to invite, or leave open so any learner can claim a spot.</span>
          </div>
        </div>
        <div class="form-row-3">
          <div class="field">
            <label for="book-when">Date &amp; time</label>
            <input class="input" type="datetime-local" id="book-when" value="${defaultSessionTime()}" required>
          </div>
          <div class="field">
            <label for="book-duration">Duration</label>
            <select class="select" id="book-duration">
              ${durations.map((m) => `<option value="${m}" ${m === 45 ? 'selected' : ''}>${m} minutes</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="book-credits">Credits <span class="optional">0–50</span></label>
            <input class="input" type="number" id="book-credits" min="0" max="50" step="1" value="12">
          </div>
        </div>
        <div class="field" style="margin-bottom:0">
          <label for="book-desc">What will you cover? <span class="optional">optional</span></label>
          <textarea class="textarea" id="book-desc" maxlength="700" placeholder="Share a rough agenda, prerequisites or resources so your learner can prepare."></textarea>
        </div>
      </form>`,
    footer: `<button class="btn btn-outline" type="button" onclick="closeModal()">Cancel</button>
             <button class="btn btn-primary" type="submit" form="book-session-form" id="book-session-submit">${icon('calendar-plus')} Schedule session</button>`,
  }));

  const errorBox = $('#book-session-error');
  const submitBtn = $('#book-session-submit');
  const original = submitBtn.innerHTML;

  $('#book-session-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideFormError(errorBox);
    const title = $('#book-title').value.trim();
    const skill = $('#book-skill').value.trim();
    const whenVal = $('#book-when').value;
    const guestVal = $('#book-guest').value;
    const creditsVal = $('#book-credits').value === '' ? 12 : Number($('#book-credits').value);

    if (title.length < 4) { showFormError(errorBox, 'Give your session a clear title (at least 4 characters).'); return; }
    if (!skill) { showFormError(errorBox, 'Pick the skill this session covers.'); return; }
    const whenDate = whenVal ? new Date(whenVal) : null;
    if (!whenDate || Number.isNaN(whenDate.getTime())) { showFormError(errorBox, 'Choose a valid date and time for the session.'); return; }
    if (whenDate.getTime() < Date.now() - 5 * 60 * 1000) { showFormError(errorBox, 'Pick a time in the future for your session.'); return; }
    if (!Number.isFinite(creditsVal) || creditsVal < 0 || creditsVal > 50) { showFormError(errorBox, 'Credits should be between 0 and 50.'); return; }

    submitBtn.disabled = true;
    submitBtn.innerHTML = `<span class="spinner"></span> Scheduling…`;
    try {
      const res = await api('/sessions', {
        method: 'POST',
        body: {
          title, skill,
          description: $('#book-desc').value.trim(),
          scheduled_at: whenDate.toISOString(),
          duration_minutes: Number($('#book-duration').value),
          credits: creditsVal,
          guest_id: guestVal ? Number(guestVal) : null,
        },
      });
      closeModal();
      showToast(res.message || 'Session scheduled!', 'success');
      await afterSessionChange();
    } catch (err) {
      showFormError(errorBox, err.message);
      submitBtn.disabled = false;
      submitBtn.innerHTML = original;
    }
  });
}
