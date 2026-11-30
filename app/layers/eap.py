import json
from google import genai
from groq import AsyncGroq
from app.schemas import EmotionProfile


async def extract_emotion_profile(
    user_text: str,
    language: str,
    dialect: str | None,
    keys: dict,
    pitch_hz: float | None = None,
    speaking_rate_wpm: float | None = None,
) -> EmotionProfile:
    system_prompt = (
        "You are Layer 1 (EAP - Emotional Acoustic Processing & Dialect Engine) of LEVM. "
        "Analyze the user's Indian language or code-mixed/transliterated input and optional acoustic cues. "
        "Return ONLY valid JSON with exact keys: "
        '{"detected_language": str, "detected_dialect": str, "primary_emotion": str, '
        '"intensity": int (0-100), "tone_tags": [str, str], "cultural_markers": str}. '
        "primary_emotion must be one of: anger, sadness, anxiety, frustration, sarcasm, urgency, excitement, calm, neutral."
    )
    user_payload = (
        f"Input: {user_text}\n"
        f"Input Language Hint: {language}\n"
        f"Dialect Hint: {dialect or 'Auto-Detect'}\n"
        f"Pitch Hz: {pitch_hz}\n"
        f"Speaking Rate WPM: {speaking_rate_wpm}"
    )

    raw_json = None
    if keys.get("groq"):
        try:
            client = AsyncGroq(api_key=keys["groq"])
            resp = await client.chat.completions.create(
                model="llama-3.1-8b-instant",
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_payload},
                ],
                response_format={"type": "json_object"},
                temperature=0.1,
            )
            raw_json = resp.choices[0].message.content
        except Exception:
            raw_json = None

    if not raw_json and keys.get("gemini"):
        client = genai.Client(api_key=keys["gemini"])
        resp = await client.aio.models.generate_content(
            model="gemini-2.5-flash",
            contents=f"{system_prompt}\n\n{user_payload}\nReturn pure JSON only.",
        )
        text = resp.text.strip()
        if text.startswith("```"):
            text = text.strip("`").replace("json", "", 1).strip()
        raw_json = text

    if not raw_json:
        raise RuntimeError("Missing valid GROQ_API_KEY or GEMINI_API_KEY for Layer 1 EAP.")

    data = json.loads(raw_json)
    return EmotionProfile(
        detected_language=data.get("detected_language", language),
        detected_dialect=data.get("detected_dialect") or (dialect if dialect and dialect != "Auto-Detect" else f"Standard {language}"),
        primary_emotion=str(data.get("primary_emotion", "neutral")).lower(),
        intensity=max(0, min(100, int(data.get("intensity", 65)))),
        tone_tags=data.get("tone_tags", ["colloquial"]),
        cultural_markers=data.get("cultural_markers", "Natural regional phrasing"),
    )
