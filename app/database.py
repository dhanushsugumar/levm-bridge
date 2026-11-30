import os
import uuid
from datetime import datetime, timezone
import aiosqlite

DB_PATH = os.getenv("LEVM_DB_PATH") or (
    "/tmp/levm_memory.db" if os.getenv("VERCEL") else "levm_memory.db"
)


async def init_db() -> None:
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            """
            CREATE TABLE IF NOT EXISTS sessions (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                language TEXT NOT NULL,
                dialect TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        await db.execute(
            """
            CREATE TABLE IF NOT EXISTS messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id TEXT NOT NULL,
                role TEXT NOT NULL,
                native_text TEXT NOT NULL,
                english_text TEXT,
                emotion TEXT,
                dialect TEXT,
                created_at TEXT NOT NULL
            )
            """
        )
        await db.execute(
            """
            CREATE TABLE IF NOT EXISTS user_memory (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id TEXT NOT NULL,
                fact TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        await db.commit()


async def ensure_session(session_id: str | None, title_seed: str, language: str, dialect: str) -> str:
    now = datetime.now(timezone.utc).isoformat()
    sid = session_id or str(uuid.uuid4())
    short_title = (title_seed.strip()[:40] + "...") if len(title_seed.strip()) > 40 else title_seed.strip()
    if not short_title:
        short_title = "Voice Session"
    async with aiosqlite.connect(DB_PATH) as db:
        cursor = await db.execute("SELECT id FROM sessions WHERE id = ?", (sid,))
        row = await cursor.fetchone()
        if not row:
            await db.execute(
                "INSERT INTO sessions (id, title, language, dialect, created_at) VALUES (?, ?, ?, ?, ?)",
                (sid, short_title, language, dialect, now),
            )
            await db.commit()
    return sid


async def save_turn(
    session_id: str,
    user_native: str,
    assistant_native: str,
    assistant_english: str,
    emotion: str,
    dialect: str,
) -> None:
    now = datetime.now(timezone.utc).isoformat()
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            "INSERT INTO messages (session_id, role, native_text, english_text, emotion, dialect, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (session_id, "user", user_native, None, emotion, dialect, now),
        )
        await db.execute(
            "INSERT INTO messages (session_id, role, native_text, english_text, emotion, dialect, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (session_id, "assistant", assistant_native, assistant_english, emotion, dialect, now),
        )
        fact = f"[{dialect} | {emotion}] User input: {user_native[:120]}"
        await db.execute(
            "INSERT INTO user_memory (session_id, fact, created_at) VALUES (?, ?, ?)",
            (session_id, fact, now),
        )
        await db.commit()


async def retrieve_rag_context(session_id: str, query_text: str, limit: int = 4) -> str:
    words = {w.lower() for w in query_text.split() if len(w) > 2}
    async with aiosqlite.connect(DB_PATH) as db:
        cursor = await db.execute(
            "SELECT session_id, fact FROM user_memory ORDER BY id DESC LIMIT 25"
        )
        rows = await cursor.fetchall()
    if not rows:
        return ""
    scored = []
    for sid, fact in rows:
        score = 2 if sid == session_id else 0
        fact_lower = fact.lower()
        score += sum(1 for w in words if w in fact_lower)
        scored.append((score, fact))
    scored.sort(key=lambda x: x[0], reverse=True)
    top_facts = [f for _, f in scored[:limit]]
    return "\n".join(f"- {item}" for item in top_facts)


async def list_sessions() -> list[dict]:
    async with aiosqlite.connect(DB_PATH) as db:
        cursor = await db.execute(
            "SELECT id, title, language, dialect, created_at FROM sessions ORDER BY created_at DESC LIMIT 20"
        )
        rows = await cursor.fetchall()
    return [
        {"id": r[0], "title": r[1], "language": r[2], "dialect": r[3], "created_at": r[4]}
        for r in rows
    ]


async def get_session_messages(session_id: str) -> list[dict]:
    async with aiosqlite.connect(DB_PATH) as db:
        cursor = await db.execute(
            "SELECT role, native_text, english_text, emotion, dialect, created_at FROM messages WHERE session_id = ? ORDER BY id ASC",
            (session_id,),
        )
        rows = await cursor.fetchall()
    return [
        {
            "role": r[0],
            "native_text": r[1],
            "english_text": r[2],
            "emotion": r[3],
            "dialect": r[4],
            "created_at": r[5],
        }
        for r in rows
    ]


async def delete_session(session_id: str) -> None:
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("DELETE FROM messages WHERE session_id = ?", (session_id,))
        await db.execute("DELETE FROM user_memory WHERE session_id = ?", (session_id,))
        await db.execute("DELETE FROM sessions WHERE id = ?", (session_id,))
        await db.commit()
