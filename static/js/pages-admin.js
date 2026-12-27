/* SkillSync — Admin panel: platform stats, charts, user management */

const adminState = { stats: null, users: [], query: '', usersToken: 0 };

async function showAdmin(seq) {
  if (!state.user || state.user.role !== 'admin') {
    showToast('Admin access is required for that page.', 'error');
    navigate('/dashboard', true);
    return;
  }
  mountShell('admin', pageLoader('Loading the admin overview…'));
  try {
    const [stats, usersData] = await Promise.all([api('/admin/stats'), api('/admin/users')]);
    if (seq !== state.routeSeq) return;
    adminState.stats = stats;
    adminState.users = usersData.users || [];
    adminState.query = '';
    adminState.usersToken += 1;
    setPageContent(adminPageHTML());
    bindAdminPage();
    window.scrollTo(0, 0);
  } catch (err) {
    if (seq === state.routeSeq) setPageContent(errorState(err.message));
  }
}

function adminStatsHTML(counts) {
  const c = counts || {};
  const avg = Number(c.avg_rating || 0);
  const cards = [
    { ic: 'graduation-cap', label: 'Active students', value: c.active_students ?? 0, sub: `${c.students ?? 0} students · ${c.users ?? 0} total accounts` },
    { ic: 'video', label: 'Learning sessions', value: c.sessions ?? 0, sub: `${c.completed_sessions ?? 0} completed · ${c.upcoming_sessions ?? 0} upcoming` },
    { ic: 'folder', label: 'Student projects', value: c.projects ?? 0, sub: `${c.open_projects ?? 0} open for applications` },
    { ic: 'users', label: 'Collaboration rooms', value: c.rooms ?? 0, sub: `${c.messages ?? 0} direct + room messages` },
    { ic: 'user-plus', label: 'Pending applications', value: c.pending_applications ?? 0, sub: `${c.reviews ?? 0} peer reviews written` },
    { ic: 'coins', label: 'Credits in circulation', value: c.credits_in_circulation ?? 0, sub: 'Across active student wallets' },
    { ic: 'shield-check', label: 'Verified accounts', value: c.verified ?? 0, sub: `${c.users ?? 0} total accounts on SkillSync` },
    { ic: 'star', label: 'Average rating', value: avg > 0 ? avg.toFixed(2) : '—', sub: `${c.completed_sessions ?? 0} completed sessions rated` },
  ];
  return `<div class="admin-stats">${cards.map((s) => `
    <div class="glass admin-stat">
      <div class="label">${icon(s.ic)} ${esc(s.label)}</div>
      <b>${esc(s.value)}</b>
      <small>${esc(s.sub)}</small>
    </div>`).join('')}</div>`;
}

function adminChartsHTML(stats) {
  const series = stats.activity_series || [];
  const total = series.reduce((sum, d) => sum + (d.count || 0), 0);
  const max = Math.max(1, ...series.map((d) => d.count || 0));
  const today = new Date().toISOString().slice(0, 10);
  const bars = series.map((d) => {
    const pct = Math.max(4, Math.round(((d.count || 0) / max) * 100));
    return `<div class="bar-col">
      <span class="bar-val">${d.count || 0}</span>
      <div class="bar-track"><div class="bar ${d.date === today ? 'today' : ''}" style="height:${pct}%"></div></div>
      <span class="bar-label">${esc(d.label)}</span>
    </div>`;
  }).join('');

  const dist = stats.skill_distribution || [];
  const dmax = Math.max(1, ...dist.map((d) => d.count || 0));
  const hbars = dist.length
    ? dist.map((d) => `<div class="hbar-row">
        <div class="hbar-top"><b>${esc(d.name)}</b><span>${d.count} learner${d.count === 1 ? '' : 's'}${d.category ? ` · ${esc(d.category)}` : ''}</span></div>
        <div class="hbar-track"><div class="hbar-fill" style="width:${Math.max(6, Math.round(((d.count || 0) / dmax) * 100))}%"></div></div>
      </div>`).join('')
    : `<p class="muted" style="font-size:.83rem">Skill data will appear once students add skills.</p>`;

  return `<div class="admin-charts">
    <section class="glass card">
      <div class="card-head">
        <h3>${icon('bar-chart')} 7-day platform activity</h3>
        <span class="card-link" style="cursor:default">${total} actions this week</span>
      </div>
      ${series.length ? `<div class="bars-chart">${bars}</div>` : `<p class="muted" style="font-size:.83rem">No activity data yet.</p>`}
    </section>
    <section class="glass card">
      <div class="card-head">
        <h3>${icon('pie-chart')} Most popular skills</h3>
        <span class="card-link" style="cursor:default">Teach + learn lists</span>
      </div>
      ${hbars}
    </section>
  </div>`;
}

