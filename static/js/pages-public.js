/* SkillSync — Landing page + authentication pages */

const LANDING_FEATURES = [
  {
    icon: 'sparkles', title: 'AI Skill Matching',
    text: 'Our matching engine scores every student on what they can teach you, what they want to learn from you, ratings and recent momentum — so the right partner rises to the top.',
    bg: 'rgba(124,58,237,.16)', color: '#c4b5fd', border: 'rgba(139,92,246,.28)', glow: 'rgba(124,58,237,.38)',
  },
  {
    icon: 'message-square', title: 'Real-time Messaging',
    text: 'Start a chat from any match or profile. Conversations sync live, so you can agree on a time, share resources and keep every plan in one place.',
    bg: 'rgba(34,211,238,.12)', color: '#67e8f9', border: 'rgba(34,211,238,.26)', glow: 'rgba(34,211,238,.3)',
  },
  {
    icon: 'video', title: 'Sessions & Live Rooms',
    text: 'Book 1-on-1 learning sessions with built-in video links. Every session gets a private prep room, and learners can join open sessions too.',
    bg: 'rgba(236,72,153,.12)', color: '#f9a8d4', border: 'rgba(236,72,153,.26)', glow: 'rgba(236,72,153,.3)',
  },
  {
    icon: 'folder', title: 'Project Hub',
    text: 'Turn skills into shipped work. Post a project, list the skills you need and review applications from students who want to build with you.',
    bg: 'rgba(96,165,250,.12)', color: '#93c5fd', border: 'rgba(96,165,250,.26)', glow: 'rgba(96,165,250,.3)',
  },
  {
    icon: 'award', title: 'Credits & Badges',
    text: 'Teach to earn credits, spend them to learn. Every milestone unlocks achievement badges, and the leaderboard celebrates your momentum.',
    bg: 'rgba(251,191,36,.12)', color: '#fde68a', border: 'rgba(251,191,36,.26)', glow: 'rgba(251,191,36,.26)',
  },
  {
    icon: 'shield-check', title: 'Reviews & Trust',
    text: 'Verified profiles and honest two-way reviews after every completed session. Your reputation is built on real outcomes, not follower counts.',
    bg: 'rgba(52,211,153,.12)', color: '#6ee7b7', border: 'rgba(52,211,153,.26)', glow: 'rgba(52,211,153,.26)',
  },
];

const LANDING_STEPS = [
  { icon: 'user-plus', title: 'List your skills', text: 'Tell SkillSync what you can teach and what you want to learn. Two minutes is all it takes.' },
  { icon: 'brain', title: 'Get AI-matched', text: 'See a match score for every student, with clear reasons explaining the fit.' },
  { icon: 'calendar-plus', title: 'Book a session', text: 'Chat, book a session or join a collaboration room. Video links are created for you.' },
  { icon: 'trending-up', title: 'Swap, earn, grow', text: 'Complete the session, transfer credits, exchange reviews and unlock badges.' },
];

const LANDING_TESTIMONIALS = [
  {
    quote: 'I traded Python lessons for Machine Learning mentorship. Within three weeks I had a study plan, a project partner and my first mini ML model.',
    name: 'Riya Sharma', role: '3rd Year CS · Delhi Technological University', color: '#7C3AED',
  },
  {
    quote: 'SkillSync made it effortless to find someone who actually wanted to learn design thinking while teaching me Figma. The credits keep everyone committed.',
    name: 'Maya Patel', role: '2nd Year Interaction Design · NID Ahmedabad', color: '#EC4899',
  },
  {
    quote: 'I posted a hackathon idea in the Project Hub and had three teammates by the weekend. The project match score pointed me to exactly the right skills.',
    name: 'Zara Khan', role: '3rd Year CS · LUMS', color: '#F59E0B',
  },
];

const LANDING_UNIS = [
  'IIT Bombay', 'Delhi Technological University', 'NID Ahmedabad', 'BITS Pilani',
  'University of Toronto', 'NUS', 'Ashoka University', 'LUMS',
];

