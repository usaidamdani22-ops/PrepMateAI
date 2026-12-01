"""Manual check that your Gemini key + model work.   Run:  python scripts/check_gemini.py
(Kept outside pytest's reach: it calls the real API, so it must never run with the tests.)"""
import os
from pathlib import Path

from dotenv import load_dotenv
from google import genai

load_dotenv(Path(__file__).resolve().parent.parent / ".env", override=False)

if __name__ == "__main__":
    client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
    response = client.models.generate_content(
        model=os.getenv("GEMINI_MODEL"),
        contents="Ask me one interview question for an AI/ML Engineer fresher. Reply with only the question.",
    )
    print(response.text)
