/* SkillSync — Project Hub: listings, filters, detail modal, applications, create modal */

const PROJECT_CATEGORIES = ['Web & Mobile', 'AI & Productivity', 'AI & Research', 'Creative', 'Social Impact', 'Sustainability', 'FinTech', 'Other'];
const PROJECT_STATUS_OPTIONS = [['', 'All statuses'], ['open', 'Open for applications'], ['in_progress', 'In progress'], ['completed', 'Completed']];

let projectsReqToken = 0;
let projectModalToken = 0;

function fmtProjectDeadline(deadline, opts = { month: 'short', day: 'numeric' }) {
  if (!deadline) return 'Flexible';
  const d = parseDate(String(deadline).slice(0, 10) + 'T12:00:00');
  return d ? d.toLocaleDateString(undefined, { ...opts, year: 'numeric' }) : String(deadline);
}

function projectFillPercent(p) {
  return Math.min(100, Math.round(((p.member_count || 0) / Math.max(1, p.team_size || 1)) * 100));
}

/* --------------------------------------------------------------------------
   List page
   -------------------------------------------------------------------------- */
async function fetchProjectsData() {
  const f = state.projects.filters;
  const params = new URLSearchParams();
  if (f.q) params.set('q', f.q);
  if (f.category) params.set('category', f.category);
  if (f.status) params.set('status', f.status);
  const qs = params.toString();
  return api('/projects' + (qs ? `?${qs}` : ''));
}

function applyProjectsData(data) {
  state.projects.list = data.projects || [];
  state.projects.categories = data.categories || [];
}

async function showProjects(seq) {
  mountShell('projects', pageLoader('Loading the Project Hub…'));
  try {
    const data = await fetchProjectsData();
    if (seq !== state.routeSeq) return;
    applyProjectsData(data);
    setPageContent(projectsPageHTML());
    bindProjectsPage();
    window.scrollTo(0, 0);
  } catch (err) {
    if (seq === state.routeSeq) setPageContent(errorState(err.message));
  }
}

function projectCardHTML(p) {
  const pct = projectFillPercent(p);
  const matched = (p.matched_needed || []).map((s) => s.toLowerCase());
  const owner = p.owner || { name: 'Student' };
  let tag = '';
  if (p.my_status === 'owner') tag = `<span class="match-tag" style="color:#c4b5fd">You lead</span>`;
  else if (p.my_status === 'pending') tag = `<span class="match-tag" style="color:#fde68a">Application pending</span>`;
  else if (p.my_status === 'member') tag = `<span class="match-tag" style="color:#6ee7b7">On the team</span>`;
  else if (p.match_score > 0) tag = `<span class="match-tag">${p.match_score}% skill match</span>`;

  return `<article class="glass project-card" data-open-project="${p.id}" tabindex="0" role="button" aria-label="View project ${esc(p.title)}">
    <div class="proj-top">
      <span class="proj-cat">${esc(p.category)}</span>
      ${statusPill(p.status)}
    </div>
    <h3 class="proj-title">${esc(p.title)}</h3>
    <p class="proj-desc">${esc(p.description)}</p>
    <div class="proj-skills">
      <span class="skill-group-label" style="width:100%;margin-bottom:1px">Looking for</span>
      ${(p.skills_needed || []).slice(0, 5).map((s) => skillChip(s, matched.includes(s.toLowerCase()) ? 'green' : 'learn')).join('')}
    </div>
    <div class="proj-foot">
      <div class="proj-progress-top">
        <span><b>${p.member_count}</b> / ${p.team_size} teammates</span>
        <span>${pct}% filled</span>
      </div>
      <div class="proj-progress-bar"><span style="width:${pct}%"></span></div>
      <div class="proj-bottom">
        ${avatarHTML(owner, 'xs')}
        <span style="font-size:.75rem;color:#cbd5f5;font-weight:500">${esc(owner.name || 'Student')}</span>
        <span class="deadline">${icon('clock')} ${p.deadline ? esc(fmtProjectDeadline(p.deadline, { month: 'short', day: 'numeric' })) : 'Flexible'}</span>
        ${tag}
      </div>
    </div>
  </article>`;
}

