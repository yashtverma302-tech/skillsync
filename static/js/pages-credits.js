/* SkillSync — Credits, badges, transactions and leaderboard */

async function showCredits(seq) {
  mountShell('credits', pageLoader('Counting your credits…'));
  try {
    const data = await api('/credits');
    if (seq !== state.routeSeq) return;
    if (state.user) {
      state.user.credits = data.balance;
      updateShellUser();
    }
    setPageContent(creditsPageHTML(data));
    window.scrollTo(0, 0);
  } catch (err) {
    if (seq === state.routeSeq) setPageContent(errorState(err.message));
  }
}

function creditTxRowHTML(t) {
  const amount = Number(t.amount) || 0;
  const desc = String(t.description || 'Credit activity');
  const isBonus = t.type === 'bonus' || /welcome|bonus/i.test(desc);
  const cls = isBonus ? 'bonus' : (amount < 0 ? 'spent' : '');
  const ic = isBonus ? 'gift' : (amount < 0 ? 'arrow-up-right' : 'coins');
  const when = t.time_label || fmtDate(t.created_at, { month: 'short', day: 'numeric', year: 'numeric' });
  return `<div class="tx-row">
    <span class="tx-icon ${cls}">${icon(ic)}</span>
    <div class="tx-info">
      <b>${esc(desc)}</b>
      <span>${esc(when)}${t.type ? ` · ${esc(String(t.type).replace('_', ' '))}` : ''}</span>
    </div>
    <span class="tx-amount ${amount >= 0 ? 'plus' : 'minus'}">${amount > 0 ? '+' : ''}${amount} cr</span>
  </div>`;
}

function creditBadgeCardHTML(b) {
  const color = b.color || '#7C3AED';
  const earned = !!b.earned;
  const iconStyle = earned
    ? `background:${hexToRgba(color, 0.18)};color:${color};border:1px solid ${hexToRgba(color, 0.36)};box-shadow:0 0 22px ${hexToRgba(color, 0.18)}`
    : `background:rgba(148,163,255,.06);color:#5f6d95;border:1px solid rgba(148,163,255,.12)`;
  const cardStyle = earned ? `background:${hexToRgba(color, 0.07)};border-color:${hexToRgba(color, 0.24)}` : '';
  return `<div class="badge-card ${earned ? '' : 'locked'}" style="${cardStyle}">
    <span class="badge-icon" style="${iconStyle}">${icon(b.icon)}</span>
    <div>
      <h4>${esc(b.name)}</h4>
      <p>${esc(b.description)}</p>
      ${earned
        ? `<span class="badge-date">${icon('check', 'icon-sm')} Earned ${esc(fmtDate(b.earned_at, { month: 'short', day: 'numeric', year: 'numeric' }))}</span>`
        : `<span class="badge-criteria">${icon('lock', 'icon-sm')} ${esc(b.criteria || 'Keep learning to unlock')}</span>`}
    </div>
  </div>`;
}

