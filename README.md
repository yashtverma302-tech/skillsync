# SkillSync

**Learn anything. Teach what you love.**

SkillSync is an AI-powered peer skill exchange and collaboration platform for students. Connect with classmates, swap skills, book 1-on-1 learning sessions, collaborate in live rooms, build project teams, earn credits and achievement badges, and manage the community through a built-in admin dashboard.

---

## Features

| Area | What it includes |
| --- | --- |
| **Landing Page** | Futuristic dark glassmorphic hero (Deep Navy, Electric Purple, Neon Cyan), live platform stats, popular skills, how it works, feature highlights, and CTA |
| **Authentication** | Registration & login with skill pickers, hashed passwords (Werkzeug), signed HTTP-only session cookies, and one-click demo logins |
| **Dashboard** | Personalized greeting, KPI stat cards, 7-day activity area chart, top AI match preview, upcoming sessions, recommended projects, and live activity feed |
| **Explore Students** | Search, skill filter chips, sorting (rating / match / name), and rich student cards |
| **AI Matches** | Top-match spotlight with circular score ring, match-reason explanations, scoring breakdown, and full ranked peer list |
| **Profiles** | View your own or other students' profiles: teach/learn skills, projects, reviews, earned badges, edit modal with avatar color swatches, quick message, and session booking |
| **Messages** | 1:1 direct messaging with conversation list, unread counts, polling-based real-time updates, and ability to start a chat from any profile |
| **Learning Sessions** | Upcoming/past tabs, booking modal, open session discovery/joining, host start & complete controls (automatically transfers credits and checks badges), cancellation, video room links, and post-session reviews |
| **Collaboration Rooms** | Public topic rooms and private session rooms, create-room modal, live room chat with polling, and active member list |
| **Project Hub** | Filterable project board, detailed project modal, apply with role & pitch, owner accept/decline application review, status transitions (`open` → `in_progress` → `completed`), and create-project modal with skill picker |
| **Credits & Badges** | Balance hero card, earned/spent totals, how-credits-work guide, 8 achievement badges (earned & locked states), full transaction history, and student leaderboard |
| **Admin Dashboard** | Platform KPIs, 7-day activity chart, skill distribution bars, session/project status breakdowns, recent activity, top learners, and searchable user management (verify, activate/deactivate, promote/demote role) |

---

## Tech Stack

- **Backend:** Python 3.10+ (3.12 recommended), Flask 3.x, Werkzeug password hashing, Gunicorn (for Linux / Render production)
- **Database:** SQLite (`data/skillsync.db`, auto-created and seeded on first run)
- **Frontend:** Vanilla HTML/CSS/JS Single-Page Application (zero build step), Inter & Poppins fonts, custom inline SVG icons and charts
- **Tests:** Python standard-library `unittest` + Flask test client (uses an isolated temporary SQLite database)

---

## Quick Start

### 1. Install dependencies

From the project folder (`C:\Users\yash0\clinte project`):

```bash
pip install -r requirements.txt
```

### 2. Run locally

```bash
python app.py
```

Open *https://yatharth0101.pythonanywhere.com* in your browser.

On first launch, `app.py` automatically creates `data/skillsync.db`, runs the schema, ensures all 8 badges exist, and seeds realistic demo accounts, sessions, rooms, projects, conversations, and reviews.

### Reset demo data

To wipe and reseed the local database:

```bash
python seed.py --force
```

---

## Demo Accounts

| Role | Name | Email | Password |
| --- | --- | --- | --- |
| **Demo Student** | Riya Sharma | `demo@skillsync.demo` | `Demo123!` |
| **Admin** | Aarav Mehta | `admin@skillsync.demo` | `Admin123!` |
| **Student** | Maya Patel | `maya@student.demo` | `Student123!` |
| **Student** | Arjun Verma | `arjun@student.demo` | `Student123!` |
| **Student** | Dev Malhotra | `dev@student.demo` | `Student123!` |

*(Additional seeded student accounts in `seed.py` also use `Student123!`.)*

---

## How It Works