function projectsGridInnerHTML() {
  const list = state.projects.list || [];
  const f = state.projects.filters;
  if (!list.length) {
    const filtered = f.q || f.category || f.status;
    return `<div style="grid-column:1/-1" class="glass card">${emptyState(
      filtered ? 'search' : 'folder',
      filtered ? 'No projects match those filters' : 'No projects yet',
      filtered ? 'Try a different keyword, category or status — or reset the filters to browse every project.' : 'Be the first to launch a project. Describe what you want to build and the skills you need, and teammates will apply.',
      filtered
        ? `<button class="btn btn-outline btn-sm" type="button" onclick="resetProjectsFilters()">${icon('refresh')} Reset filters</button>`
        : `<button class="btn btn-primary btn-sm" type="button" data-new-project>${icon('plus')} Launch a project</button>`
    )}</div>`;
  }
  return list.map(projectCardHTML).join('');
}

function projectsCountInnerHTML() {
  const f = state.projects.filters;
  const n = (state.projects.list || []).length;
  const parts = [];
  if (f.q) parts.push(`“${esc(f.q)}”`);
  if (f.category) parts.push(esc(f.category));
  if (f.status) parts.push(esc((PROJECT_STATUS_OPTIONS.find((x) => x[0] === f.status) || [])[1] || f.status));
  return `<b>${n}</b> project${n === 1 ? '' : 's'}${parts.length ? ` matching ${parts.join(' · ')}` : ''}`;
}