function creditsPageHTML(data) {
  const badges = data.badges || [];
  const txns = data.transactions || [];
  const leaders = data.leaderboard || [];
  const me = state.user || {};

  const howSteps = [
    ['Teach to earn', 'Host a session and mark it complete — the agreed credits move from your learner to you.'],
    ['Spend to learn', 'Join or book sessions as a learner. Credits transfer to your mentor when the session completes.'],
    ['Everyone starts with 50', 'New students get 50 welcome credits, so you can book your first sessions before you teach.'],
    ['Collaborate for free', 'Rooms and projects never cost credits. Badges unlock automatically as you teach, learn and build.'],
  ].map(([title, text], i) => `<div class="how-step">
    <span class="how-num">${i + 1}</span>
    <div><b>${esc(title)}</b><span>${esc(text)}</span></div>
  </div>`).join('');

  const leadersHTML = leaders.length
    ? leaders.map((u) => `<div class="leader-row ${Number(u.id) === Number(me.id) ? 'me' : ''}">
        <span class="leader-rank ${u.rank <= 3 ? `top${u.rank}` : ''}">${u.rank}</span>
        ${avatarHTML(u, 'sm')}
        <div class="leader-info">
          <b>${esc(u.name)}${Number(u.id) === Number(me.id) ? ' (You)' : ''}</b>
          <span>${esc([u.university, u.major].filter(Boolean).join(' · ') || 'SkillSync student')}</span>
        </div>
        <span class="leader-credits">${u.credits} cr</span>
      </div>`).join('')
    : `<p class="muted" style="font-size:.83rem">The leaderboard is warming up — host a session to climb it.</p>`;

  return `
  <div class="page-head">
    <div>
      <div class="eyebrow-sm">Credits &amp; achievements</div>
      <h1>Your learning economy</h1>
      <p class="page-sub">Every lesson you teach earns credits you can spend learning something new. Track your balance, unlock badges and see how your momentum compares with the community.</p>
    </div>
    <div class="page-actions">
      <a class="btn btn-outline" href="#/profile">${icon('user')} View my profile</a>
      <button class="btn btn-primary" type="button" data-book-session>${icon('calendar-plus')} Host a session</button>
    </div>
  </div>

  <div class="credits-top">
    <section class="credit-hero">
      <div class="credit-hero-label">${icon('coins')} Available credit balance</div>
      <div class="credit-amount">${data.balance}<small>credits</small></div>
      <p class="credit-hero-sub">Credits are the currency of peer learning on SkillSync. Teach to earn them, then spend them on sessions with students who know what you want to learn.</p>
      <div class="credit-stats">
        <div class="credit-stat"><b style="color:#6ee7b7">+${data.earned_total}</b><span>Earned all-time</span></div>
        <div class="credit-stat"><b style="color:#fda4af">−${data.spent_total}</b><span>Spent all-time</span></div>
        <div class="credit-stat"><b>${data.badges_earned} / ${data.badges_total}</b><span>Badges unlocked</span></div>
        <div class="credit-stat"><b style="color:#fde68a">${Number(me.rating || 0) > 0 ? Number(me.rating).toFixed(1) + ' ★' : 'New'}</b><span>Your rating</span></div>
      </div>
      <button class="btn btn-cyan" type="button" data-book-session>${icon('graduation-cap')} Teach something &amp; earn credits</button>
    </section>

    <section class="glass how-card">
      <h3>${icon('lightbulb')} How credits work</h3>
      ${howSteps}
    </section>
  </div>

  <div class="credits-grid">
    <div class="credits-main">
      <section class="glass card">
        <div class="card-head">
          <h3>${icon('award')} Achievement badges</h3>
          <span class="card-link" style="cursor:default">${data.badges_earned} of ${data.badges_total} earned</span>
        </div>
        ${badges.length
          ? `<div class="badge-grid">${badges.map(creditBadgeCardHTML).join('')}</div>`
          : `<p class="muted" style="font-size:.85rem">No badges configured yet.</p>`}
      </section>

      <section class="glass card">
        <div class="card-head">
          <h3>${icon('swap')} Credit history</h3>
          <span class="card-link" style="cursor:default">${txns.length} transaction${txns.length === 1 ? '' : 's'}</span>
        </div>
        ${txns.length
          ? txns.map(creditTxRowHTML).join('')
          : emptyState('wallet', 'No transactions yet', 'Book a session as a learner to spend credits, or host one to start earning.', `<button class="btn btn-primary btn-sm" type="button" data-book-session>${icon('calendar-plus')} Host a session</button>`)}
      </section>
    </div>

    <aside class="credits-rail">
      <section class="glass card">
        <div class="card-head">
          <h3>${icon('trophy')} Credit leaders</h3>
          <span class="card-link" style="cursor:default">Top earners</span>
        </div>
        ${leadersHTML}
      </section>

      <section class="glass card">
        <div class="card-head">
          <h3>${icon('rocket')} Grow your balance</h3>
        </div>
        <div class="reco-list">
          <a class="reco-item" href="#/matches" style="text-decoration:none">
            <span class="reco-icon">${icon('sparkles')}</span>
            <span class="reco-info"><h4>Find students to teach</h4><span>See who wants to learn what you know</span></span>
            <span class="go" style="color:var(--muted-2);display:inline-flex">${icon('chevron-right')}</span>
          </a>
          <a class="reco-item" href="#/sessions" style="text-decoration:none">
            <span class="reco-icon">${icon('calendar-plus')}</span>
            <span class="reco-info"><h4>Host a learning session</h4><span>Earn credits when it completes</span></span>
            <span class="go" style="color:var(--muted-2);display:inline-flex">${icon('chevron-right')}</span>
          </a>
          <a class="reco-item" href="#/projects" style="text-decoration:none">
            <span class="reco-icon">${icon('folder')}</span>
            <span class="reco-info"><h4>Join a project team</h4><span>Collaborate and unlock builder badges</span></span>
            <span class="go" style="color:var(--muted-2);display:inline-flex">${icon('chevron-right')}</span>
          </a>
        </div>
      </section>
    </aside>
  </div>`;
}
