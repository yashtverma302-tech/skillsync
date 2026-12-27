"""SkillSync — AI-powered peer skill exchange & collaboration platform.

Flask backend serving a JSON API and the single-page frontend in /static.
Run locally:  python app.py
"""
from __future__ import annotations

import os
import re
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone
from functools import wraps
from typing import Any

from flask import Flask, g, jsonify, request, send_from_directory, session
from werkzeug.security import check_password_hash, generate_password_hash

from database import get_db, init_schema, jdumps, jloads
from matching import (
    ALL_KNOWN_SKILLS,
    check_badges,
    clean_skill,
    compute_match,
    ensure_badges,
    normalize_skill_list,
    relative_time_label,
    skill_category,
    skill_count_map,
)
from seed import seed_database

app = Flask(__name__, static_folder="static", static_url_path="/static")
_ON_RENDER = bool(os.environ.get("RENDER"))
app.config.update(
    # On Render, fall back to a random per-process secret instead of shipping the dev default.
    SECRET_KEY=os.environ.get("SKILLSYNC_SECRET") or (secrets.token_hex(32) if _ON_RENDER else "skillsync-dev-secret-change-me-in-production"),
    JSON_SORT_KEYS=False,
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    # Render serves the app over HTTPS; opt out with SKILLSYNC_COOKIE_SECURE=0 if testing on plain HTTP there.
    SESSION_COOKIE_SECURE=os.environ.get("SKILLSYNC_COOKIE_SECURE", "1" if _ON_RENDER else "0") == "1",
    SESSION_COOKIE_NAME="skillsync_session",
    MAX_CONTENT_LENGTH=2 * 1024 * 1024,
)

AVATAR_PALETTE = ["#7C3AED", "#22D3EE", "#EC4899", "#F59E0B", "#10B981", "#3B82F6", "#A855F7", "#F43F5E"]
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
DATE_FMT = "%Y-%m-%dT%H:%M:%SZ"

_bootstrapped = False


def bootstrap() -> None:
    """Create schema + seed demo data once per process."""
    global _bootstrapped
    if _bootstrapped:
        return
    conn = get_db()
    try:
        init_schema(conn)
        ensure_badges(conn)
        count = conn.execute("SELECT COUNT(*) AS c FROM users").fetchone()["c"]
        if count == 0:
            seed_database(conn)
    finally:
        conn.close()
    _bootstrapped = True


# ---------------------------------------------------------------------------
# Time + request helpers
# ---------------------------------------------------------------------------

def now_dt() -> datetime:
    return datetime.now(timezone.utc)


def now_iso() -> str:
    return now_dt().strftime(DATE_FMT)


def to_iso(dt: datetime) -> str:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).strftime(DATE_FMT)


def parse_iso(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(str(value).strip().replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except (ValueError, TypeError):
        return None


def db():
    return g.db


def err(message: str, code: int = 400):
    return jsonify({"error": message}), code


def ok(payload: dict | None = None, code: int = 200):
    response = jsonify(payload or {})
    return response if code == 200 else (response, code)


def body() -> dict:
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if not g.get("user"):
            return err("Please sign in to continue.", 401)
        return fn(*args, **kwargs)
    return wrapper


def admin_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if not g.get("user"):
            return err("Please sign in to continue.", 401)
        if g.user["role"] != "admin":
            return err("Admin access required.", 403)
        return fn(*args, **kwargs)
    return wrapper


@app.before_request
def load_request_context():
    g.db = get_db()
    g.user = None
    uid = session.get("user_id")
    if uid:
        row = db().execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
        if row and row["is_active"]:
            g.user = row
            last = parse_iso(row["last_seen"])
            if not last or (now_dt() - last).total_seconds() > 55:
                db().execute("UPDATE users SET last_seen = ? WHERE id = ?", (now_iso(), uid))
                db().commit()
        else:
            session.clear()


@app.teardown_appcontext
def close_request_context(_exc):
    conn = g.pop("db", None)
    if conn is not None:
        conn.close()


def log_activity(user_id: int | None, kind: str, text: str, when: str | None = None) -> None:
    db().execute(
        "INSERT INTO activities (user_id, type, text, created_at) VALUES (?, ?, ?, ?)",
        (user_id, kind, text, when or now_iso()),
    )


def refresh_user() -> None:
    """Reload g.user after credit/rating mutations."""
    g.user = db().execute("SELECT * FROM users WHERE id = ?", (g.user["id"],)).fetchone()


# ---------------------------------------------------------------------------
# Serializers
# ---------------------------------------------------------------------------

def is_online(last_seen: str | None) -> bool:
    dt = parse_iso(last_seen)
    return bool(dt and (now_dt() - dt).total_seconds() <= 300)


def avg_rating(row: Any) -> float:
    count = row["rating_count"] or 0
    return round((row["rating_sum"] or 0) / count, 2) if count else 0.0


def user_badges(user_id: int) -> list[dict]:
    rows = db().execute(
        """SELECT b.slug, b.name, b.description, b.icon, b.color, ub.earned_at
           FROM user_badges ub JOIN badges b ON b.id = ub.badge_id
           WHERE ub.user_id = ? ORDER BY ub.earned_at ASC""",
        (user_id,),
    ).fetchall()
    return [dict(r) for r in rows]


def serialize_user(row: Any, viewer: Any = None, with_badges: bool = True, with_stats: bool = False) -> dict:
    viewer_id = viewer["id"] if viewer else None
    is_self = viewer_id == row["id"]
    is_admin = bool(viewer and viewer["role"] == "admin")
    data: dict[str, Any] = {
        "id": row["id"],
        "name": row["name"],
        "role": row["role"],
        "avatar_url": row["avatar_url"],
        "avatar_color": row["avatar_color"],
        "university": row["university"],
        "major": row["major"],
        "year": row["year"],
        "headline": row["headline"],
        "bio": row["bio"],
        "location": row["location"],
        "availability": row["availability"],
        "teach_skills": jloads(row["teach_skills"], []),
        "learn_skills": jloads(row["learn_skills"], []),
        "credits": row["credits"],
        "rating": avg_rating(row),
        "rating_count": row["rating_count"] or 0,
        "is_verified": bool(row["is_verified"]),
        "created_at": row["created_at"],
        "last_seen": row["last_seen"],
        "online": is_online(row["last_seen"]),
    }
    if is_self or is_admin:
        data["email"] = row["email"]
        data["is_active"] = bool(row["is_active"])
    if with_badges:
        data["badges"] = user_badges(row["id"])
    if with_stats:
        data["stats"] = user_stats(row["id"])
    return data


def user_brief(row: Any) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "avatar_url": row["avatar_url"],
        "avatar_color": row["avatar_color"],
        "online": is_online(row["last_seen"]),
    }


def user_stats(user_id: int) -> dict:
    completed = db().execute(
        "SELECT COUNT(*) AS c FROM sessions WHERE status = 'completed' AND (host_id = ? OR guest_id = ?)",
        (user_id, user_id),
    ).fetchone()["c"]
    hosted = db().execute(
        "SELECT COUNT(*) AS c FROM sessions WHERE status = 'completed' AND host_id = ?", (user_id,)
    ).fetchone()["c"]
    upcoming = db().execute(
        "SELECT COUNT(*) AS c FROM sessions WHERE status IN ('upcoming','live') AND (host_id = ? OR guest_id = ?)",
        (user_id, user_id),
    ).fetchone()["c"]
    projects = db().execute(
        "SELECT COUNT(*) AS c FROM project_members WHERE user_id = ? AND status IN ('member','pending')", (user_id,)
    ).fetchone()["c"]
    unread = db().execute(
        """SELECT COUNT(*) AS c FROM messages m JOIN conversations c ON c.id = m.conversation_id
           WHERE (c.user1_id = ? OR c.user2_id = ?) AND m.sender_id != ? AND m.read_at IS NULL""",
        (user_id, user_id, user_id),
    ).fetchone()["c"]
    return {
        "completed_sessions": completed,
        "hosted_sessions": hosted,
        "upcoming_sessions": upcoming,
        "projects": projects,
        "unread_messages": unread,
    }


def me_payload(user_id: int) -> dict | None:
    row = db().execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    if not row:
        return None
    viewer = row
    user = serialize_user(row, viewer=viewer, with_badges=True, with_stats=True)
    # Match count for dashboard stat
    matches = compute_matches_for(row, limit=50)
    user["match_count"] = len([m for m in matches if m["match_score"] >= 60])
    return user


def compute_matches_for(user_row: Any, limit: int | None = None) -> list[dict]:
    others = db().execute(
        "SELECT * FROM users WHERE is_active = 1 AND id != ?", (user_row["id"],)
    ).fetchall()
    cutoff = to_iso(now_dt() - timedelta(days=7))
    activity_rows = db().execute(
        "SELECT user_id, COUNT(*) AS c FROM activities WHERE created_at >= ? GROUP BY user_id", (cutoff,)
    ).fetchall()
    activity_map = {r["user_id"]: r["c"] for r in activity_rows}
    results: list[dict] = []
    for other in others:
        if other["role"] == "admin":
            continue
        m = compute_match(
            {"teach_skills": user_row["teach_skills"], "learn_skills": user_row["learn_skills"]},
            dict(other),
            activity_map.get(other["id"], 0),
        )
        card = serialize_user(other, viewer=user_row, with_badges=False)
        card.update(m)
        results.append(card)
    results.sort(key=lambda x: (-x["match_score"], -x["rating"], x["id"]))
    return results[:limit] if limit else results


def popular_skills_payload() -> list[dict]:
    users = db().execute("SELECT teach_skills, learn_skills FROM users WHERE is_active = 1 AND role = 'student'").fetchall()
    counts = skill_count_map(users)
    return [
        {"name": k, "count": v, "category": skill_category(k)}
        for k, v in sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))
    ]


