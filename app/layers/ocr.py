import base64
from google import genai
from google.genai import types


async def extract_handwriting_text(image_base64: str, language: str, keys: dict) -> str:
    if not keys.get("gemini"):
        raise RuntimeError("GEMINI_API_KEY is required for Handwriting Vision OCR.")

    if "," in image_base64:
        header, b64_data = image_base64.split(",", 1)
        mime_type = "image/png" if "png" in header else "image/jpeg"
    else:
        b64_data = image_base64
        mime_type = "image/png"

    image_bytes = base64.b64decode(b64_data)
    client = genai.Client(api_key=keys["gemini"])
    prompt = (
        f"Transcribe all handwritten or printed text in this image accurately. "
        f"The text may be in {language} or code-mixed/transliterated script. "
        f"Output ONLY the extracted text without any extra commentary."
    )
    resp = await client.aio.models.generate_content(
        model="gemini-2.5-flash",
        contents=[
            types.Part.from_bytes(data=image_bytes, mime_type=mime_type),
            prompt,
        ],
    )
    return resp.text.strip()
