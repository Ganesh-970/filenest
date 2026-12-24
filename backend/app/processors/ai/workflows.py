from __future__ import annotations

import json
import re
import time
import uuid
from pathlib import Path

from fastapi import HTTPException

from app.core.config import get_settings
from app.core.security import ensure_within_dir
from app.processors.ai.chunker import (
    ExtractedPage,
    chunk_pages,
    estimate_tokens,
    extract_document_pages,
    rank_relevant_pages,
)
from app.processors.ai.llm_client import generate_completion, require_ai_config

_DOC_ID_RE = re.compile(r"^[a-f0-9]{32}$")


def _ai_docs_dir() -> Path:
    d = get_settings().temp_dir / "ai_docs"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _cleanup_expired_docs() -> None:
    ttl = get_settings().filenest_artifact_ttl_minutes * 60
    now = time.time()
    for p in _ai_docs_dir().glob("*.json"):
        try:
            if (now - p.stat().st_mtime) > ttl:
                p.unlink(missing_ok=True)
        except OSError:
            continue


def _parse_json_object(raw: str) -> dict[str, object] | None:
    cleaned = raw.strip()
    fence = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned)
    if fence:
        cleaned = fence.group(1).strip()
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end > start:
        try:
            parsed = json.loads(cleaned[start : end + 1])
            if isinstance(parsed, dict):
                return parsed
        except json.JSONDecodeError:
            return None
    return None


async def summarize_document(
    content: bytes,
    filename: str,
    ext: str,
    *,
    detail_level: str = "balanced",
) -> dict[str, object]:
    require_ai_config()
    pages = extract_document_pages(content, filename, ext)
    full_text = "\n\n".join(p.text for p in pages)
    orig_tokens = estimate_tokens(full_text)
    chunks = chunk_pages(pages, max_chars=9000, max_chunks=10)

    detail_desc = {
        "concise": "Keep the overview crisp (2-3 sentences) and 4-5 key takeaways.",
        "balanced": "Provide a clear 1-paragraph overview, 6-8 key takeaways, and structured topic notes.",
        "detailed": "Provide a comprehensive multi-paragraph executive summary, 8-12 takeaways, and detailed topic breakdowns with page references.",
    }.get(detail_level, "Provide a balanced structured summary.")

    if len(chunks) == 1:
        source_block = chunks[0].text
    else:
        partials = []
        for ch in chunks:
            partial_text, _ = await generate_completion(
                system_prompt="You condense document sections faithfully without inventing facts. Always preserve page numbers like [Page X].",
                user_prompt=(
                    f"Summarize the key facts, arguments, numbers, and topics from pages "
                    f"{ch.page_start}-{ch.page_end}:\n\n{ch.text}"
                ),
                temperature=0.1,
                max_tokens=700,
            )
            partials.append(f"[Pages {ch.page_start}-{ch.page_end}]\n{partial_text}")
        source_block = "\n\n".join(partials)

    system_prompt = (
        "You are FileNest AI Summarizer. Analyze only the provided document text. "
        "Do not fabricate facts or extrapolate beyond the text. Return ONLY valid JSON matching the requested schema."
    )
    user_prompt = (
        f"{detail_desc}\n"
        "Return JSON with exactly these keys:\n"
        '{\n'
        '  "title": "inferred document title",\n'
        '  "overview": "summary paragraph",\n'
        '  "key_takeaways": ["bullet 1", "bullet 2"],\n'
        '  "important_topics": [{"topic": "name", "description": "brief explanation", "pages": "1-2"}],\n'
        '  "notable_entities_or_metrics": ["item 1"]\n'
        '}\n\n'
        f"DOCUMENT ({filename}, {len(pages)} pages with text):\n{source_block}"
    )

    raw, cfg = await generate_completion(system_prompt=system_prompt, user_prompt=user_prompt, temperature=0.15, max_tokens=1800)
    parsed = _parse_json_object(raw)
    if parsed is None:
        parsed = {
            "title": filename,
            "overview": raw,
            "key_takeaways": [],
            "important_topics": [],
            "notable_entities_or_metrics": [],
        }

    return {
        "filename": filename,
        "page_count": len(pages),
        "chunks_processed": len(chunks),
        "original_tokens_est": orig_tokens,
        "provider": cfg["provider"],
        "model": cfg["model"],
        "detail_level": detail_level,
        "summary": parsed,
    }