const proofAvatars = [
  { name: 'Riya Sharma', avatar_color: '#7C3AED' },
  { name: 'Arjun Verma', avatar_color: '#22D3EE' },
  { name: 'Maya Patel', avatar_color: '#EC4899' },
  { name: 'Zara Khan', avatar_color: '#F59E0B' },
];

function landingHTML() {
  const features = LANDING_FEATURES.map((f) => `
    <article class="glass feature-card" style="--fi-bg:${f.bg};--fi-color:${f.color};--fi-border:${f.border};--fc-glow:${f.glow}">
      <div class="feature-icon">${icon(f.icon)}</div>
      <h3>${esc(f.title)}</h3>
      <p>${esc(f.text)}</p>
    </article>`).join('');

  const steps = LANDING_STEPS.map((s, i) => `
    <article class="glass step-card">
      <div class="step-top">
        <span class="step-num">0${i + 1}</span>
        <span class="step-icon">${icon(s.icon)}</span>
      </div>
      <h3>${esc(s.title)}</h3>
      <p>${esc(s.text)}</p>
    </article>`).join('');

  const testimonials = LANDING_TESTIMONIALS.map((t) => `
    <article class="glass testimonial">
      ${starsHTML(5)}
      <p>“${esc(t.quote)}”</p>
      <div class="testimonial-person">
        ${avatarHTML({ name: t.name, avatar_color: t.color }, 'md')}
        <div><b>${esc(t.name)}</b><span>${esc(t.role)}</span></div>
      </div>
    </article>`).join('');

  const defaultSkills = ['Python', 'UI/UX Design', 'Machine Learning', 'React', 'Public Speaking', 'Figma', 'Data Science', 'Web Development', 'Photography', 'Digital Marketing', 'Excel', 'Content Writing'];

  return `
  <div class="landing">
    <header class="landing-nav">
      <div class="nav-inner">
        ${brandHTML({ href: '#/' })}
        <nav class="nav-links" aria-label="Landing sections">
          <button type="button" onclick="scrollToSection('features')">Features</button>
          <button type="button" onclick="scrollToSection('how-it-works')">How it works</button>
          <button type="button" onclick="scrollToSection('community')">Community</button>
        </nav>
        <div class="nav-actions">
          ${state.user
            ? `<a class="btn btn-primary" href="#/dashboard">${icon('dashboard')} Open dashboard</a>`
            : `<a class="btn btn-ghost" href="#/login">Sign in</a>
               <a class="btn btn-primary" href="#/register">Join free ${icon('arrow-right')}</a>`}
        </div>
      </div>
    </header>

    <main class="landing-main">
      <section class="hero">
        <div class="container">
          <div class="hero-grid">
            <div class="hero-copy">
              <span class="eyebrow">${icon('sparkles')} AI-powered peer learning</span>
              <h1><span class="line">Learn anything.</span><span class="line gradient-text">Teach what you love.</span></h1>
              <p class="hero-sub">SkillSync pairs you with students who can teach what you want to learn — and want to learn what you can teach. <strong>Swap skills, book sessions, build projects and grow together.</strong></p>
              <div class="hero-cta">
                <a class="btn btn-primary btn-lg" href="#/register">Start learning free ${icon('arrow-right')}</a>
                <a class="btn btn-outline btn-lg" href="#/login">${icon('play')} Try the live demo</a>
              </div>
              <div class="hero-proof">
                <span class="avatar-stack">${proofAvatars.map((u) => avatarHTML(u, 'sm')).join('')}</span>
                <div class="proof-text">
                  <div class="proof-stars">★★★★★ <span style="color:#fff" data-public-rating>4.8</span>/5 average session rating</div>
                  <div><strong>Real students, real swaps</strong> — no money, just credits</div>
                </div>
              </div>
              <div class="hero-stats">
                <div class="hero-stat"><b data-public-stat="students">—</b><span>Active students</span></div>
                <div class="hero-stat"><b data-public-stat="skills">—</b><span>Skills being taught</span></div>
                <div class="hero-stat"><b data-public-stat="sessions">—</b><span>Sessions completed</span></div>
                <div class="hero-stat"><b data-public-stat="projects">—</b><span>Student projects</span></div>
              </div>
            </div>

            <div class="hero-visual" aria-hidden="true">
              <div class="hero-glow"></div>
              <div class="orbit orbit-1"></div>
              <div class="orbit orbit-2"></div>
              <div class="match-demo">
                <div class="demo-head">
                  <span class="eyebrow">${icon('sparkles')} AI Match</span>
                  <span class="demo-live"><i></i> Live match</span>
                </div>
                <div class="demo-people">
                  <div class="demo-person">
                    ${avatarHTML({ name: 'Riya Sharma', avatar_color: '#7C3AED' }, 'lg')}
                    <div><b>Riya Sharma</b><span>Teaches Python, UI/UX</span></div>
                  </div>
                  <span class="demo-swap">${icon('swap')}</span>
                  <div class="demo-person">
                    ${avatarHTML({ name: 'Arjun Verma', avatar_color: '#22D3EE' }, 'lg')}
                    <div><b>Arjun Verma</b><span>Teaches ML, Data Science</span></div>
                  </div>
                </div>
                <div class="demo-score"><span>Skill exchange score</span><b>94%</b></div>
                <div class="demo-bar"><span style="width:94%"></span></div>
                <div class="demo-why">
                  <div class="demo-why-row">${icon('check-circle')}<span>Arjun teaches <b>Machine Learning</b> — on Riya's learning list</span></div>
                  <div class="demo-why-row">${icon('check-circle')}<span>Arjun wants to learn <b>Public Speaking</b> — Riya can teach it</span></div>
                  <div class="demo-why-row">${icon('check-circle')}<span>Top-rated peer · 8 five-star reviews</span></div>
                </div>
                <div class="demo-skills">
                  ${skillChip('Machine Learning', 'teach')}${skillChip('Public Speaking', 'learn')}${skillChip('Data Science', 'teach')}
                </div>
                <div class="demo-cta"><span>Book a 45-min session · 15 credits</span>${icon('arrow-right')}</div>
              </div>

              <div class="float-card fc-1">
                <span class="fc-icon">${icon('check-circle')}</span>
                <div><b>Session confirmed</b><span>Today · 6:30 PM</span></div>
              </div>
              <div class="float-card fc-2">
                <span class="fc-icon">${icon('coins')}</span>
                <div><b>+15 credits</b><span>Earned for teaching</span></div>
              </div>
              <div class="float-card fc-3">
                <span class="fc-icon">${icon('video')}</span>
                <div><b>Room is live</b><span>3 students collaborating</span></div>
              </div>
            </div>
          </div>

          <div class="uni-strip">
            <span class="uni-label">Students from these campuses swap skills here</span>
            <div class="uni-names">${LANDING_UNIS.map((u) => `<span>${esc(u)}</span>`).join('')}</div>
          </div>
        </div>
      </section>

      <section class="section" id="features">
        <div class="container">
          <div class="section-head">
            <div class="section-tag">${icon('sparkles')} Everything you need</div>
            <h2 class="section-title">One platform for <span class="gradient-text">learning in motion</span></h2>
            <p class="section-desc">From the first match to the final review, SkillSync handles the whole loop of peer learning — so you can focus on the skill, not the logistics.</p>
          </div>
          <div class="feature-grid">${features}</div>
        </div>
      </section>

      <section class="section" id="how-it-works">
        <div class="container">
          <div class="section-head">
            <div class="section-tag">${icon('target')} How it works</div>
            <h2 class="section-title">From “I wish I knew” to <span class="gradient-text">“I just taught it”</span></h2>
            <p class="section-desc">Four simple steps. No fees, no awkward cold emails — just a clear path to your next skill.</p>
          </div>
          <div class="steps-grid">${steps}</div>
        </div>
      </section>

      <section class="section" id="community">
        <div class="container">
          <div class="section-head">
            <div class="section-tag">${icon('users')} The community</div>
            <h2 class="section-title">A campus that <span class="gradient-text">teaches itself</span></h2>
            <p class="section-desc">Every member is both a mentor and a learner. Here is what the community is swapping right now.</p>
          </div>
          <div class="community-top">
            <div class="glass community-stats">
              <div class="community-stat"><b class="gradient-text" data-community-stat="students">—</b><span>Active students</span></div>
              <div class="community-stat"><b class="gradient-text" data-community-stat="skills">—</b><span>Skills on offer</span></div>
              <div class="community-stat"><b class="gradient-text" data-community-stat="sessions">—</b><span>Sessions completed</span></div>
              <div class="community-stat"><b class="gradient-text" data-community-stat="projects">—</b><span>Projects launched</span></div>
            </div>
            <div class="glass skills-panel">
              <h3>Popular skills this week</h3>
              <p>Tap into what students are teaching and learning most on SkillSync.</p>
              <div class="skill-cloud" data-landing-skills>
                ${defaultSkills.map((s) => `<span class="chip chip-purple">${esc(s)}</span>`).join('')}
              </div>
            </div>
          </div>
          <div class="testimonial-grid">${testimonials}</div>
        </div>
      </section>

      <section class="section" style="padding-top:10px">
        <div class="container">
          <div class="cta-band">
            <div class="section-tag" style="justify-content:center">${icon('rocket')} Your next skill is one swap away</div>
            <h2>Teach something today.<br>Learn something <span class="gradient-text">unexpected</span> tomorrow.</h2>
            <p>Join students who trade knowledge instead of paying for courses. Your first 50 credits are on us.</p>
            <div class="cta-actions">
              <a class="btn btn-primary btn-lg" href="${state.user ? '#/dashboard' : '#/register'}">${state.user ? 'Open your dashboard' : 'Create your free account'} ${icon('arrow-right')}</a>
              <a class="btn btn-outline btn-lg" href="${state.user ? '#/explore' : '#/login'}">${state.user ? 'Explore students' : 'Sign in to the demo'}</a>
            </div>
          </div>
        </div>
      </section>
    </main>

    <footer class="footer">
      <div class="footer-inner">
        <div class="footer-brand">
          ${brandHTML({ href: '#/' })}
          <p>The AI-powered skill exchange for students. Teach what you love, learn what you're curious about, and build things together.</p>
        </div>
        <div class="footer-cols">
          <div class="footer-col">
            <h4>Platform</h4>
            <button type="button" onclick="scrollToSection('features')">Features</button>
            <button type="button" onclick="scrollToSection('how-it-works')">How it works</button>
            <button type="button" onclick="scrollToSection('community')">Community</button>
          </div>
          <div class="footer-col">
            <h4>Get started</h4>
            <button type="button" onclick="navigate('${state.user ? '/dashboard' : '/register'}')">${state.user ? 'Dashboard' : 'Create account'}</button>
            <button type="button" onclick="navigate('${state.user ? '/matches' : '/login'}')">${state.user ? 'AI Matches' : 'Sign in'}</button>
            <button type="button" onclick="navigate('${state.user ? '/projects' : '/login'}')">Project Hub</button>
          </div>
        </div>
      </div>
      <div class="footer-bottom">
        <span>© ${new Date().getFullYear()} SkillSync. Built for students who love to learn.</span>
        <span class="made">${icon('heart')} Swap skills, not money</span>
      </div>
    </footer>
  </div>`;
}

