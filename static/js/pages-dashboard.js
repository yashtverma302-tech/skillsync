/* SkillSync — Dashboard, Explore and AI Matches pages */

function greetingWord() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function activityIconType(type) {
  const map = { session: 'video', project: 'folder', review: 'star', badge: 'award', room: 'users', signup: 'user-plus', admin: 'shield' };
  return map[type] || 'activity';
}

function activityFeedHTML(feed) {
  if (!feed || !feed.length) return `<p class="muted" style="font-size:.84rem">No activity yet — book a session to get things moving.</p>`;
  return `<div class="activity-list">${feed.map((a) => `
    <div class="activity-item">
      <span class="activity-icon ${esc(a.type || '')}">${icon(activityIconType(a.type))}</span>
      <div class="activity-text">${esc(a.text)}</div>
      <span class="activity-time">${esc(a.time_label || timeAgo(a.created_at))}</span>
    </div>`).join('')}</div>`;
}

/* ==========================================================================
   Dashboard
   ========================================================================== */
async function showDashboard(seq) {
  mountShell('dashboard', pageLoader('Preparing your dashboard…'));
  try {
    const data = await api('/dashboard');
    if (seq !== state.routeSeq) return;
    if (data.user) { state.user = data.user; updateShellUser(); }
    setPageContent(dashboardHTML(data));
    window.scrollTo(0, 0);
  } catch (err) {
    if (seq === state.routeSeq) setPageContent(errorState(err.message));
  }
}