function projectsPageHTML() {
  const f = state.projects.filters;
  const cats = [...new Set([...(state.projects.categories || []), ...(f.category ? [f.category] : [])])];
  const hasFilters = !!(f.q || f.category || f.status);
  return `
  <div class="page-head">
    <div>
      <div class="eyebrow-sm">Project Hub</div>
      <h1>Build something real, together</h1>
      <p class="page-sub">Find student projects that need your skills, apply with a short pitch, or launch your own idea and let the right teammates find you.</p>
    </div>
    <div class="page-actions">
      <button class="btn btn-primary" type="button" data-new-project>${icon('plus')} New project</button>
    </div>
  </div>

  <div class="info-banner">
    <span class="info-banner-icon">${icon('rocket')}</span>
    <div class="info-banner-text"><b>From idea to team in minutes:</b> post a project, list the skills you need, then review applications and accept your teammates.</div>
    <div class="info-banner-steps">
      <span><span class="num">1</span> Discover</span>
      <span><span class="num">2</span> Apply</span>
      <span><span class="num">3</span> Get accepted</span>
      <span><span class="num">4</span> Build</span>
    </div>
  </div>

  <div class="glass projects-toolbar">
    <div class="explore-search">
      ${icon('search')}
      <input type="search" id="proj-q" value="${esc(f.q)}" placeholder="Search projects, skills or owners…" aria-label="Search projects" autocomplete="off">
    </div>
    <select class="select" id="proj-category" aria-label="Filter by category">
      <option value="">All categories</option>
      ${cats.map((c) => `<option value="${esc(c)}" ${f.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
    </select>
    <select class="select" id="proj-status" aria-label="Filter by status">
      ${PROJECT_STATUS_OPTIONS.map(([v, label]) => `<option value="${v}" ${f.status === v ? 'selected' : ''}>${esc(label)}</option>`).join('')}
    </select>
    <button class="btn btn-ghost btn-sm ${hasFilters ? '' : 'hidden'}" type="button" id="proj-clear">${icon('refresh')} Reset</button>
  </div>

  <div class="result-bar">
    <span id="projects-count">${projectsCountInnerHTML()}</span>
    <span style="display:inline-flex;align-items:center;gap:6px">${icon('info', 'icon-sm')} Skill match is based on what you can teach</span>
  </div>
  <div class="projects-grid" id="projects-grid">${projectsGridInnerHTML()}</div>`;
}

function bindProjectsPage() {
  const qInput = $('#proj-q');
  const catSel = $('#proj-category');
  const statusSel = $('#proj-status');
  const debounced = debounce(() => {
    state.projects.filters.q = ($('#proj-q')?.value || '').trim();
    refreshProjectsList();
  }, 280);
  qInput?.addEventListener('input', debounced);
  catSel?.addEventListener('change', () => {
    state.projects.filters.category = catSel.value;
    refreshProjectsList();
  });
  statusSel?.addEventListener('change', () => {
    state.projects.filters.status = statusSel.value;
    refreshProjectsList();
  });
  $('#proj-clear')?.addEventListener('click', resetProjectsFilters);
}

function updateProjectsClearButton() {
  const f = state.projects.filters;
  $('#proj-clear')?.classList.toggle('hidden', !(f.q || f.category || f.status));
}

function resetProjectsFilters() {
  state.projects.filters = { q: '', category: '', status: '' };
  const q = $('#proj-q'); if (q) q.value = '';
  const c = $('#proj-category'); if (c) c.value = '';
  const s = $('#proj-status'); if (s) s.value = '';
  refreshProjectsList();
}

async function refreshProjectsList() {
  const token = ++projectsReqToken;
  const grid = $('#projects-grid');
  if (!grid) return;
  updateProjectsClearButton();
  grid.innerHTML = Array.from({ length: 6 }).map(() => `<div class="skeleton skeleton-card" style="height:310px"></div>`).join('');
  try {
    const data = await fetchProjectsData();
    if (token !== projectsReqToken || !$('#projects-grid')) return;
    applyProjectsData(data);
    $('#projects-grid').innerHTML = projectsGridInnerHTML();
    const count = $('#projects-count');
    if (count) count.innerHTML = projectsCountInnerHTML();
  } catch (err) {
    if (token !== projectsReqToken || !$('#projects-grid')) return;
    $('#projects-grid').innerHTML = `<div style="grid-column:1/-1">${emptyState('alert-circle', 'Could not load projects', err.message, `<button class="btn btn-outline btn-sm" type="button" onclick="refreshProjectsList()">${icon('refresh')} Retry</button>`)}</div>`;
  }
}

function refreshProjectsIfVisible() {
  if ($('#projects-grid')) refreshProjectsList();
}

/* --------------------------------------------------------------------------
   Project detail modal
   -------------------------------------------------------------------------- */
let projectModalCurrent = null;

async function openProjectModal(id) {
  const token = ++projectModalToken;
  projectModalCurrent = null;
  openModal(`<div class="page-loader" style="padding:64px 20px">${`<span class="spinner spinner-lg"></span><span>Loading project…</span>`}</div>`, { modalClass: 'modal-lg', focus: false });
  try {
    const data = await api(`/projects/${id}`);
    if (token !== projectModalToken || !$('.modal.modal-lg')) return;
    projectModalCurrent = data.project;
    openModal(projectDetailHTML(data.project), { modalClass: 'modal-lg', focus: false });
    bindProjectModalEvents();
  } catch (err) {
    if (token !== projectModalToken) return;
    openModal(modalShell({
      title: 'Project unavailable',
      size: 'modal-sm',
      body: `<p class="confirm-text">${esc(err.message)}</p>`,
      footer: `<button class="btn btn-outline" type="button" onclick="closeModal()">Close</button>`,
    }), { modalClass: 'modal-sm' });
  }
}

/* Repaint the open detail modal in place so actions don't replay the open animation or lose scroll. */
function renderProjectModal(p) {
  projectModalCurrent = p;
  const modal = $('.modal.modal-lg');
  if (!modal || !modal.querySelector('.project-detail-desc')) {
    openModal(projectDetailHTML(p), { modalClass: 'modal-lg', focus: false });
    bindProjectModalEvents();
    return;
  }
  modal.innerHTML = projectDetailHTML(p);
  modal.scrollTop = 0;
  bindProjectApplyForm(p);
}

function projectApplicationsHTML(p) {
  const apps = p.applications || [];
  if (!(p.is_owner || state.user?.role === 'admin')) return '';
  return `<div class="detail-section" id="project-applications">
    <h4>${icon('user-plus')} Applications <span class="count">${apps.length}</span></h4>
    ${apps.length ? apps.map((a) => `
      <div class="applicant-row">
        ${avatarHTML({ name: a.name, avatar_color: a.avatar_color, avatar_url: a.avatar_url }, 'sm')}
        <div class="applicant-info">
          <b><a href="#/profile/${a.id}" style="text-decoration:none;color:inherit">${esc(a.name)}</a></b>
          <div class="role-line">Applying as ${esc(a.role || 'Collaborator')}</div>
          ${(a.headline || a.university) ? `<div style="font-size:.7rem;color:var(--muted-2);margin-top:2px">${esc([a.headline, a.university].filter(Boolean).join(' · '))}</div>` : ''}
          ${a.message ? `<p>“${esc(a.message)}”</p>` : '<p>No pitch message included.</p>'}
        </div>
        <div class="applicant-actions">
          <button class="btn btn-success btn-sm" type="button" data-project-applicant="${a.id}" data-app-action="accept">${icon('check')} Accept</button>
          <button class="btn btn-danger btn-sm" type="button" data-project-applicant="${a.id}" data-app-action="decline">${icon('x')} Decline</button>
        </div>
      </div>`).join('') : `<p class="muted" style="font-size:.82rem;line-height:1.6">No pending applications right now. When someone applies, they will show up here for you to accept or decline.</p>`}
  </div>`;
}

function projectActionNoteHTML(p) {
  const myMember = (p.members || []).find((m) => Number(m.id) === Number(state.user?.id));
  if (p.my_status === 'member') {
    return `<div class="applied-note member">${icon('check-circle')} You're on this team${myMember?.role ? ` as <b>${esc(myMember.role)}</b>` : ''}. Coordinate with the lead and teammates to keep things moving.</div>`;
  }
  if (p.my_status === 'pending') {
    return `<div class="applied-note">${icon('clock')} Your application is pending review. The project lead will accept or decline it soon.</div>`;
  }
  if (p.is_owner) return '';
  if (p.status !== 'open') {
    return `<div class="applied-note">${icon('info')} This project is ${esc(String(p.status).replace('_', ' '))} and isn't accepting new applications right now.</div>`;
  }
  if ((p.member_count || 0) >= (p.team_size || 0)) {
    return `<div class="applied-note">${icon('users')} This team is currently full (${p.member_count}/${p.team_size}). Check back if a spot opens up.</div>`;
  }
  return `<div class="apply-box">
    <h4>Want to join this project?</h4>
    <p>Send a short pitch — tell ${esc((p.owner?.name || 'the lead').split(' ')[0])} what role you'd take on and why you're a great fit.</p>
    <div class="form-error" id="project-apply-error" role="alert">${icon('alert-circle')}<span></span></div>
    <form id="project-apply-form" novalidate>
      <div class="form-row">
        <div class="field">
          <label for="apply-role">Your role</label>
          <input class="input" type="text" id="apply-role" maxlength="50" placeholder="e.g. Frontend Developer" value="${esc((p.matched_needed || [])[0] ? `${p.matched_needed[0]} Contributor` : '')}" required>
        </div>
        <div class="field">
          <label for="apply-message">Short pitch <span class="optional">optional</span></label>
          <input class="input" type="text" id="apply-message" maxlength="500" placeholder="Relevant skills, experience or enthusiasm…">
        </div>
      </div>
      <button class="btn btn-primary btn-sm" type="submit" id="project-apply-submit">${icon('send')} Apply to join</button>
    </form>
  </div>`;
}