function scrollToSection(id) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function showLanding(seq) {
  window.scrollTo(0, 0);
  setApp(landingHTML());
  loadLandingStats(seq);
}

async function loadLandingStats(seq) {
  try {
    const data = await api('/stats/public', { noRedirect: true });
    if (seq !== state.routeSeq) return;
    const s = data.stats || {};
    $$('[data-public-stat]').forEach((el) => {
      const key = el.dataset.publicStat;
      if (s[key] !== undefined) el.textContent = s[key];
    });
    $$('[data-community-stat]').forEach((el) => {
      const key = el.dataset.communityStat;
      if (s[key] !== undefined) el.textContent = s[key];
    });
    const ratingEl = $('[data-public-rating]');
    if (ratingEl && s.avg_rating) ratingEl.textContent = Number(s.avg_rating).toFixed(1);
    const cloud = $('[data-landing-skills]');
    const skills = Array.isArray(data.skills) ? data.skills.slice(0, 16) : [];
    if (cloud && skills.length) {
      cloud.innerHTML = skills.map((sk) => `<span class="chip chip-purple">${esc(sk.name)}${sk.count ? `<b>${sk.count}</b>` : ''}</span>`).join('');
    }
  } catch (_) {
    /* Landing still works with placeholders if the API is briefly unavailable. */
  }
}