function adminSideHTML(stats) {
  const topUsers = stats.top_users || [];
  const sessionStatus = stats.session_status || [];
  const projectStatus = stats.project_status || [];

  const leadersHTML = topUsers.length
    ? topUsers.map((u, i) => `<div class="leader-row">
        <span class="leader-rank ${i < 3 ? `top${i + 1}` : ''}">${i + 1}</span>
        ${avatarHTML(u, 'sm')}
        <div class="leader-info"><b>${esc(u.name)}</b><span>${esc(u.university || u.headline || 'SkillSync student')}</span></div>
        <span class="leader-credits">${u.credits ?? 0} cr</span>
      </div>`).join('')
    : `<p class="muted" style="font-size:.83rem">No students yet.</p>`;

  const statusRow = (label, list) => `<div class="flex-between" style="align-items:center;margin-bottom:9px">
    <span class="muted" style="font-size:.78rem;min-width:62px">${esc(label)}</span>
    <span class="flex-wrap" style="gap:6px;justify-content:flex-end">
      ${list.length
        ? list.map((s) => `<span style="display:inline-flex;align-items:center;gap:5px">${statusPill(s.status)}<b style="font-size:.8rem;color:#dbe3ff">${s.count}</b></span>`).join('')
        : `<span class="muted" style="font-size:.76rem">No data yet</span>`}
    </span>
  </div>`;

  return `
    <section class="glass card">
      <div class="card-head"><h3>${icon('activity')} Recent activity</h3></div>
      ${activityFeedHTML(stats.recent_activity || [])}
    </section>
    <section class="glass card">
      <div class="card-head"><h3>${icon('trophy')} Top learners by credits</h3></div>
      ${leadersHTML}
    </section>
    <section class="glass card">
      <div class="card-head"><h3>${icon('pie-chart')} Sessions &amp; projects</h3></div>
      ${statusRow('Sessions', sessionStatus)}
      ${statusRow('Projects', projectStatus)}
      <p class="muted" style="font-size:.74rem;line-height:1.55;margin-top:4px">Sessions flow from upcoming → live → completed. Projects are open while accepting applications, then move to in progress and completed.</p>
    </section>`;
}

function adminUserRowHTML(u) {
  const self = Number(u.id) === Number(state.user?.id);
  const isAdmin = u.role === 'admin';
  const verified = !!u.is_verified;
  const active = !!u.is_active;
  return `<tr class="${active ? '' : 'inactive-row'}" data-admin-user="${u.id}">
    <td>
      <div class="user-cell">
        ${avatarHTML(u, 'sm', { online: true })}
        <div>
          <b>${esc(u.name)}${self ? ' <span style="color:var(--cyan-2);font-weight:500">(you)</span>' : ''}</b>
          <span>${esc(u.email || '')}${u.university ? ` · ${esc(u.university)}` : ''}</span>
        </div>
      </div>
    </td>
    <td><span class="role-tag ${isAdmin ? 'admin' : 'student'}">${icon(isAdmin ? 'shield' : 'user')} ${esc(u.role)}</span></td>
    <td><span class="verify-tag ${verified ? 'yes' : 'no'}">${icon(verified ? 'shield-check' : 'shield')} ${verified ? 'Verified' : 'Unverified'}</span></td>
    <td><span class="status-text ${active ? '' : 'off'}"><span class="dot"></span>${active ? 'Active' : 'Deactivated'}</span></td>
    <td><b style="color:#fde68a;font-weight:600">${u.credits ?? 0}</b></td>
    <td>${u.projects_count ?? 0}</td>
    <td>
      <div class="table-actions">
        <button class="btn-icon ${verified ? '' : 'success'}" type="button" data-admin-action="verify" data-user-id="${u.id}" title="${verified ? 'Remove verification' : 'Verify student'}" aria-label="${verified ? 'Remove verification from' : 'Verify'} ${esc(u.name)}">${icon(verified ? 'shield' : 'shield-check')}</button>
        <button class="btn-icon ${active ? 'danger' : 'success'}" type="button" data-admin-action="active" data-user-id="${u.id}" title="${active ? 'Deactivate account' : 'Reactivate account'}" aria-label="${active ? 'Deactivate' : 'Reactivate'} ${esc(u.name)}">${icon(active ? 'user-x' : 'user-check')}</button>
        <button class="btn-icon" type="button" data-admin-action="role" data-user-id="${u.id}" title="${isAdmin ? 'Demote to student' : 'Promote to admin'}" aria-label="${isAdmin ? 'Demote' : 'Promote'} ${esc(u.name)}">${icon(isAdmin ? 'user' : 'shield')}</button>
      </div>
    </td>
  </tr>`;
}

