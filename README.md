# LEVM — Large Emotional Voice Model (Cross-Lingual Voice-to-English Bridge OS)

> **Speak in Any Indian Mother Tongue. Receive Peak, Emotionally Aligned English Intelligence.**

**Theme:** Livelihoods and small business  
**Author:** Dhanush S (Solo Entry — Scaler x Wispr Flow Build for Bharat)

## Overview
**LEVM (Large Emotional Voice Model)** allows users to speak, type, or write in Indian languages (Tamil, Hindi, Telugu, Kannada, Malayalam, Marathi, Gujarati, Bengali, Rajasthani / Marwari, Odia, Haryanvi, Kashmiri) with regional dialects and code-mixed slangs (Tanglish, Hinglish, Tenglish, Kanglish, Manglish), and delivers peak-IQ, emotionally resonant **English** responses (Locked Default Output) with neural voice playback.

## Quick Start (Local)
```bash
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Add your GROQ_API_KEY and GEMINI_API_KEY inside .env
uvicorn app.main:app --host 127.0.0.1 --port 8001
```
