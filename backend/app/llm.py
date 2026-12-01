import json
import logging
import os
import re
import time
from pathlib import Path

from dotenv import load_dotenv
from fastapi import HTTPException
from google import genai
from google.genai import types

logger = logging.getLogger(__name__)

load_dotenv(Path(__file__).resolve().parent.parent / ".env", override=False)

MODEL = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")
_client = None

BUSY_MESSAGE = "Our AI is a little busy right now. Please try again in 30 seconds."
GENERIC_MESSAGE = "The AI service is temporarily unavailable. Please try again shortly."


def get_client():
    global _client
    if _client is None:
        key = os.getenv("GEMINI_API_KEY")
        if not key:
            logger.error("GEMINI_API_KEY is missing")
            raise HTTPException(500, GENERIC_MESSAGE)
        # 60 s hard timeout so a stuck AI call can never hang a worker forever.
        _client = genai.Client(api_key=key, http_options=types.HttpOptions(timeout=60_000))
    return _client


def _parse_json(text: str):
    """Parse JSON even if the model wrapped it in markdown or extra text."""
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip(), flags=re.I).strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        start, end = text.find("{"), text.rfind("}")
        if start != -1 and end > start:
            return json.loads(text[start:end + 1])
        raise


def _generate(prompt: str, as_json: bool, temperature: float):
    if not MODEL:
        logger.error("GEMINI_MODEL is missing")
        raise HTTPException(500, GENERIC_MESSAGE)

    config = types.GenerateContentConfig(
        temperature=temperature,
        response_mime_type="application/json" if as_json else None,
    )

    for attempt in range(3):
        try:
            response = get_client().models.generate_content(
                model=MODEL, contents=prompt, config=config
            )
            return (response.text or "").strip()
        except HTTPException:
            raise
        except Exception as exc:  # noqa: BLE001
            message = str(exc).upper()
            temporary = any(
                code in message
                for code in ("503", "UNAVAILABLE", "429", "RESOURCE_EXHAUSTED", "500", "DEADLINE", "TIMEOUT", "TIMED OUT")
            )
            logger.warning("LLM request failed (attempt %s/3): %s", attempt + 1, type(exc).__name__)
            if temporary and attempt < 2:
                time.sleep(2 * (attempt + 1))
                continue
            # Never expose provider/model names or internals to end users.
            raise HTTPException(503, BUSY_MESSAGE if temporary else GENERIC_MESSAGE)


def ask_llm(prompt: str, as_json: bool = False, temperature: float = 0.6):
    text = _generate(prompt, as_json, temperature)

    if not as_json:
        if not text:
            raise HTTPException(502, "The AI returned an empty response. Please try again.")
        return text

    for attempt in range(2):
        try:
            return _parse_json(text)
        except (json.JSONDecodeError, TypeError):
            if attempt == 0:
                logger.warning("LLM returned invalid JSON, retrying once")
                text = _generate(prompt, as_json, max(0.2, temperature - 0.3))
    raise HTTPException(502, "The AI returned an invalid response. Please try again.")