function adminUsersTableHTML(users) {
  if (!users || !users.length) {
    return `<div class="empty-state" style="padding:34px 10px">
      <div class="empty-icon">${icon('search')}</div>
      <h3>No accounts found</h3>
      <p>Try a different name, email or university.</p>
    </div>`;
  }
  return `<table class="data-table" id="admin-users-table">
    <thead>
      <tr><th>User</th><th>Role</th><th>Verified</th><th>Status</th><th>Credits</th><th>Projects</th><th>Actions</th></tr>
    </thead>
    <tbody>${users.map(adminUserRowHTML).join('')}</tbody>
  </table>`;
}

function adminPageHTML() {
  const stats = adminState.stats || {};
  return `
  <div class="page-head">
    <div>
      <div class="eyebrow-sm">Admin panel</div>
      <h1>Platform control center</h1>
      <p class="page-sub">Monitor growth, keep the community safe and manage student accounts. Verify students, promote admins or deactivate accounts — changes take effect immediately.</p>
    </div>
    <div class="page-actions">
      <span class="pill"><span class="dot"></span> Signed in as ${esc(state.user?.name || 'Admin')}</span>
      <button class="btn btn-outline" type="button" id="admin-refresh-btn">${icon('refresh')} Refresh data</button>
    </div>
  </div>

  <div id="admin-stats">${adminStatsHTML(stats.counts || {})}</div>
  <div id="admin-charts">${adminChartsHTML(stats)}</div>

  <div class="admin-grid">
    <section class="glass admin-users-card">
      <div class="card-head">
        <h3>${icon('users')} Students &amp; accounts</h3>
        <span class="card-link" style="cursor:default" id="admin-users-count">${adminState.users.length} account${adminState.users.length === 1 ? '' : 's'}</span>
      </div>
      <div class="table-toolbar">
        <div class="explore-search">
          ${icon('search')}
          <input type="search" id="admin-user-search" placeholder="Search by name, email or university…" aria-label="Search accounts" autocomplete="off">
        </div>
        <span class="hint" style="margin-left:auto;display:inline-flex;align-items:center;gap:5px">${icon('info', 'icon-sm')} Verify · activate · change role</span>
      </div>
      <div class="table-wrap" id="admin-users-wrap">${adminUsersTableHTML(adminState.users)}</div>
    </section>

    <aside id="admin-side" style="display:flex;flex-direction:column;gap:18px;min-width:0">${adminSideHTML(stats)}</aside>
  </div>`;
}

function bindAdminPage() {
  const search = $('#admin-user-search');
  const debounced = debounce(() => {
    adminState.query = (search?.value || '').trim();
    loadAdminUsers(adminState.query);
  }, 280);
  search?.addEventListener('input', debounced);
  $('#admin-refresh-btn')?.addEventListener('click', refreshAdminAll);
  $('#admin-users-wrap')?.addEventListener('click', handleAdminTableClick);
}

function paintAdminUsers() {
  const wrap = $('#admin-users-wrap');
  if (wrap) wrap.innerHTML = adminUsersTableHTML(adminState.users);
  const count = $('#admin-users-count');
  if (count) count.textContent = `${adminState.users.length} account${adminState.users.length === 1 ? '' : 's'}`;
}