function dashboardHTML(data) {
  const u = data.user;
  const stats = data.stats || {};
  const top = (data.matches || [])[0];
  const weeklyTotal = (data.activity_series || []).reduce((sum, d) => sum + (d.count || 0), 0);
  const firstName = String(u.name || 'there').split(' ')[0];

  const statCards = [
    { icon: 'sparkles', label: 'AI matches', value: stats.matches ?? 0, sub: 'Strong fits ≥ 60%', bg: 'rgba(124,58,237,.16)', color: '#c4b5fd', border: 'rgba(139,92,246,.28)' },
    { icon: 'calendar', label: 'Upcoming sessions', value: stats.upcoming_sessions ?? 0, sub: 'Booked or open to join', bg: 'rgba(34,211,238,.12)', color: '#67e8f9', border: 'rgba(34,211,238,.26)' },
    { icon: 'check-circle', label: 'Completed sessions', value: stats.completed_sessions ?? 0, sub: Number(stats.rating || 0) > 0 ? `★ ${Number(stats.rating).toFixed(1)} avg rating` : 'Complete one to get rated', bg: 'rgba(52,211,153,.12)', color: '#6ee7b7', border: 'rgba(52,211,153,.26)' },
    { icon: 'coins', label: 'Credit balance', value: stats.credits ?? 0, sub: 'Teach to earn, learn to spend', bg: 'rgba(251,191,36,.12)', color: '#fde68a', border: 'rgba(251,191,36,.26)' },
  ].map((s) => `
    <div class="glass stat-card">
      <span class="stat-icon" style="--si-bg:${s.bg};--si-color:${s.color};--si-border:${s.border};background:${s.bg};color:${s.color};border-color:${s.border}">${icon(s.icon)}</span>
      <div>
        <div class="stat-value">${s.value}</div>
        <div class="stat-label"><b style="color:#cbd5f5;font-weight:600">${esc(s.label)}</b> · ${esc(s.sub)}</div>
      </div>
    </div>`).join('');

  const matchHero = top ? `
    <section class="glass match-hero">
      ${ringHTML(top.match_score)}
      <div class="match-info">
        <div class="match-hero-meta">${icon('sparkles')} Top AI match for you</div>
        <h2>${esc(top.name)} ${verifyIcon(top)}</h2>
        <div class="sub">${esc([top.headline, top.university].filter(Boolean).join(' · '))}</div>
        ${(top.reasons || []).length ? `<div class="match-reasons">${top.reasons.slice(0, 3).map((r) => `<span class="reason-pill">${icon('zap')} ${esc(r)}</span>`).join('')}</div>` : ''}
        <div class="skill-exchange">
          ${(top.matched_teach || []).length ? `<span class="x-label">You learn</span>${top.matched_teach.slice(0, 2).map((s) => skillChip(s, 'teach')).join('')}` : ''}
          ${(top.matched_teach || []).length && (top.matched_learn || []).length ? `<span class="swap-arrow">${icon('swap')}</span>` : ''}
          ${(top.matched_learn || []).length ? `<span class="x-label">You teach</span>${top.matched_learn.slice(0, 2).map((s) => skillChip(s, 'learn')).join('')}` : ''}
        </div>
      </div>
      <div class="match-actions">
        <a class="btn btn-primary btn-sm" href="#/profile/${top.id}">View profile ${icon('arrow-right')}</a>
        <button class="btn btn-ghost btn-sm" type="button" data-message-user="${top.id}">${icon('message-square')} Message</button>
        <button class="btn btn-outline btn-sm" type="button" data-book-guest="${top.id}" data-guest-name="${esc(top.name)}" data-skill="${esc((top.matched_learn || [])[0] || '')}">${icon('calendar-plus')} Book session</button>
      </div>
    </section>` : `
    <section class="glass card">${emptyState('sparkles', 'No matches yet', 'Add a few more skills you want to learn and we will find your best swaps.', `<a class="btn btn-primary btn-sm" href="#/profile">Edit my skills</a>`)}</section>`;

  const upcoming = (data.upcoming_sessions || []).slice(0, 4);
  const upcomingHTML = upcoming.length ? upcoming.map((s) => {
    const d = parseDate(s.scheduled_at);
    const month = d ? d.toLocaleDateString(undefined, { month: 'short' }) : '—';
    const day = d ? d.getDate() : '--';
    const role = s.is_host ? 'Hosting' : (s.is_guest ? 'Learning' : 'Open session');
    return `<a class="upcoming-item" href="#/sessions" style="text-decoration:none">
      <div class="date-box"><span>${esc(month)}</span><b>${day}</b></div>
      <div class="upcoming-info">
        <h4>${esc(s.title)}</h4>
        <div class="upcoming-meta">
          ${s.status === 'live' ? statusPill('live') : `<span>${esc(fmtTime(s.scheduled_at))}</span>`}
          <span class="sep"></span><span>${s.duration_minutes} min</span>
          <span class="sep"></span><span>${esc(role)}</span>
          <span class="sep"></span><span>${s.credits} cr</span>
        </div>
      </div>
      <span class="go">${icon('chevron-right')}</span>
    </a>`;
  }).join('') : emptyState('calendar', 'Nothing scheduled', 'Book a session with a match or join an open one.', `<button class="btn btn-primary btn-sm" type="button" data-book-session>${icon('calendar-plus')} Book a session</button>`);

  const reco = (data.recommended_projects || []).slice(0, 3);
  const recoHTML = reco.length ? reco.map((p) => `
    <button class="reco-item" type="button" data-open-project="${p.id}">
      <span class="reco-icon">${icon('folder')}</span>
      <span class="reco-info">
        <h4>${esc(p.title)}</h4>
        <span>${esc(p.category)} · ${p.member_count}/${p.team_size} teammates · ${(p.skills_needed || []).slice(0, 2).map(esc).join(', ')}</span>
      </span>
      <span class="reco-match" title="Project match">${p.match_score}%</span>
    </button>`).join('') : emptyState('folder', 'No open projects', 'Launch your own project and invite teammates.', `<button class="btn btn-primary btn-sm" type="button" data-new-project>${icon('plus')} New project</button>`);

  const convs = (data.recent_conversations || []).slice(0, 4);
  const convHTML = convs.length ? convs.map((c) => {
    const o = c.other_user || { name: 'Student' };
    const last = c.last_message;
    const preview = last ? `${last.is_mine ? 'You: ' : ''}${last.content}` : 'Start the conversation';
    return `<a class="conv-mini" href="#/messages/${c.id}" style="text-decoration:none">
      ${avatarHTML(o, 'md', { online: true })}
      <span class="conv-mini-text">
        <span class="conv-mini-top"><b>${esc(o.name)}</b><span>${esc(shortMessageTime(c.updated_at || c.created_at))}</span></span>
        <span class="conv-mini-last ${c.unread_count ? 'unread' : ''}" style="display:block">${esc(preview)}</span>
      </span>
      ${c.unread_count ? `<span class="unread-pill">${c.unread_count}</span>` : ''}
    </a>`;
  }).join('') : emptyState('message-square', 'No messages yet', 'Say hi to a match to start a conversation.', `<a class="btn btn-primary btn-sm" href="#/matches">See matches</a>`);

  const badges = (u.badges || []);
  const badgesHTML = badges.length
    ? `<div class="badge-mini-grid">${badges.slice(0, 8).map((b) => `<span class="badge-mini" title="${esc(b.name)} — ${esc(b.description)}" style="background:${hexToRgba(b.color || '#7C3AED', 0.16)};border:1px solid ${hexToRgba(b.color || '#7C3AED', 0.34)};color:${esc(b.color || '#c4b5fd')}">${icon(b.icon)}</span>`).join('')}</div>
       <div class="badge-progress-text"><b>${badges.length}</b> badge${badges.length === 1 ? '' : 's'} earned · <a href="#/credits" style="color:var(--cyan-2)">see all</a></div>`
    : `<p class="muted" style="font-size:.84rem;line-height:1.6">No badges yet. Complete sessions, keep streaks and join projects to unlock them.</p>
       <div style="margin-top:10px"><a class="btn btn-outline btn-sm" href="#/credits">${icon('award')} View badge collection</a></div>`;

  return `
  <div class="page-head">
    <div>
      <div class="eyebrow-sm">Dashboard</div>
      <h1>${greetingWord()}, ${esc(firstName)} 👋</h1>
      <p class="page-sub">Here's your learning momentum — your best match, upcoming sessions and what the community is building right now.</p>
    </div>
    <div class="page-actions">
      <a class="btn btn-outline" href="#/matches">${icon('sparkles')} Find a match</a>
      <button class="btn btn-primary" type="button" data-book-session>${icon('calendar-plus')} Book a session</button>
    </div>
  </div>

  <div class="stats-grid">${statCards}</div>

  <div class="dash-layout">
    <div class="dash-main">
      ${matchHero}

      <div class="two-col">
        <section class="glass card">
          <div class="card-head">
            <h3>${icon('calendar')} Upcoming sessions</h3>
            <a class="card-link" href="#/sessions">View all ${icon('arrow-right')}</a>
          </div>
          ${upcomingHTML}
        </section>
        <section class="glass card">
          <div class="card-head">
            <h3>${icon('folder')} Projects picked for you</h3>
            <a class="card-link" href="#/projects">Project Hub ${icon('arrow-right')}</a>
          </div>
          <div class="reco-list">${recoHTML}</div>
        </section>
      </div>

      <section class="glass card">
        <div class="card-head">
          <h3>${icon('trending-up')} Your momentum</h3>
          <span class="card-link" style="cursor:default">Last 7 days</span>
        </div>
        <div class="chart-summary"><b>${weeklyTotal}</b><span>learning actions this week — messages, sessions, reviews and joins</span></div>
        ${areaChartHTML(data.activity_series || [])}
      </section>
    </div>

    <aside class="dash-rail">
      <section class="glass card">
        <div class="card-head">
          <h3>${icon('message-square')} Recent messages</h3>
          <a class="card-link" href="#/messages">Inbox ${icon('arrow-right')}</a>
        </div>
        ${convHTML}
      </section>

      <section class="glass card">
        <div class="card-head">
          <h3>${icon('award')} Badges</h3>
          <span class="card-link" style="cursor:default">${badges.length} earned</span>
        </div>
        ${badgesHTML}
      </section>

      <section class="glass card">
        <div class="card-head">
          <h3>${icon('activity')} Community activity</h3>
        </div>
        ${activityFeedHTML(data.activity_feed || [])}
      </section>
    </aside>
  </div>`;
}

