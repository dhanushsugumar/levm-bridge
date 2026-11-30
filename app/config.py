import os
from typing import Dict, Any

LOCKED_OUTPUT_LANGUAGE = "English"
LOCKED_OUTPUT_VOICE = "en-IN-NeerjaNeural"

# Indian languages only in Speak / Input Language (English removed from input list)
LANGUAGE_REGISTRY: Dict[str, Dict[str, Any]] = {
    "Tamil": {
        "code": "ta-IN",
        "voice": "ta-IN-PallaviNeural",
        "dialects": [
            "Auto-Detect",
            "Tanglish (Tamil + English)",
            "Madurai Tamil",
            "Kongu Tamil",
            "Chennai Slang",
            "Nellai Tamil",
            "Standard Tamil",
        ],
    },
    "Hindi": {
        "code": "hi-IN",
        "voice": "hi-IN-SwaraNeural",
        "dialects": [
            "Auto-Detect",
            "Hinglish (Hindi + English)",
            "Mumbai Hindi / Bambaiya",
            "Bhojpuri-inflected",
            "Marwari-inflected",
            "Standard Hindi",
        ],
    },
    "Telugu": {
        "code": "te-IN",
        "voice": "te-IN-ShrutiNeural",
        "dialects": [
            "Auto-Detect",
            "Tenglish (Telugu + English)",
            "Hyderabad / Telangana Slang",
            "Coastal Andhra",
            "Rayalaseema",
            "Standard Telugu",
        ],
    },
    "Kannada": {
        "code": "kn-IN",
        "voice": "kn-IN-SapnaNeural",
        "dialects": [
            "Auto-Detect",
            "Kanglish (Kannada + English)",
            "Bengaluru Slang",
            "North Karnataka",
            "Coastal Kannada",
            "Standard Kannada",
        ],
    },
    "Malayalam": {
        "code": "ml-IN",
        "voice": "ml-IN-SobhanaNeural",
        "dialects": [
            "Auto-Detect",
            "Manglish (Malayalam + English)",
            "Kochi Slang",
            "Malabar",
            "Travancore",
            "Standard Malayalam",
        ],
    },
    "Marathi": {
        "code": "mr-IN",
        "voice": "mr-IN-AarohiNeural",
        "dialects": [
            "Auto-Detect",
            "Marathi + English Mix",
            "Puneri Marathi",
            "Mumbai Tapori",
            "Varhadi",
            "Standard Marathi",
        ],
    },
    "Gujarati": {
        "code": "gu-IN",
        "voice": "gu-IN-DhwaniNeural",
        "dialects": [
            "Auto-Detect",
            "Gujarati + English Mix",
            "Kathiawadi",
            "Surti",
            "Ahmedabadi",
            "Standard Gujarati",
        ],
    },
    "Bengali": {
        "code": "bn-IN",
        "voice": "bn-IN-TanishaaNeural",
        "dialects": [
            "Auto-Detect",
            "Benglish (Bengali + English)",
            "Kolkata Colloquial",
            "Bangal",
            "Standard Bengali",
        ],
    },
    "Rajasthani (Marwari)": {
        "code": "hi-IN",
        "voice": "hi-IN-SwaraNeural",
        "dialects": [
            "Auto-Detect",
            "Marwari + English Mix",
            "Jaipuri / Dhundhari",
            "Mewari",
            "Standard Marwari",
        ],
    },
    "Odia": {
        "code": "or-IN",
        "voice": "hi-IN-SwaraNeural",
        "dialects": [
            "Auto-Detect",
            "Odia + English Mix",
            "Bhubaneswar / Cuttack Slang",
            "Sambalpuri",
            "Standard Odia",
        ],
    },
    "Haryanvi": {
        "code": "hi-IN",
        "voice": "hi-IN-SwaraNeural",
        "dialects": [
            "Auto-Detect",
            "Haryanvi + English Mix",
            "Rohtak / Sonipat Slang",
            "Bagar / Hisar",
            "Standard Haryanvi",
        ],
    },
    "Kashmiri": {
        "code": "ks-IN",
        "voice": "hi-IN-SwaraNeural",
        "dialects": [
            "Auto-Detect",
            "Kashmiri + English Mix",
            "Srinagar / Koshur Slang",
            "Jammu Regional Mix",
            "Standard Kashmiri",
        ],
    },
}


def get_api_keys(overrides: dict | None = None) -> dict:
    overrides = overrides or {}
    return {
        "groq": overrides.get("groq") or os.getenv("GROQ_API_KEY", "").strip(),
        "gemini": overrides.get("gemini") or os.getenv("GEMINI_API_KEY", "").strip(),
        "openai": overrides.get("openai") or os.getenv("OPENAI_API_KEY", "").strip(),
        "anthropic": overrides.get("anthropic") or os.getenv("ANTHROPIC_API_KEY", "").strip(),
    }