async function loadAdminUsers(q) {
  const token = ++adminState.usersToken;
  const wrap = $('#admin-users-wrap');
  if (!wrap) return;
  wrap.innerHTML = `<div class="page-loader" style="padding:36px 10px"><span class="spinner"></span><span>Searching accounts…</span></div>`;
  try {
    const data = await api('/admin/users' + (q ? `?q=${encodeURIComponent(q)}` : ''));
    if (token !== adminState.usersToken || !$('#admin-users-wrap')) return;
    adminState.users = data.users || [];
    paintAdminUsers();
  } catch (err) {
    if (token !== adminState.usersToken) return;
    wrap.innerHTML = `<p class="muted" style="padding:24px 10px;font-size:.84rem">${esc(err.message)}</p>`;
  }
}

async function refreshAdminOverview() {
  try {
    const stats = await api('/admin/stats', { noRedirect: true });
    adminState.stats = stats;
    const s = $('#admin-stats');
    if (s) s.innerHTML = adminStatsHTML(stats.counts || {});
    const c = $('#admin-charts');
    if (c) c.innerHTML = adminChartsHTML(stats);
    const side = $('#admin-side');
    if (side) side.innerHTML = adminSideHTML(stats);
  } catch (_) { /* The current numbers stay visible if a background refresh fails. */ }
}

async function refreshAdminAll() {
  const btn = $('#admin-refresh-btn');
  setBtnLoading(btn, 'Refreshing…');
  try {
    const q = adminState.query;
    const [stats, usersData] = await Promise.all([
      api('/admin/stats'),
      api('/admin/users' + (q ? `?q=${encodeURIComponent(q)}` : '')),
    ]);
    adminState.stats = stats;
    adminState.users = usersData.users || [];
    adminState.usersToken += 1;
    const s = $('#admin-stats'); if (s) s.innerHTML = adminStatsHTML(stats.counts || {});
    const c = $('#admin-charts'); if (c) c.innerHTML = adminChartsHTML(stats);
    const side = $('#admin-side'); if (side) side.innerHTML = adminSideHTML(stats);
    paintAdminUsers();
    showToast('Admin data refreshed.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    resetBtn(btn);
  }
}

async function handleAdminTableClick(e) {
  const btn = e.target.closest('[data-admin-action]');
  if (!btn) return;
  const id = Number(btn.dataset.userId);
  const action = btn.dataset.adminAction;
  const user = adminState.users.find((u) => Number(u.id) === id);
  if (!user) return;
  const self = Number(user.id) === Number(state.user?.id);

  if (self) {
    showToast("You can't change your own role or active status here.", 'error');
    return;
  }

  let payload = null;
  if (action === 'verify') {
    payload = { is_verified: !user.is_verified };
  } else if (action === 'active') {
    if (user.is_active) {
      const ok = await confirmDialog({
        title: `Deactivate ${user.name}?`,
        text: 'They will be signed out and unable to sign back in, and their profile will be hidden from matching and Explore. You can reactivate the account at any time.',
        confirmText: 'Deactivate account',
        danger: true,
      });
      if (!ok) return;
    }
    payload = { is_active: !user.is_active };
  } else if (action === 'role') {
    const promoting = user.role !== 'admin';
    const ok = await confirmDialog({
      title: promoting ? `Promote ${user.name} to admin?` : `Demote ${user.name} to student?`,
      text: promoting
        ? 'Admins can access this panel, verify accounts, promote other admins and deactivate users.'
        : 'They will lose access to the admin panel and return to a standard student account.',
      confirmText: promoting ? 'Promote to admin' : 'Demote to student',
      danger: !promoting,
    });
    if (!ok) return;
    payload = { role: promoting ? 'admin' : 'student' };
  }
  if (!payload) return;

  btn.dataset.originalHtml = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `<span class="spinner" style="width:14px;height:14px;border-width:2px"></span>`;
  try {
    const res = await api(`/admin/users/${id}`, { method: 'PATCH', body: payload });
    const idx = adminState.users.findIndex((u) => Number(u.id) === id);
    if (idx >= 0) {
      adminState.users[idx] = {
        ...adminState.users[idx],
        ...res.user,
        projects_count: res.user.projects_count ?? adminState.users[idx].projects_count ?? 0,
      };
    }
    paintAdminUsers();
    showToast(res.message || 'User updated.', 'success');
    refreshAdminOverview();
  } catch (err) {
    showToast(err.message, 'error');
    resetBtn(btn);
  }
}