/* ==========================================================================
   Explore
   ========================================================================== */
let exploreReqToken = 0;

async function showExplore(seq, query = {}) {
  const ex = state.explore;
  ex.q = query.q || '';
  ex.skill = query.skill || '';
  ex.sort = query.sort || ex.sort || 'match';
  mountShell('explore', pageLoader('Finding students…'));
  try {
    const params = new URLSearchParams({ sort: ex.sort });
    if (ex.q) params.set('q', ex.q);
    if (ex.skill) params.set('skill', ex.skill);
    const data = await api('/users?' + params.toString());
    if (seq !== state.routeSeq) return;
    ex.users = data.users || [];
    ex.popular = data.popular_skills || [];
    setPageContent(exploreHTML(data));
    bindExplore();
    window.scrollTo(0, 0);
  } catch (err) {
    if (seq === state.routeSeq) setPageContent(errorState(err.message));
  }
}

function exploreChipsHTML(popular, activeSkill) {
  const list = (popular || []).slice(0, 12);
  const chip = (name, label) => `<button type="button" class="filter-chip ${activeSkill === name ? 'active' : ''}" data-explore-skill="${esc(name)}">${esc(label || name)}</button>`;
  return `${chip('', 'All skills')}${list.map((p) => chip(p.name, `${p.name} · ${p.count}`)).join('')}`;
}

