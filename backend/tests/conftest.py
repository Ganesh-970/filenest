from __future__ import annotations

import os
from io import BytesIO

import pymupdf
import pytest
from docx import Document
from fastapi.testclient import TestClient
from openpyxl import Workbook
from PIL import Image
from pptx import Presentation
from pptx.util import Inches


@pytest.fixture(scope="session")
def client(tmp_path_factory):
    test_dir = tmp_path_factory.mktemp("filenest_test_env")
    os.environ["FILENEST_DATA_DIR"] = str(test_dir / "data")
    os.environ["FILENEST_TEMP_DIR"] = str(test_dir / "tmp")
    os.environ["FILENEST_MAX_FILE_SIZE_MB"] = "2"
    os.environ["OPENAI_API_KEY"] = ""
    os.environ["GEMINI_API_KEY"] = ""
    os.environ["ANTHROPIC_API_KEY"] = ""

    from app.core.config import get_settings
    get_settings.cache_clear()
    from app.main import app

    with TestClient(app) as tc:
        yield tc


def make_image_bytes(fmt: str = "PNG", size: tuple[int, int] = (320, 240), color=(79, 70, 229)) -> bytes:
    img = Image.new("RGB", size, color)
    buf = BytesIO()
    if fmt.upper() == "JPEG":
        # Add subtle pattern so JPEG compression has realistic texture
        px = img.load()
        for x in range(0, size[0], 4):
            for y in range(0, size[1], 4):
                px[x, y] = ((x * 3) % 255, (y * 5) % 255, 180)
        img.save(buf, format="JPEG", quality=98)
    else:
        img.save(buf, format=fmt)
    return buf.getvalue()


def make_pdf_bytes(num_pages: int = 3, with_image: bool = False) -> bytes:
    doc = pymupdf.open()
    for i in range(num_pages):
        page = doc.new_page(width=595, height=842)
        page.insert_text((72, 90), f"FileNest Test Heading Page {i + 1}", fontsize=18)
        page.insert_text((72, 130), f"Body content line for page {i + 1}. Sample searchable text.", fontsize=11)
        if with_image:
            raw_img = make_image_bytes("JPEG", (1200, 900))
            page.insert_image(pymupdf.Rect(72, 170, 472, 470), stream=raw_img)
    out = doc.tobytes()
    doc.close()
    return out


def make_docx_bytes() -> bytes:
    doc = Document()
    doc.add_heading("FileNest DOCX Report", level=1)
    p = doc.add_paragraph("This is ")
    p.add_run("bold").bold = True
    p.add_run(" and ")
    p.add_run("italic").italic = True
    p.add_run(" content.")
    tbl = doc.add_table(rows=2, cols=2)
    tbl.rows[0].cells[0].text = "Metric"
    tbl.rows[0].cells[1].text = "Value"
    tbl.rows[1].cells[0].text = "Processed"
    tbl.rows[1].cells[1].text = "42"
    buf = BytesIO()
    doc.save(buf)
    return buf.getvalue()


def make_pptx_bytes() -> bytes:
    prs = Presentation()
    slide = prs.slides.add_slide(prs.slide_layouts[1])
    slide.shapes.title.text = "FileNest Pitch Deck"
    slide.placeholders[1].text = "Unified file productivity workspace"
    slide2 = prs.slides.add_slide(prs.slide_layouts[6])
    tb = slide2.shapes.add_textbox(Inches(1), Inches(1), Inches(6), Inches(2))
    tb.text_frame.text = "Slide 2 content"
    buf = BytesIO()
    prs.save(buf)
    return buf.getvalue()


def make_xlsx_bytes() -> bytes:
    wb = Workbook()
    ws1 = wb.active
    ws1.title = "Revenue"
    ws1.append(["Quarter", "Amount", "Growth"])
    ws1.append(["Q1", 12000, "10%"])
    ws1.append(["Q2", 18500, "54%"])
    ws2 = wb.create_sheet("Summary")
    ws2.append(["Note", "Detail"])
    ws2.append(["Engine", "FileNest openpyxl"])
    buf = BytesIO()
    wb.save(buf)
    return buf.getvalue()
