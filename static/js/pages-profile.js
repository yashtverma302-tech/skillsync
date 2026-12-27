/* SkillSync — Profile page, edit profile modal, review modal */

async function showProfile(seq, userId) {
  mountShell('profile', pageLoader('Loading profile…'));
  const id = userId || state.user?.id;
  try {
    const data = await api(`/users/${id}`);
    if (seq !== state.routeSeq) return;
    setPageContent(profileHTML(data));
    bindProfile(data);
    window.scrollTo(0, 0);
  } catch (err) {
    if (seq === state.routeSeq) {
      setPageContent(errorState(err.status === 404 ? 'That student profile could not be found.' : err.message));
    }
  }
}

function profileHTML(data) {
  const u = data.user;
  const st = u.stats || {};
  const ps = data.profile_stats || {};
  const self = !!data.is_self;
  const isAdmin = u.role === 'admin';
  const match = data.match;
  const teach = u.teach_skills || [];
  const learn = u.learn_skills || [];
  const badges = u.badges || [];
  const projects = data.projects || [];
  const reviews = data.reviews || [];

  const ratingLabel = Number(u.rating || 0) > 0 ? `${Number(u.rating).toFixed(1)} ★` : 'New';
  const pstats = [
    { value: st.completed_sessions ?? 0, label: 'Completed sessions' },
    { value: st.hosted_sessions ?? 0, label: 'Sessions hosted' },
    { value: ps.projects ?? 0, label: 'Projects joined' },
    { value: ps.credits_earned ?? 0, label: 'Credits earned' },
    { value: ps.badges ?? badges.length, label: 'Badges earned' },
  ].map((s) => `<div class="pstat"><b>${s.value}</b><span>${esc(s.label)}</span></div>`).join('');

  let actions = '';
  if (self) {
    actions = `
      <button class="btn btn-primary" type="button" id="edit-profile-btn">${icon('edit')} Edit profile</button>
      <button class="btn btn-outline" type="button" data-book-session>${icon('calendar-plus')} Book a session</button>`;
  } else {
    const bookSkill = (match && match.matched_learn && match.matched_learn[0]) || learn[0] || '';
    actions = `
      <button class="btn btn-primary" type="button" data-message-user="${u.id}">${icon('message-square')} Message</button>
      <button class="btn btn-ghost" type="button" data-book-guest="${u.id}" data-guest-name="${esc(u.name)}" data-skill="${esc(bookSkill)}">${icon('calendar-plus')} Book session</button>
      ${data.has_reviewed
        ? `<span class="chip chip-green" style="padding:9px 12px">${icon('check')} Review submitted</span>`
        : `<button class="btn btn-outline" type="button" id="write-review-btn">${icon('star')} Write a review</button>`}`;
  }

  const meta = [];
  const edu = [u.year, u.major, u.university].filter(Boolean).join(' · ');
  if (edu) meta.push(`<span>${icon('graduation-cap')} ${esc(edu)}</span>`);
  if (u.location) meta.push(`<span>${icon('map-pin')} ${esc(u.location)}</span>`);
  if (u.availability) meta.push(`<span>${icon('clock')} ${esc(u.availability)}</span>`);
  if (u.created_at) meta.push(`<span>${icon('calendar')} Joined ${esc(fmtDate(u.created_at, { month: 'short', year: 'numeric' }))}</span>`);
  if (self && u.email) meta.push(`<span>${icon('mail')} ${esc(u.email)}</span>`);

  const presence = u.online
    ? `<span class="chip chip-green"><span class="dot" style="width:6px;height:6px;border-radius:50%;background:#34d399"></span> Online now</span>`
    : `<span class="chip chip-neutral">Active ${esc(shortMessageTime(u.last_seen) || 'recently')}</span>`;

  // Side: match or self-promo
  let matchSide = '';
  if (!self) {
    if (match) {
      const sc = match.match_score;
      const title = sc >= 80 ? 'Excellent match' : sc >= 65 ? 'Strong match' : sc >= 50 ? 'Good match' : 'Worth exploring';
      const reasons = (match.reasons || []).map((r) => `<div class="reason-pill" style="justify-content:flex-start">${icon('zap')} ${esc(r)}</div>`).join('');
      const mt = match.matched_teach || [];
      const ml = match.matched_learn || [];
      matchSide = `<section class="match-box">
        <div class="match-box-top">
          ${ringHTML(sc, 'sm')}
          <div><b>${esc(title)}</b><span>How you two complement each other</span></div>
        </div>
        <div class="reason-list">${reasons || `<div class="reason-pill" style="justify-content:flex-start">${icon('zap')} ${esc('Fresh perspective — broaden your skill horizon')}</div>`}</div>
        ${(mt.length || ml.length) ? `<div class="skill-exchange" style="margin-top:12px">
          ${mt.length ? `<span class="x-label">They teach</span>${mt.map((s) => skillChip(s, 'teach')).join('')}` : ''}
          ${ml.length ? `<span class="x-label">They learn</span>${ml.map((s) => skillChip(s, 'learn')).join('')}` : ''}
        </div>` : ''}
      </section>`;
    } else if (isAdmin) {
      matchSide = `<section class="glass card"><div class="card-head"><h3>${icon('shield')} SkillSync team</h3></div><p class="muted" style="font-size:.84rem;line-height:1.65">This is a platform administrator account. Admins keep the community safe, verify students and monitor activity.</p></section>`;
    }
  } else {
    matchSide = `<section class="match-box">
      <div class="match-box-top">
        <span class="stat-icon" style="--si-bg:rgba(34,211,238,.12);--si-color:#67e8f9;background:rgba(34,211,238,.12);color:#67e8f9;border-color:rgba(34,211,238,.26)">${icon('sparkles')}</span>
        <div><b>${state.user?.match_count ?? '—'} strong matches</b><span>Based on your current skills</span></div>
      </div>
      <div class="reason-list">
        <div class="reason-pill" style="justify-content:flex-start">${icon('zap')} Add skills you want to learn to sharpen your matches</div>
      </div>
      <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
        <a class="btn btn-primary btn-sm" href="#/matches">${icon('sparkles')} View matches</a>
        <button class="btn btn-outline btn-sm" type="button" id="edit-profile-btn-2">${icon('edit')} Edit skills</button>
      </div>
    </section>`;
  }

  const badgesSide = `<section class="glass card">
    <div class="card-head">
      <h3>${icon('award')} Badges</h3>
      <span class="card-link" style="cursor:default">${badges.length} earned</span>
    </div>
    ${badges.length ? badges.map((b) => `
      <div class="badge-card" style="margin-bottom:8px;background:${hexToRgba(b.color || '#7C3AED', 0.07)};border-color:${hexToRgba(b.color || '#7C3AED', 0.22)}">
        <span class="badge-icon" style="background:${hexToRgba(b.color || '#7C3AED', 0.16)};color:${esc(b.color || '#c4b5fd')};border:1px solid ${hexToRgba(b.color || '#7C3AED', 0.3)}">${icon(b.icon)}</span>
        <div><h4>${esc(b.name)}</h4><p>${esc(b.description)}</p>${b.earned_at ? `<span class="badge-date">Earned ${esc(fmtDate(b.earned_at, { month: 'short', day: 'numeric', year: 'numeric' }))}</span>` : ''}</div>
      </div>`).join('') : `<p class="muted" style="font-size:.84rem;line-height:1.65">${self ? 'No badges yet — complete sessions, host and join projects to start collecting them.' : 'No badges earned yet.'}</p>`}
  </section>`;

  const projectsHTML = projects.length ? projects.map((p) => `
    <button class="profile-project" type="button" data-open-project="${p.id}">
      <span class="reco-icon" style="width:34px;height:34px;border-radius:10px">${icon('folder')}</span>
      <span style="flex:1;min-width:0"><b>${esc(p.title)}</b><span>${esc(p.category)} · ${esc(String(p.status).replace('_', ' '))}${p.deadline ? ` · due ${esc(fmtDate(p.deadline, { month: 'short', day: 'numeric' }))}` : ''}</span></span>
      ${statusPill(p.status)}
    </button>`).join('') : `<p class="muted" style="font-size:.85rem">${self ? 'You have not joined any projects yet. Explore the Project Hub to find a team.' : 'Not part of any projects yet.'}</p>`;

  const reviewsHTML = reviews.length ? reviews.map((r) => `
    <div class="review-card">
      <div class="review-head">
        ${avatarHTML({ name: r.reviewer?.name || 'Student', avatar_color: r.reviewer?.avatar_color, avatar_url: r.reviewer?.avatar_url }, 'sm')}
        <div class="who"><b><a href="#/profile/${r.reviewer?.id}" style="text-decoration:none">${esc(r.reviewer?.name || 'Student')}</a></b><span>${esc(r.time_label || timeAgo(r.created_at))}</span></div>
        <div class="review-stars-row">${starsHTML(r.rating)}</div>
      </div>
      ${r.comment ? `<p class="review-text">${esc(r.comment)}</p>` : ''}
    </div>`).join('') : `<p class="muted" style="font-size:.85rem">${self ? 'No reviews yet. Complete a session to start building your reputation.' : 'No reviews yet — be the first to share your experience.'}</p>`;

  const skillPanel = (title, ic, list, variant, emptyText) => `
    <div class="skill-panel">
      <h4 class="${variant === 'teach' ? 'text-cyan' : 'text-purple'}">${icon(ic)} ${esc(title)}</h4>
      <div class="chips">${list.length ? list.map((s) => skillChip(s, variant)).join('') : `<span class="muted" style="font-size:.8rem">${esc(emptyText)}</span>`}</div>
    </div>`;

  return `
  <section class="glass profile-hero">
    <div class="profile-cover"></div>
    <div class="profile-body">
      <div class="profile-head">
        ${avatarHTML(u, 'xxl', { cls: 'profile-avatar' })}
        <div class="profile-identity">
          <div class="profile-name-row">
            <h1>${esc(u.name)}</h1>
            ${verifyIcon(u)}
            ${isAdmin ? `<span class="role-tag admin">${icon('shield')} Admin</span>` : ''}
            ${self ? `<span class="chip chip-purple">You</span>` : ''}
            ${presence}
          </div>
          <div class="profile-headline">${esc(u.headline || 'Curious learner on SkillSync.')}</div>
          <div class="profile-meta">${meta.join('')}</div>
        </div>
        <div class="profile-actions">${actions}</div>
      </div>
      <div class="profile-stats">${pstats}</div>
    </div>
  </section>

  <div class="profile-grid">
    <div class="profile-main">
      <section class="glass card">
        <div class="card-head"><h3>${icon('user')} About</h3>${!self && ratingInline(u.rating, u.rating_count) ? ratingInline(u.rating, u.rating_count) : ''}</div>
        <p class="profile-bio">${esc(u.bio || (self ? 'Add a short bio so other students know what you love learning and teaching.' : 'This student has not added a bio yet.'))}</p>
        <div class="divider"></div>
        <div class="skill-cols">
          ${skillPanel('Skills I can teach', 'graduation-cap', teach, 'teach', 'No teaching skills listed yet.')}
          ${skillPanel('Skills I want to learn', 'lightbulb', learn, 'learn', 'No learning goals listed yet.')}
        </div>
      </section>

      <section class="glass card">
        <div class="card-head">
          <h3>${icon('folder')} Projects</h3>
          <a class="card-link" href="#/projects">Project Hub ${icon('arrow-right')}</a>
        </div>
        ${projectsHTML}
      </section>

      <section class="glass card">
        <div class="card-head">
          <h3>${icon('star')} Reviews &amp; ratings</h3>
          <span class="card-link" style="cursor:default">${reviews.length} review${reviews.length === 1 ? '' : 's'}</span>
        </div>
        ${reviewsHTML}
      </section>
    </div>

    <aside class="profile-side">
      ${matchSide}
      ${badgesSide}
    </aside>
  </div>`;
}