### AI Match Engine (`matching.py`)
`compute_match()` scores every pair of students on a **35–99** scale using weighted components:
- **64%** — Teach fit: how well their `teach_skills` cover your `learn_skills` (exact match `1.0`, same-category match `0.4`)
- **21%** — Mutual exchange: how well your `teach_skills` cover their `learn_skills`
- **9%** — Peer rating average (defaults to 4.0 when unrated)
- **6%** — Recent 7-day platform activity

It also returns human-readable match `reasons` (shared skills, top-rated badge, verified profile).

### Credits & Badges
- New students receive **50 welcome credits**.
- Completing a booked session automatically moves credits from the learner to the host mentor and records both transactions.
- **8 achievement badges** are checked automatically after sign-up, profile updates, session completions, project joins, and reviews:
  1. **First Step** (`welcome`) — Create your SkillSync account
  2. **Exchange Ready** (`match_maker`) — Add 2+ teach skills and 2+ learn skills
  3. **First Session** (`first_session`) — Complete 1 learning session
  4. **Mentor Mind** (`mentor`) — Host 3 completed sessions
  5. **Team Player** (`team_player`) — Join a project team
  6. **Top Rated** (`top_rated`) — 4.5+ rating from 3+ reviews
  7. **Skill Sharer** (`skill_sharer`) — Add 3+ teach skills
  8. **Credit Collector** (`credit_collector`) — Reach 100+ credits

---

## Project Structure

```text
.
├── app.py                  # Flask server, REST API routes, SPA fallback, bootstrap
├── database.py             # SQLite connection helper, schema, indexes, JSON helpers
├── matching.py             # Skill taxonomy/aliases, AI match engine, badge definitions
├── seed.py                 # Realistic demo data seeder (`--force` to reset)
├── requirements.txt        # Python dependencies (Flask, Gunicorn on non-Windows)
├── Procfile                # Process command for PaaS hosts
├── render.yaml             # Render free-tier Blueprint configuration
├── tests/
│   ├── __init__.py
│   └── test_api.py         # 9 end-to-end API tests (isolated temp DB)
└── static/
    ├── index.html          # SPA entry shell
    ├── favicon.svg         # Brand icon
    ├── css/
    │   ├── base.css        # Theme tokens, glassmorphism, animations, shared UI
    │   ├── landing.css     # Landing & auth page styles
    │   ├── app-shell.css   # Sidebar, topbar, modals, toasts
    │   ├── app-pages.css   # Dashboard, matches, chat, sessions, rooms, projects, admin
    │   └── responsive.css  # Tablet & mobile breakpoints
    └── js/
        ├── icons.js        # Inline SVG icon helper
        ├── core.js         # API client, router, state, UI components
        ├── pages-public.js # Landing, login, register
        ├── pages-dashboard.js # Dashboard, Explore, AI Matches
        ├── pages-profile.js   # Profile view, edit modal, reviews
        ├── pages-messages.js  # Direct messages & polling
        ├── pages-sessions.js  # Learning sessions & booking
        ├── pages-rooms.js     # Collaboration rooms & live chat
        ├── pages-projects.js  # Project hub, applications, status workflow
        ├── pages-credits.js   # Credits, badges, transactions, leaderboard
        ├── pages-admin.js     # Admin analytics & user moderation
        └── app.js          # App bootstrap & route wiring
```

---