# --- sessions -------------------------------------------------------------

SESSION_SELECT = """
SELECT s.*,
       h.name AS host_name, h.avatar_color AS host_avatar_color, h.avatar_url AS host_avatar_url,
       h.last_seen AS host_last_seen,
       gu.name AS guest_name, gu.avatar_color AS guest_avatar_color, gu.avatar_url AS guest_avatar_url,
       gu.last_seen AS guest_last_seen
FROM sessions s
JOIN users h ON h.id = s.host_id
LEFT JOIN users gu ON gu.id = s.guest_id
"""


def get_session_row(session_id: int):
    return db().execute(SESSION_SELECT + " WHERE s.id = ?", (session_id,)).fetchone()


def serialize_session(row: Any, viewer_id: int) -> dict:
    is_host = row["host_id"] == viewer_id
    is_guest = row["guest_id"] == viewer_id
    status = row["status"]
    is_open = row["guest_id"] is None and status == "upcoming"
    return {
        "id": row["id"],
        "title": row["title"],
        "description": row["description"],
        "skill": row["skill"],
        "scheduled_at": row["scheduled_at"],
        "duration_minutes": row["duration_minutes"],
        "status": status,
        "credits": row["credits"],
        "meeting_link": row["meeting_link"],
        "room_id": row["room_id"],
        "created_at": row["created_at"],
        "host": {
            "id": row["host_id"], "name": row["host_name"], "avatar_color": row["host_avatar_color"],
            "avatar_url": row["host_avatar_url"], "online": is_online(row["host_last_seen"]),
        },
        "guest": (
            {
                "id": row["guest_id"], "name": row["guest_name"], "avatar_color": row["guest_avatar_color"],
                "avatar_url": row["guest_avatar_url"], "online": is_online(row["guest_last_seen"]),
            }
            if row["guest_id"] else None
        ),
        "is_host": is_host,
        "is_guest": is_guest,
        "is_open": is_open,
        "can_join": is_open and not is_host,
        "can_complete": status in ("upcoming", "live") and (is_host or is_guest) and row["guest_id"] is not None,
        "can_start": is_host and status == "upcoming",
        "can_cancel": (is_host or is_guest) and status in ("upcoming", "live"),
    }


# --- rooms ----------------------------------------------------------------

def room_member_ids(room_id: int) -> list[int]:
    return [r["user_id"] for r in db().execute("SELECT user_id FROM room_members WHERE room_id = ?", (room_id,)).fetchall()]


def serialize_room(row: Any, viewer_id: int) -> dict:
    members = db().execute(
        """SELECT u.id, u.name, u.avatar_color, u.avatar_url, u.last_seen
           FROM room_members rm JOIN users u ON u.id = rm.user_id WHERE rm.room_id = ? ORDER BY rm.joined_at ASC""",
        (row["id"],),
    ).fetchall()
    last = db().execute(
        """SELECT rm.content, rm.created_at, u.name AS sender_name
           FROM room_messages rm JOIN users u ON u.id = rm.user_id
           WHERE rm.room_id = ? ORDER BY rm.id DESC LIMIT 1""",
        (row["id"],),
    ).fetchone()
    member_ids = [m["id"] for m in members]
    return {
        "id": row["id"],
        "name": row["name"],
        "description": row["description"],
        "type": row["type"],
        "skill": row["skill"],
        "host_id": row["host_id"],
        "session_id": row["session_id"],
        "is_private": bool(row["is_private"]),
        "created_at": row["created_at"],
        "is_member": viewer_id in member_ids,
        "member_count": len(members),
        "members": [
            {"id": m["id"], "name": m["name"], "avatar_color": m["avatar_color"],
             "avatar_url": m["avatar_url"], "online": is_online(m["last_seen"])}
            for m in members
        ],
        "last_message": (
            {"content": last["content"], "created_at": last["created_at"], "sender_name": last["sender_name"]}
            if last else None
        ),
    }


def serialize_room_message(row: Any) -> dict:
    return {
        "id": row["id"],
        "room_id": row["room_id"],
        "user_id": row["user_id"],
        "content": row["content"],
        "created_at": row["created_at"],
        "sender": {
            "id": row["user_id"], "name": row["sender_name"],
            "avatar_color": row["sender_color"], "avatar_url": row["sender_avatar"],
        },
    }


# --- conversations --------------------------------------------------------

def get_conversation_row(conv_id: int):
    return db().execute("SELECT * FROM conversations WHERE id = ?", (conv_id,)).fetchone()


def conversation_other_user(conv: Any, user_id: int):
    other_id = conv["user2_id"] if conv["user1_id"] == user_id else conv["user1_id"]
    return db().execute("SELECT * FROM users WHERE id = ?", (other_id,)).fetchone()


def serialize_message(row: Any, viewer_id: int) -> dict:
    return {
        "id": row["id"],
        "conversation_id": row["conversation_id"],
        "sender_id": row["sender_id"],
        "content": row["content"],
        "created_at": row["created_at"],
        "read_at": row["read_at"],
        "is_mine": row["sender_id"] == viewer_id,
    }


def serialize_conversation(conv: Any, user_id: int) -> dict:
    other = conversation_other_user(conv, user_id)
    last = db().execute(
        "SELECT * FROM messages WHERE conversation_id = ? ORDER BY id DESC LIMIT 1", (conv["id"],)
    ).fetchone()
    unread = db().execute(
        "SELECT COUNT(*) AS c FROM messages WHERE conversation_id = ? AND sender_id != ? AND read_at IS NULL",
        (conv["id"], user_id),
    ).fetchone()["c"]
    return {
        "id": conv["id"],
        "other_user": user_brief(other) if other else None,
        "last_message": serialize_message(last, user_id) if last else None,
        "unread_count": unread,
        "created_at": conv["created_at"],
        "updated_at": last["created_at"] if last else conv["created_at"],
    }


# --- projects -------------------------------------------------------------

def serialize_project(row: Any, viewer: Any = None, detail: bool = False) -> dict:
    viewer_id = viewer["id"] if viewer else None
    is_owner = viewer_id == row["owner_id"]
    owner = db().execute("SELECT * FROM users WHERE id = ?", (row["owner_id"],)).fetchone()
    member_rows = db().execute(
        """SELECT pm.role, pm.status, pm.message, pm.joined_at,
                  u.id, u.name, u.avatar_color, u.avatar_url, u.last_seen
           FROM project_members pm JOIN users u ON u.id = pm.user_id
           WHERE pm.project_id = ? AND pm.status = 'member' ORDER BY pm.joined_at ASC""",
        (row["id"],),
    ).fetchall()
    pending_rows = db().execute(
        """SELECT pm.role, pm.status, pm.message, pm.joined_at,
                  u.id, u.name, u.avatar_color, u.avatar_url, u.last_seen, u.headline, u.university
           FROM project_members pm JOIN users u ON u.id = pm.user_id
           WHERE pm.project_id = ? AND pm.status = 'pending' ORDER BY pm.joined_at ASC""",
        (row["id"],),
    ).fetchall()
    members = [
        {"id": m["id"], "name": m["name"], "avatar_color": m["avatar_color"], "avatar_url": m["avatar_url"],
         "role": m["role"], "online": is_online(m["last_seen"])}
        for m in member_rows
    ]
    pending = [
        {"id": m["id"], "name": m["name"], "avatar_color": m["avatar_color"], "avatar_url": m["avatar_url"],
         "role": m["role"], "message": m["message"], "headline": m["headline"], "university": m["university"],
         "joined_at": m["joined_at"]}
        for m in pending_rows
    ]
    my_status = "none"
    if viewer_id:
        if is_owner:
            my_status = "owner"
        elif any(m["id"] == viewer_id for m in members):
            my_status = "member"
        elif any(p["id"] == viewer_id for p in pending):
            my_status = "pending"

    needed = jloads(row["skills_needed"], [])
    match_score = 0
    matched_needed: list[str] = []
    if viewer:
        my_teach = jloads(viewer["teach_skills"], [])
        if needed:
            total = 0.0
            for skill in needed:
                hit = next((t for t in my_teach if t.lower() == skill.lower()), None)
                if hit:
                    total += 1.0
                    matched_needed.append(skill)
                elif any(skill_category(t) == skill_category(skill) for t in my_teach):
                    total += 0.4
                    matched_needed.append(skill)
            match_score = min(99, int(round(45 + 54 * (total / len(needed)))))
        else:
            match_score = 60

    data = {
        "id": row["id"],
        "title": row["title"],
        "description": row["description"],
        "category": row["category"],
        "owner_id": row["owner_id"],
        "owner": user_brief(owner),
        "skills_needed": needed,
        "team_size": row["team_size"],
        "status": row["status"],
        "deadline": row["deadline"],
        "created_at": row["created_at"],
        "members": members,
        "member_count": len(members),
        "pending_count": len(pending),
        "my_status": my_status,
        "is_owner": is_owner,
        "match_score": match_score,
        "matched_needed": matched_needed,
    }
    if detail and (is_owner or (viewer and viewer["role"] == "admin")):
        data["applications"] = pending
    elif detail:
        data["applications"] = []
    return data


