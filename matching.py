"""Skill matching engine + badge rules for SkillSync."""
from __future__ import annotations

import math
import re
from datetime import datetime, timedelta, timezone
from typing import Any

from database import jdumps, jloads

SKILL_CATEGORIES: dict[str, list[str]] = {
    "Programming": [
        "Python", "JavaScript", "TypeScript", "Java", "C++", "C#", "SQL", "HTML/CSS",
        "React", "Next.js", "Node.js", "Web Development", "App Development", "Flutter",
        "Django", "Flask", "APIs", "Git", "Data Structures", "Algorithms", "Blockchain",
        "Web3", "Solidity", "Cybersecurity", "Cloud Computing", "DevOps", "Linux",
    ],
    "Data & AI": [
        "Machine Learning", "Deep Learning", "Data Science", "Data Analysis", "Statistics",
        "Pandas", "NumPy", "TensorFlow", "PyTorch", "NLP", "Computer Vision", "AI",
        "Prompt Engineering", "Excel", "Tableau", "Power BI", "R", "Data Visualization",
    ],
    "Design": [
        "UI/UX Design", "Figma", "Graphic Design", "Illustrator", "Photoshop", "Animation",
        "3D Modeling", "Blender", "Canva", "Design Thinking", "Wireframing", "Branding",
        "Motion Design", "Typography", "Prototyping",
    ],
    "Business": [
        "Digital Marketing", "SEO", "Content Writing", "Copywriting", "Public Speaking",
        "Product Management", "Finance", "Accounting", "Marketing", "Entrepreneurship",
        "Sales", "Leadership", "Project Management", "Presentation Design", "Resume Writing",
        "Negotiation", "Business Strategy",
    ],
    "Languages": [
        "English", "Spanish", "French", "German", "Japanese", "Korean", "Hindi",
        "Mandarin", "Arabic", "Portuguese", "Italian",
    ],
    "Creative": [
        "Video Editing", "Photography", "Music Production", "Guitar", "Piano", "Singing",
        "Drawing", "Painting", "Filmmaking", "Dance", "Acting", "Creative Writing",
    ],
    "Academics": [
        "Calculus", "Physics", "Chemistry", "Biology", "Economics", "Psychology",
        "Essay Writing", "Research", "Mathematics", "Literature", "History",
        "Environmental Science", "Accounting",
    ],
}

SKILL_BY_KEY: dict[str, tuple[str, str]] = {}
for _cat, _skills in SKILL_CATEGORIES.items():
    for _skill in _skills:
        SKILL_BY_KEY[_skill.lower()] = (_skill, _cat)

ALIASES = {
    "ml": "Machine Learning",
    "ai": "AI",
    "ux": "UI/UX Design",
    "ui/ux": "UI/UX Design",
    "ui ux": "UI/UX Design",
    "uiux": "UI/UX Design",
    "web dev": "Web Development",
    "webdev": "Web Development",
    "frontend": "Web Development",
    "front-end": "Web Development",
    "ds": "Data Science",
    "data analytics": "Data Analysis",
    "js": "JavaScript",
    "node": "Node.js",
    "reactjs": "React",
    "react.js": "React",
    "nextjs": "Next.js",
    "c++": "C++",
    "cpp": "C++",
    "python3": "Python",
    "public speaking": "Public Speaking",
    "content creation": "Content Writing",
    "video editing": "Video Editing",
    "photo": "Photography",
    "photoshop": "Photoshop",
    "figma": "Figma",
    "graphic design": "Graphic Design",
}

ALL_KNOWN_SKILLS = sorted({s for skills in SKILL_CATEGORIES.values() for s in skills})


def clean_skill(raw: Any) -> str:
    text = re.sub(r"\s+", " ", str(raw or "").strip())
    text = text[:40].strip(" .,;")
    if not text:
        return ""
    key = text.lower()
    if key in ALIASES:
        return ALIASES[key]
    if key in SKILL_BY_KEY:
        return SKILL_BY_KEY[key][0]
    # Title-case custom skills nicely, preserving +/# and known casing
    return " ".join(
        part if part in {"and", "of", "for", "in", "with", "&"} else part[:1].upper() + part[1:]
        for part in text.split(" ")
    )


def normalize_skill_list(raw: Any, limit: int = 12) -> list[str]:
    if isinstance(raw, str):
        raw = [p for p in re.split(r"[,;\n]", raw)]
    if not isinstance(raw, list):
        return []
    out: list[str] = []
    seen: set[str] = set()
    for item in raw:
        skill = clean_skill(item)
        key = skill.lower()
        if skill and key not in seen:
            seen.add(key)
            out.append(skill)
        if len(out) >= limit:
            break
    return out