function projectDetailHTML(p) {
  const pct = projectFillPercent(p);
  const matched = (p.matched_needed || []).map((s) => s.toLowerCase());
  const owner = p.owner || { name: 'Student' };
  const members = p.members || [];
  const isOwner = !!p.is_owner;

  const ownerControls = isOwner ? `<div class="owner-controls">
    <span style="font-size:.72rem;color:var(--muted);width:100%">Project lead controls</span>
    ${p.status !== 'in_progress' ? `<button class="btn btn-outline btn-sm" type="button" data-project-status="in_progress">${icon('play')} Mark in progress</button>` : ''}
    ${p.status !== 'completed' ? `<button class="btn btn-success btn-sm" type="button" data-project-status="completed">${icon('check-circle')} Mark completed</button>` : ''}
    ${p.status !== 'open' ? `<button class="btn btn-outline btn-sm" type="button" data-project-status="open">${icon('refresh')} Reopen for applications</button>` : ''}
  </div>` : '';

  return `
  <div class="modal-head">
    <div>
      <div class="project-detail-top">
        ${statusPill(p.status)}
        <span class="chip chip-purple">${esc(p.category)}</span>
        ${isOwner ? `<span class="chip chip-green">${icon('graduation-cap')} You lead</span>` : ''}
      </div>
      <h2>${esc(p.title)}</h2>
      <p>Led by ${esc(owner.name || 'Student')} · Posted ${esc(timeAgo(p.created_at) || 'recently')}${p.deadline ? ` · Due ${esc(fmtProjectDeadline(p.deadline, { month: 'short', day: 'numeric' }))}` : ''}</p>
    </div>
    <button class="modal-close" type="button" onclick="closeModal()" aria-label="Close">${icon('x')}</button>
  </div>
  <div class="modal-body">
    <p class="project-detail-desc">${esc(p.description)}</p>

    <div class="detail-meta-grid">
      <div class="detail-meta"><span>Team</span><b>${p.member_count} / ${p.team_size} filled · ${pct}%</b></div>
      <div class="detail-meta"><span>Deadline</span><b>${p.deadline ? esc(fmtProjectDeadline(p.deadline, { month: 'short', day: 'numeric' })) : 'Flexible'}</b></div>
      <div class="detail-meta"><span>Your skill match</span><b style="color:var(--cyan-2)">${p.match_score}%${(p.matched_needed || []).length ? ` · ${esc(p.matched_needed.slice(0, 2).join(', '))}` : ''}</b></div>
    </div>

    <div class="detail-section">
      <h4>${icon('sparkles')} Skills needed</h4>
      <div class="flex-wrap">
        ${(p.skills_needed || []).length ? p.skills_needed.map((s) => skillChip(s, matched.includes(s.toLowerCase()) ? 'green' : 'learn')).join('') : `<span class="muted" style="font-size:.82rem">Open to all skills</span>`}
      </div>
      ${(p.matched_needed || []).length ? `<p class="muted" style="font-size:.74rem;margin-top:8px;line-height:1.55">${icon('check-circle', 'icon-sm')} Green skills overlap with what you can teach — mention them in your pitch.</p>` : ''}
    </div>

    <div class="detail-section">
      <h4>${icon('users')} Team <span class="count">${p.member_count} / ${p.team_size}</span></h4>
      <div class="team-list">
        ${members.map((m) => `<span class="team-chip">${avatarHTML(m, 'xs')}<b>${esc(m.name)}</b><span>${esc(m.role || 'Member')}${Number(m.id) === Number(p.owner_id) && !/lead|founder|owner/i.test(m.role || '') ? ' · Lead' : ''}</span></span>`).join('')}
      </div>
    </div>

    ${projectApplicationsHTML(p)}
    ${projectActionNoteHTML(p)}
    ${ownerControls}
  </div>
  <div class="modal-foot">
    <span style="margin-right:auto;font-size:.75rem;color:var(--muted);display:inline-flex;align-items:center;gap:6px">${icon('clock', 'icon-sm')} ${p.pending_count ? `${p.pending_count} pending application${p.pending_count === 1 ? '' : 's'}` : (isOwner ? 'No pending applications' : 'Applications are reviewed by the lead')}</span>
    <button class="btn btn-outline" type="button" onclick="closeModal()">Close</button>
  </div>`;
}

