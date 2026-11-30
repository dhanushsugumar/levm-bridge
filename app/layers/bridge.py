from google import genai
from groq import AsyncGroq
from app.schemas import BridgeOutput, EmotionProfile


def _infer_auto_provider(user_text: str) -> str:
    lower = user_text.lower()
    if any(k in lower for k in ["code", "bug", "python", "api", "sql", "debug", "algorithm", "function", "program"]):
        return "anthropic"
    if any(k in lower for k in ["business", "shop", "sales", "marketing", "customer", "profit", "startup", "strategy", "pitch"]):
        return "openai"
    if len(user_text) < 45:
        return "groq"
    return "google"


async def build_emotive_bridge(
    user_text: str,
    profile: EmotionProfile,
    target_provider: str,
    rag_context: str,
    keys: dict,
) -> tuple[BridgeOutput, str]:
    resolved_provider = _infer_auto_provider(user_text) if target_provider == "auto" else target_provider

    if resolved_provider == "anthropic":
        syntax_format = "XML (<role>, <emotional_state>, <task>)"
        syntax_instruction = (
            "Format the final English prompt using crisp XML tags: "
            "<role>, <user_context>, <emotional_state>, <constraints>, and <task>."
        )
    elif resolved_provider == "openai":
        syntax_format = "Structured Markdown (### Sections)"
        syntax_instruction = (
            "Format the final English prompt using crisp Markdown headers: "
            "### Role, ### Emotional & Cultural Context, ### Actionable Task, and ### Constraints."
        )
    else:
        syntax_format = "Structured Contextual Framing"
        syntax_instruction = (
            "Format the final English prompt with clear Role, Emotional Context, Step-by-Step Reasoning Goal, and Practical Constraints."
        )

    system_prompt = (
        "You are Layer 2 (Emotive-Cultural Bridge) of LEVM. "
        "The user spoke/wrote in an Indian language or code-mixed slang, and the final deliverable MUST be in clear, emotionally aligned ENGLISH. "
        "Your mission is to translate and enrich the casual regional query into an expert-level, "
        "Chain-of-Thought ENGLISH prompt so the target LLM reasons at 100% peak English IQ with zero quality loss. "
        "Rules:\n"
        "1. Preserve every local idiom, slang nuance, business/personal constraint, and emotional urgency.\n"
        "2. Instruct the target LLM to respond in clear, empathetic, natural ENGLISH tailored to the user's emotional state.\n"
        f"3. {syntax_instruction}\n"
        "4. Output ONLY the enhanced English prompt. Do NOT answer the question yourself."
    )

    user_content = (
        f"Indian Input ({profile.detected_language} - {profile.detected_dialect}): {user_text}\n"
        f"Emotion Vector: {profile.primary_emotion} ({profile.intensity}/100) | Tags: {', '.join(profile.tone_tags)}\n"
        f"Cultural Markers: {profile.cultural_markers}\n"
        f"Required Output Language: English (Locked Default)\n"
        f"Relevant Session Memory (RAG):\n{rag_context or 'None'}"
    )

    enhanced_prompt = None
    if keys.get("groq"):
        try:
            client = AsyncGroq(api_key=keys["groq"])
            resp = await client.chat.completions.create(
                model="llama-3.3-70b-versatile",
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_content},
                ],
                temperature=0.25,
            )
            enhanced_prompt = resp.choices[0].message.content.strip()
        except Exception:
            enhanced_prompt = None

    if not enhanced_prompt and keys.get("gemini"):
        client = genai.Client(api_key=keys["gemini"])
        resp = await client.aio.models.generate_content(
            model="gemini-2.5-flash",
            contents=f"{system_prompt}\n\n{user_content}",
        )
        enhanced_prompt = resp.text.strip()

    if not enhanced_prompt:
        raise RuntimeError("Layer 2 Bridge failed: configure GROQ_API_KEY or GEMINI_API_KEY.")

    depth_score = min(98, max(78, 72 + len(enhanced_prompt) // 22))
    return (
        BridgeOutput(
            enhanced_english_prompt=enhanced_prompt,
            syntax_format_used=syntax_format,
            prompt_depth_score=depth_score,
            rag_context_used=bool(rag_context.strip()),
        ),
        resolved_provider,
    )
