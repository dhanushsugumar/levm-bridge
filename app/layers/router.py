import httpx
from google import genai
from groq import AsyncGroq
from app.schemas import RouterOutput


async def _call_openai(prompt: str, api_key: str) -> str:
    async with httpx.AsyncClient(timeout=25.0) as client:
        resp = await client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={"Authorization": f"Bearer {api_key}"},
            json={
                "model": "gpt-4o-mini",
                "messages": [{"role": "user", "content": prompt}],
                "temperature": 0.3,
            },
        )
        resp.raise_for_status()
        return resp.json()["choices"][0]["message"]["content"].strip()


async def _call_anthropic(prompt: str, api_key: str) -> str:
    async with httpx.AsyncClient(timeout=25.0) as client:
        resp = await client.post(
            "https://api.anthropic.com/v1/messages",
            headers={
                "x-api-key": api_key,
                "anthropic-version": "2023-06-01",
                "content-type": "application/json",
            },
            json={
                "model": "claude-3-5-sonnet-latest",
                "max_tokens": 900,
                "messages": [{"role": "user", "content": prompt}],
            },
        )
        resp.raise_for_status()
        return resp.json()["content"][0]["text"].strip()


async def _call_gemini(prompt: str, api_key: str) -> str:
    client = genai.Client(api_key=api_key)
    resp = await client.aio.models.generate_content(
        model="gemini-2.5-flash",
        contents=prompt,
    )
    return resp.text.strip()


async def _call_groq(prompt: str, api_key: str) -> str:
    client = AsyncGroq(api_key=api_key)
    resp = await client.chat.completions.create(
        model="llama-3.3-70b-versatile",
        messages=[
            {
                "role": "system",
                "content": "You are a world-class advisor. Provide clear, deeply practical, high-IQ reasoning in English.",
            },
            {"role": "user", "content": prompt},
        ],
        temperature=0.3,
    )
    return resp.choices[0].message.content.strip()


async def route_and_reason(
    enhanced_english_prompt: str,
    resolved_provider: str,
    keys: dict,
) -> RouterOutput:
    fallback_triggered = False
    fallback_reason = None
    cost_tier = "Smart Cost-Optimized"
    routing_reason = f"Intent & syntax optimized for {resolved_provider.upper()} in peak-IQ English"

    if resolved_provider == "openai" and keys.get("openai"):
        try:
            ans = await _call_openai(enhanced_english_prompt, keys["openai"])
            return RouterOutput(
                target_provider="openai",
                actual_model_used="openai/gpt-4o-mini",
                routing_reason=routing_reason,
                cost_tier="Frontier Balanced",
                english_reasoning_output=ans,
            )
        except Exception as exc:
            fallback_triggered = True
            fallback_reason = f"OpenAI failover ({type(exc).__name__})"

    elif resolved_provider == "anthropic" and keys.get("anthropic"):
        try:
            ans = await _call_anthropic(enhanced_english_prompt, keys["anthropic"])
            return RouterOutput(
                target_provider="anthropic",
                actual_model_used="anthropic/claude-3-5-sonnet",
                routing_reason=routing_reason,
                cost_tier="Frontier Reasoning",
                english_reasoning_output=ans,
            )
        except Exception as exc:
            fallback_triggered = True
            fallback_reason = f"Anthropic failover ({type(exc).__name__})"

    elif resolved_provider in ("openai", "anthropic"):
        fallback_triggered = True
        fallback_reason = f"No {resolved_provider.upper()} key set -> seamless free-tier failover keeping {resolved_provider.upper()} prompt syntax"

    if resolved_provider == "groq" and keys.get("groq"):
        try:
            ans = await _call_groq(enhanced_english_prompt, keys["groq"])
            return RouterOutput(
                target_provider=resolved_provider,
                actual_model_used="groq/llama-3.3-70b-versatile",
                routing_reason="Ultra-fast low-latency route via Groq",
                cost_tier="Ultra-Low / Free Tier",
                fallback_triggered=fallback_triggered,
                fallback_reason=fallback_reason,
                english_reasoning_output=ans,
            )
        except Exception as exc:
            fallback_triggered = True
            fallback_reason = f"Groq failover ({type(exc).__name__})"

    if keys.get("gemini"):
        try:
            ans = await _call_gemini(enhanced_english_prompt, keys["gemini"])
            return RouterOutput(
                target_provider=resolved_provider,
                actual_model_used="google/gemini-2.5-flash",
                routing_reason=routing_reason,
                cost_tier=cost_tier,
                fallback_triggered=fallback_triggered,
                fallback_reason=fallback_reason,
                english_reasoning_output=ans,
            )
        except Exception as exc:
            fallback_triggered = True
            fallback_reason = f"Gemini failover ({type(exc).__name__})"

    if keys.get("groq"):
        ans = await _call_groq(enhanced_english_prompt, keys["groq"])
        return RouterOutput(
            target_provider=resolved_provider,
            actual_model_used="groq/llama-3.3-70b-versatile",
            routing_reason=routing_reason,
            cost_tier="Ultra-Low / Free Tier",
            fallback_triggered=True,
            fallback_reason=fallback_reason or "Routed to Groq backup engine",
            english_reasoning_output=ans,
        )

    raise RuntimeError("No working LLM provider available. Please configure GEMINI_API_KEY or GROQ_API_KEY.")


async def direct_native_llm(raw_native_text: str, language: str, keys: dict) -> str:
    # Baseline unbridged call: sends raw native text directly without LEVM 4-layer bridge.
    if keys.get("groq"):
        try:
            client = AsyncGroq(api_key=keys["groq"])
            resp = await client.chat.completions.create(
                model="llama-3.1-8b-instant",
                messages=[{"role": "user", "content": raw_native_text}],
                temperature=0.5,
                max_tokens=320,
            )
            return resp.choices[0].message.content.strip()
        except Exception:
            pass
    if keys.get("gemini"):
        return await _call_gemini(raw_native_text, keys["gemini"])
    return "Configure GROQ_API_KEY or GEMINI_API_KEY to run live comparison."
