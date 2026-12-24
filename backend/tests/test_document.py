from __future__ import annotations

import pymupdf

from tests.conftest import make_docx_bytes, make_pdf_bytes, make_pptx_bytes, make_xlsx_bytes


def test_word_to_pdf(client):
    docx = make_docx_bytes()
    resp = client.post(
        "/api/document/word-to-pdf",
        files={"file": ("report.docx", docx, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
    )
    assert resp.status_code == 200, resp.text
    pdf_bytes = client.get(resp.json()["download_url"]).content
    doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    assert doc.page_count >= 1
    assert "FileNest DOCX Report" in doc[0].get_text()
    doc.close()


def test_ppt_to_pdf(client):
    pptx = make_pptx_bytes()
    resp = client.post(
        "/api/document/ppt-to-pdf",
        files={"file": ("deck.pptx", pptx, "application/vnd.openxmlformats-officedocument.presentationml.presentation")},
    )
    assert resp.status_code == 200, resp.text
    pdf_bytes = client.get(resp.json()["download_url"]).content
    doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    assert doc.page_count == 2
    assert "FileNest Pitch Deck" in doc[0].get_text()
    doc.close()


def test_excel_to_pdf_multi_sheet(client):
    xlsx = make_xlsx_bytes()
    resp = client.post(
        "/api/document/excel-to-pdf",
        files={"file": ("data.xlsx", xlsx, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    assert resp.status_code == 200, resp.text
    pdf_bytes = client.get(resp.json()["download_url"]).content
    doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    assert doc.page_count == 2
    assert "Revenue" in doc[0].get_text()
    assert "Summary" in doc[1].get_text()
    doc.close()


def test_pdf_to_txt_and_txt_and_md_to_pdf(client):
    pdf = make_pdf_bytes(2)
    r_txt = client.post(
        "/api/document/pdf-to-txt",
        files={"file": ("doc.pdf", pdf, "application/pdf")},
        data={"include_page_markers": "true"},
    )
    assert r_txt.status_code == 200
    assert "--- Page 1 ---" in r_txt.json()["text"]
    assert r_txt.json()["word_count"] > 5

    r_t2p = client.post(
        "/api/document/txt-to-pdf",
        data={"text": "Hello FileNest\n\nSecond paragraph.", "font_size": "12", "page_size": "a4"},
    )
    assert r_t2p.status_code == 200
    assert client.get(r_t2p.json()["download_url"]).content.startswith(b"%PDF-")

    r_md = client.post(
        "/api/document/markdown-to-pdf",
        data={"markdown": "# Title\n\n- **Bold** item\n\n| A | B |\n| - | - |\n| 1 | 2 |"},
    )
    assert r_md.status_code == 200
    assert client.get(r_md.json()["download_url"]).content.startswith(b"%PDF-")