function bindProjectModalEvents() {
  const modal = $('.modal.modal-lg');
  if (!modal) return;
  modal.addEventListener('click', (e) => {
    const p = projectModalCurrent;
    if (!p) return;
    const appBtn = e.target.closest('[data-app-action]');
    if (appBtn) {
      respondToProjectApplication(p, Number(appBtn.dataset.projectApplicant), appBtn.dataset.appAction, appBtn);
      return;
    }
    const statusBtn = e.target.closest('[data-project-status]');
    if (statusBtn) {
      updateProjectStatusFromModal(p, statusBtn.dataset.projectStatus, statusBtn);
    }
  });
  if (projectModalCurrent) bindProjectApplyForm(projectModalCurrent);
}

function bindProjectApplyForm(p) {
  const form = $('#project-apply-form');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorBox = $('#project-apply-error');
    hideFormError(errorBox);
    const role = ($('#apply-role')?.value || '').trim();
    const message = ($('#apply-message')?.value || '').trim();
    if (role.length < 2) { showFormError(errorBox, 'Tell the lead what role you want to take on.'); return; }
    const btn = $('#project-apply-submit');
    const original = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner"></span> Sending…`;
    try {
      const res = await api(`/projects/${p.id}/apply`, { method: 'POST', body: { role, message } });
      showToast(res.message || 'Application sent!', 'success');
      p.my_status = 'pending';
      p.pending_count = (p.pending_count || 0) + 1;
      renderProjectModal(p);
      refreshProjectsIfVisible();
    } catch (err) {
      showFormError(errorBox, err.message);
      btn.disabled = false;
      btn.innerHTML = original;
    }
  });
}

