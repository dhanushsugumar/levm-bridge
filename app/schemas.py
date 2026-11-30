from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class KeyOverrides(BaseModel):
    groq: Optional[str] = None
    gemini: Optional[str] = None
    openai: Optional[str] = None
    anthropic: Optional[str] = None


class ChatRequest(BaseModel):
    user_text: str = Field(..., min_length=1)
    language: str = Field(default="Tamil", description="Input Indian language")
    dialect: Optional[str] = Field(default="Auto-Detect")
    output_language: Literal["English"] = Field(default="English", description="Locked default English output")
    target_provider: Literal["auto", "openai", "anthropic", "google", "groq"] = "auto"
    session_id: Optional[str] = None
    audio_pitch_hz: Optional[float] = None
    speaking_rate_wpm: Optional[float] = None
    key_overrides: Optional[KeyOverrides] = None


class EmotionProfile(BaseModel):
    detected_language: str
    detected_dialect: str
    primary_emotion: str
    intensity: int = Field(ge=0, le=100)
    tone_tags: List[str] = Field(default_factory=list)
    cultural_markers: str = ""


class BridgeOutput(BaseModel):
    enhanced_english_prompt: str
    syntax_format_used: str
    prompt_depth_score: int = Field(ge=1, le=100)
    rag_context_used: bool = False


class RouterOutput(BaseModel):
    target_provider: str
    actual_model_used: str
    routing_reason: str
    cost_tier: str
    fallback_triggered: bool = False
    fallback_reason: Optional[str] = None
    english_reasoning_output: str


class TelemetryBreakdown(BaseModel):
    l1_eap_ms: int
    l2_bridge_ms: int
    l3_router_ms: int
    l4_nes_ms: int
    total_ms: int
    output_language: str = "English (Locked)"
    voice_name: str
    voice_rate: str
    voice_pitch: str


class ChatResponse(BaseModel):
    session_id: str
    output_language: str = "English"
    emotion_profile: EmotionProfile
    bridge: BridgeOutput
    router: RouterOutput
    final_native_response: str
    telemetry: TelemetryBreakdown


class CompareResponse(BaseModel):
    levm_result: ChatResponse
    direct_native_reply: str
    direct_latency_ms: int
    direct_prompt_depth: int = 20
    emotion_alignment_score: int = 95
    cultural_fit_score: int = 96


class OCRRequest(BaseModel):
    image_base64: str
    language: str = "Tamil"
    key_overrides: Optional[KeyOverrides] = None


class TTSRequest(BaseModel):
    text: str
    language: str = "English"
    primary_emotion: str = "neutral"