/* ==========================================================================
   Auth pages
   ========================================================================== */

function authSideHTML() {
  return `
    <aside class="auth-side">
      <div>
        ${brandHTML({ href: '#/' })}
      </div>
      <div class="auth-side-copy">
        <div class="eyebrow" style="margin-bottom:16px">${icon('sparkles')} Peer-powered learning</div>
        <h2>Turn what you know into<br><span class="gradient-text">what you want to learn.</span></h2>
        <p>Join a campus of students who teach, learn and build together. Every skill you share earns credits you can spend on your next obsession.</p>
        <div class="auth-perks">
          <div class="auth-perk"><span class="perk-check">${icon('check')}</span><span>AI-matched peers with clear, explainable reasons</span></div>
          <div class="auth-perk"><span class="perk-check">${icon('check')}</span><span>Earn credits by teaching, spend them learning</span></div>
          <div class="auth-perk"><span class="perk-check">${icon('check')}</span><span>Private session rooms with built-in video links</span></div>
          <div class="auth-perk"><span class="perk-check">${icon('check')}</span><span>Verified profiles, reviews and achievement badges</span></div>
        </div>
      </div>
      <div class="auth-side-quote">
        <p>“I came for Python help and stayed to teach Figma. My calendar has never been this full of things I actually want to learn.”</p>
        <div class="who">
          ${avatarHTML({ name: 'Maya Patel', avatar_color: '#EC4899' }, 'sm')}
          <div><b>Maya Patel</b><span>Interaction Design · NID Ahmedabad</span></div>
        </div>
      </div>
    </aside>`;
}