async function respondToProjectApplication(p, applicantId, action, btn) {
  setBtnLoading(btn, action === 'accept' ? 'Accepting…' : 'Declining…');
  try {
    const res = await api(`/projects/${p.id}/applications/${applicantId}/respond`, { method: 'POST', body: { action } });
    showToast(res.message || 'Application updated.', 'success');
    renderProjectModal(res.project);
    refreshProjectsIfVisible();
    refreshMe();
  } catch (err) {
    showToast(err.message, 'error');
    resetBtn(btn);
  }
}

async function updateProjectStatusFromModal(p, status, btn) {
  if (status === 'completed') {
    const ok = await confirmDialog({
      title: 'Mark project as completed?',
      text: 'Celebrate the finish! The project will move out of "Open" and stay in your portfolio and your teammates\' profiles.',
      confirmText: 'Mark completed',
      danger: false,
    });
    if (!ok) return;
  } else if (status === 'open' && p.status !== 'open') {
    const ok = await confirmDialog({
      title: 'Reopen this project?',
      text: 'The project will start accepting new applications again.',
      confirmText: 'Reopen project',
      danger: false,
    });
    if (!ok) return;
  }
  setBtnLoading(btn, 'Updating…');
  try {
    const res = await api(`/projects/${p.id}/status`, { method: 'POST', body: { status } });
    showToast(res.message || 'Project updated.', 'success');
    renderProjectModal(res.project);
    refreshProjectsIfVisible();
  } catch (err) {
    showToast(err.message, 'error');
    resetBtn(btn);
  }
}

/* --------------------------------------------------------------------------
   Create project modal
   -------------------------------------------------------------------------- */