function studentCardHTML(u) {
  const teach = (u.teach_skills || []).slice(0, 4);
  const learn = (u.learn_skills || []).slice(0, 4);
  return `<article class="glass student-card">
    <div class="student-top">
      ${avatarHTML(u, 'lg', { online: true })}
      <div style="flex:1;min-width:0">
        <div class="student-name-row"><b>${esc(u.name)}</b>${verifyIcon(u)}</div>
        <div class="student-sub">${esc([u.year, u.major, u.university].filter(Boolean).join(' · ') || 'SkillSync student')}</div>
      </div>
      <span class="match-pill" title="AI match score">${u.match_score}% match</span>
    </div>
    <p class="student-headline">${esc(u.headline || 'Curious learner exploring new skills on SkillSync.')}</p>
    <div>
      <span class="skill-group-label">Can teach</span>
      <div class="skill-row">${teach.length ? teach.map((s) => skillChip(s, 'teach')).join('') : '<span class="muted" style="font-size:.76rem">Not listed yet</span>'}</div>
    </div>
    <div>
      <span class="skill-group-label">Wants to learn</span>
      <div class="skill-row">${learn.length ? learn.map((s) => skillChip(s, 'learn')).join('') : '<span class="muted" style="font-size:.76rem">Not listed yet</span>'}</div>
    </div>
    <div class="student-foot">
      ${ratingInline(u.rating, u.rating_count)}
      <span class="credits-mini">${icon('coins')} ${u.credits}</span>
      <span class="spacer"></span>
      <a class="btn btn-outline btn-sm" href="#/profile/${u.id}">Profile</a>
      <button class="btn btn-ghost btn-sm" type="button" data-message-user="${u.id}">${icon('message-square')} Message</button>
    </div>
  </article>`;
}

function studentCardsHTML(users) {
  if (!users || !users.length) {
    return `<div style="grid-column:1/-1" class="glass card">${emptyState('search', 'No students match those filters', 'Try a different skill, broaden your search, or clear the filters to see everyone.', `<button class="btn btn-outline btn-sm" type="button" data-explore-clear>${icon('refresh')} Clear filters</button>`)}</div>`;
  }
  return users.map(studentCardHTML).join('');
}

function exploreHTML(data) {
  const ex = state.explore;
  const sortOptions = [
    ['match', 'Best AI match'], ['rating', 'Highest rated'], ['credits', 'Most credits'], ['newest', 'Newest members'], ['name', 'Name A–Z'],
  ];
  const activeLabel = [ex.q ? `“${ex.q}”` : '', ex.skill || ''].filter(Boolean).join(' · ');
  return `
  <div class="page-head">
    <div>
      <div class="eyebrow-sm">Explore</div>
      <h1>Find your next skill partner</h1>
      <p class="page-sub">Browse students across campuses, filter by the skill you want to learn and sort by AI match score. Every profile shows what they teach and what they want to learn.</p>
    </div>
    <div class="page-actions">
      <a class="btn btn-outline" href="#/matches">${icon('sparkles')} See my top matches</a>
    </div>
  </div>

  <div class="glass explore-toolbar">
    <div class="explore-search-row">
      <div class="explore-search">
        ${icon('search')}
        <input type="search" id="explore-q" value="${esc(ex.q)}" placeholder="Search by name, skill, university or interest…" aria-label="Search students" autocomplete="off">
      </div>
      <select class="select" id="explore-sort" aria-label="Sort students">
        ${sortOptions.map(([v, label]) => `<option value="${v}" ${ex.sort === v ? 'selected' : ''}>Sort: ${esc(label)}</option>`).join('')}
      </select>
    </div>
    <div class="filter-chips" id="explore-chips">
      ${exploreChipsHTML(data.popular_skills || [], ex.skill)}
    </div>
  </div>

  <div class="result-bar">
    <span id="explore-count"><b>${data.total ?? 0}</b> student${(data.total ?? 0) === 1 ? '' : 's'} found${activeLabel ? ` for ${esc(activeLabel)}` : ''}</span>
    <span style="display:inline-flex;align-items:center;gap:6px">${icon('info', 'icon-sm')} Match scores are personalised to your teach &amp; learn skills</span>
  </div>
  <div class="student-grid" id="explore-grid">${studentCardsHTML(data.users)}</div>`;
}