# ===========================================================================
# Auth
# ===========================================================================

@app.route("/api/auth/register", methods=["POST"])
def auth_register():
    data = body()
    name = re.sub(r"\s+", " ", str(data.get("name") or "").strip())
    email = str(data.get("email") or "").strip().lower()
    password = str(data.get("password") or "")
    if len(name) < 2 or len(name) > 60:
        return err("Please enter your full name (2–60 characters).")
    if not EMAIL_RE.match(email):
        return err("Please enter a valid email address.")
    if len(password) < 6:
        return err("Password must be at least 6 characters.")
    if db().execute("SELECT 1 FROM users WHERE lower(email) = ?", (email,)).fetchone():
        return err("An account with this email already exists. Try signing in.", 409)

    teach = normalize_skill_list(data.get("teach_skills"))
    learn = normalize_skill_list(data.get("learn_skills"))
    if not teach:
        return err("Add at least one skill you can teach.")
    if not learn:
        return err("Add at least one skill you want to learn.")

    university = str(data.get("university") or "").strip()[:80]
    major = str(data.get("major") or "").strip()[:80]
    year = str(data.get("year") or "").strip()[:40]
    bio = str(data.get("bio") or "").strip()[:600]
    headline = str(data.get("headline") or "").strip()[:100]
    if not headline:
        headline = " · ".join(p for p in [year, major] if p) + (" student" if (year or major) else "Curious learner")
        headline = headline.strip(" ·")
    color = AVATAR_PALETTE[(len(name) + len(email)) % len(AVATAR_PALETTE)]
    created = now_iso()
    cur = db().execute(
        """INSERT INTO users
           (name, email, password_hash, role, avatar_color, university, major, year, headline, bio,
            location, availability, teach_skills, learn_skills, credits, is_verified, is_active,
            created_at, last_seen)
           VALUES (?, ?, ?, 'student', ?, ?, ?, ?, ?, ?, '', 'Flexible', ?, ?, 50, 0, 1, ?, ?)""",
        (name, email, generate_password_hash(password), color, university, major, year, headline, bio,
         jdumps(teach), jdumps(learn), created, created),
    )
    uid = cur.lastrowid
    db().execute(
        "INSERT INTO transactions (user_id, amount, type, description, created_at) VALUES (?, 50, 'bonus', ?, ?)",
        (uid, "Welcome bonus — start learning", created),
    )
    log_activity(uid, "signup", f"{name} joined SkillSync", created)
    db().commit()
    check_badges(db(), uid)
    db().commit()
    session.clear()
    session["user_id"] = uid
    session.permanent = True
    return ok({"user": me_payload(uid), "message": "Welcome to SkillSync! 🎉"}, 201)


@app.route("/api/auth/login", methods=["POST"])
def auth_login():
    data = body()
    email = str(data.get("email") or "").strip().lower()
    password = str(data.get("password") or "")
    row = db().execute("SELECT * FROM users WHERE lower(email) = ?", (email,)).fetchone()
    if not row or not check_password_hash(row["password_hash"], password):
        return err("Incorrect email or password.", 401)
    if not row["is_active"]:
        return err("This account has been deactivated. Please contact an admin.", 403)
    db().execute("UPDATE users SET last_seen = ? WHERE id = ?", (now_iso(), row["id"]))
    db().commit()
    session.clear()
    session["user_id"] = row["id"]
    session.permanent = True
    return ok({"user": me_payload(row["id"]), "message": f"Welcome back, {row['name'].split()[0]}!"})


@app.route("/api/auth/logout", methods=["POST"])
def auth_logout():
    session.clear()
    return ok({"message": "Signed out."})


@app.route("/api/auth/me", methods=["GET"])
@login_required
def auth_me():
    return ok({"user": me_payload(g.user["id"])})


# ===========================================================================
# Dashboard / public stats / matches
# ===========================================================================

@app.route("/api/health", methods=["GET"])
def health():
    """Lightweight liveness probe (used by Render health checks)."""
    return ok({"status": "ok", "service": "SkillSync"})


@app.route("/api/stats/public", methods=["GET"])
def public_stats():
    students = db().execute("SELECT COUNT(*) AS c FROM users WHERE role='student' AND is_active=1").fetchone()["c"]
    sessions = db().execute("SELECT COUNT(*) AS c FROM sessions WHERE status='completed'").fetchone()["c"]
    projects = db().execute("SELECT COUNT(*) AS c FROM projects").fetchone()["c"]
    skill_rows = db().execute("SELECT teach_skills, learn_skills FROM users WHERE role='student' AND is_active=1").fetchall()
    counts = skill_count_map(skill_rows)
    avg = db().execute("SELECT AVG(rating) AS a FROM reviews").fetchone()["a"] or 0
    return ok({
        "stats": {
            "students": students,
            "skills": len(counts),
            "sessions": sessions,
            "projects": projects,
            "avg_rating": round(float(avg), 2),
        },
        "skills": [{"name": k, "count": v, "category": skill_category(k)}
                   for k, v in sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:16]],
    })


@app.route("/api/dashboard", methods=["GET"])
@login_required
def dashboard():
    me = g.user
    uid = me["id"]
    user = me_payload(uid)
    matches = compute_matches_for(me, limit=3)

    upcoming_rows = db().execute(
        SESSION_SELECT + """ WHERE (s.host_id = ? OR s.guest_id = ? OR (s.guest_id IS NULL AND s.host_id != ?))
                             AND s.status IN ('upcoming','live')
                             ORDER BY s.scheduled_at ASC LIMIT 4""",
        (uid, uid, uid),
    ).fetchall()
    upcoming = [serialize_session(r, uid) for r in upcoming_rows]

    all_projects = db().execute("SELECT * FROM projects WHERE status = 'open' ORDER BY created_at DESC").fetchall()
    recommended = []
    for p in all_projects:
        sp = serialize_project(p, viewer=me)
        if sp["my_status"] == "none":
            recommended.append(sp)
    recommended.sort(key=lambda p: -p["match_score"])
    recommended = recommended[:3]

    convs = db().execute(
        "SELECT * FROM conversations WHERE user1_id = ? OR user2_id = ?", (uid, uid)
    ).fetchall()
    recent_conversations = sorted(
        [serialize_conversation(c, uid) for c in convs],
        key=lambda c: c["updated_at"], reverse=True,
    )[:4]

    feed_rows = db().execute(
        """SELECT a.*, u.name AS user_name, u.avatar_color AS user_color, u.avatar_url AS user_avatar
           FROM activities a LEFT JOIN users u ON u.id = a.user_id
           ORDER BY a.created_at DESC LIMIT 8"""
    ).fetchall()
    feed = [
        {"id": a["id"], "type": a["type"], "text": a["text"], "created_at": a["created_at"],
         "time_label": relative_time_label(a["created_at"]), "user": {
             "id": a["user_id"], "name": a["user_name"], "avatar_color": a["user_color"],
             "avatar_url": a["user_avatar"]}}
        for a in feed_rows
    ]

    # 7-day personal activity series (activities + messages + transactions)
    series = []
    for offset in range(6, -1, -1):
        day = (now_dt() - timedelta(days=offset)).date()
        start = to_iso(datetime(day.year, day.month, day.day, tzinfo=timezone.utc))
        end = to_iso(datetime(day.year, day.month, day.day, tzinfo=timezone.utc) + timedelta(days=1))
        acts = db().execute(
            "SELECT COUNT(*) AS c FROM activities WHERE user_id = ? AND created_at >= ? AND created_at < ?",
            (uid, start, end),
        ).fetchone()["c"]
        msgs = db().execute(
            """SELECT COUNT(*) AS c FROM messages m JOIN conversations c ON c.id = m.conversation_id
               WHERE (c.user1_id = ? OR c.user2_id = ?) AND m.sender_id = ? AND m.created_at >= ? AND m.created_at < ?""",
            (uid, uid, uid, start, end),
        ).fetchone()["c"]
        series.append({"label": day.strftime("%a"), "date": day.isoformat(), "count": acts + msgs})
    return ok({
        "user": user,
        "matches": matches,
        "upcoming_sessions": upcoming,
        "recommended_projects": recommended,
        "recent_conversations": recent_conversations,
        "activity_feed": feed,
        "activity_series": series,
        "stats": {
            "matches": user["match_count"],
            "upcoming_sessions": len(upcoming),
            "unread_messages": user["stats"]["unread_messages"],
            "completed_sessions": user["stats"]["completed_sessions"],
            "credits": user["credits"],
            "rating": user["rating"],
        },
    })


