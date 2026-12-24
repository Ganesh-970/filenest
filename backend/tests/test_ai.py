from __future__ import annotations

from tests.conftest import make_pdf_bytes


def test_ai_unconfigured_returns_503_no_fake_results(client):
    status = client.get("/api/ai/status")
    assert status.status_code == 200
    assert status.json()["configured"] is False

    pdf = make_pdf_bytes(2)
    r_sum = client.post("/api/ai/summarize", files={"file": ("s.pdf", pdf, "application/pdf")})
    assert r_sum.status_code == 503
    assert r_sum.json()["detail"]["code"] == "ai_not_configured"

    r_opt = client.post("/api/ai/optimize-context", files={"file": ("s.pdf", pdf, "application/pdf")})
    assert r_opt.status_code == 503
    assert r_opt.json()["detail"]["code"] == "ai_not_configured"


def test_ai_local_inspect_and_chat_index_work_without_key(client):
    pdf = make_pdf_bytes(2)
    r_ins = client.post("/api/ai/inspect", files={"file": ("notes.pdf", pdf, "application/pdf")})
    assert r_ins.status_code == 200
    assert r_ins.json()["estimated_tokens"] > 0
    assert r_ins.json()["page_count"] == 2

    r_idx = client.post("/api/ai/chat/index", files={"file": ("notes.pdf", pdf, "application/pdf")})
    assert r_idx.status_code == 200
    doc_id = r_idx.json()["doc_id"]

    r_ask = client.post("/api/ai/chat/ask", json={"doc_id": doc_id, "question": "What is on page 1?"})
    assert r_ask.status_code == 503
