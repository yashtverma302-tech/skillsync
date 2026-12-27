/* SkillSync — app bootstrap, hash router and delegated action handlers */

function bootLoadingHTML() {
  return `<div class="loading-screen">
    <div class="loading-brand">${logoMark(42)}<span class="brand-name">Skill<em>Sync</em></span></div>
    <span class="spinner spinner-lg"></span>
    <p class="muted" style="font-size:.82rem">Warming up your learning workspace…</p>
  </div>`;
}

function showNotFound(seq) {
  const body = emptyState(
    'compass',
    'Page not found',
    "The page you're looking for doesn't exist or may have moved. Let's get you back on track.",
    `<a class="btn btn-primary btn-sm" href="${state.user ? '#/dashboard' : '#/'}">${icon(state.user ? 'dashboard' : 'home')} ${state.user ? 'Back to dashboard' : 'Back to home'}</a>`
  );
  if (state.user) {
    mountShell('', `<div class="glass card" style="margin-top:18px">${body}</div>`);
  } else {
    setApp(`<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px">
      <div class="glass card" style="max-width:480px;width:100%">
        <div style="display:flex;justify-content:center;margin-bottom:6px">${brandHTML({ href: '#/' })}</div>
        ${body}
      </div>
    </div>`);
  }
  window.scrollTo(0, 0);
}

function renderCurrentRoute() {
  handleRoute();
}

function handleRoute() {
  const seq = ++state.routeSeq;
  clearPageTimers();
  closeSidebar();
  if ($('#modal-root')?.innerHTML.trim()) closeModal();

  const route = parseRoute();
  const parts = route.parts || [];
  const root = parts.length ? '/' + parts[0] : '/';
  const isPublic = root === '/' || root === '/login' || root === '/register';

  // Auth guard: remember where the student wanted to go, then send them to sign in.
  if (!isPublic && !state.user) {
    const raw = route.raw || '';
    state.nextRoute = raw.startsWith('/') ? raw : '/' + raw;
    navigate('/login', true);
    return;
  }
  // Signed-in students never need the auth screens.
  if (state.user && (root === '/login' || root === '/register')) {
    navigate('/dashboard', true);
    return;
  }

  switch (root) {
    case '/':
      if (parts.length > 1) { showNotFound(seq); return; }
      showLanding(seq); return;
    case '/login':
      if (parts.length > 1) { showNotFound(seq); return; }
      showLogin(seq); return;
    case '/register':
      if (parts.length > 1) { showNotFound(seq); return; }
      showRegister(seq); return;
    case '/dashboard':
      if (parts.length > 1) { showNotFound(seq); return; }
      showDashboard(seq); return;
    case '/explore':
      if (parts.length > 1) { showNotFound(seq); return; }
      showExplore(seq, route.query); return;
    case '/matches':
      if (parts.length > 1) { showNotFound(seq); return; }
      showMatches(seq); return;
    case '/profile':
      if (parts.length === 1) { showProfile(seq, null); return; }
      if (parts.length === 2 && /^\d+$/.test(parts[1])) { showProfile(seq, Number(parts[1])); return; }
      showNotFound(seq); return;
    case '/messages':
      if (parts.length === 1) { showMessages(seq, null); return; }
      if (parts.length === 2 && /^\d+$/.test(parts[1])) { showMessages(seq, Number(parts[1])); return; }
      showNotFound(seq); return;
    case '/sessions':
      if (parts.length > 1) { showNotFound(seq); return; }
      showSessions(seq); return;
    case '/rooms':
      if (parts.length > 1) { showNotFound(seq); return; }
      showRooms(seq); return;
    case '/projects':
      if (parts.length > 1) { showNotFound(seq); return; }
      showProjects(seq); return;
    case '/credits':
      if (parts.length > 1) { showNotFound(seq); return; }
      showCredits(seq); return;
    case '/admin':
      if (parts.length > 1) { showNotFound(seq); return; }
      showAdmin(seq); return;
    default: showNotFound(seq);
  }
}