function bindExplore() {
  const qInput = $('#explore-q');
  const sortSel = $('#explore-sort');
  const chips = $('#explore-chips');

  const debounced = debounce(() => {
    state.explore.q = ($('#explore-q')?.value || '').trim();
    refreshExploreResults();
  }, 280);
  qInput?.addEventListener('input', debounced);

  sortSel?.addEventListener('change', () => {
    state.explore.sort = sortSel.value;
    refreshExploreResults();
  });

  chips?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-explore-skill]');
    if (!btn) return;
    const skill = btn.dataset.exploreSkill || '';
    state.explore.skill = state.explore.skill === skill ? '' : skill;
    $$('.filter-chip', chips).forEach((c) => c.classList.toggle('active', c.dataset.exploreSkill === state.explore.skill));
    refreshExploreResults();
  });
}

function clearExploreFilters() {
  state.explore.q = '';
  state.explore.skill = '';
  const q = $('#explore-q'); if (q) q.value = '';
  $$('#explore-chips .filter-chip').forEach((c) => c.classList.toggle('active', c.dataset.exploreSkill === ''));
  refreshExploreResults();
}

async function refreshExploreResults() {
  const token = ++exploreReqToken;
  const grid = $('#explore-grid');
  const countEl = $('#explore-count');
  if (!grid) return;
  grid.innerHTML = Array.from({ length: 6 }).map(() => `<div class="skeleton skeleton-card" style="height:270px"></div>`).join('');
  const ex = state.explore;
  try {
    const params = new URLSearchParams({ sort: ex.sort });
    if (ex.q) params.set('q', ex.q);
    if (ex.skill) params.set('skill', ex.skill);
    const data = await api('/users?' + params.toString());
    if (token !== exploreReqToken || !$('#explore-grid')) return;
    ex.users = data.users || [];
    ex.popular = data.popular_skills || ex.popular;
    $('#explore-grid').innerHTML = studentCardsHTML(ex.users);
    const label = [ex.q ? `“${ex.q}”` : '', ex.skill || ''].filter(Boolean).join(' · ');
    if (countEl) countEl.innerHTML = `<b>${data.total ?? ex.users.length}</b> student${(data.total ?? 0) === 1 ? '' : 's'} found${label ? ` for ${esc(label)}` : ''}`;
    const chips = $('#explore-chips');
    if (chips) {
      chips.innerHTML = exploreChipsHTML(ex.popular, ex.skill);
    }
  } catch (err) {
    if (token !== exploreReqToken || !$('#explore-grid')) return;
    $('#explore-grid').innerHTML = `<div style="grid-column:1/-1">${emptyState('alert-circle', 'Could not load students', err.message, `<button class="btn btn-outline btn-sm" type="button" onclick="refreshExploreResults()">${icon('refresh')} Retry</button>`)}</div>`;
  }
}

/* ==========================================================================
   AI Matches
   ========================================================================== */
async function showMatches(seq) {
  mountShell('matches', pageLoader('Running the matching engine…'));
  try {
    const data = await api('/matches?limit=24');
    if (seq !== state.routeSeq) return;
    setPageContent(matchesHTML(data.matches || []));
    window.scrollTo(0, 0);
  } catch (err) {
    if (seq === state.routeSeq) setPageContent(errorState(err.message));
  }
}

function matchCardHTML(m) {
  const reasons = (m.reasons || []).slice(0, 3);
  const mt = m.matched_teach || [];
  const ml = m.matched_learn || [];
  return `<article class="glass match-card">
    <div class="match-card-head">
      ${avatarHTML(m, 'lg', { online: true })}
      <div class="who">
        <b>${esc(m.name)} ${verifyIcon(m)}</b>
        <span>${esc([m.year, m.major, m.university].filter(Boolean).join(' · ') || 'SkillSync student')}</span>
      </div>
      ${ringHTML(m.match_score, 'sm')}
    </div>
    ${reasons.length ? `<div class="reasons">${reasons.map((r) => `<span class="reason-pill">${icon('zap')} ${esc(r)}</span>`).join('')}</div>` : ''}
    ${(mt.length || ml.length) ? `<div class="exchange-box">
      ${mt.length ? `<div class="exchange-line"><span class="x-label">They teach</span><span class="chips">${mt.map((s) => skillChip(s, 'teach')).join('')}</span></div>` : ''}
      ${ml.length ? `<div class="exchange-line"><span class="x-label">They learn</span><span class="chips">${ml.map((s) => skillChip(s, 'learn')).join('')}</span></div>` : ''}
    </div>` : ''}
    <div class="match-card-foot">
      ${ratingInline(m.rating, m.rating_count)}
      <span class="credits-mini" style="font-size:.72rem;color:#fde68a;display:inline-flex;align-items:center;gap:3px">${icon('coins', 'icon-sm')} ${m.credits}</span>
      <a class="btn btn-outline btn-sm" href="#/profile/${m.id}">View profile</a>
      <button class="btn btn-primary btn-sm" type="button" data-message-user="${m.id}">${icon('message-square')} Message</button>
    </div>
  </article>`;
}

