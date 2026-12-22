import re
from typing import Literal

import fitz  # PyMuPDF
from pydantic import BaseModel, Field


class CapTableHolder(BaseModel):
    holder_name: str
    holder_type: Literal["NATURAL_PERSON", "LEGAL_ENTITY"] = "NATURAL_PERSON"
    ownership_pct: float = Field(ge=0.0, le=100.0)
    voting_pct: float | None = Field(default=None, ge=0.0, le=100.0)
    jurisdiction_code: str | None = Field(default=None, min_length=2, max_length=2)
    confidence: float = Field(ge=0.0, le=1.0)


class CapTableExtraction(BaseModel):
    entity_name: str | None = None
    doc_type: str
    extractor_engine: str
    holders: list[CapTableHolder] = Field(default_factory=list)
    min_confidence: float = Field(ge=0.0, le=1.0)
    raw_char_count: int = 0


class OcrUnavailableError(RuntimeError):
    """Raised when a scanned PDF needs OCR but the OCR runtime is unavailable."""


_HOLDER_LINE_RE = re.compile(
    r"^\s*(?P<name>[A-Za-z0-9 .,'&\-()]{2,80}?)\s*[:,\-|]\s*(?P<pct>\d{1,3}(?:\.\d{1,2})?)\s*%",
    re.MULTILINE,
)
_ENTITY_HINTS = ("ltd", "llc", "inc", "corp", "gmbh", "ag", "holdings", "trust", "foundation", "spv", "sarl")


def _extract_text_from_bytes(data: bytes, content_type: str) -> tuple[str, str]:
    if content_type == "application/pdf":
        try:
            doc = fitz.open(stream=data, filetype="pdf")
        except fitz.FileDataError as exc:
            raise ValueError("Invalid or password-protected PDF") from exc
        used_ocr = False
        try:
            text_parts = []
            for page in doc:
                text = page.get_text("text")
                page_area = page.rect.get_area()
                has_large_scanned_image = page_area > 0 and any(
                    rect.get_area() >= page_area * 0.5
                    for image in page.get_images(full=True)
                    for rect in page.get_image_rects(image[0])
                )
                if len(text.strip()) < 200 and (
                    not text.strip() or has_large_scanned_image
                ):
                    try:
                        text_page = page.get_textpage_ocr(
                            language="eng",
                            dpi=150,
                            full=True,
                        )
                    except RuntimeError as exc:
                        raise OcrUnavailableError(
                            "Tesseract OCR is unavailable for this scanned PDF"
                        ) from exc
                    text = page.get_text("text", textpage=text_page)
                    used_ocr = True
                text_parts.append(text)
        finally:
            doc.close()
        return "\n".join(text_parts), "pymupdf_ocr" if used_ocr else "pymupdf"
    if content_type in {"text/plain", "text/csv", "application/json"}:
        return data.decode("utf-8", errors="replace"), "utf8_text"
    return "", "ocr_deferred"


def _infer_holder_type(name: str) -> Literal["NATURAL_PERSON", "LEGAL_ENTITY"]:
    lowered = f" {name.lower()} "
    if any(f" {hint}" in lowered or f"{hint}." in lowered for hint in _ENTITY_HINTS):
        return "LEGAL_ENTITY"
    return "NATURAL_PERSON"


def extract_cap_table(
    *,
    data: bytes,
    content_type: str,
    doc_type: str,
    entity_name: str | None = None,
) -> CapTableExtraction:
    """Extract structured cap-table shareholdings from PDF/text documents."""
    text, engine = _extract_text_from_bytes(data, content_type)
    holders: list[CapTableHolder] = []

    for match in _HOLDER_LINE_RE.finditer(text):
        name = match.group("name").strip(" -|:,")
        pct = float(match.group("pct"))
        if not name or pct <= 0.0 or pct > 100.0:
            continue
        holders.append(
            CapTableHolder(
                holder_name=name,
                holder_type=_infer_holder_type(name),
                ownership_pct=round(pct, 2),
                voting_pct=round(pct, 2),
                confidence=0.92 if engine == "pymupdf" else 0.88,
            )
        )

    min_conf = min((h.confidence for h in holders), default=0.80 if text.strip() else 0.50)
    return CapTableExtraction(
        entity_name=entity_name,
        doc_type=doc_type,
        extractor_engine=engine,
        holders=holders,
        min_confidence=round(min_conf, 2),
        raw_char_count=len(text),
    )