## API Reference

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Health check |
| `GET` | `/api/stats/public` | Public landing-page platform stats |
| `GET` | `/api/skills` | Known skill catalog |
| `POST` | `/api/auth/register` | Register student (grants 50 credits) |
| `POST` | `/api/auth/login` | Sign in |
| `POST` | `/api/auth/logout` | Sign out |
| `GET` | `/api/auth/me` | Current authenticated user |
| `GET` | `/api/dashboard` | Personalized dashboard payload |
| `GET` | `/api/matches` | Ranked AI skill matches |
| `GET` | `/api/users` | Explore/filter students |
| `GET` | `/api/users/<id>` | Student profile, match info, reviews & projects |
| `PUT` | `/api/users/me` | Update current user's profile & skills |
| `POST` | `/api/reviews` | Leave a peer rating & review |
| `GET` | `/api/leaderboard` | Top students by credits & rating |
| `GET` / `POST` | `/api/conversations` | List or start 1:1 conversations |
| `GET` / `POST` | `/api/conversations/<id>/messages` | Poll (`?after_id=`) or send direct messages |
| `GET` / `POST` | `/api/sessions` | List or book learning sessions |
| `POST` | `/api/sessions/<id>/join` | Join an open session |
| `POST` | `/api/sessions/<id>/status` | Transition session (`live`, `completed`, `cancelled`) |
| `GET` / `POST` | `/api/rooms` | List or create collaboration rooms |
| `GET` | `/api/rooms/<id>` | Room details & members |
| `POST` | `/api/rooms/<id>/join` | Join a room |
| `GET` / `POST` | `/api/rooms/<id>/messages` | Poll (`?after_id=`) or post room messages |
| `GET` / `POST` | `/api/projects` | List (with filters) or create projects |
| `GET` | `/api/projects/<id>` | Project details (& applications for owner/admin) |
| `POST` | `/api/projects/<id>/apply` | Apply to join a project |
| `POST` | `/api/projects/<id>/applications/<uid>/respond` | Accept or decline applicant (owner) |
| `POST` | `/api/projects/<id>/status` | Update project status (owner) |
| `GET` | `/api/credits` | Balance, transactions, badges & leaderboard |
| `GET` | `/api/admin/stats` | Admin analytics & activity series |
| `GET` | `/api/admin/users` | Admin user listing & search |
| `PATCH` | `/api/admin/users/<id>` | Verify, activate/deactivate, or change role |

---

## Running Tests

```bash
python -m unittest discover -s tests -v
```

The suite covers public pages/health, auth guards & registration, AI matching & profiles/reviews, session credit transfers & badge unlocks, collaboration rooms, direct messages, project hub lifecycle, credits & leaderboard, and admin moderation. Every run uses a temporary database so `data/skillsync.db` is untouched.

---

## Deploy Free on Render

This project includes `render.yaml`, `Procfile`, and `requirements.txt` preconfigured for Render's free Python web service.

### Option A: Blueprint (Recommended)
1. Push this folder (`C:\Users\yash0\clinte project`) to a GitHub repository.
2. Sign in to [Render](https://render.com) → **New +** → **Blueprint**.
3. Select your GitHub repository. Render reads `render.yaml` and creates the `skillsync` web service automatically.

### Option B: Manual Web Service
- **Runtime:** Python 3 (`PYTHON_VERSION=3.12.10`)
- **Build Command:** `pip install -r requirements.txt`
- **Start Command:** `gunicorn app:app --bind 0.0.0.0:$PORT --workers 1 --threads 4 --timeout 60`
- **Health Check Path:** `/api/health`

### Environment Variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `SKILLSYNC_SECRET` | Dev fallback (random on Render) | Signs Flask session cookies (`generateValue: true` in `render.yaml`) |
| `SKILLSYNC_COOKIE_SECURE` | `1` on Render, `0` locally | Marks session cookie HTTPS-only |
| `SKILLSYNC_DATA_DIR` | `./data` | Directory holding `skillsync.db` |
| `SKILLSYNC_DB` | `<data_dir>/skillsync.db` | Explicit SQLite database path |
| `PORT` | `5000` | HTTP port bound by the server |
| `FLASK_DEBUG` | `0` | Enable Flask debug mode locally (`1` to enable) |

### Render Free Plan Notes
- Free services spin down after ~15 minutes of inactivity; the first request after idle takes ~30–50 seconds to wake up.
- Render's free filesystem is **ephemeral**: restarts/redeploys reset `data/skillsync.db`, and SkillSync automatically reseeds demo data on startup. For permanent data, attach a paid persistent disk or migrate the database layer to PostgreSQL.

---

## Security & Demo-Grade Notes

SkillSync is ready for local demos, college submissions, and prototype deployments. Before large-scale public production, consider adding:
- CSRF tokens for cookie-authenticated state-changing requests
- WebSockets / Server-Sent Events in place of HTTP polling for high-concurrency chat
- Server-side check requiring a completed session before allowing a peer review
- PostgreSQL instead of single-process SQLite for multi-worker scaling and persistent cloud hosting
