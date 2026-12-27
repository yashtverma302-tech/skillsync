"""Seed SkillSync with rich, realistic demo data."""
from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone

from werkzeug.security import generate_password_hash

from database import get_db, init_schema, jdumps
from matching import check_badges, ensure_badges

AVATAR_COLORS = [
    "#7C3AED", "#22D3EE", "#EC4899", "#F59E0B", "#10B981",
    "#3B82F6", "#A855F7", "#F43F5E", "#14B8A6", "#6366F1",
]

STUDENT_PASSWORD = "Student123!"
DEMO_EMAIL = "demo@skillsync.demo"
DEMO_PASSWORD = "Demo123!"
ADMIN_EMAIL = "admin@skillsync.demo"
ADMIN_PASSWORD = "Admin123!"


def iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def seed_database(db=None, force: bool = False) -> bool:
    own = db is None
    if own:
        db = get_db()
    try:
        init_schema(db)
        ensure_badges(db)
        existing = db.execute("SELECT COUNT(*) AS c FROM users").fetchone()["c"]
        if existing and not force:
            return False
        if force:
            for table in [
                "activities", "transactions", "reviews", "messages", "conversations",
                "project_members", "projects", "room_messages", "room_members", "sessions",
                "rooms", "user_badges", "users",
            ]:
                db.execute(f"DELETE FROM {table}")
            db.execute("DELETE FROM sqlite_sequence WHERE name IN ('users','sessions','rooms','projects','conversations','messages','room_messages','reviews','transactions','activities')")
            db.commit()

        now = datetime.now(timezone.utc)

        def ago(days=0, hours=0, minutes=0) -> str:
            return iso(now - timedelta(days=days, hours=hours, minutes=minutes))

        def ahead(days=0, hours=0, minutes=0) -> str:
            return iso(now + timedelta(days=days, hours=hours, minutes=minutes))

        def add_activity(user_id, kind, text, when):
            db.execute(
                "INSERT INTO activities (user_id, type, text, created_at) VALUES (?, ?, ?, ?)",
                (user_id, kind, text, when),
            )

        def add_tx(user_id, amount, kind, description, when):
            db.execute(
                "INSERT INTO transactions (user_id, amount, type, description, created_at) VALUES (?, ?, ?, ?, ?)",
                (user_id, amount, kind, description, when),
            )

        def create_user(name, email, password, **kw):
            joined = kw.pop("joined", ago(days=20))
            color = kw.pop("avatar_color", AVATAR_COLORS[len(name) % len(AVATAR_COLORS)])
            cur = db.execute(
                """INSERT INTO users
                (name, email, password_hash, role, avatar_color, university, major, year, headline,
                 bio, location, availability, teach_skills, learn_skills, credits, is_verified,
                 is_active, created_at, last_seen)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 50, ?, 1, ?, ?)""",
                (
                    name, email, generate_password_hash(password), kw.get("role", "student"), color,
                    kw.get("university", ""), kw.get("major", ""), kw.get("year", ""),
                    kw.get("headline", ""), kw.get("bio", ""), kw.get("location", ""),
                    kw.get("availability", "Flexible"), jdumps(kw.get("teach", [])),
                    jdumps(kw.get("learn", [])), kw.get("verified", 0), joined,
                    kw.get("last_seen", joined),
                ),
            )
            uid = cur.lastrowid
            add_tx(uid, 50, "bonus", "Welcome bonus — start learning", joined)
            return uid

        # ------------------------------------------------------------------
        # Users
        # ------------------------------------------------------------------
        admin_id = create_user(
            "Aarav Mehta", ADMIN_EMAIL, ADMIN_PASSWORD,
            role="admin", university="SkillSync HQ", major="Learning Operations", year="Platform Team",
            headline="Community & Learning Lead at SkillSync",
            bio="I help students turn curiosity into momentum. Building a campus where everyone is both a teacher and a learner.",
            location="Bengaluru, India", availability="Weekdays 4–8 PM",
            teach=["Product Management", "Public Speaking"], learn=["Machine Learning", "UI/UX Design"],
            verified=1, joined=ago(days=90), last_seen=ago(minutes=1), avatar_color="#22D3EE",
        )
        demo_id = create_user(
            "Riya Sharma", DEMO_EMAIL, DEMO_PASSWORD,
            university="Delhi Technological University", major="Computer Science", year="3rd Year",
            headline="CS student • UI/UX & Python enthusiast",
            bio="I love breaking down complex topics into simple, visual lessons. Currently exploring machine learning and building a portfolio I'm proud of. Always up for a good skill swap!",
            location="New Delhi, India", availability="Evenings & weekends",
            teach=["Python", "UI/UX Design", "Public Speaking"],
            learn=["Machine Learning", "React", "Data Science", "Web Development", "Photography"],
            verified=1, joined=ago(days=42), last_seen=ago(minutes=0), avatar_color="#7C3AED",
        )
        arjun_id = create_user(
            "Arjun Verma", "arjun@student.demo", STUDENT_PASSWORD,
            university="IIT Bombay", major="Data Science", year="4th Year",
            headline="ML researcher in the making",
            bio="Research intern by day, Kaggle tinkerer by night. I teach ML the intuitive way — fewer equations, more 'aha' moments.",
            location="Mumbai, India", availability="Tue/Thu evenings",
            teach=["Machine Learning", "Data Science", "Python", "Statistics"],
            learn=["Public Speaking", "UI/UX Design", "React"],
            verified=1, joined=ago(days=60), last_seen=ago(minutes=2), avatar_color="#22D3EE",
        )
        maya_id = create_user(
            "Maya Patel", "maya@student.demo", STUDENT_PASSWORD,
            university="NID Ahmedabad", major="Interaction Design", year="2nd Year",
            headline="Designing delightful learning experiences",
            bio="Product designer with a soft spot for micro-interactions. I'll trade Figma deep-dives for Python basics any day.",
            location="Ahmedabad, India", availability="Flexible · GMT+5:30",
            teach=["Figma", "UI/UX Design", "Graphic Design", "Design Thinking"],
            learn=["Python", "Web Development", "Public Speaking"],
            verified=1, joined=ago(days=35), last_seen=ago(minutes=8), avatar_color="#EC4899",
        )
        zara_id = create_user(
            "Zara Khan", "zara@student.demo", STUDENT_PASSWORD,
            university="LUMS", major="Computer Science", year="3rd Year",
            headline="Full-stack builder & hackathon regular",
            bio="I turn caffeine and ideas into shipped side projects. React, JavaScript and clean UI are my happy place.",
            location="Lahore, Pakistan", availability="Weekends",
            teach=["React", "JavaScript", "Web Development", "Node.js"],
            learn=["Machine Learning", "UI/UX Design", "Public Speaking"],
            verified=1, joined=ago(days=50), last_seen=ago(hours=1), avatar_color="#F59E0B",
        )
        leo_id = create_user(
            "Leo Chen", "leo@student.demo", STUDENT_PASSWORD,
            university="NUS", major="Business Analytics", year="2nd Year",
            headline="Turning spreadsheets into stories",
            bio="Data storyteller who believes a good dashboard should answer a question before you ask it.",
            location="Singapore", availability="Mornings · GMT+8",
            teach=["Excel", "Data Analysis", "Presentation Design", "Statistics"],
            learn=["Python", "Machine Learning", "Public Speaking"],
            verified=1, joined=ago(days=30), last_seen=ago(hours=3), avatar_color="#10B981",
        )
        sofia_id = create_user(
            "Sofia Garcia", "sofia@student.demo", STUDENT_PASSWORD,
            university="Universidad de Madrid", major="Marketing", year="4th Year",
            headline="Brand storyteller & content creator",
            bio="I help student projects find their voice. Marketing strategy, copywriting and a little Spanish conversation.",
            location="Madrid, Spain", availability="Afternoons · GMT+1",
            teach=["Digital Marketing", "Content Writing", "Spanish", "Public Speaking"],
            learn=["UI/UX Design", "Figma", "Video Editing"],
            joined=ago(days=28), last_seen=ago(hours=5), avatar_color="#F97316",
        )
        kabir_id = create_user(
            "Kabir Singh", "kabir@student.demo", STUDENT_PASSWORD,
            university="BITS Pilani", major="Mechanical Engineering", year="3rd Year",
            headline="Physics nerd + guitar hobbyist",
            bio="Engineering student who explains calculus with cricket analogies. Ask me about physics, physics, or guitar.",
            location="Pilani, India", availability="Late nights",
            teach=["Physics", "Calculus", "Guitar", "Public Speaking"],
            learn=["Python", "Machine Learning", "React"],
            joined=ago(days=25), last_seen=ago(hours=7), avatar_color="#3B82F6",
        )
        ananya_id = create_user(
            "Ananya Iyer", "ananya@student.demo", STUDENT_PASSWORD,
            university="Ashoka University", major="Psychology", year="2nd Year",
            headline="Research, writing & design thinking",
            bio="Curious about how people learn. I write, research, and host study circles that actually feel fun.",
            location="Sonipat, India", availability="Evenings",
            teach=["Essay Writing", "Research", "Content Writing", "Public Speaking"],
            learn=["Data Analysis", "UI/UX Design", "Statistics"],
            joined=ago(days=22), last_seen=ago(hours=10), avatar_color="#14B8A6",
        )
        noah_id = create_user(
            "Noah Williams", "noah@student.demo", STUDENT_PASSWORD,
            university="University of Toronto", major="Computer Engineering", year="4th Year",
            headline="Cybersecurity geek & CTF player",
            bio="Breaking things ethically and helping others understand how systems fail. CTF team captain.",
            location="Toronto, Canada", availability="Weeknights · EST",
            teach=["Cybersecurity", "Cloud Computing", "Python", "SQL"],
            learn=["Machine Learning", "Public Speaking", "Product Management"],
            joined=ago(days=20), last_seen=ago(hours=12), avatar_color="#6366F1",
        )
        ishita_id = create_user(
            "Ishita Rao", "ishita@student.demo", STUDENT_PASSWORD,
            university="IIIT Hyderabad", major="AI & ML", year="3rd Year",
            headline="Building helpful AI tools",
            bio="Research assistant exploring multimodal models. I love explaining transformers with diagrams and snacks.",
            location="Hyderabad, India", availability="Wed/Fri evenings",
            teach=["Machine Learning", "Deep Learning", "Python", "Prompt Engineering"],
            learn=["UI/UX Design", "Public Speaking", "Digital Marketing"],
            verified=1, joined=ago(days=18), last_seen=ago(hours=4), avatar_color="#A855F7",
        )
        dev_id = create_user(
            "Dev Malhotra", "dev@student.demo", STUDENT_PASSWORD,
            university="SRM University", major="Film & Media", year="2nd Year",
            headline="Visual storyteller & editor",
            bio="Can turn a 20-minute campus walk into a 30-second film. Let's make your project look cinematic.",
            location="Chennai, India", availability="Flexible",
            teach=["Video Editing", "Photography", "Animation", "Content Writing"],
            learn=["React", "Digital Marketing", "UI/UX Design"],
            joined=ago(days=15), last_seen=ago(hours=8), avatar_color="#F43F5E",
        )

        # ------------------------------------------------------------------
        # Reviews & ratings
        # ------------------------------------------------------------------
        def add_review(reviewer, reviewee, rating, comment, when):
            db.execute(
                "INSERT INTO reviews (reviewer_id, reviewee_id, rating, comment, created_at) VALUES (?, ?, ?, ?, ?)",
                (reviewer, reviewee, rating, comment, when),
            )

        add_review(arjun_id, demo_id, 5, "Riya made Python feel effortless. Her visual explanations and patience are unmatched.", ago(days=8))
        add_review(maya_id, demo_id, 5, "Loved her thoughtful feedback on my case study. She gives structure to vague ideas.", ago(days=6))
        add_review(sofia_id, demo_id, 4, "Really engaging public speaking practice. I felt noticeably more confident by the end.", ago(days=4))
        add_review(demo_id, arjun_id, 5, "Arjun explains gradient descent like a story. Best ML session I've had so far.", ago(days=3))
        add_review(zara_id, arjun_id, 5, "Super clear notes and a really friendly pace. Would learn from him again.", ago(days=12))
        add_review(kabir_id, arjun_id, 5, "Made statistics click for the first time. Legend.", ago(days=9))
        add_review(ishita_id, arjun_id, 4, "Great intuition-first walkthrough of ML pipelines.", ago(days=5))
        add_review(demo_id, maya_id, 5, "Maya's Figma feedback was surgical — my prototypes look 10x better now.", ago(days=7))
        add_review(sofia_id, maya_id, 5, "So patient and generous with design resources. Highly recommend!", ago(days=10))
        add_review(ananya_id, maya_id, 4, "Helped me turn messy research notes into a clean visual flow.", ago(days=4))
        add_review(demo_id, zara_id, 5, "Zara debugged my React state mess in 20 minutes. Absolute lifesaver.", ago(days=5))
        add_review(leo_id, zara_id, 4, "Clear, practical walkthrough of hooks with real examples.", ago(days=9))
        add_review(ananya_id, zara_id, 5, "Enthusiastic teacher who makes you want to build things immediately.", ago(days=6))
        add_review(sofia_id, leo_id, 4, "Leo turned my messy spreadsheet into a dashboard people actually read.", ago(days=7))
        add_review(zara_id, leo_id, 5, "Data storytelling with zero jargon. Loved the session.", ago(days=11))
        add_review(arjun_id, sofia_id, 5, "Sofia's copywriting framework changed how I write project summaries.", ago(days=8))
        add_review(ananya_id, sofia_id, 5, "Warm, structured, and full of examples. Great teacher.", ago(days=5))
        add_review(demo_id, sofia_id, 4, "The storytelling clinic gave me a great opening for my pitch.", ago(days=6))
        add_review(demo_id, kabir_id, 5, "Kabir explains physics with cricket analogies. 10/10 would recommend.", ago(days=9))
        add_review(ananya_id, kabir_id, 4, "Patient and encouraging with calculus problems.", ago(days=7))
        add_review(arjun_id, ishita_id, 5, "Ishita's explanation of attention mechanisms was crystal clear.", ago(days=5))
        add_review(noah_id, ishita_id, 5, "Fantastic deep learning walkthrough, great diagrams.", ago(days=4))
        add_review(leo_id, noah_id, 5, "Noah made cloud security feel accessible. Great real-world examples.", ago(days=6))
        add_review(zara_id, noah_id, 4, "Learned a ton about SQL injection defense.", ago(days=10))
        add_review(sofia_id, ananya_id, 5, "Ananya's essay feedback was thoughtful and specific.", ago(days=8))
        add_review(maya_id, ananya_id, 4, "Great research tips and a lovely study circle host.", ago(days=6))
        add_review(sofia_id, dev_id, 5, "Dev's editing notes made my reel look professional. Super creative!", ago(days=7))
        add_review(ananya_id, dev_id, 4, "Fun, practical photography tips I could use immediately.", ago(days=5))

        db.execute(
            """UPDATE users SET
               rating_sum = COALESCE((SELECT SUM(rating) FROM reviews WHERE reviews.reviewee_id = users.id), 0),
               rating_count = COALESCE((SELECT COUNT(*) FROM reviews WHERE reviews.reviewee_id = users.id), 0)"""
        )

        # ------------------------------------------------------------------
        # Rooms + sessions
        # ------------------------------------------------------------------
        def create_room(name, description, room_type, skill, host_id, session_id=None, private=0, when=None):
            cur = db.execute(
                """INSERT INTO rooms (name, description, type, skill, host_id, session_id, is_private, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (name, description, room_type, skill, host_id, session_id, private, when or ago(days=1)),
            )
            rid = cur.lastrowid
            db.execute("INSERT OR IGNORE INTO room_members (room_id, user_id, joined_at) VALUES (?, ?, ?)", (rid, host_id, when or ago(days=1)))
            return rid

        def create_session(host_id, guest_id, title, description, skill, when_iso, duration, status, credits,
                           created_at, complete_transfer=True):
            room_key = secrets.token_urlsafe(6).replace("_", "").replace("-", "").lower()
            link = f"https://meet.jit.si/skillsync-{room_key}"
            rid = create_room(title, description, "session", skill, host_id, private=1, when=created_at)
            cur = db.execute(
                """INSERT INTO sessions
                (title, description, host_id, guest_id, skill, scheduled_at, duration_minutes, status,
                 credits, meeting_link, room_id, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (title, description, host_id, guest_id, skill, when_iso, duration, status, credits, link, rid, created_at),
            )
            sid = cur.lastrowid
            db.execute("UPDATE rooms SET session_id = ? WHERE id = ?", (sid, rid))
            if guest_id:
                db.execute("INSERT OR IGNORE INTO room_members (room_id, user_id, joined_at) VALUES (?, ?, ?)", (rid, guest_id, created_at))
            db.execute(
                "INSERT INTO room_messages (room_id, user_id, content, created_at) VALUES (?, ?, ?, ?)",
                (rid, host_id, f"Welcome to '{title}'! 👋 Drop your questions and resources here before we meet.", created_at),
            )
            if status == "completed" and complete_transfer and guest_id:
                guest = db.execute("SELECT * FROM users WHERE id = ?", (guest_id,)).fetchone()
                amount = min(credits, guest["credits"])
                if amount > 0:
                    db.execute("UPDATE users SET credits = credits - ? WHERE id = ?", (amount, guest_id))
                    db.execute("UPDATE users SET credits = credits + ? WHERE id = ?", (amount, host_id))
                    add_tx(guest_id, -amount, "spent", f"Learned: {title}", when_iso)
                    add_tx(host_id, amount, "earned", f"Taught: {title}", when_iso)
            host = db.execute("SELECT name FROM users WHERE id = ?", (host_id,)).fetchone()
            if status == "completed":
                add_activity(host_id, "session", f"{host['name']} completed a session: {title}", when_iso)
                if guest_id:
                    add_activity(guest_id, "session", f"Finished learning '{skill}' in a session with {host['name']}", when_iso)
            elif status == "upcoming":
                add_activity(host_id, "session", f"{host['name']} scheduled a new session: {title}", created_at)
            return sid, rid

        # Completed sessions
        create_session(demo_id, sofia_id, "Pitch Like a Pro: Storytelling Clinic", "Warm-ups, story structure and a friendly pitch rehearsal with live feedback.", "Public Speaking", ago(days=6, hours=2), 45, "completed", 15, ago(days=9))
        create_session(kabir_id, None, "Calculus Kickstart: Limits Without Fear", "A relaxed refresher on limits and continuity with cricket analogies.", "Calculus", ago(days=20), 45, "completed", 10, ago(days=24), complete_transfer=False)
        create_session(demo_id, kabir_id, "Python Foundations for Engineers", "Variables, loops and functions explained through mini engineering problems.", "Python", ago(days=10, hours=1), 60, "completed", 15, ago(days=13))
        create_session(arjun_id, demo_id, "Demystifying Neural Networks", "A visual, intuition-first tour of neurons, layers and gradient descent.", "Machine Learning", ago(days=3, hours=4), 60, "completed", 20, ago(days=6))
        create_session(maya_id, demo_id, "Portfolio Critique: Case Study Edition", "A supportive critique of one case study with actionable layout and storytelling tweaks.", "UI/UX Design", ago(days=8, hours=3), 45, "completed", 10, ago(days=11))
        create_session(zara_id, leo_id, "React State Clearly", "useState, useEffect and lifting state without the headaches.", "React", ago(days=5, hours=5), 60, "completed", 12, ago(days=8))
        create_session(ananya_id, sofia_id, "Writing Hooks That Make People Care", "A hands-on copywriting lab for intros, captions and cold emails.", "Content Writing", ago(days=2, hours=2), 45, "completed", 10, ago(days=5))
        create_session(ishita_id, noah_id, "Inside Transformers: Attention in Plain English", "How self-attention works, with diagrams and zero hand-waving.", "Deep Learning", ago(days=4, hours=1), 60, "completed", 18, ago(days=7))
        create_session(noah_id, zara_id, "Think Like an Attacker: Web Security 101", "OWASP basics, SQL injection and how to protect your side projects.", "Cybersecurity", ago(days=12), 60, "completed", 15, ago(days=15))

        # Upcoming / open sessions
        create_session(
            demo_id, arjun_id, "From Wireframe to Wow: UI Foundations", "Layout, hierarchy and spacing principles — bring a screen you're working on and we'll redesign it live.", "UI/UX Design",
            ahead(days=1, hours=2), 45, "upcoming", 15, ago(hours=7),
        )
        create_session(
            maya_id, demo_id, "Figma Auto Layout Deep Dive", "Build a responsive card component with auto layout, variants and smart animate.", "Figma",
            ahead(days=2, hours=5), 60, "upcoming", 12, ago(hours=20),
        )
        create_session(
            zara_id, None, "React Open Lab: Hooks & Debugging", "Bring a bug or a component you're stuck on. We'll debug live and pair on fixes.", "React",
            ahead(days=3, hours=3), 60, "upcoming", 10, ago(hours=3),
        )
        create_session(
            demo_id, sofia_id, "Speak Up: Confident Presentation Lab", "A low-pressure practice room for pitch openings, body language and Q&A.", "Public Speaking",
            ahead(days=4, hours=1), 45, "upcoming", 15, ago(hours=26),
        )
        create_session(
            ishita_id, None, "Prompt Engineering Playground", "Hands-on prompting patterns for study notes, summaries and project research.", "Prompt Engineering",
            ahead(days=5, hours=4), 60, "upcoming", 12, ago(hours=16),
        )

        # ------------------------------------------------------------------
        # Collab rooms + chat
        # ------------------------------------------------------------------
        def add_room_message(room_id, user_id, content, when):
            db.execute(
                "INSERT INTO room_messages (room_id, user_id, content, created_at) VALUES (?, ?, ?, ?)",
                (room_id, user_id, content, when),
            )

        def join_room(room_id, user_id, when):
            db.execute("INSERT OR IGNORE INTO room_members (room_id, user_id, joined_at) VALUES (?, ?, ?)", (room_id, user_id, when))

        ml_room = create_room(
            "ML Study Jam", "Weekly paper readings, Kaggle sprints and friendly ML Q&A. All levels welcome!",
            "collab", "Machine Learning", arjun_id, when=ago(days=14),
        )
        for uid in (demo_id, ishita_id, leo_id, kabir_id):
            join_room(ml_room, uid, ago(days=12))
        add_room_message(ml_room, arjun_id, "Welcome everyone! This week's theme: gradient descent intuition. Share a resource or a question below 👇", ago(days=2, hours=5))
        add_room_message(ml_room, ishita_id, "This visual explainer is gold: loss landscapes as hiking trails. I'll drop a summary after our next call.", ago(days=2, hours=2))
        add_room_message(ml_room, demo_id, "Question — how do you pick the learning rate for a mini project? I always end up guessing 😅", ago(days=1, hours=4))
        add_room_message(ml_room, arjun_id, "Great question! Start with 1e-3 for Adam, plot the loss, and halve it if the curve gets jumpy. We'll demo it live on Friday.", ago(days=1, hours=3))
        add_room_message(ml_room, leo_id, "Count me in for Friday! I can bring a small dataset we can train on.", ago(hours=20))
        add_room_message(ml_room, kabir_id, "Same here. I'll bring snacks virtually 🍪", ago(hours=15))

        hack_room = create_room(
            "Hackathon Team Finder", "Pitch ideas, find teammates and prep for the next 36-hour build sprint.",
            "collab", "React", zara_id, when=ago(days=9),
        )
        for uid in (demo_id, maya_id, dev_id, noah_id):
            join_room(hack_room, uid, ago(days=8))
        add_room_message(hack_room, zara_id, "Next campus hackathon is in 3 weeks. Drop your idea + the skills you bring, and let's form teams!", ago(days=1, hours=8))
        add_room_message(hack_room, maya_id, "I'm in for design + pitch decks. Would love to work on an education or sustainability track idea.", ago(days=1, hours=6))
        add_room_message(hack_room, dev_id, "I can handle the demo video and visual identity 🎬", ago(days=1, hours=2))
        add_room_message(hack_room, noah_id, "Backend/security here. Let's build something around safe AI note-sharing?", ago(hours=22))
        add_room_message(hack_room, demo_id, "Ooh I like that. Let's brainstorm after the ML jam — I'll bring Python + UX.", ago(hours=18))

        design_room = create_room(
            "Design Critique Corner", "Share a screen, get honest and kind feedback. Every Thursday we do a live critique.",
            "collab", "UI/UX Design", maya_id, when=ago(days=11),
        )
        for uid in (demo_id, sofia_id, ananya_id, zara_id):
            join_room(design_room, uid, ago(days=10))
        add_room_message(design_room, maya_id, "This week: empty states and microcopy. Drop a screenshot of a screen you're working on — no polish required!", ago(days=2))
        add_room_message(design_room, sofia_id, "Sharing my landing page hero tomorrow. I suspect the CTA is competing with the headline.", ago(days=1, hours=9))
        add_room_message(design_room, ananya_id, "Would love feedback on a study-circle poster I'm making for campus.", ago(days=1, hours=5))
        add_room_message(design_room, demo_id, "I'll bring my onboarding flow. I want to make the first screen feel less intimidating ✨", ago(hours=10))

        startup_room = create_room(
            "Campus Startup Lab", "From messy idea to first users. Share progress, find co-founders and get honest feedback.",
            "collab", "Product Management", admin_id, when=ago(days=7),
        )
        for uid in (leo_id, sofia_id, zara_id, demo_id):
            join_room(startup_room, uid, ago(days=6))
        add_room_message(startup_room, admin_id, "Welcome to the Lab! This month's challenge: talk to 5 students about a problem you want to solve. Post one insight you heard.", ago(days=1, hours=12))
        add_room_message(startup_room, leo_id, "Insight: students waste ~40 mins comparing textbook prices across WhatsApp groups. A simple price tracker could be a wedge.", ago(days=1, hours=3))
        add_room_message(startup_room, sofia_id, "Love that. I can write the landing page copy and run 3 quick interviews this week.", ago(hours=23))

        # ------------------------------------------------------------------
        # Projects
        # ------------------------------------------------------------------
        def create_project(owner_id, title, description, category, skills_needed, team_size, status, deadline_days, created_at):
            cur = db.execute(
                """INSERT INTO projects (title, description, category, owner_id, skills_needed, team_size, status, deadline, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (title, description, category, owner_id, jdumps(skills_needed), team_size, status,
                 iso(now + timedelta(days=deadline_days)), created_at),
            )
            pid = cur.lastrowid
            db.execute(
                "INSERT INTO project_members (project_id, user_id, role, status, joined_at) VALUES (?, ?, 'Project Lead', 'member', ?)",
                (pid, owner_id, created_at),
            )
            owner = db.execute("SELECT name FROM users WHERE id = ?", (owner_id,)).fetchone()
            add_activity(owner_id, "project", f"{owner['name']} launched a new project: {title}", created_at)
            return pid

        def add_project_member(project_id, user_id, role="Collaborator", status="member", message="", when=None):
            db.execute(
                """INSERT OR REPLACE INTO project_members (project_id, user_id, role, status, message, joined_at)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (project_id, user_id, role, status, message, when or ago(days=3)),
            )

        studymate_id = create_project(
            demo_id, "StudyMate – AI Study Planner", "A student-first planner that turns any syllabus into weekly study quests, learns your pace, and pairs you with a peer for accountability. We're building the MVP for our campus launch.",
            "AI & Productivity", ["React", "Machine Learning", "UI/UX Design"], 4, "open", 30, ago(days=4),
        )
        add_project_member(studymate_id, arjun_id, "ML Engineer", "member", when=ago(days=3, hours=20))
        add_project_member(studymate_id, zara_id, "Frontend Developer", "member", when=ago(days=3, hours=12))
        add_project_member(studymate_id, maya_id, "Product Designer", "pending", "I'd love to own the design system and onboarding flow. I can share a quick Figma moodboard!", when=ago(hours=5))

        campuscart_id = create_project(
            zara_id, "CampusCart – Student Marketplace", "A hyper-local marketplace where students buy, sell and swap textbooks, calculators and dorm gear — with campus pickup and verified student profiles.",
            "Web & Mobile", ["UI/UX Design", "Python", "Digital Marketing"], 4, "open", 35, ago(days=6),
        )
        add_project_member(campuscart_id, leo_id, "Data & Operations", "member", when=ago(days=5))
        add_project_member(campuscart_id, sofia_id, "Marketing Lead", "member", when=ago(days=4, hours=5))

        greenloop_id = create_project(
            sofia_id, "GreenLoop – Campus Sustainability Tracker", "Track campus food waste and daily sustainable habits, then reward streaks with partner discounts and SkillSync credits.",
            "Sustainability", ["Data Analysis", "Content Writing", "UI/UX Design"], 4, "in_progress", 22, ago(days=12),
        )
        add_project_member(greenloop_id, ananya_id, "Content Lead", "member", when=ago(days=10))
        add_project_member(greenloop_id, leo_id, "Data Analyst", "member", when=ago(days=9))

        edureach_id = create_project(
            ananya_id, "EduReach – Peer Tutoring Library", "A free, student-run library of 5-minute peer lessons for first-generation learners, with notes, practice sets and mentor office hours.",
            "Social Impact", ["React", "UI/UX Design", "Content Writing"], 5, "open", 40, ago(days=8),
        )
        add_project_member(edureach_id, kabir_id, "Content Creator", "member", when=ago(days=7, hours=8))
        add_project_member(edureach_id, maya_id, "Design Mentor", "member", when=ago(days=7))

        finlit_id = create_project(
            leo_id, "FinLit Quest – Money Skills Game", "A gamified workshop platform that helps students master budgeting, investing basics and credit through 10-minute missions.",
            "FinTech", ["React", "Graphic Design", "Public Speaking"], 4, "open", 45, ago(days=5),
        )
        add_project_member(finlit_id, sofia_id, "Growth & Content", "member", when=ago(days=4))
        add_project_member(finlit_id, dev_id, "Visual Designer", "member", when=ago(days=4))

        research_id = create_project(
            ishita_id, "ResearchRadar – AI Literature Copilot", "An AI assistant that helps undergrads find, summarize and connect research papers for their first literature review.",
            "AI & Research", ["Python", "Data Science", "UI/UX Design"], 4, "open", 28, ago(days=3),
        )
        add_project_member(research_id, arjun_id, "ML Researcher", "member", when=ago(days=2, hours=20))
        add_project_member(research_id, noah_id, "Backend Engineer", "member", when=ago(days=2, hours=8))

        filmfest_id = create_project(
            dev_id, "Campus Film Fest 2027", "A student-led short film festival: 48-hour film challenge, screening night and a creator showcase reel.",
            "Creative", ["Video Editing", "Digital Marketing", "Public Speaking"], 5, "open", 50, ago(days=2),
        )
        add_project_member(filmfest_id, sofia_id, "Marketing Lead", "member", when=ago(days=1, hours=12))

        # ------------------------------------------------------------------
        # Direct conversations
        # ------------------------------------------------------------------
        def get_or_create_conversation(u1, u2, when):
            a, b = sorted((u1, u2))
            row = db.execute("SELECT id FROM conversations WHERE user1_id = ? AND user2_id = ?", (a, b)).fetchone()
            if row:
                return row["id"]
            cur = db.execute("INSERT INTO conversations (user1_id, user2_id, created_at) VALUES (?, ?, ?)", (a, b, when))
            return cur.lastrowid

        def add_message(conv_id, sender_id, content, when, read=True):
            cur = db.execute(
                "INSERT INTO messages (conversation_id, sender_id, content, created_at, read_at) VALUES (?, ?, ?, ?, ?)",
                (conv_id, sender_id, content, when, when if read else None),
            )
            return cur.lastrowid

        conv_arjun = get_or_create_conversation(demo_id, arjun_id, ago(days=2))
        add_message(conv_arjun, arjun_id, "Hey Riya! Saw we matched on ML ↔ Python. Still up for a session this week? 🙌", ago(hours=3, minutes=45))
        add_message(conv_arjun, demo_id, "Yes! I'd love that. Your neural networks session was already on my list.", ago(hours=3, minutes=42))
        add_message(conv_arjun, arjun_id, "Perfect. I've blocked Thursday evening. I can also share my notes on gradient descent before we meet.", ago(hours=3, minutes=38))
        add_message(conv_arjun, demo_id, "That would be amazing. Sending a calendar invite soon!", ago(hours=3, minutes=35))
        add_message(conv_arjun, arjun_id, "Also, thanks for the UI session invite — I really need help making my research posters look less crowded 😅", ago(hours=2, minutes=10))

        conv_maya = get_or_create_conversation(demo_id, maya_id, ago(days=3))
        add_message(conv_maya, maya_id, "Hi Riya! Your portfolio case study was so clear. Could we swap? You teach me Python basics, I'll review your Figma flows? 💜", ago(hours=5, minutes=30))
        add_message(conv_maya, demo_id, "Deal! I've been meaning to make my Figma prototypes more interactive.", ago(hours=5, minutes=24))
        add_message(conv_maya, maya_id, "Yay! I'll send over a Figma starter file tonight.", ago(hours=5, minutes=18))
        add_message(conv_maya, maya_id, "Just sent it — check the 'Auto Layout 101' page when you get a sec ✨", ago(minutes=25), read=False)

        conv_zara = get_or_create_conversation(demo_id, zara_id, ago(days=1))
        add_message(conv_zara, zara_id, "React Open Lab is up on the sessions board. Join if you want to pair on hooks!", ago(hours=4, minutes=30))
        add_message(conv_zara, demo_id, "Just saw it — I'll be there. My useEffect cleanup is a mess 😭", ago(hours=4, minutes=20))
        add_message(conv_zara, zara_id, "Bring your toughest bug 😄 We'll fix it live.", ago(hours=1, minutes=10), read=False)

        conv_sofia = get_or_create_conversation(demo_id, sofia_id, ago(days=7))
        add_message(conv_sofia, demo_id, "Thanks for the storytelling clinic, Sofia! I used the 'problem → moment → promise' opener in class and it worked.", ago(days=2, hours=4))
        add_message(conv_sofia, sofia_id, "Yesss! That made my day 🥹 Let's do a follow-up before your next presentation.", ago(days=2, hours=3))

        conv_arjun_maya = get_or_create_conversation(arjun_id, maya_id, ago(days=2))
        add_message(conv_arjun_maya, maya_id, "Arjun! Could you share the ML reading list from your session?", ago(days=1, hours=6))
        add_message(conv_arjun_maya, arjun_id, "Of course — sending it over tonight. Also, your Figma notes were super helpful for my poster!", ago(days=1, hours=5))

        conv_zara_leo = get_or_create_conversation(zara_id, leo_id, ago(days=5))
        add_message(conv_zara_leo, leo_id, "React session was great. Could we go over useEffect cleanup next?", ago(days=2))
        add_message(conv_zara_leo, zara_id, "Absolutely, bring a component and we'll refactor it together.", ago(days=1, hours=22))

        # ------------------------------------------------------------------
        # Top-up credits to target balances + a few reward transactions
        # ------------------------------------------------------------------
        targets = {
            admin_id: 320, demo_id: 120, arjun_id: 180, maya_id: 150, zara_id: 140,
            leo_id: 95, sofia_id: 110, kabir_id: 80, ananya_id: 70, noah_id: 160,
            ishita_id: 200, dev_id: 85,
        }
        grant_labels = [
            ("Campus impact grant", "bonus"),
            ("Workshop facilitator reward", "earned"),
            ("Community challenge prize", "earned"),
        ]
        for uid, target in targets.items():
            row = db.execute("SELECT credits FROM users WHERE id = ?", (uid,)).fetchone()
            diff = target - row["credits"]
            if diff > 0:
                label, kind = grant_labels[uid % len(grant_labels)]
                add_tx(uid, diff, kind, label, ago(days=5 + (uid % 4)))
                db.execute("UPDATE users SET credits = ? WHERE id = ?", (target, uid))

        # ------------------------------------------------------------------
        # Extra activity feed items
        # ------------------------------------------------------------------
        extra_activities = [
            (maya_id, "project", "Maya Patel applied to join StudyMate – AI Study Planner", ago(hours=5)),
            (zara_id, "room", "Zara Khan opened React Open Lab: Hooks & Debugging", ago(hours=3)),
            (demo_id, "session", "Riya Sharma scheduled From Wireframe to Wow: UI Foundations", ago(hours=7)),
            (sofia_id, "project", "Sofia Garcia updated GreenLoop – Campus Sustainability Tracker", ago(hours=11)),
            (arjun_id, "room", "Arjun Verma shared a resource in ML Study Jam", ago(days=1, hours=3)),
            (ishita_id, "session", "Ishita Rao scheduled Prompt Engineering Playground", ago(hours=16)),
            (leo_id, "project", "Leo Chen launched FinLit Quest – Money Skills Game", ago(days=5)),
            (ananya_id, "review", "Ananya Iyer left a 5★ review for Sofia Garcia", ago(days=5)),
        ]
        for uid, kind, text, when in extra_activities:
            add_activity(uid, kind, text, when)

        db.commit()

        # Refresh last seen so demo community feels alive
        last_seen_map = {
            admin_id: ago(minutes=1), demo_id: iso(now), arjun_id: ago(minutes=2), maya_id: ago(minutes=8),
            zara_id: ago(hours=1), leo_id: ago(hours=3), sofia_id: ago(hours=5), kabir_id: ago(hours=7),
            ananya_id: ago(hours=10), noah_id: ago(hours=12), ishita_id: ago(hours=4), dev_id: ago(hours=8),
        }
        for uid, ts in last_seen_map.items():
            db.execute("UPDATE users SET last_seen = ? WHERE id = ?", (ts, uid))

        # Award badges based on seeded activity
        db.commit()
        for uid in last_seen_map:
            check_badges(db, uid)

        db.commit()
        return True
    finally:
        if own:
            db.close()


if __name__ == "__main__":
    import sys

    force = "--force" in sys.argv
    created = seed_database(force=force)
    print("Database seeded." if created else "Database already has data. Use --force to reset.")
