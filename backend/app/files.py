"""Safe text extraction for uploaded resumes (PDF / DOCX).

Shared by Resume Analyzer and Job Match so both behave the same way.
"""
from io import BytesIO

from docx import Document
from fastapi import HTTPException
from pypdf import PdfReader

MAX_UPLOAD_BYTES = 5 * 1024 * 1024
MAX_PDF_PAGES = 20          # a resume is never longer; stops oversized / malicious files
MAX_TEXT_CHARS = 60_000     # hard cap on what we keep in memory

SCANNED_MESSAGE = (
    "We couldn't read any text in this file. It may be a scanned image or a "
    "password-protected document. Please upload a text-based PDF or a DOCX."
)


def _pdf_text(content: bytes) -> str:
    reader = PdfReader(BytesIO(content))
    if reader.is_encrypted:
        try:
            if not reader.decrypt(""):
                raise HTTPException(400, "This PDF is password-protected. Please remove the password and upload again.")
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(400, "This PDF is password-protected. Please remove the password and upload again.")

    parts, size = [], 0
    for page in reader.pages[:MAX_PDF_PAGES]:
        chunk = page.extract_text() or ""
        parts.append(chunk)
        size += len(chunk)
        if size >= MAX_TEXT_CHARS:
            break
    return "\n".join(parts)


def _docx_text(content: bytes) -> str:
    document = Document(BytesIO(content))
    lines = [p.text for p in document.paragraphs]

    # Many resume templates put skills / experience inside tables.
    for table in document.tables:
        for row in table.rows:
            seen = set()
            for cell in row.cells:
                if id(cell._tc) in seen:  # merged cells repeat
                    continue
                seen.add(id(cell._tc))
                text = cell.text.strip()
                if text:
                    lines.append(text)
    return "\n".join(lines)


def extract_text(content: bytes, filename: str) -> str:
    """Returns the readable text of a PDF or DOCX. Raises HTTPException(400) for bad files."""
    name = (filename or "").lower()

    try:
        if name.endswith(".pdf"):
            if not content.lstrip()[:5].startswith(b"%PDF"):
                raise HTTPException(400, "This file is not a valid PDF.")
            text = _pdf_text(content)
        elif name.endswith(".docx"):
            if not content[:2] == b"PK":
                raise HTTPException(400, "This file is not a valid DOCX document.")
            text = _docx_text(content)
        else:
            raise HTTPException(400, "Only PDF and DOCX files are supported.")
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(400, "We could not read this file. Please check that it is a valid, uncorrupted PDF or DOCX.")

    text = text[:MAX_TEXT_CHARS]
    if not text.strip():
        raise HTTPException(400, SCANNED_MESSAGE)
    return text