function bindProfile(data) {
  $('#edit-profile-btn')?.addEventListener('click', openEditProfileModal);
  $('#edit-profile-btn-2')?.addEventListener('click', openEditProfileModal);
  $('#write-review-btn')?.addEventListener('click', () => openReviewModal(data.user.id, data.user.name));
}

/* --------------------------------------------------------------------------
   Edit profile modal
   -------------------------------------------------------------------------- */
function openEditProfileModal() {
  const u = state.user;
  if (!u) return;
  const colors = ['#7C3AED', '#22D3EE', '#EC4899', '#F59E0B', '#10B981', '#3B82F6', '#A855F7', '#F43F5E', '#14B8A6', '#6366F1'];
  let selectedColor = u.avatar_color || colors[0];
  const years = ['1st Year', '2nd Year', '3rd Year', '4th Year', "Master's", 'PhD', 'Other'];
  const yearOptions = [...new Set([...(u.year ? [u.year] : []), ...years])];

  openModal(modalShell({
    title: 'Edit profile',
    subtitle: 'Your matches update instantly when you change your skills.',
    size: 'modal-lg',
    body: `
      <div class="form-error" id="edit-profile-error" role="alert">${icon('alert-circle')}<span></span></div>
      <form id="edit-profile-form" novalidate>
        <div class="form-row">
          <div class="field">
            <label for="edit-name">Full name</label>
            <input class="input" type="text" id="edit-name" maxlength="60" value="${esc(u.name || '')}" required>
          </div>
          <div class="field">
            <label for="edit-email">Email</label>
            <input class="input" type="email" id="edit-email" value="${esc(u.email || '')}" disabled style="opacity:.6;cursor:not-allowed">
            <span class="hint">Email is used to sign in and can't be changed here.</span>
          </div>
        </div>
        <div class="form-row">
          <div class="field">
            <label for="edit-university">University</label>
            <input class="input" type="text" id="edit-university" maxlength="80" value="${esc(u.university || '')}" placeholder="e.g. Delhi Technological University">
          </div>
          <div class="field">
            <label for="edit-major">Major</label>
            <input class="input" type="text" id="edit-major" maxlength="80" value="${esc(u.major || '')}" placeholder="e.g. Computer Science">
          </div>
        </div>
        <div class="form-row">
          <div class="field">
            <label for="edit-year">Year of study</label>
            <select class="select" id="edit-year">
              <option value="">Select year</option>
              ${yearOptions.map((y) => `<option value="${esc(y)}" ${u.year === y ? 'selected' : ''}>${esc(y)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="edit-location">Location</label>
            <input class="input" type="text" id="edit-location" maxlength="80" value="${esc(u.location || '')}" placeholder="e.g. New Delhi, India">
          </div>
        </div>
        <div class="form-row">
          <div class="field">
            <label for="edit-availability">Availability</label>
            <input class="input" type="text" id="edit-availability" maxlength="80" value="${esc(u.availability || '')}" placeholder="e.g. Evenings & weekends">
          </div>
          <div class="field">
            <label for="edit-headline">Headline</label>
            <input class="input" type="text" id="edit-headline" maxlength="110" value="${esc(u.headline || '')}" placeholder="e.g. CS student • UI/UX & Python enthusiast">
          </div>
        </div>
        <div class="field">
          <label for="edit-bio">Bio <span class="optional">up to 700 characters</span></label>
          <textarea class="textarea" id="edit-bio" maxlength="700" placeholder="What do you love teaching? What are you learning right now?">${esc(u.bio || '')}</textarea>
        </div>
        <div class="form-row">
          <div class="field">
            <label>Skills you can teach <span class="optional">1–8</span></label>
            <div class="skill-picker" id="edit-teach"></div>
          </div>
          <div class="field">
            <label>Skills you want to learn <span class="optional">1–8</span></label>
            <div class="skill-picker" id="edit-learn"></div>
          </div>
        </div>
        <div class="field">
          <label>Avatar color</label>
          <div class="swatch-row" id="edit-swatches">
            ${colors.map((c) => `<button type="button" class="swatch ${c.toLowerCase() === String(selectedColor).toLowerCase() ? 'active' : ''}" data-color="${c}" style="background:linear-gradient(145deg, ${c}, #161a3f)" aria-label="Choose color ${c}"></button>`).join('')}
          </div>
        </div>
        <div class="field" style="margin-bottom:0">
          <label for="edit-avatar-url">Avatar image URL <span class="optional">optional</span></label>
          <input class="input" type="url" id="edit-avatar-url" maxlength="500" value="${esc(u.avatar_url || '')}" placeholder="https://… (leave blank to use your initials)">
        </div>
      </form>`,
    footer: `<button class="btn btn-outline" type="button" onclick="closeModal()">Cancel</button>
             <button class="btn btn-primary" type="submit" form="edit-profile-form" id="edit-profile-save">${icon('save')} Save changes</button>`,
  }));

  const teachPicker = mountSkillPicker('#edit-teach', { variant: 'teach', max: 8, initial: u.teach_skills || [], placeholder: 'Add a skill…' });
  const learnPicker = mountSkillPicker('#edit-learn', { variant: 'learn', max: 8, initial: u.learn_skills || [], placeholder: 'Add a skill…' });

  $('#edit-swatches')?.addEventListener('click', (e) => {
    const sw = e.target.closest('[data-color]');
    if (!sw) return;
    selectedColor = sw.dataset.color;
    $$('#edit-swatches .swatch').forEach((s) => s.classList.toggle('active', s === sw));
  });

  const errorBox = $('#edit-profile-error');
  const saveBtn = $('#edit-profile-save');
  $('#edit-profile-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideFormError(errorBox);
    const payload = {
      name: $('#edit-name').value.trim(),
      university: $('#edit-university').value.trim(),
      major: $('#edit-major').value.trim(),
      year: $('#edit-year').value,
      location: $('#edit-location').value.trim(),
      availability: $('#edit-availability').value.trim(),
      headline: $('#edit-headline').value.trim(),
      bio: $('#edit-bio').value.trim(),
      avatar_color: selectedColor,
      avatar_url: $('#edit-avatar-url').value.trim(),
      teach_skills: teachPicker.getValue(),
      learn_skills: learnPicker.getValue(),
    };
    if (payload.name.length < 2) { showFormError(errorBox, 'Name must be at least 2 characters.'); return; }
    if (!payload.teach_skills.length) { showFormError(errorBox, 'Keep at least one skill you can teach.'); return; }
    if (!payload.learn_skills.length) { showFormError(errorBox, 'Keep at least one skill you want to learn.'); return; }
    if (payload.avatar_url && !/^https?:\/\//i.test(payload.avatar_url)) { showFormError(errorBox, 'Avatar URL must start with http:// or https://'); return; }

    const original = saveBtn.innerHTML;
    saveBtn.disabled = true;
    saveBtn.innerHTML = `<span class="spinner"></span> Saving…`;
    try {
      const data = await api('/users/me', { method: 'PUT', body: payload });
      state.user = data.user;
      updateShellUser();
      closeModal();
      showToast(data.message || 'Profile updated.', 'success');
      renderCurrentRoute();
    } catch (err) {
      showFormError(errorBox, err.message);
      saveBtn.disabled = false;
      saveBtn.innerHTML = original;
    }
  });
}

/* --------------------------------------------------------------------------
   Write review modal
   -------------------------------------------------------------------------- */
function openReviewModal(userId, userName) {
  let rating = 5;
  const hints = { 1: 'Needs improvement', 2: 'Fair', 3: 'Good', 4: 'Great', 5: 'Outstanding!' };

  openModal(modalShell({
    title: `Review ${userName}`,
    subtitle: 'Share honest feedback to help the community learn and grow.',
    size: 'modal-sm',
    body: `
      <div class="form-error" id="review-error" role="alert">${icon('alert-circle')}<span></span></div>
      <div class="field">
        <label>Your rating</label>
        <div class="star-pick" id="review-stars" role="radiogroup" aria-label="Rating out of 5">
          ${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-star="${n}" class="${n <= rating ? 'on' : ''}" aria-label="${n} star${n > 1 ? 's' : ''}">${icon('star')}</button>`).join('')}
        </div>
        <span class="hint" id="review-rating-label">${hints[rating]}</span>
      </div>
      <div class="field" style="margin-bottom:4px">
        <label for="review-comment">Your review <span class="optional">optional</span></label>
        <textarea class="textarea" id="review-comment" maxlength="600" placeholder="What did they teach you? How was their communication and patience?"></textarea>
      </div>`,
    footer: `<button class="btn btn-outline" type="button" onclick="closeModal()">Cancel</button>
             <button class="btn btn-primary" type="button" id="review-submit">${icon('send')} Post review</button>`,
  }));

  const paint = () => {
    $$('#review-stars [data-star]').forEach((b) => b.classList.toggle('on', Number(b.dataset.star) <= rating));
    const label = $('#review-rating-label');
    if (label) label.textContent = hints[rating];
  };
  $('#review-stars')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-star]');
    if (!btn) return;
    rating = Number(btn.dataset.star);
    paint();
  });

  const submitBtn = $('#review-submit');
  const errorBox = $('#review-error');
  const original = submitBtn.innerHTML;
  submitBtn.addEventListener('click', async () => {
    hideFormError(errorBox);
    submitBtn.disabled = true;
    submitBtn.innerHTML = `<span class="spinner"></span> Posting…`;
    try {
      const data = await api('/reviews', {
        method: 'POST',
        body: { reviewee_id: Number(userId), rating, comment: ($('#review-comment')?.value || '').trim() },
      });
      closeModal();
      showToast(data.message || 'Thanks for sharing feedback!', 'success');
      renderCurrentRoute();
    } catch (err) {
      showFormError(errorBox, err.message);
      submitBtn.disabled = false;
      submitBtn.innerHTML = original;
    }
  });
}