function openCreateProjectModal() {
  const categories = [...new Set([...PROJECT_CATEGORIES, ...(state.projects.categories || [])])];
  openModal(modalShell({
    title: 'Launch a new project',
    subtitle: 'Describe your idea and the skills you need. Teammates can apply right away.',
    size: 'modal-lg',
    body: `
      <div class="form-error" id="new-project-error" role="alert">${icon('alert-circle')}<span></span></div>
      <form id="new-project-form" novalidate>
        <div class="form-row">
          <div class="field">
            <label for="np-title">Project title</label>
            <input class="input" type="text" id="np-title" maxlength="90" placeholder="e.g. CampusNest – Student Housing Finder" required>
          </div>
          <div class="field">
            <label for="np-category">Category</label>
            <select class="select" id="np-category">
              ${categories.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="field">
          <label for="np-desc">Description <span class="optional">at least 20 characters</span></label>
          <textarea class="textarea" id="np-desc" maxlength="1200" placeholder="What are you building? Who is it for? What does success look like, and what kind of teammates do you want?"></textarea>
        </div>
        <div class="field">
          <label>Skills you need <span class="optional">1–10 skills</span></label>
          <div class="skill-picker" id="np-skills"></div>
          <span class="hint">These power the skill-match score students see on your project card.</span>
        </div>
        <div class="form-row-3">
          <div class="field">
            <label for="np-team">Team size <span class="optional">2–12</span></label>
            <input class="input" type="number" id="np-team" min="2" max="12" step="1" value="4">
          </div>
          <div class="field">
            <label for="np-deadline">Target deadline</label>
            <input class="input" type="date" id="np-deadline" value="${defaultDeadline()}">
          </div>
          <div class="field">
            <label>Posting as</label>
            <input class="input" type="text" value="${esc(state.user?.name || 'You')} · Project Lead" disabled style="opacity:.65">
          </div>
        </div>
      </form>`,
    footer: `<button class="btn btn-outline" type="button" onclick="closeModal()">Cancel</button>
             <button class="btn btn-primary" type="submit" form="new-project-form" id="new-project-submit">${icon('rocket')} Launch project</button>`,
  }));

  const picker = mountSkillPicker('#np-skills', { variant: 'teach', max: 10, placeholder: 'e.g. React, UI/UX Design, Python…' });
  const errorBox = $('#new-project-error');
  const submitBtn = $('#new-project-submit');
  const original = submitBtn.innerHTML;

  $('#new-project-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideFormError(errorBox);
    const payload = {
      title: $('#np-title').value.trim(),
      category: $('#np-category').value,
      description: $('#np-desc').value.trim(),
      skills_needed: picker.getValue(),
      team_size: Number($('#np-team').value),
      deadline: $('#np-deadline').value || null,
    };
    if (payload.title.length < 4) { showFormError(errorBox, 'Give your project a clear title (at least 4 characters).'); return; }
    if (payload.description.length < 20) { showFormError(errorBox, 'Describe your project in at least 20 characters so teammates know what they are joining.'); return; }
    if (!payload.skills_needed.length) { showFormError(errorBox, 'Add at least one skill you are looking for.'); return; }
    if (!Number.isInteger(payload.team_size) || payload.team_size < 2 || payload.team_size > 12) { showFormError(errorBox, 'Team size should be between 2 and 12.'); return; }

    submitBtn.disabled = true;
    submitBtn.innerHTML = `<span class="spinner"></span> Launching…`;
    try {
      const res = await api('/projects', { method: 'POST', body: payload });
      closeModal();
      showToast(res.message || 'Project is live!', 'success');
      refreshMe();
      if (parseRoute().path === '/projects') await refreshProjectsList();
      else navigate('/projects');
    } catch (err) {
      showFormError(errorBox, err.message);
      submitBtn.disabled = false;
      submitBtn.innerHTML = original;
    }
  });
  setTimeout(() => $('#np-title')?.focus({ preventScroll: true }), 80);
}