@app.route("/api/matches", methods=["GET"])
@login_required
def api_matches():
    limit = request.args.get("limit", type=int) or 24
    matches = compute_matches_for(g.user, limit=max(1, min(limit, 50)))
    return ok({"matches": matches, "total": len(matches)})


@app.route("/api/skills", methods=["GET"])
def api_skills():
    popular = popular_skills_payload()
    known = [{"name": s, "count": 0, "category": skill_category(s)} for s in ALL_KNOWN_SKILLS]
    seen = {p["name"].lower() for p in popular}
    merged = popular + [k for k in known if k["name"].lower() not in seen]
    return ok({"skills": merged[:160], "popular": popular[:24]})


# ===========================================================================
# Users / explore / profiles / reviews
# ===========================================================================

@app.route("/api/users", methods=["GET"])
@login_required
def list_users():
    q = str(request.args.get("q") or "").strip().lower()
    skill = str(request.args.get("skill") or "").strip().lower()
    sort = str(request.args.get("sort") or "match").lower()
    all_matches = compute_matches_for(g.user)
    users = []
    for card in all_matches:
        if q:
            haystack = " ".join([
                card["name"], card["university"], card["major"], card["headline"], card["bio"],
                " ".join(card["teach_skills"]), " ".join(card["learn_skills"]),
            ]).lower()
            if q not in haystack:
                continue
        if skill:
            skills_lower = [s.lower() for s in card["teach_skills"] + card["learn_skills"]]
            if skill not in skills_lower:
                continue
        users.append(card)
    if sort == "rating":
        users.sort(key=lambda u: (-u["rating"], -u["rating_count"]))
    elif sort == "credits":
        users.sort(key=lambda u: -u["credits"])
    elif sort == "newest":
        users.sort(key=lambda u: u["created_at"], reverse=True)
    elif sort == "name":
        users.sort(key=lambda u: u["name"].lower())
    else:
        users.sort(key=lambda u: (-u["match_score"], -u["rating"]))
    return ok({"users": users, "total": len(users), "popular_skills": popular_skills_payload()[:20]})


@app.route("/api/users/<int:user_id>", methods=["GET"])
@login_required
def get_user_profile(user_id: int):
    if user_id == g.user["id"]:
        row = g.user
    else:
        row = db().execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if not row or (not row["is_active"] and g.user["role"] != "admin"):
            return err("Student not found.", 404)
    viewer = g.user
    user = serialize_user(row, viewer=viewer, with_badges=True, with_stats=True)
    if user["role"] == "admin" and user_id != viewer["id"]:
        user["headline"] = user["headline"] or "SkillSync team"
    reviews = db().execute(
        """SELECT r.*, u.name AS reviewer_name, u.avatar_color AS reviewer_color, u.avatar_url AS reviewer_avatar
           FROM reviews r JOIN users u ON u.id = r.reviewer_id
           WHERE r.reviewee_id = ? ORDER BY r.created_at DESC LIMIT 30""",
        (user_id,),
    ).fetchall()
    review_list = [
        {"id": r["id"], "rating": r["rating"], "comment": r["comment"], "created_at": r["created_at"],
         "time_label": relative_time_label(r["created_at"]),
         "reviewer": {"id": r["reviewer_id"], "name": r["reviewer_name"],
                      "avatar_color": r["reviewer_color"], "avatar_url": r["reviewer_avatar"]}}
        for r in reviews
    ]
    proj_rows = db().execute(
        """SELECT p.* FROM projects p JOIN project_members pm ON pm.project_id = p.id
           WHERE pm.user_id = ? AND pm.status = 'member' ORDER BY p.created_at DESC""",
        (user_id,),
    ).fetchall()
    projects = [serialize_project(p, viewer=viewer) for p in proj_rows]
    is_self = user_id == viewer["id"]
    match_info = None
    if not is_self and row["role"] != "admin":
        cutoff = to_iso(now_dt() - timedelta(days=7))
        act = db().execute(
            "SELECT COUNT(*) AS c FROM activities WHERE user_id = ? AND created_at >= ?", (user_id, cutoff)
        ).fetchone()["c"]
        match_info = compute_match(
            {"teach_skills": viewer["teach_skills"], "learn_skills": viewer["learn_skills"]}, dict(row), act
        )
    credits_earned = db().execute(
        "SELECT COALESCE(SUM(amount), 0) AS s FROM transactions WHERE user_id = ? AND amount > 0", (user_id,)
    ).fetchone()["s"]
    credits_spent = db().execute(
        "SELECT COALESCE(SUM(-amount), 0) AS s FROM transactions WHERE user_id = ? AND amount < 0", (user_id,)
    ).fetchone()["s"]
    has_reviewed = False
    if not is_self:
        has_reviewed = bool(db().execute(
            "SELECT 1 FROM reviews WHERE reviewer_id = ? AND reviewee_id = ?", (viewer["id"], user_id)
        ).fetchone())
    return ok({
        "user": user,
        "reviews": review_list,
        "projects": projects,
        "match": match_info,
        "is_self": is_self,
        "has_reviewed": has_reviewed,
        "profile_stats": {
            "completed_sessions": user["stats"]["completed_sessions"],
            "projects": user["stats"]["projects"],
            "credits_earned": credits_earned,
            "credits_spent": credits_spent,
            "badges": len(user.get("badges", [])),
        },
    })


@app.route("/api/users/me", methods=["PUT"])
@login_required
def update_me():
    data = body()
    fields: dict[str, Any] = {}
    text_limits = {
        "name": 60, "university": 80, "major": 80, "year": 40, "headline": 110,
        "bio": 700, "location": 80, "availability": 80, "avatar_url": 500, "avatar_color": 20,
    }
    for key, limit in text_limits.items():
        if key in data:
            value = re.sub(r"\s+", " ", str(data.get(key) or "").strip())[:limit]
            if key == "name" and len(value) < 2:
                return err("Name must be at least 2 characters.")
            if key == "avatar_url" and value and not (value.startswith("http://") or value.startswith("https://")):
                return err("Avatar URL must start with http:// or https://")
            fields[key] = value
    if "teach_skills" in data:
        teach = normalize_skill_list(data.get("teach_skills"))
        if not teach:
            return err("Keep at least one skill you can teach.")
        fields["teach_skills"] = jdumps(teach)
    if "learn_skills" in data:
        learn = normalize_skill_list(data.get("learn_skills"))
        if not learn:
            return err("Keep at least one skill you want to learn.")
        fields["learn_skills"] = jdumps(learn)
    if not fields:
        return err("Nothing to update.")
    assignments = ", ".join(f"{k} = ?" for k in fields)
    db().execute(f"UPDATE users SET {assignments} WHERE id = ?", (*fields.values(), g.user["id"]))
    db().commit()
    check_badges(db(), g.user["id"])
    db().commit()
    return ok({"user": me_payload(g.user["id"]), "message": "Profile updated."})


@app.route("/api/reviews", methods=["POST"])
@login_required
def create_review():
    data = body()
    try:
        reviewee_id = int(data.get("reviewee_id"))
        rating = int(data.get("rating"))
    except (TypeError, ValueError):
        return err("Rating and student are required.")
    if rating < 1 or rating > 5:
        return err("Rating must be between 1 and 5.")
    if reviewee_id == g.user["id"]:
        return err("You can't review yourself.")
    target = db().execute("SELECT * FROM users WHERE id = ? AND is_active = 1", (reviewee_id,)).fetchone()
    if not target:
        return err("Student not found.", 404)
    comment = str(data.get("comment") or "").strip()[:600]
    session_id = data.get("session_id")
    existing = db().execute(
        "SELECT 1 FROM reviews WHERE reviewer_id = ? AND reviewee_id = ?", (g.user["id"], reviewee_id)
    ).fetchone()
    if existing:
        return err("You've already reviewed this student.", 409)
    db().execute(
        "INSERT INTO reviews (reviewer_id, reviewee_id, rating, comment, session_id, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        (g.user["id"], reviewee_id, rating, comment, session_id, now_iso()),
    )
    db().execute(
        "UPDATE users SET rating_sum = rating_sum + ?, rating_count = rating_count + 1 WHERE id = ?",
        (rating, reviewee_id),
    )
    log_activity(g.user["id"], "review", f"{g.user['name']} left a {rating}★ review for {target['name']}")
    db().commit()
    new_badges = check_badges(db(), reviewee_id)
    db().commit()
    return ok({"message": "Thanks for sharing feedback!", "new_badges": new_badges}, 201)