function authMobileBrandHTML() {
  return `<div class="auth-mobile-brand">
    ${brandHTML({ href: '#/' })}
    <a class="btn btn-outline btn-sm" href="#/">${icon('arrow-left')} Home</a>
  </div>`;
}

function loginHTML() {
  return `
  <div class="auth-page">
    <div class="auth-wrap">
      ${authSideHTML()}
      <section class="auth-form-side">
        ${authMobileBrandHTML()}
        <a class="auth-back" href="#/">${icon('arrow-left')} Back to home</a>
        <h1 class="auth-title">Welcome back 👋</h1>
        <p class="auth-sub">Sign in to continue swapping skills. New here? <button type="button" onclick="navigate('/register')">Create a free account</button></p>

        <div class="form-error" id="login-error" role="alert">${icon('alert-circle')}<span></span></div>

        <form class="auth-form" id="login-form" novalidate>
          <div class="field">
            <label for="login-email">Email address</label>
            <div class="input-icon">
              ${icon('mail')}
              <input class="input" type="email" id="login-email" name="email" placeholder="you@university.edu" autocomplete="email" required>
            </div>
          </div>
          <div class="field">
            <label for="login-password">Password</label>
            <div class="input-icon">
              ${icon('lock')}
              <input class="input" type="password" id="login-password" name="password" placeholder="Enter your password" autocomplete="current-password" required>
              <button class="input-action" type="button" data-toggle-password="#login-password" aria-label="Show password">${icon('eye')}</button>
            </div>
          </div>
          <button class="btn btn-primary btn-lg btn-block" type="submit" id="login-submit">${icon('log-in')} Sign in</button>
        </form>

        <div class="auth-divider">or explore instantly with a demo account</div>
        <div class="demo-box">
          <button class="demo-btn" type="button" id="demo-student-btn">
            <span class="fc-icon" style="background:rgba(124,58,237,.18);color:#c4b5fd">${icon('user')}</span>
            <span style="flex:1"><b>Explore as a student</b><span>Riya Sharma · demo@skillsync.demo</span></span>
            <span class="arrow">${icon('arrow-right')}</span>
          </button>
          <button class="demo-btn" type="button" id="demo-admin-btn">
            <span class="fc-icon" style="background:rgba(34,211,238,.14);color:#67e8f9">${icon('shield')}</span>
            <span style="flex:1"><b>Explore as an admin</b><span>Aarav Mehta · admin@skillsync.demo</span></span>
            <span class="arrow">${icon('arrow-right')}</span>
          </button>
        </div>
        <p class="terms-note">Demo accounts are pre-loaded with realistic data so you can try every feature.</p>
      </section>
    </div>
  </div>`;
}