def skill_category(skill: str) -> str:
    hit = SKILL_BY_KEY.get(skill.lower())
    if hit:
        return hit[1]
    low = skill.lower()
    if any(k in low for k in ("code", "dev", "program", "web", "app", "data", "sql", "cloud", "cyber")):
        return "Programming"
    if any(k in low for k in ("design", "art", "draw", "photo", "video", "edit", "anim", "music")):
        return "Design"
    if any(k in low for k in ("market", "business", "finance", "speak", "lead", "manage", "write")):
        return "Business"
    if any(k in low for k in ("math", "phys", "chem", "bio", "science", "research", "history")):
        return "Academics"
    return "Other"


def _skill_match_level(wanted: str, offered: list[str]) -> tuple[float, str | None, bool]:
    """Return (0..1 score, matched skill or None, exact?)."""
    w = wanted.lower()
    for skill in offered:
        if skill.lower() == w:
            return 1.0, skill, True
    w_cat = skill_category(wanted)
    if w_cat != "Other":
        for skill in offered:
            if skill_category(skill) == w_cat:
                return 0.4, skill, False
    return 0.0, None, False


def compute_match(me: dict[str, Any], other: dict[str, Any], activities_7d: int = 0) -> dict[str, Any]:
    """Score how well two students complement each other on a 0-99 scale."""
    my_teach = jloads(me.get("teach_skills"), [])
    my_learn = jloads(me.get("learn_skills"), [])
    their_teach = jloads(other.get("teach_skills"), [])
    their_learn = jloads(other.get("learn_skills"), [])

    matched_teach: list[str] = []
    matched_learn: list[str] = []
    teach_total = 0.0
    exact_teach = 0
    for wanted in my_learn:
        level, matched, exact = _skill_match_level(wanted, their_teach)
        if level > 0 and matched:
            teach_total += level
            if exact:
                exact_teach += 1
                matched_teach.append(matched)
            elif matched not in matched_teach:
                matched_teach.append(matched)

    exchange_total = 0.0
    exact_exchange = 0
    for wanted in their_learn:
        level, matched, exact = _skill_match_level(wanted, my_teach)
        if level > 0 and matched:
            exchange_total += level
            if exact:
                exact_exchange += 1
                matched_learn.append(matched)
            elif matched not in matched_learn:
                matched_learn.append(matched)

    teach_score = min(1.0, teach_total / max(1, min(len(my_learn), 3)))
    exchange_score = min(1.0, exchange_total / max(1, min(len(their_learn), 3)))
    rating_avg = (other.get("rating_sum", 0) / other["rating_count"]) if other.get("rating_count") else 4.0
    rating_score = max(0.0, min(1.0, rating_avg / 5.0))
    activity_score = min(1.0, 0.45 + activities_7d * 0.12)

    raw = (
        0.64 * teach_score
        + 0.21 * exchange_score
        + 0.09 * rating_score
        + 0.06 * activity_score
    )
    score = int(round(44 + 55 * raw))
    score = max(35, min(99, score))

    reasons: list[str] = []
    if matched_teach:
        names = ", ".join(matched_teach[:2])
        reasons.append(f"Teaches {names} — on your learning list")
    if matched_learn:
        names = ", ".join(matched_learn[:2])
        reasons.append(f"Wants to learn {names} — skills you can teach")
    if not matched_teach and not matched_learn:
        reasons.append("Fresh perspective — broaden your skill horizon")
    if other.get("rating_count", 0) >= 2 and rating_avg >= 4.5:
        reasons.append(f"Top-rated peer ({rating_avg:.1f}★ from {other['rating_count']} reviews)")
    if other.get("is_verified"):
        reasons.append("Verified student profile")

    return {
        "match_score": score,
        "reasons": reasons,
        "matched_teach": matched_teach[:4],
        "matched_learn": matched_learn[:4],
        "exact_teach": exact_teach,
        "exact_exchange": exact_exchange,
    }


def popularity(skills: list[str], counts: dict[str, int]) -> list[dict[str, Any]]:
    out = []
    for skill, count in sorted(counts.items(), key=lambda kv: (-kv[1], kv[0])):
        out.append({"name": skill, "count": count, "category": skill_category(skill)})
    return out


def relative_time_label(iso: str | None) -> str:
    if not iso:
        return "a while ago"
    try:
        dt = datetime.fromisoformat(iso.replace("Z", "+00:00"))
    except ValueError:
        return "recently"
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    delta = datetime.now(timezone.utc) - dt
    secs = max(0, int(delta.total_seconds()))
    if secs < 60:
        return "just now"
    if secs < 3600:
        return f"{secs // 60}m ago"
    if secs < 86400:
        return f"{secs // 3600}h ago"
    if secs < 7 * 86400:
        return f"{secs // 86400}d ago"
    return dt.strftime("%b %d")


# ---------------------------------------------------------------------------
# Badges
# ---------------------------------------------------------------------------