@app.route("/api/leaderboard", methods=["GET"])
@login_required
def leaderboard():
    rows = db().execute(
        """SELECT * FROM users WHERE role = 'student' AND is_active = 1
           ORDER BY credits DESC, rating_sum * 1.0 / MAX(rating_count, 1) DESC LIMIT 10"""
    ).fetchall()
    return ok({"leaderboard": [
        {**serialize_user(r, viewer=g.user, with_badges=False), "rank": i + 1} for i, r in enumerate(rows)
    ]})


# ===========================================================================
# Conversations & messages (polling-based realtime)
# ===========================================================================

@app.route("/api/conversations", methods=["GET"])
@login_required
def list_conversations():
    uid = g.user["id"]
    rows = db().execute(
        "SELECT * FROM conversations WHERE user1_id = ? OR user2_id = ?", (uid, uid)
    ).fetchall()
    convs = [serialize_conversation(c, uid) for c in rows if conversation_other_user(c, uid)]
    convs.sort(key=lambda c: c["updated_at"] or "", reverse=True)
    return ok({"conversations": convs, "unread_total": sum(c["unread_count"] for c in convs)})


@app.route("/api/conversations", methods=["POST"])
@login_required
def create_conversation():
    data = body()
    try:
        other_id = int(data.get("user_id"))
    except (TypeError, ValueError):
        return err("Choose a student to message.")
    if other_id == g.user["id"]:
        return err("You can't start a conversation with yourself.")
    other = db().execute("SELECT * FROM users WHERE id = ? AND is_active = 1", (other_id,)).fetchone()
    if not other:
        return err("Student not found.", 404)
    a, b = sorted((g.user["id"], other_id))
    row = db().execute("SELECT * FROM conversations WHERE user1_id = ? AND user2_id = ?", (a, b)).fetchone()
    created = False
    if not row:
        cur = db().execute(
            "INSERT INTO conversations (user1_id, user2_id, created_at) VALUES (?, ?, ?)", (a, b, now_iso())
        )
        db().commit()
        created = True
        row = db().execute("SELECT * FROM conversations WHERE id = ?", (cur.lastrowid,)).fetchone()
    return ok({"conversation": serialize_conversation(row, g.user["id"]), "created": created})


@app.route("/api/conversations/<int:conv_id>/messages", methods=["GET"])
@login_required
def get_messages(conv_id: int):
    uid = g.user["id"]
    conv = get_conversation_row(conv_id)
    if not conv or uid not in (conv["user1_id"], conv["user2_id"]):
        return err("Conversation not found.", 404)
    after_id = request.args.get("after_id", default=0, type=int)
    rows = db().execute(
        "SELECT * FROM messages WHERE conversation_id = ? AND id > ? ORDER BY id ASC",
        (conv_id, after_id),
    ).fetchall()
    read_at = now_iso()
    db().execute(
        "UPDATE messages SET read_at = ? WHERE conversation_id = ? AND sender_id != ? AND read_at IS NULL",
        (read_at, conv_id, uid),
    )
    db().commit()
    other = conversation_other_user(conv, uid)
    return ok({
        "messages": [serialize_message(r, uid) for r in rows],
        "other_user": user_brief(other),
        "conversation_id": conv_id,
    })


@app.route("/api/conversations/<int:conv_id>/messages", methods=["POST"])
@login_required
def send_message(conv_id: int):
    uid = g.user["id"]
    conv = get_conversation_row(conv_id)
    if not conv or uid not in (conv["user1_id"], conv["user2_id"]):
        return err("Conversation not found.", 404)
    content = str(body().get("content") or "").strip()[:2000]
    if not content:
        return err("Message can't be empty.")
    cur = db().execute(
        "INSERT INTO messages (conversation_id, sender_id, content, created_at) VALUES (?, ?, ?, ?)",
        (conv_id, uid, content, now_iso()),
    )
    db().commit()
    row = db().execute("SELECT * FROM messages WHERE id = ?", (cur.lastrowid,)).fetchone()
    return ok({"message": serialize_message(row, uid)}, 201)


# ===========================================================================
# Learning sessions
# ===========================================================================

@app.route("/api/sessions", methods=["GET"])
@login_required
def list_sessions():
    uid = g.user["id"]
    scope = str(request.args.get("scope") or "upcoming").lower()
    if scope == "past":
        rows = db().execute(
            SESSION_SELECT + """ WHERE (s.host_id = ? OR s.guest_id = ?) AND s.status IN ('completed','cancelled')
                                 ORDER BY s.scheduled_at DESC LIMIT 40""",
            (uid, uid),
        ).fetchall()
    elif scope == "all":
        rows = db().execute(
            SESSION_SELECT + """ WHERE (s.host_id = ? OR s.guest_id = ? OR (s.guest_id IS NULL AND s.status = 'upcoming'))
                                 ORDER BY s.scheduled_at DESC LIMIT 60""",
            (uid, uid),
        ).fetchall()
    else:
        rows = db().execute(
            SESSION_SELECT + """ WHERE (s.host_id = ? OR s.guest_id = ? OR (s.guest_id IS NULL AND s.host_id != ?))
                                 AND s.status IN ('upcoming','live')
                                 ORDER BY CASE WHEN s.status = 'live' THEN 0 ELSE 1 END, s.scheduled_at ASC LIMIT 40""",
            (uid, uid, uid),
        ).fetchall()
    return ok({"sessions": [serialize_session(r, uid) for r in rows], "scope": scope})


@app.route("/api/sessions", methods=["POST"])
@login_required
def create_session():
    data = body()
    uid = g.user["id"]
    title = re.sub(r"\s+", " ", str(data.get("title") or "").strip())[:110]
    description = str(data.get("description") or "").strip()[:700]
    if len(title) < 4:
        return err("Give your session a clear title (at least 4 characters).")
    skill = clean_skill(data.get("skill") or "")
    if not skill:
        return err("Pick the skill this session covers.")
    scheduled = parse_iso(data.get("scheduled_at"))
    if not scheduled:
        return err("Choose a valid date and time for the session.")
    if scheduled < now_dt() - timedelta(minutes=10):
        return err("Pick a time in the future for your session.")
    try:
        duration = int(data.get("duration_minutes") or 45)
        credits = int(data.get("credits") if data.get("credits") is not None else 10)
    except (TypeError, ValueError):
        return err("Duration and credits must be numbers.")
    if duration < 15 or duration > 240:
        return err("Duration should be between 15 and 240 minutes.")
    if credits < 0 or credits > 50:
        return err("Credits should be between 0 and 50.")
    guest_id = data.get("guest_id")
    guest = None
    if guest_id not in (None, "", "null"):
        try:
            guest_id = int(guest_id)
        except (TypeError, ValueError):
            return err("Invalid learner selection.")
        if guest_id == uid:
            return err("You can't book yourself as the learner.")
        guest = db().execute("SELECT * FROM users WHERE id = ? AND is_active = 1", (guest_id,)).fetchone()
        if not guest:
            return err("Selected learner was not found.", 404)
    else:
        guest_id = None

    created = now_iso()
    token = secrets.token_urlsafe(6).replace("_", "").replace("-", "").lower()
    link = f"https://meet.jit.si/skillsync-{token}"
    cur = db().execute(
        """INSERT INTO rooms (name, description, type, skill, host_id, is_private, created_at)
           VALUES (?, ?, 'session', ?, ?, 1, ?)""",
        (title, description, skill, uid, created),
    )
    room_id = cur.lastrowid
    cur = db().execute(
        """INSERT INTO sessions (title, description, host_id, guest_id, skill, scheduled_at, duration_minutes,
                                 status, credits, meeting_link, room_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'upcoming', ?, ?, ?, ?)""",
        (title, description, uid, guest_id, skill, to_iso(scheduled), duration, credits, link, room_id, created),
    )
    session_id = cur.lastrowid
    db().execute("UPDATE rooms SET session_id = ? WHERE id = ?", (session_id, room_id))
    db().execute("INSERT OR IGNORE INTO room_members (room_id, user_id, joined_at) VALUES (?, ?, ?)", (room_id, uid, created))
    if guest_id:
        db().execute("INSERT OR IGNORE INTO room_members (room_id, user_id, joined_at) VALUES (?, ?, ?)", (room_id, guest_id, created))
    db().execute(
        "INSERT INTO room_messages (room_id, user_id, content, created_at) VALUES (?, ?, ?, ?)",
        (room_id, uid, f"Welcome to '{title}'! 👋 Drop your questions and resources here before we meet.", created),
    )
    log_activity(uid, "session", f"{g.user['name']} scheduled a new session: {title}", created)
    if guest_id:
        log_activity(guest_id, "session", f"{g.user['name']} invited {guest['name']} to '{title}'", created)
    db().commit()
    return ok({"session": serialize_session(get_session_row(session_id), uid), "message": "Session scheduled! Room is ready."}, 201)