function showLogin(seq) {
  window.scrollTo(0, 0);
  setApp(loginHTML());
  bindPasswordToggles();
  const form = $('#login-form');
  const errorBox = $('#login-error');
  const submitBtn = $('#login-submit');
  const submitLabel = submitBtn.innerHTML;

  const submitLogin = async (email, password) => {
    hideFormError(errorBox);
    if (!email || !password) { showFormError(errorBox, 'Enter your email and password to sign in.'); return; }
    submitBtn.disabled = true;
    submitBtn.innerHTML = `<span class="spinner"></span> Signing in…`;
    try {
      const data = await api('/auth/login', { method: 'POST', body: { email, password }, noRedirect: true });
      state.user = data.user;
      showToast(data.message || 'Welcome back!', 'success');
      const next = state.nextRoute || '/dashboard';
      state.nextRoute = null;
      navigate(next);
    } catch (err) {
      showFormError(errorBox, err.message);
      submitBtn.disabled = false;
      submitBtn.innerHTML = submitLabel;
    }
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    submitLogin($('#login-email').value.trim(), $('#login-password').value);
  });

  const demoLogin = async (email, password, btn) => {
    if (submitBtn.disabled) return;
    $('#login-email').value = email;
    $('#login-password').value = password;
    btn.disabled = true;
    await submitLogin(email, password);
    btn.disabled = false;
  };
  $('#demo-student-btn').addEventListener('click', (e) => demoLogin('demo@skillsync.demo', 'Demo123!', e.currentTarget));
  $('#demo-admin-btn').addEventListener('click', (e) => demoLogin('admin@skillsync.demo', 'Admin123!', e.currentTarget));

  setTimeout(() => { const el = $('#login-email'); if (el && !window.matchMedia('(max-width: 600px)').matches) el.focus({ preventScroll: true }); }, 80);
}

