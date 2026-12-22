import fitz
import pytest

from app.services import extractor
from app.services.extractor import OcrUnavailableError, extract_cap_table


def test_text_pdf_extraction_keeps_existing_engine():
    document = fitz.open()
    page = document.new_page()
    page.insert_text((72, 72), "Synthetic Holder Alpha: 60%")
    data = document.tobytes()
    document.close()

    result = extract_cap_table(
        data=data,
        content_type="application/pdf",
        doc_type="CAP_TABLE",
    )

    assert result.extractor_engine == "pymupdf"
    assert [(holder.holder_name, holder.ownership_pct) for holder in result.holders] == [
        ("Synthetic Holder Alpha", 60.0)
    ]


def test_invalid_pdf_is_rejected():
    with pytest.raises(ValueError, match="Invalid or password-protected PDF"):
        extract_cap_table(
            data=b"not a pdf",
            content_type="application/pdf",
            doc_type="CAP_TABLE",
        )


class _FakePage:
    rect = type("Rect", (), {"get_area": lambda self: 100.0})()

    def __init__(self, *, fail_ocr: bool = False):
        self.fail_ocr = fail_ocr

    def get_text(self, _kind: str, textpage=None) -> str:
        if textpage is None:
            return ""
        return "Synthetic OCR Holder: 75%"

    def get_images(self, *, full: bool) -> list:
        return []

    def get_image_rects(self, _xref: int) -> list:
        return []

    def get_textpage_ocr(self, *, language: str, dpi: int, full: bool) -> object:
        if self.fail_ocr:
            raise RuntimeError("OCR runtime unavailable")
        return object()


class _FakeDocument:
    def __init__(self, page: _FakePage):
        self.page = page

    def __iter__(self):
        return iter([self.page])

    def close(self) -> None:
        pass


def test_scanned_pdf_uses_ocr_fallback(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(
        extractor.fitz,
        "open",
        lambda **_kwargs: _FakeDocument(_FakePage()),
    )

    result = extract_cap_table(
        data=b"synthetic pdf bytes",
        content_type="application/pdf",
        doc_type="CAP_TABLE",
    )

    assert result.extractor_engine == "pymupdf_ocr"
    assert [(holder.holder_name, holder.ownership_pct) for holder in result.holders] == [
        ("Synthetic OCR Holder", 75.0)
    ]


def test_scanned_pdf_reports_unavailable_ocr(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(
        extractor.fitz,
        "open",
        lambda **_kwargs: _FakeDocument(_FakePage(fail_ocr=True)),
    )

    with pytest.raises(OcrUnavailableError, match="Tesseract OCR"):
        extract_cap_table(
            data=b"synthetic pdf bytes",
            content_type="application/pdf",
            doc_type="CAP_TABLE",
        )