@app.route("/api/sessions/<int:session_id>/join", methods=["POST"])
@login_required
def join_session(session_id: int):
    row = get_session_row(session_id)
    if not row:
        return err("Session not found.", 404)
    uid = g.user["id"]
    if row["host_id"] == uid:
        return err("You're already hosting this session.")
    if row["guest_id"] is not None:
        return err("This session already has a learner.", 409)
    if row["status"] != "upcoming":
        return err("This session is no longer open.")
    db().execute("UPDATE sessions SET guest_id = ? WHERE id = ?", (uid, session_id))
    db().execute("INSERT OR IGNORE INTO room_members (room_id, user_id, joined_at) VALUES (?, ?, ?)", (row["room_id"], uid, now_iso()))
    log_activity(uid, "session", f"{g.user['name']} joined '{row['title']}' as a learner")
    log_activity(row["host_id"], "session", f"{g.user['name']} joined your session '{row['title']}'")
    db().commit()
    return ok({"session": serialize_session(get_session_row(session_id), uid), "message": "You're in! See you in the room."})


@app.route("/api/sessions/<int:session_id>/status", methods=["POST"])
@login_required
def update_session_status(session_id: int):
    row = get_session_row(session_id)
    if not row:
        return err("Session not found.", 404)
    uid = g.user["id"]
    new_status = str(body().get("status") or "").lower()
    if new_status not in ("live", "completed", "cancelled"):
        return err("Unsupported session status.")
    is_host = row["host_id"] == uid
    is_guest = row["guest_id"] == uid
    if not (is_host or is_guest):
        return err("Only the session host or learner can update this session.", 403)
    if row["status"] in ("completed", "cancelled"):
        return err("This session is already closed.", 409)

    now = now_iso()
    new_badges: list[str] = []
    credits_moved = 0

    if new_status == "live":
        if not is_host:
            return err("Only the host can start the session.", 403)
        db().execute("UPDATE sessions SET status = 'live' WHERE id = ?", (session_id,))
        log_activity(uid, "session", f"{g.user['name']} started '{row['title']}'")
        message = "Session is live! The room is open."
    elif new_status == "cancelled":
        db().execute("UPDATE sessions SET status = 'cancelled' WHERE id = ?", (session_id,))
        log_activity(uid, "session", f"{g.user['name']} cancelled '{row['title']}'")
        message = "Session cancelled."
    else:
        if row["guest_id"] is None:
            return err("No learner has joined this session yet.")
        host = db().execute("SELECT * FROM users WHERE id = ?", (row["host_id"],)).fetchone()
        guest = db().execute("SELECT * FROM users WHERE id = ?", (row["guest_id"],)).fetchone()
        amount = min(int(row["credits"] or 0), int(guest["credits"] or 0))
        if amount > 0:
            db().execute("UPDATE users SET credits = credits - ? WHERE id = ?", (amount, guest["id"]))
            db().execute("UPDATE users SET credits = credits + ? WHERE id = ?", (amount, host["id"]))
            db().execute(
                "INSERT INTO transactions (user_id, amount, type, description, created_at) VALUES (?, ?, 'spent', ?, ?)",
                (guest["id"], -amount, f"Learned: {row['title']}", now),
            )
            db().execute(
                "INSERT INTO transactions (user_id, amount, type, description, created_at) VALUES (?, ?, 'earned', ?, ?)",
                (host["id"], amount, f"Taught: {row['title']}", now),
            )
            credits_moved = amount
        db().execute("UPDATE sessions SET status = 'completed' WHERE id = ?", (session_id,))
        log_activity(guest["id"], "session", f"{guest['name']} completed '{row['title']}' with {host['name']}")
        log_activity(host["id"], "session", f"{host['name']} completed teaching '{row['title']}' to {guest['name']}")
        db().commit()
        new_badges += check_badges(db(), host["id"])
        new_badges += check_badges(db(), guest["id"])
        message = f"Session completed! {credits_moved} credit{'s' if credits_moved != 1 else ''} moved from learner to mentor."

    db().commit()
    refresh_user()
    return ok({
        "session": serialize_session(get_session_row(session_id), uid),
        "message": message,
        "credits_moved": credits_moved,
        "new_badges": new_badges,
    })


# ===========================================================================
# Collaboration rooms
# ===========================================================================

@app.route("/api/rooms", methods=["GET"])
@login_required
def list_rooms():
    uid = g.user["id"]
    rows = db().execute(
        """SELECT * FROM rooms WHERE type = 'collab' AND (is_private = 0 OR host_id = ?
           OR id IN (SELECT room_id FROM room_members WHERE user_id = ?))
           ORDER BY created_at DESC""",
        (uid, uid),
    ).fetchall()
    return ok({"rooms": [serialize_room(r, uid) for r in rows]})


@app.route("/api/rooms", methods=["POST"])
@login_required
def create_room():
    data = body()
    name = re.sub(r"\s+", " ", str(data.get("name") or "").strip())[:80]
    description = str(data.get("description") or "").strip()[:400]
    skill = clean_skill(data.get("skill") or "")
    if len(name) < 3:
        return err("Give your room a name (at least 3 characters).")
    created = now_iso()
    cur = db().execute(
        """INSERT INTO rooms (name, description, type, skill, host_id, is_private, created_at)
           VALUES (?, ?, 'collab', ?, ?, 0, ?)""",
        (name, description, skill, g.user["id"], created),
    )
    rid = cur.lastrowid
    db().execute("INSERT INTO room_members (room_id, user_id, joined_at) VALUES (?, ?, ?)", (rid, g.user["id"], created))
    log_activity(g.user["id"], "room", f"{g.user['name']} opened a new room: {name}", created)
    db().commit()
    row = db().execute("SELECT * FROM rooms WHERE id = ?", (rid,)).fetchone()
    return ok({"room": serialize_room(row, g.user["id"]), "message": "Collaboration room created!"}, 201)


@app.route("/api/rooms/<int:room_id>", methods=["GET"])
@login_required
def get_room(room_id: int):
    row = db().execute("SELECT * FROM rooms WHERE id = ?", (room_id,)).fetchone()
    if not row:
        return err("Room not found.", 404)
    uid = g.user["id"]
    is_member = db().execute("SELECT 1 FROM room_members WHERE room_id = ? AND user_id = ?", (room_id, uid)).fetchone()
    if row["is_private"] and not is_member and row["host_id"] != uid:
        return err("This room is private.", 403)
    return ok({"room": serialize_room(row, uid), "is_member": bool(is_member)})


@app.route("/api/rooms/<int:room_id>/join", methods=["POST"])
@login_required
def join_room(room_id: int):
    row = db().execute("SELECT * FROM rooms WHERE id = ?", (room_id,)).fetchone()
    if not row:
        return err("Room not found.", 404)
    uid = g.user["id"]
    if row["type"] == "collab" and row["is_private"] and row["host_id"] != uid:
        return err("This room is invite-only.", 403)
    db().execute("INSERT OR IGNORE INTO room_members (room_id, user_id, joined_at) VALUES (?, ?, ?)", (room_id, uid, now_iso()))
    log_activity(uid, "room", f"{g.user['name']} joined the room '{row['name']}'")
    db().commit()
    return ok({"room": serialize_room(row, uid), "message": f"Joined {row['name']}!"})


@app.route("/api/rooms/<int:room_id>/messages", methods=["GET"])
@login_required
def get_room_messages(room_id: int):
    row = db().execute("SELECT * FROM rooms WHERE id = ?", (room_id,)).fetchone()
    if not row:
        return err("Room not found.", 404)
    uid = g.user["id"]
    is_member = db().execute("SELECT 1 FROM room_members WHERE room_id = ? AND user_id = ?", (room_id, uid)).fetchone()
    if row["is_private"] and not is_member and row["host_id"] != uid:
        return err("This room is private.", 403)
    after_id = request.args.get("after_id", default=0, type=int)
    rows = db().execute(
        """SELECT rm.*, u.name AS sender_name, u.avatar_color AS sender_color, u.avatar_url AS sender_avatar
           FROM room_messages rm JOIN users u ON u.id = rm.user_id
           WHERE rm.room_id = ? AND rm.id > ? ORDER BY rm.id ASC""",
        (room_id, after_id),
    ).fetchall()
    return ok({"messages": [serialize_room_message(r) for r in rows], "room": serialize_room(row, uid)})


@app.route("/api/rooms/<int:room_id>/messages", methods=["POST"])
@login_required
def send_room_message(room_id: int):
    row = db().execute("SELECT * FROM rooms WHERE id = ?", (room_id,)).fetchone()
    if not row:
        return err("Room not found.", 404)
    uid = g.user["id"]
    is_member = db().execute("SELECT 1 FROM room_members WHERE room_id = ? AND user_id = ?", (room_id, uid)).fetchone()
    if row["is_private"] and not is_member and row["host_id"] != uid:
        return err("This room is private.", 403)
    if not is_member:
        if row["type"] != "collab":
            return err("You're not a member of this room.", 403)
        db().execute("INSERT OR IGNORE INTO room_members (room_id, user_id, joined_at) VALUES (?, ?, ?)", (room_id, uid, now_iso()))
    content = str(body().get("content") or "").strip()[:1500]
    if not content:
        return err("Message can't be empty.")
    cur = db().execute(
        "INSERT INTO room_messages (room_id, user_id, content, created_at) VALUES (?, ?, ?, ?)",
        (room_id, uid, content, now_iso()),
    )
    db().commit()
    msg = db().execute(
        """SELECT rm.*, u.name AS sender_name, u.avatar_color AS sender_color, u.avatar_url AS sender_avatar
           FROM room_messages rm JOIN users u ON u.id = rm.user_id WHERE rm.id = ?""",
        (cur.lastrowid,),
    ).fetchone()
    return ok({"message": serialize_room_message(msg)}, 201)


