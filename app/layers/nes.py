import base64
import edge_tts
from google import genai
from groq import AsyncGroq
from app.config import LOCKED_OUTPUT_VOICE
from app.schemas import EmotionProfile


def get_voice_modulation(primary_emotion: str) -> tuple[str, str, str]:
    voice = LOCKED_OUTPUT_VOICE
    emo = primary_emotion.lower()
    if emo in ("anxious", "sadness", "frustration", "anger"):
        return voice, "-8%", "-2Hz"
    if emo in ("urgency", "excitement"):
        return voice, "+10%", "+3Hz"
    if emo == "sarcasm":
        return voice, "+3%", "+2Hz"
    return voice, "+0%", "+0Hz"


async def synthesize_english_emotive_response(
    english_answer: str,
    profile: EmotionProfile,
    keys: dict,
) -> str:
    nes_prompt = (
        f"You are Layer 4 (NES - Native-to-English Emotive Synthesis) of LEVM.\n"
        f"The user spoke/wrote in {profile.detected_language} ({profile.detected_dialect}), and LEVM's locked output language is ENGLISH.\n"
        f"Refine the high-IQ English reasoning below into a natural, human, emotionally resonant ENGLISH response.\n\n"
        f"STRICT RULES:\n"
        f"1. Output MUST be strictly in clear, natural ENGLISH.\n"
        f"2. Preserve every key insight, number, and actionable step from the reasoning output with ZERO quality loss.\n"
        f"3. Match the user's detected emotional state ({profile.primary_emotion}, intensity {profile.intensity}/100):\n"
        f"   - If anxious/stressed/sad/frustrated: open with warm, grounded reassurance like a trusted mentor.\n"
        f"   - If urgent/excited: reply with crisp, energetic, action-first momentum.\n"
        f"   - If casual/sarcastic: reply naturally, warmly, and directly.\n"
        f"4. Keep paragraphs concise and voice-friendly so it sounds natural when spoken aloud.\n\n"
        f"English Reasoning Output:\n{english_answer}"
    )

    if keys.get("gemini"):
        try:
            client = genai.Client(api_key=keys["gemini"])
            resp = await client.aio.models.generate_content(
                model="gemini-2.5-flash",
                contents=nes_prompt,
            )
            return resp.text.strip()
        except Exception:
            pass

    if keys.get("groq"):
        client = AsyncGroq(api_key=keys["groq"])
        resp = await client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[{"role": "user", "content": nes_prompt}],
            temperature=0.35,
        )
        return resp.choices[0].message.content.strip()

    raise RuntimeError("Layer 4 NES failed: configure GEMINI_API_KEY or GROQ_API_KEY.")


async def synthesize_neural_audio_b64(text: str, primary_emotion: str) -> dict:
    voice, rate, pitch = get_voice_modulation(primary_emotion)
    clean_text = text.replace("*", "").replace("#", "").replace("`", "")[:1400]
    communicate = edge_tts.Communicate(clean_text, voice=voice, rate=rate, pitch=pitch)
    audio_bytes = bytearray()
    async for chunk in communicate.stream():
        if chunk["type"] == "audio":
            audio_bytes.extend(chunk["data"])
    return {
        "audio_base64": base64.b64encode(bytes(audio_bytes)).decode("utf-8"),
        "mime_type": "audio/mpeg",
        "voice": voice,
        "rate": rate,
        "pitch": pitch,
    }