async function boot() {
  setApp(bootLoadingHTML());
  await Promise.all([loadMe(), ensureSkillCatalog()]);
  window.addEventListener('hashchange', handleRoute);
  handleRoute();
}

/* --------------------------------------------------------------------------
   Global delegated actions (buttons are rendered dynamically across pages)
   -------------------------------------------------------------------------- */
document.addEventListener('click', (e) => {
  const target = e.target instanceof Element ? e.target : null;
  if (!target) return;

  const msgBtn = target.closest('[data-message-user]');
  if (msgBtn) {
    e.preventDefault();
    e.stopPropagation();
    startConversation(Number(msgBtn.dataset.messageUser));
    return;
  }

  const filterChip = target.closest('[data-filter-skill]');
  if (filterChip) {
    e.preventDefault();
    navigate('/explore?skill=' + encodeURIComponent(filterChip.dataset.filterSkill || ''));
    return;
  }

  if (target.closest('[data-explore-clear]')) {
    e.preventDefault();
    if ($('#explore-grid')) clearExploreFilters();
    return;
  }

  const bookGuest = target.closest('[data-book-guest]');
  if (bookGuest) {
    e.preventDefault();
    e.stopPropagation();
    openBookSessionModal({
      guestId: bookGuest.dataset.bookGuest,
      guestName: bookGuest.dataset.guestName || '',
      skill: bookGuest.dataset.skill || '',
    });
    return;
  }

  const bookBtn = target.closest('[data-book-session]');
  if (bookBtn) {
    e.preventDefault();
    e.stopPropagation();
    openBookSessionModal();
    return;
  }

  const reviewBtn = target.closest('[data-review-user]');
  if (reviewBtn) {
    e.preventDefault();
    e.stopPropagation();
    openReviewModal(Number(reviewBtn.dataset.reviewUser), reviewBtn.dataset.reviewName || 'this student');
    return;
  }

  const joinBtn = target.closest('[data-session-join]');
  if (joinBtn) {
    e.preventDefault();
    e.stopPropagation();
    handleSessionJoin(Number(joinBtn.dataset.sessionJoin), joinBtn);
    return;
  }

  const startBtn = target.closest('[data-session-start]');
  if (startBtn) {
    e.preventDefault();
    e.stopPropagation();
    handleSessionStart(Number(startBtn.dataset.sessionStart), startBtn);
    return;
  }

  const completeBtn = target.closest('[data-session-complete]');
  if (completeBtn) {
    e.preventDefault();
    e.stopPropagation();
    handleSessionComplete(Number(completeBtn.dataset.sessionComplete), Number(completeBtn.dataset.sessionCredits || 0), completeBtn);
    return;
  }

  const cancelBtn = target.closest('[data-session-cancel]');
  if (cancelBtn) {
    e.preventDefault();
    e.stopPropagation();
    handleSessionCancel(Number(cancelBtn.dataset.sessionCancel), cancelBtn);
    return;
  }

  const newRoomBtn = target.closest('[data-new-room]');
  if (newRoomBtn) {
    e.preventDefault();
    e.stopPropagation();
    openCreateRoomModal();
    return;
  }

  const roomBtn = target.closest('[data-open-room]');
  if (roomBtn) {
    e.preventDefault();
    e.stopPropagation();
    openRoomModal(Number(roomBtn.dataset.openRoom));
    return;
  }

  const newProjectBtn = target.closest('[data-new-project]');
  if (newProjectBtn) {
    e.preventDefault();
    e.stopPropagation();
    openCreateProjectModal();
    return;
  }

  const projectBtn = target.closest('[data-open-project]');
  if (projectBtn) {
    e.preventDefault();
    e.stopPropagation();
    openProjectModal(Number(projectBtn.dataset.openProject));
  }
});

/* Make non-button cards (project / room cards) keyboard accessible. */
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const target = e.target instanceof Element ? e.target : null;
  if (!target || target.matches('button, a, input, select, textarea')) return;
  const card = target.closest('[data-open-project], [data-open-room]');
  if (!card) return;
  e.preventDefault();
  card.click();
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => boot());
} else {
  boot();
}