# ===========================================================================
# Project hub
# ===========================================================================

@app.route("/api/projects", methods=["GET"])
@login_required
def list_projects():
    q = str(request.args.get("q") or "").strip().lower()
    category = str(request.args.get("category") or "").strip().lower()
    status = str(request.args.get("status") or "").strip().lower()
    rows = db().execute("SELECT * FROM projects ORDER BY created_at DESC").fetchall()
    projects = []
    for r in rows:
        if status and r["status"].lower() != status:
            continue
        if category and r["category"].lower() != category:
            continue
        p = serialize_project(r, viewer=g.user)
        if q:
            hay = " ".join([p["title"], p["description"], p["category"], " ".join(p["skills_needed"]), p["owner"]["name"]]).lower()
            if q not in hay:
                continue
        projects.append(p)
    # sort: open first, then best match for the viewer
    projects.sort(key=lambda p: (0 if p["status"] == "open" else 1, -p["match_score"]))
    cats = sorted({r["category"] for r in rows if r["category"]})
    return ok({"projects": projects, "categories": cats})


@app.route("/api/projects", methods=["POST"])
@login_required
def create_project():
    data = body()
    title = re.sub(r"\s+", " ", str(data.get("title") or "").strip())[:90]
    description = str(data.get("description") or "").strip()[:1200]
    category = str(data.get("category") or "Other").strip()[:40] or "Other"
    needed = normalize_skill_list(data.get("skills_needed"), limit=10)
    if len(title) < 4:
        return err("Give your project a clear title (at least 4 characters).")
    if len(description) < 20:
        return err("Describe your project in at least 20 characters so teammates know what they're joining.")
    if not needed:
        return err("Add at least one skill you're looking for.")
    try:
        team_size = int(data.get("team_size") or 4)
    except (TypeError, ValueError):
        return err("Team size must be a number.")
    if team_size < 2 or team_size > 12:
        return err("Team size should be between 2 and 12.")
    deadline = data.get("deadline") or None
    if deadline:
        try:
            deadline = datetime.strptime(str(deadline)[:10], "%Y-%m-%d").strftime("%Y-%m-%d")
        except ValueError:
            return err("Deadline must be a valid date.")
    created = now_iso()
    cur = db().execute(
        """INSERT INTO projects (title, description, category, owner_id, skills_needed, team_size, status, deadline, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?)""",
        (title, description, category, g.user["id"], jdumps(needed), team_size, deadline, created),
    )
    pid = cur.lastrowid
    db().execute(
        "INSERT INTO project_members (project_id, user_id, role, status, joined_at) VALUES (?, ?, 'Project Lead', 'member', ?)",
        (pid, g.user["id"], created),
    )
    log_activity(g.user["id"], "project", f"{g.user['name']} launched a new project: {title}", created)
    db().commit()
    check_badges(db(), g.user["id"])
    db().commit()
    row = db().execute("SELECT * FROM projects WHERE id = ?", (pid,)).fetchone()
    return ok({"project": serialize_project(row, viewer=g.user, detail=True), "message": "Project is live! Teammates can now apply."}, 201)


@app.route("/api/projects/<int:project_id>", methods=["GET"])
@login_required
def get_project(project_id: int):
    row = db().execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
    if not row:
        return err("Project not found.", 404)
    return ok({"project": serialize_project(row, viewer=g.user, detail=True)})


@app.route("/api/projects/<int:project_id>/apply", methods=["POST"])
@login_required
def apply_project(project_id: int):
    row = db().execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
    if not row:
        return err("Project not found.", 404)
    uid = g.user["id"]
    if row["owner_id"] == uid:
        return err("You already lead this project.")
    if row["status"] != "open":
        return err("This project isn't accepting new applications right now.")
    existing = db().execute(
        "SELECT * FROM project_members WHERE project_id = ? AND user_id = ?", (project_id, uid)
    ).fetchone()
    if existing:
        if existing["status"] == "pending":
            return err("Your application is already pending.", 409)
        if existing["status"] == "member":
            return err("You're already on this team.", 409)
    accepted = db().execute(
        "SELECT COUNT(*) AS c FROM project_members WHERE project_id = ? AND status = 'member'", (project_id,)
    ).fetchone()["c"]
    if accepted >= row["team_size"]:
        return err("This team is already full.", 409)
    data = body()
    role = re.sub(r"\s+", " ", str(data.get("role") or "Collaborator").strip())[:50] or "Collaborator"
    message = str(data.get("message") or "").strip()[:500]
    db().execute(
        """INSERT INTO project_members (project_id, user_id, role, status, message, joined_at)
           VALUES (?, ?, ?, 'pending', ?, ?)""",
        (project_id, uid, role, message, now_iso()),
    )
    log_activity(uid, "project", f"{g.user['name']} applied to join {row['title']}", now_iso())
    db().commit()
    return ok({"message": "Application sent! The project lead will review it soon.", "status": "pending"}, 201)


@app.route("/api/projects/<int:project_id>/applications/<int:applicant_id>/respond", methods=["POST"])
@login_required
def respond_application(project_id: int, applicant_id: int):
    row = db().execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
    if not row:
        return err("Project not found.", 404)
    if row["owner_id"] != g.user["id"]:
        return err("Only the project lead can review applications.", 403)
    app_row = db().execute(
        "SELECT * FROM project_members WHERE project_id = ? AND user_id = ? AND status = 'pending'",
        (project_id, applicant_id),
    ).fetchone()
    if not app_row:
        return err("Application not found.", 404)
    applicant = db().execute("SELECT * FROM users WHERE id = ?", (applicant_id,)).fetchone()
    action = str(body().get("action") or "").lower()
    if action == "accept":
        if row["status"] != "open":
            return err("This project is no longer open for new members.")
        accepted = db().execute(
            "SELECT COUNT(*) AS c FROM project_members WHERE project_id = ? AND status = 'member'", (project_id,)
        ).fetchone()["c"]
        if accepted >= row["team_size"]:
            return err("Your team is already full. Increase team size or decline the application.", 409)
        db().execute(
            "UPDATE project_members SET status = 'member', joined_at = ? WHERE project_id = ? AND user_id = ?",
            (now_iso(), project_id, applicant_id),
        )
        log_activity(applicant_id, "project", f"{applicant['name']} joined {row['title']} as {app_row['role']}", now_iso())
        log_activity(g.user["id"], "project", f"{g.user['name']} accepted {applicant['name']} into {row['title']}", now_iso())
        db().commit()
        check_badges(db(), applicant_id)
        db().commit()
        message = f"{applicant['name']} is now on the team! 🎉"
    elif action == "decline":
        db().execute(
            "DELETE FROM project_members WHERE project_id = ? AND user_id = ? AND status = 'pending'",
            (project_id, applicant_id),
        )
        db().commit()
        message = f"Application from {applicant['name']} declined."
    else:
        return err("Action must be 'accept' or 'decline'.")
    return ok({"project": serialize_project(row, viewer=g.user, detail=True), "message": message})


@app.route("/api/projects/<int:project_id>/status", methods=["POST"])
@login_required
def update_project_status(project_id: int):
    row = db().execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
    if not row:
        return err("Project not found.", 404)
    if row["owner_id"] != g.user["id"]:
        return err("Only the project lead can update the project.", 403)
    status = str(body().get("status") or "").lower()
    if status not in ("open", "in_progress", "completed"):
        return err("Unsupported project status.")
    db().execute("UPDATE projects SET status = ? WHERE id = ?", (status, project_id))
    log_activity(g.user["id"], "project", f"{g.user['name']} marked {row['title']} as {status.replace('_', ' ')}", now_iso())
    db().commit()
    row = db().execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
    return ok({"project": serialize_project(row, viewer=g.user, detail=True), "message": "Project updated."})


# ===========================================================================
# Credits & badges
# ===========================================================================