def inspect_document_text(content: bytes, filename: str, ext: str) -> dict[str, object]:
    """Extract text and estimated token count locally (no LLM key required)."""
    pages = extract_document_pages(content, filename, ext)
    full_text = "\n\n".join(f"[Page {p.page_number}]\n{p.text}" for p in pages)
    return {
        "filename": filename,
        "page_count": len(pages),
        "char_count": len(full_text),
        "word_count": len(full_text.split()),
        "estimated_tokens": estimate_tokens(full_text),
        "preview_text": full_text[:8000],
        "truncated": len(full_text) > 8000,
    }


def index_document_for_chat(content: bytes, filename: str, ext: str) -> dict[str, object]:
    """Store extracted page-indexed text temporarily for grounded Document Chat."""
    _cleanup_expired_docs()
    pages = extract_document_pages(content, filename, ext)
    doc_id = uuid.uuid4().hex
    payload = {
        "doc_id": doc_id,
        "filename": filename,
        "created_at": time.time(),
        "pages": [{"page_number": p.page_number, "text": p.text} for p in pages],
    }
    path = ensure_within_dir(_ai_docs_dir() / f"{doc_id}.json", _ai_docs_dir())
    path.write_text(json.dumps(payload), encoding="utf-8")
    total_text = "\n".join(p.text for p in pages)
    return {
        "doc_id": doc_id,
        "filename": filename,
        "page_count": len(pages),
        "char_count": len(total_text),
        "estimated_tokens": estimate_tokens(total_text),
        "expires_in_minutes": get_settings().filenest_artifact_ttl_minutes,
    }


async def chat_with_document(doc_id: str, question: str, history: list[dict[str, str]]) -> dict[str, object]:
    require_ai_config()
    if not _DOC_ID_RE.match(doc_id or ""):
        raise HTTPException(status_code=400, detail="Invalid document identifier.")
    _cleanup_expired_docs()
    path = ensure_within_dir(_ai_docs_dir() / f"{doc_id}.json", _ai_docs_dir())
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Indexed document session expired. Please upload the document again.")

    data = json.loads(path.read_text(encoding="utf-8"))
    pages = [ExtractedPage(page_number=int(p["page_number"]), text=str(p["text"])) for p in data["pages"]]
    relevant = rank_relevant_pages(pages, question, top_k=5)
    context_text = "\n\n".join(f"[Page {p.page_number}]\n{p.text[:4500]}" for p in relevant)
    cited_pages = [p.page_number for p in relevant]

    recent_turns = history[-6:]
    conv_block = ""
    if recent_turns:
        conv_block = "RECENT CONVERSATION:\n" + "\n".join(
            f"{t['role'].upper()}: {t['content']}" for t in recent_turns
        ) + "\n\n"

    system_prompt = (
        "You are FileNest Document Assistant. Answer the user's question STRICTLY using the provided document excerpts. "
        "Cite source page numbers inline like (Page 3). "
        "If the excerpts do not contain enough evidence to answer, explicitly say so — never guess or fabricate."
    )
    user_prompt = (
        f"DOCUMENT: {data['filename']}\n\n"
        f"EXCERPTS:\n{context_text}\n\n"
        f"{conv_block}"
        f"USER QUESTION: {question}"
    )

    answer, cfg = await generate_completion(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        temperature=0.1,
        max_tokens=1200,
    )
    return {
        "answer": answer,
        "source_pages": cited_pages,
        "filename": data["filename"],
        "provider": cfg["provider"],
        "model": cfg["model"],
    }