function registerHTML() {
  const years = ['1st Year', '2nd Year', '3rd Year', '4th Year', "Master's", 'PhD', 'Other'];
  return `
  <div class="auth-page">
    <div class="auth-wrap">
      ${authSideHTML()}
      <section class="auth-form-side">
        ${authMobileBrandHTML()}
        <a class="auth-back" href="#/">${icon('arrow-left')} Back to home</a>
        <h1 class="auth-title">Create your account</h1>
        <p class="auth-sub">Already have an account? <button type="button" onclick="navigate('/login')">Sign in instead</button></p>

        <div class="form-error" id="register-error" role="alert">${icon('alert-circle')}<span></span></div>

        <form class="auth-form" id="register-form" novalidate>
          <div class="form-row">
            <div class="field">
              <label for="reg-name">Full name</label>
              <div class="input-icon">${icon('user')}<input class="input" type="text" id="reg-name" placeholder="e.g. Ananya Rao" autocomplete="name" maxlength="60" required></div>
            </div>
            <div class="field">
              <label for="reg-email">Email</label>
              <div class="input-icon">${icon('mail')}<input class="input" type="email" id="reg-email" placeholder="you@university.edu" autocomplete="email" required></div>
            </div>
          </div>
          <div class="form-row">
            <div class="field">
              <label for="reg-university">University <span class="optional">optional</span></label>
              <input class="input" type="text" id="reg-university" placeholder="e.g. Delhi Technological University" maxlength="80">
            </div>
            <div class="field">
              <label for="reg-major">Major <span class="optional">optional</span></label>
              <input class="input" type="text" id="reg-major" placeholder="e.g. Computer Science" maxlength="80">
            </div>
          </div>
          <div class="form-row">
            <div class="field">
              <label for="reg-year">Year of study</label>
              <select class="select" id="reg-year">
                <option value="">Select year</option>
                ${years.map((y) => `<option value="${esc(y)}">${esc(y)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="reg-password">Password</label>
              <div class="input-icon">
                ${icon('lock')}
                <input class="input" type="password" id="reg-password" placeholder="At least 6 characters" autocomplete="new-password" minlength="6" required>
                <button class="input-action" type="button" data-toggle-password="#reg-password" aria-label="Show password">${icon('eye')}</button>
              </div>
            </div>
          </div>
          <div class="field">
            <label>Skills you can teach <span class="optional">1–8 skills</span></label>
            <div class="skill-picker" id="register-teach"></div>
            <span class="hint">Pick from suggestions or press Enter to add your own.</span>
          </div>
          <div class="field">
            <label>Skills you want to learn <span class="optional">1–8 skills</span></label>
            <div class="skill-picker" id="register-learn"></div>
            <span class="hint">We use these to find your best matches.</span>
          </div>
          <button class="btn btn-primary btn-lg btn-block" type="submit" id="register-submit">${icon('sparkles')} Create my free account</button>
          <p class="terms-note">You'll start with <b style="color:#fde68a">50 welcome credits</b> to book your first sessions.</p>
        </form>
      </section>
    </div>
  </div>`;
}

function showRegister(seq) {
  window.scrollTo(0, 0);
  setApp(registerHTML());
  bindPasswordToggles();

  const teachPicker = mountSkillPicker('#register-teach', { variant: 'teach', max: 8, placeholder: 'e.g. Python, UI/UX Design…' });
  const learnPicker = mountSkillPicker('#register-learn', { variant: 'learn', max: 8, placeholder: 'e.g. Machine Learning, Public Speaking…' });

  const form = $('#register-form');
  const errorBox = $('#register-error');
  const submitBtn = $('#register-submit');
  const submitLabel = submitBtn.innerHTML;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideFormError(errorBox);
    const payload = {
      name: $('#reg-name').value.trim(),
      email: $('#reg-email').value.trim(),
      password: $('#reg-password').value,
      university: $('#reg-university').value.trim(),
      major: $('#reg-major').value.trim(),
      year: $('#reg-year').value,
      teach_skills: teachPicker.getValue(),
      learn_skills: learnPicker.getValue(),
    };
    if (payload.name.length < 2) { showFormError(errorBox, 'Please enter your full name.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) { showFormError(errorBox, 'Please enter a valid email address.'); return; }
    if (payload.password.length < 6) { showFormError(errorBox, 'Password must be at least 6 characters.'); return; }
    if (!payload.teach_skills.length) { showFormError(errorBox, 'Add at least one skill you can teach.'); teachPicker.input.focus(); return; }
    if (!payload.learn_skills.length) { showFormError(errorBox, 'Add at least one skill you want to learn.'); learnPicker.input.focus(); return; }

    submitBtn.disabled = true;
    submitBtn.innerHTML = `<span class="spinner"></span> Creating your account…`;
    try {
      const data = await api('/auth/register', { method: 'POST', body: payload, noRedirect: true });
      state.user = data.user;
      showToast(data.message || 'Welcome to SkillSync!', 'success');
      const next = state.nextRoute || '/dashboard';
      state.nextRoute = null;
      navigate(next);
    } catch (err) {
      showFormError(errorBox, err.message);
      submitBtn.disabled = false;
      submitBtn.innerHTML = submitLabel;
    }
  });

  setTimeout(() => { const el = $('#reg-name'); if (el && !window.matchMedia('(max-width: 600px)').matches) el.focus({ preventScroll: true }); }, 80);
}

/* --------------------------------------------------------------------------
   Small form helpers shared by auth + modals
   -------------------------------------------------------------------------- */
function showFormError(el, message) {
  if (!el) return;
  const span = el.querySelector('span');
  if (span) span.textContent = message; else el.textContent = message;
  el.classList.add('show');
}

function hideFormError(el) {
  if (el) el.classList.remove('show');
}

function bindPasswordToggles(root = document) {
  $$('[data-toggle-password]', root).forEach((btn) => {
    if (btn._bound) return;
    btn._bound = true;
    btn.addEventListener('click', () => {
      const input = $(btn.dataset.togglePassword, root);
      if (!input) return;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.innerHTML = icon(show ? 'eye-off' : 'eye');
      btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    });
  });
}