@app.route("/api/credits", methods=["GET"])
@login_required
def credits_overview():
    uid = g.user["id"]
    txns = db().execute(
        "SELECT * FROM transactions WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 40", (uid,)
    ).fetchall()
    all_badges = db().execute("SELECT * FROM badges ORDER BY id ASC").fetchall()
    earned_rows = db().execute("SELECT badge_id, earned_at FROM user_badges WHERE user_id = ?", (uid,)).fetchall()
    earned_map = {r["badge_id"]: r["earned_at"] for r in earned_rows}
    badges = [
        {"id": b["id"], "slug": b["slug"], "name": b["name"], "description": b["description"],
         "icon": b["icon"], "color": b["color"], "criteria": b["criteria"],
         "earned": b["id"] in earned_map, "earned_at": earned_map.get(b["id"])}
        for b in all_badges
    ]
    earned_total = db().execute(
        "SELECT COALESCE(SUM(amount), 0) AS s FROM transactions WHERE user_id = ? AND amount > 0", (uid,)
    ).fetchone()["s"]
    spent_total = db().execute(
        "SELECT COALESCE(SUM(-amount), 0) AS s FROM transactions WHERE user_id = ? AND amount < 0", (uid,)
    ).fetchone()["s"]
    top = db().execute(
        """SELECT * FROM users WHERE role = 'student' AND is_active = 1
           ORDER BY credits DESC, (rating_sum * 1.0 / MAX(rating_count, 1)) DESC LIMIT 8"""
    ).fetchall()
    leaderboard = [
        {**serialize_user(r, viewer=g.user, with_badges=False), "rank": i + 1} for i, r in enumerate(top)
    ]
    return ok({
        "balance": g.user["credits"],
        "earned_total": earned_total,
        "spent_total": spent_total,
        "transactions": [
            {"id": t["id"], "amount": t["amount"], "type": t["type"], "description": t["description"],
             "created_at": t["created_at"], "time_label": relative_time_label(t["created_at"])}
            for t in txns
        ],
        "badges": badges,
        "badges_earned": len(earned_map),
        "badges_total": len(all_badges),
        "leaderboard": leaderboard,
    })


# ===========================================================================
# Admin
# ===========================================================================

@app.route("/api/admin/stats", methods=["GET"])
@admin_required
def admin_stats():
    def scalar(sql: str, params: tuple = ()) -> int:
        return db().execute(sql, params).fetchone()[0] or 0

    counts = {
        "users": scalar("SELECT COUNT(*) FROM users"),
        "students": scalar("SELECT COUNT(*) FROM users WHERE role='student'"),
        "active_students": scalar("SELECT COUNT(*) FROM users WHERE role='student' AND is_active=1"),
        "verified": scalar("SELECT COUNT(*) FROM users WHERE is_verified=1"),
        "sessions": scalar("SELECT COUNT(*) FROM sessions"),
        "completed_sessions": scalar("SELECT COUNT(*) FROM sessions WHERE status='completed'"),
        "upcoming_sessions": scalar("SELECT COUNT(*) FROM sessions WHERE status IN ('upcoming','live')"),
        "projects": scalar("SELECT COUNT(*) FROM projects"),
        "open_projects": scalar("SELECT COUNT(*) FROM projects WHERE status='open'"),
        "messages": scalar("SELECT COUNT(*) FROM messages") + scalar("SELECT COUNT(*) FROM room_messages"),
        "rooms": scalar("SELECT COUNT(*) FROM rooms WHERE type='collab'"),
        "reviews": scalar("SELECT COUNT(*) FROM reviews"),
        "credits_in_circulation": scalar("SELECT COALESCE(SUM(credits), 0) FROM users WHERE role='student'"),
        "pending_applications": scalar("SELECT COUNT(*) FROM project_members WHERE status='pending'"),
    }

    # 7-day platform activity
    series = []
    for offset in range(6, -1, -1):
        day = (now_dt() - timedelta(days=offset)).date()
        start = to_iso(datetime(day.year, day.month, day.day, tzinfo=timezone.utc))
        end = to_iso(datetime(day.year, day.month, day.day, tzinfo=timezone.utc) + timedelta(days=1))
        acts = scalar("SELECT COUNT(*) FROM activities WHERE created_at >= ? AND created_at < ?", (start, end))
        msgs = scalar("SELECT COUNT(*) FROM messages WHERE created_at >= ? AND created_at < ?", (start, end))
        series.append({"label": day.strftime("%a"), "date": day.isoformat(), "count": acts + msgs})

    skill_rows = db().execute("SELECT teach_skills, learn_skills FROM users WHERE role='student' AND is_active=1").fetchall()
    skill_counts = skill_count_map(skill_rows)
    skill_distribution = [
        {"name": k, "count": v, "category": skill_category(k)}
        for k, v in sorted(skill_counts.items(), key=lambda kv: -kv[1])[:8]
    ]

    session_status = [
        {"status": r["status"], "count": r["c"]}
        for r in db().execute("SELECT status, COUNT(*) AS c FROM sessions GROUP BY status").fetchall()
    ]
    project_status = [
        {"status": r["status"], "count": r["c"]}
        for r in db().execute("SELECT status, COUNT(*) AS c FROM projects GROUP BY status").fetchall()
    ]

    feed_rows = db().execute(
        """SELECT a.*, u.name AS user_name, u.avatar_color AS user_color
           FROM activities a LEFT JOIN users u ON u.id = a.user_id
           ORDER BY a.created_at DESC LIMIT 12"""
    ).fetchall()
    recent_activity = [
        {"id": a["id"], "type": a["type"], "text": a["text"], "created_at": a["created_at"],
         "time_label": relative_time_label(a["created_at"]),
         "user_name": a["user_name"], "user_color": a["user_color"]}
        for a in feed_rows
    ]
    top_rows = db().execute(
        "SELECT * FROM users WHERE role='student' ORDER BY credits DESC LIMIT 5"
    ).fetchall()
    top_users = [
        {**serialize_user(r, viewer=g.user, with_badges=False), "credits": r["credits"]} for r in top_rows
    ]
    avg_rating = db().execute("SELECT AVG(rating) AS a FROM reviews").fetchone()["a"] or 0
    counts["avg_rating"] = round(float(avg_rating), 2)
    return ok({
        "counts": counts,
        "activity_series": series,
        "skill_distribution": skill_distribution,
        "session_status": session_status,
        "project_status": project_status,
        "recent_activity": recent_activity,
        "top_users": top_users,
    })


@app.route("/api/admin/users", methods=["GET"])
@admin_required
def admin_users():
    q = str(request.args.get("q") or "").strip().lower()
    rows = db().execute("SELECT * FROM users ORDER BY (role = 'admin') DESC, created_at DESC").fetchall()
    users = []
    for r in rows:
        if q and q not in (r["name"] + " " + r["email"] + " " + (r["university"] or "")).lower():
            continue
        u = serialize_user(r, viewer=g.user, with_badges=True, with_stats=True)
        u["credits"] = r["credits"]
        user_projects = db().execute(
            "SELECT COUNT(*) AS c FROM project_members WHERE user_id = ? AND status = 'member'", (r["id"],)
        ).fetchone()["c"]
        u["projects_count"] = user_projects
        users.append(u)
    return ok({"users": users, "total": len(users)})


@app.route("/api/admin/users/<int:user_id>", methods=["PATCH"])
@admin_required
def admin_update_user(user_id: int):
    row = db().execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    if not row:
        return err("User not found.", 404)
    data = body()
    fields: dict[str, Any] = {}
    if "is_active" in data:
        fields["is_active"] = 1 if data["is_active"] else 0
    if "is_verified" in data:
        fields["is_verified"] = 1 if data["is_verified"] else 0
    if "role" in data:
        role = str(data["role"]).lower()
        if role not in ("student", "admin"):
            return err("Role must be student or admin.")
        fields["role"] = role
    if not fields:
        return err("Nothing to update.")
    if user_id == g.user["id"]:
        if fields.get("is_active") == 0:
            return err("You can't deactivate your own admin account.")
        if fields.get("role") == "student":
            return err("You can't remove your own admin role.")
    if fields.get("is_active") == 0 and row["role"] == "admin":
        admins = db().execute("SELECT COUNT(*) AS c FROM users WHERE role='admin' AND is_active=1").fetchone()["c"]
        if admins <= 1:
            return err("At least one active admin is required.", 409)
    assignments = ", ".join(f"{k} = ?" for k in fields)
    db().execute(f"UPDATE users SET {assignments} WHERE id = ?", (*fields.values(), user_id))
    changes = ", ".join(f"{k}={v}" for k, v in fields.items())
    log_activity(g.user["id"], "admin", f"Admin updated {row['name']} ({changes})", now_iso())
    db().commit()
    updated = db().execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    return ok({"user": serialize_user(updated, viewer=g.user, with_badges=True, with_stats=True), "message": "User updated."})


# ===========================================================================
# Frontend + errors
# ===========================================================================

@app.route("/")
def index():
    return send_from_directory(app.static_folder, "index.html")


@app.route("/<path:path>")
def catch_all(path: str):
    if path.startswith("api/"):
        return err("API endpoint not found.", 404)
    if path.startswith("static/"):
        return err("File not found.", 404)
    return send_from_directory(app.static_folder, "index.html")


@app.errorhandler(404)
def handle_404(_e):
    if request.path.startswith("/api/"):
        return err("API endpoint not found.", 404)
    return send_from_directory(app.static_folder, "index.html")


@app.errorhandler(405)
def handle_405(_e):
    return err("Method not allowed.", 405)


bootstrap()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5000"))
    debug = os.environ.get("FLASK_DEBUG", "0") == "1"
    print(f"\n  SkillSync running at http://127.0.0.1:{port}\n")
    app.run(host="0.0.0.0", port=port, debug=debug)