BADGE_DEFS: list[dict[str, str]] = [
    {
        "slug": "welcome",
        "name": "First Step",
        "description": "Joined the SkillSync community and started your learning journey.",
        "icon": "sparkles",
        "color": "#22D3EE",
        "criteria": "Create your SkillSync account",
    },
    {
        "slug": "match_maker",
        "name": "Exchange Ready",
        "description": "Listed at least two skills to teach and two skills to learn.",
        "icon": "layers",
        "color": "#A78BFA",
        "criteria": "Add 2+ teach skills and 2+ learn skills",
    },
    {
        "slug": "first_session",
        "name": "First Session",
        "description": "Completed your first peer learning session.",
        "icon": "video",
        "color": "#34D399",
        "criteria": "Complete 1 learning session",
    },
    {
        "slug": "mentor",
        "name": "Mentor Mind",
        "description": "Hosted three completed sessions and helped peers level up.",
        "icon": "graduation-cap",
        "color": "#FBBF24",
        "criteria": "Host 3 completed sessions",
    },
    {
        "slug": "team_player",
        "name": "Team Player",
        "description": "Became an active member of a SkillSync project team.",
        "icon": "users",
        "color": "#F472B6",
        "criteria": "Join a project team",
    },
    {
        "slug": "top_rated",
        "name": "Top Rated",
        "description": "Earned a 4.5+ average rating from at least three peer reviews.",
        "icon": "star",
        "color": "#FACC15",
        "criteria": "4.5+ rating from 3+ reviews",
    },
    {
        "slug": "skill_sharer",
        "name": "Skill Sharer",
        "description": "Offered three or more skills to teach the community.",
        "icon": "zap",
        "color": "#38BDF8",
        "criteria": "Add 3+ teach skills",
    },
    {
        "slug": "credit_collector",
        "name": "Credit Collector",
        "description": "Built up a balance of 100+ SkillSync credits.",
        "icon": "trophy",
        "color": "#C084FC",
        "criteria": "Reach 100+ credits",
    },
]


def ensure_badges(db) -> None:
    for badge in BADGE_DEFS:
        db.execute(
            """INSERT INTO badges (slug, name, description, icon, color, criteria)
               VALUES (?, ?, ?, ?, ?, ?)
               ON CONFLICT(slug) DO UPDATE SET
                 name=excluded.name, description=excluded.description,
                 icon=excluded.icon, color=excluded.color, criteria=excluded.criteria""",
            (
                badge["slug"], badge["name"], badge["description"],
                badge["icon"], badge["color"], badge["criteria"],
            ),
        )
    db.commit()


def check_badges(db, user_id: int) -> list[str]:
    """Evaluate badge rules for a user, persist new badges, and log activity."""
    user = db.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    if not user:
        return []
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    teach = jloads(user["teach_skills"], [])
    learn = jloads(user["learn_skills"], [])
    completed = db.execute(
        "SELECT COUNT(*) c FROM sessions WHERE status = 'completed' AND (host_id = ? OR guest_id = ?)",
        (user_id, user_id),
    ).fetchone()["c"]
    hosted = db.execute(
        "SELECT COUNT(*) c FROM sessions WHERE status = 'completed' AND host_id = ?", (user_id,)
    ).fetchone()["c"]
    projects = db.execute(
        "SELECT COUNT(*) c FROM project_members WHERE user_id = ? AND status = 'member'", (user_id,)
    ).fetchone()["c"]
    avg = (user["rating_sum"] / user["rating_count"]) if user["rating_count"] else 0
    eligible: list[str] = ["welcome"]
    if len(teach) >= 2 and len(learn) >= 2:
        eligible.append("match_maker")
    if completed >= 1:
        eligible.append("first_session")
    if hosted >= 3:
        eligible.append("mentor")
    if projects >= 1:
        eligible.append("team_player")
    if user["rating_count"] >= 3 and avg >= 4.5:
        eligible.append("top_rated")
    if len(teach) >= 3:
        eligible.append("skill_sharer")
    if user["credits"] >= 100:
        eligible.append("credit_collector")

    new_badges: list[str] = []
    for slug in eligible:
        badge = db.execute("SELECT id, name FROM badges WHERE slug = ?", (slug,)).fetchone()
        if not badge:
            continue
        cur = db.execute(
            "INSERT OR IGNORE INTO user_badges (user_id, badge_id, earned_at) VALUES (?, ?, ?)",
            (user_id, badge["id"], now),
        )
        if cur.rowcount:
            new_badges.append(badge["name"])
            db.execute(
                "INSERT INTO activities (user_id, type, text, created_at) VALUES (?, 'badge', ?, ?)",
                (user_id, f"{user['name']} earned the {badge['name']} badge", now),
            )
    if new_badges:
        db.commit()
    return new_badges


def skill_count_map(users: list[Any]) -> dict[str, int]:
    counts: dict[str, int] = {}
    for u in users:
        for skill in jloads(u["teach_skills"], []):
            counts[skill] = counts.get(skill, 0) + 1
        for skill in jloads(u["learn_skills"], []):
            counts[skill] = counts.get(skill, 0) + 1
    return counts