async def extract_topics(content: bytes, filename: str, ext: str) -> dict[str, object]:
    require_ai_config()
    pages = extract_document_pages(content, filename, ext)
    chunks = chunk_pages(pages, max_chars=9000, max_chunks=8)
    combined = "\n\n".join(ch.text for ch in chunks[:4])
    if len(chunks) > 4:
        partials = []
        for ch in chunks:
            p_out, _ = await generate_completion(
                system_prompt="Extract headings, concepts, and definitions concisely with page citations.",
                user_prompt=f"Pages {ch.page_start}-{ch.page_end}:\n\n{ch.text}",
                temperature=0.1,
                max_tokens=600,
            )
            partials.append(f"[Pages {ch.page_start}-{ch.page_end}]\n{p_out}")
        combined = "\n\n".join(partials)

    system_prompt = (
        "You are FileNest Topic Extractor. Extract only information present in the document. "
        "Return ONLY valid JSON matching the schema."
    )
    user_prompt = (
        "Organize this document into topics, headings, definitions, and study notes.\n"
        "Return JSON with exactly these keys:\n"
        '{\n'
        '  "headings": [{"level": 1, "text": "heading", "page": "1"}],\n'
        '  "definitions": [{"term": "term", "definition": "meaning from text", "page": "1"}],\n'
        '  "topics": [{"name": "topic", "subtopics": ["sub 1"], "key_points": ["point 1"], "pages": "1-2"}],\n'
        '  "study_notes": ["concise study bullet"]\n'
        '}\n\n'
        f"DOCUMENT ({filename}):\n{combined}"
    )

    raw, cfg = await generate_completion(system_prompt=system_prompt, user_prompt=user_prompt, temperature=0.15, max_tokens=2000)
    parsed = _parse_json_object(raw)
    if parsed is None:
        parsed = {"headings": [], "definitions": [], "topics": [], "study_notes": [raw]}

    return {
        "filename": filename,
        "page_count": len(pages),
        "provider": cfg["provider"],
        "model": cfg["model"],
        "result": parsed,
    }


async def optimize_context(
    content: bytes,
    filename: str,
    ext: str,
    *,
    target_mode: str = "balanced",
) -> dict[str, object]:
    """Compress document content into compact, structured AI-ready context with real token accounting."""
    require_ai_config()
    pages = extract_document_pages(content, filename, ext)
    original_full = "\n\n".join(f"[Page {p.page_number}]\n{p.text}" for p in pages)
    original_tokens = estimate_tokens(original_full)
    chunks = chunk_pages(pages, max_chars=9000, max_chunks=10)

    compression_guide = {
        "aggressive": "Aim for maximum density (~20-30% of original length). Keep only essential facts, metrics, rules, and relationships in telegraphic Markdown bullets.",
        "balanced": "Aim for ~35-55% of original length. Remove fluff, repetition, and boilerplate while preserving key facts, constraints, numbers, and terminology.",
        "conservative": "Aim for ~60-75% of original length. Lightly deduplicate and structure into clean Markdown while keeping nuanced phrasing.",
    }.get(target_mode, "Remove redundancy while preserving essential facts, numbers, and structure.")

    system_prompt = (
        "You are FileNest AI Context Optimizer. Convert verbose document text into compact, structured, "
        "LLM-ready Markdown context. Eliminate filler and repetition without inventing facts. "
        "Preserve page references like (p.3) for important claims. Never claim zero information loss."
    )

    optimized_sections: list[str] = []
    cfg: dict[str, str] = {}
    for ch in chunks:
        part, cfg = await generate_completion(
            system_prompt=system_prompt,
            user_prompt=(
                f"Compression guidance: {compression_guide}\n"
                f"Optimize pages {ch.page_start}-{ch.page_end} into compact Markdown headings & dense bullets:\n\n{ch.text}"
            ),
            temperature=0.1,
            max_tokens=1400,
        )
        optimized_sections.append(part)

    optimized_text = "\n\n".join(optimized_sections).strip()
    optimized_tokens = estimate_tokens(optimized_text)
    reduction_pct = (
        round(((original_tokens - optimized_tokens) / original_tokens) * 100.0, 1)
        if original_tokens > 0
        else 0.0
    )

    return {
        "filename": filename,
        "page_count": len(pages),
        "chunks_processed": len(chunks),
        "target_mode": target_mode,
        "original_tokens_est": original_tokens,
        "optimized_tokens_est": optimized_tokens,
        "token_reduction_percent": reduction_pct,
        "token_method": "estimated (blended word/character heuristic; exact count varies by model tokenizer)",
        "original_char_count": len(original_full),
        "optimized_char_count": len(optimized_text),
        "original_preview": original_full[:30000],
        "original_truncated": len(original_full) > 30000,
        "optimized_text": optimized_text,
        "retention_note": (
            "Compression removes phrasing, examples, and repetition that may matter for nuanced tasks. "
            "Review the original text alongside the optimized output before downstream use."
        ),
        "provider": cfg.get("provider", ""),
        "model": cfg.get("model", ""),
    }