function matchesHTML(matches) {
  const top = matches[0];
  const rest = matches.slice(1);
  const hero = top ? `
    <section class="glass matches-hero">
      ${ringHTML(top.match_score)}
      <div>
        <div class="match-hero-meta">${icon('sparkles')} Your #1 skill swap right now</div>
        <h2>${esc(top.name)} ${verifyIcon(top)}</h2>
        <p class="sub">${esc(top.headline || 'A great complement to your skills.')} ${top.university ? `· ${esc(top.university)}` : ''}</p>
        <div class="match-reasons">
          ${(top.reasons || []).map((r) => `<span class="reason-pill">${icon('zap')} ${esc(r)}</span>`).join('')}
        </div>
        <div class="skill-exchange">
          ${(top.matched_teach || []).length ? `<span class="x-label">They teach</span>${top.matched_teach.map((s) => skillChip(s, 'teach')).join('')}` : ''}
          ${(top.matched_teach || []).length && (top.matched_learn || []).length ? `<span class="swap-arrow">${icon('swap')}</span>` : ''}
          ${(top.matched_learn || []).length ? `<span class="x-label">They learn from you</span>${top.matched_learn.map((s) => skillChip(s, 'learn')).join('')}` : ''}
        </div>
      </div>
      <div class="match-actions">
        <a class="btn btn-primary btn-sm" href="#/profile/${top.id}">View profile ${icon('arrow-right')}</a>
        <button class="btn btn-ghost btn-sm" type="button" data-message-user="${top.id}">${icon('message-square')} Message</button>
        <button class="btn btn-outline btn-sm" type="button" data-book-guest="${top.id}" data-guest-name="${esc(top.name)}" data-skill="${esc((top.matched_learn || [])[0] || '')}">${icon('calendar-plus')} Book session</button>
      </div>
    </section>` : '';

  const methods = `
    <div class="match-method">
      <div class="glass method-card"><span class="method-icon">${icon('target')}</span><div><b>Skill overlap</b><span>Exact skills on your learning list matched against what they teach — plus related-category near misses.</span></div></div>
      <div class="glass method-card"><span class="method-icon">${icon('swap')}</span><div><b>Two-way exchange</b><span>They want to learn something you can teach, so the swap works for both of you.</span></div></div>
      <div class="glass method-card"><span class="method-icon">${icon('trending-up')}</span><div><b>Trust & momentum</b><span>Ratings, verification and recent activity boost reliable, active peers.</span></div></div>
    </div>`;

  const grid = rest.length
    ? `<div class="section-row"><div><h2>More great matches</h2><p>Ranked by how well your teach and learn lists complement each other.</p></div></div>
       <div class="match-grid">${rest.map(matchCardHTML).join('')}</div>`
    : (top ? `<div class="glass card">${emptyState('users', 'That is everyone for now', 'Invite classmates or add more learning goals to discover new matches.')}</div>` : '');

  return `
  <div class="page-head">
    <div>
      <div class="eyebrow-sm">AI Matching</div>
      <h1>Your smartest skill swaps</h1>
      <p class="page-sub">Our matching engine weighs skill overlap, two-way exchange potential, ratings and momentum to score every student from 35 to 99. Here's who fits you best right now.</p>
    </div>
    <div class="page-actions">
      <a class="btn btn-outline" href="#/explore">${icon('compass')} Browse everyone</a>
    </div>
  </div>
  ${hero}
  ${methods}
  ${grid || (matches.length ? '' : `<div class="glass card">${emptyState('sparkles', 'No matches yet', 'Add skills you want to learn on your profile and we will find complementary peers.', `<a class="btn btn-primary btn-sm" href="#/profile">Update my skills</a>`)}</div>`)}`;
}
