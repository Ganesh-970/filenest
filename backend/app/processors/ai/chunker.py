from __future__ import annotations

import math
import re
from dataclasses import dataclass
from io import BytesIO

from docx import Document
from fastapi import HTTPException

from app.processors.pdf.info_pdf import open_pdf_checked

_WORD_RE = re.compile(r"\w+|[^\w\s]", re.UNICODE)
_TERM_RE = re.compile(r"[a-zA-Z0-9]{2,}")
_STOPWORDS = {
    "the", "and", "for", "are", "but", "not", "you", "all", "can", "had", "her", "was",
    "one", "our", "out", "has", "have", "been", "were", "they", "this", "that", "with",
    "from", "what", "when", "where", "which", "will", "would", "there", "their", "about",
    "into", "more", "some", "such", "than", "then", "them", "these", "those", "your",
    "also", "does", "just", "like", "very", "could", "should", "shall", "each", "other",
}


@dataclass
class ExtractedPage:
    page_number: int
    text: str


@dataclass
class DocumentChunk:
    chunk_index: int
    page_start: int
    page_end: int
    text: str


def estimate_tokens(text: str) -> int:
    """Transparent token estimator (~1.3x words blended with chars/4).

    Labeled as estimated in UI responses since exact tokenization varies by model.
    """
    if not text or not text.strip():
        return 0
    char_est = len(text) / 4.0
    subword_est = len(_WORD_RE.findall(text)) * 1.15
    return max(1, int(round((char_est + subword_est) / 2.0)))


def extract_document_pages(content: bytes, filename: str, ext: str) -> list[ExtractedPage]:
    """Extract structured page/section text from PDF, DOCX, TXT, or Markdown."""
    ext = ext.lower()
    if ext == ".pdf":
        doc = open_pdf_checked(content, filename)
        try:
            pages = []
            for idx, page in enumerate(doc):
                txt = page.get_text("text").strip()
                if txt:
                    pages.append(ExtractedPage(page_number=idx + 1, text=txt))
            if not pages:
                raise HTTPException(
                    status_code=400,
                    detail="No selectable text could be extracted from this PDF. It may contain only scanned images.",
                )
            return pages
        finally:
            doc.close()

    if ext == ".docx":
        try:
            doc = Document(BytesIO(content))
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Could not read DOCX file '{filename}'.") from exc
        paragraphs = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
        for tbl in doc.tables:
            for row in tbl.rows:
                row_txt = " | ".join(c.text.strip() for c in row.cells if c.text.strip())
                if row_txt:
                    paragraphs.append(row_txt)
        if not paragraphs:
            raise HTTPException(status_code=400, detail="This DOCX file contains no extractable text.")
        # Group into ~3000-char virtual sections
        pages = []
        buf: list[str] = []
        size = 0
        idx = 1
        for p in paragraphs:
            buf.append(p)
            size += len(p) + 1
            if size >= 3000:
                pages.append(ExtractedPage(page_number=idx, text="\n\n".join(buf)))
                buf, size, idx = [], 0, idx + 1
        if buf:
            pages.append(ExtractedPage(page_number=idx, text="\n\n".join(buf)))
        return pages

    if ext in {".txt", ".md", ".markdown"}:
        try:
            decoded = content.decode("utf-8")
        except UnicodeDecodeError:
            decoded = content.decode("latin-1", errors="replace")
        decoded = decoded.strip()
        if not decoded:
            raise HTTPException(status_code=400, detail="Text document is empty.")
        pages = []
        step = 3500
        idx = 1
        for start in range(0, len(decoded), step):
            pages.append(ExtractedPage(page_number=idx, text=decoded[start : start + step].strip()))
            idx += 1
        return pages

    raise HTTPException(status_code=400, detail=f"Unsupported document format '{ext}' for AI extraction.")


def chunk_pages(pages: list[ExtractedPage], max_chars: int = 8000, max_chunks: int = 12) -> list[DocumentChunk]:
    """Combine pages into bounded chunks keeping page-range citations intact."""
    chunks: list[DocumentChunk] = []
    buf: list[str] = []
    buf_len = 0
    page_start = pages[0].page_number if pages else 1
    page_end = page_start

    for page in pages:
        labeled = f"[Page {page.page_number}]\n{page.text}"
        if buf and buf_len + len(labeled) > max_chars:
            chunks.append(
                DocumentChunk(
                    chunk_index=len(chunks),
                    page_start=page_start,
                    page_end=page_end,
                    text="\n\n".join(buf),
                )
            )
            if len(chunks) >= max_chunks:
                break
            buf = [labeled[:max_chars]]
            buf_len = len(buf[0])
            page_start = page.page_number
            page_end = page.page_number
        else:
            if not buf:
                page_start = page.page_number
            buf.append(labeled)
            buf_len += len(labeled) + 2
            page_end = page.page_number

    if buf and len(chunks) < max_chunks:
        chunks.append(
            DocumentChunk(
                chunk_index=len(chunks),
                page_start=page_start,
                page_end=page_end,
                text="\n\n".join(buf),
            )
        )
    return chunks


def rank_relevant_pages(pages: list[ExtractedPage], query: str, top_k: int = 5) -> list[ExtractedPage]:
    """Simple BM25-inspired keyword overlap scorer to ground Document Chat answers."""
    q_terms = [t.lower() for t in _TERM_RE.findall(query) if t.lower() not in _STOPWORDS]
    if not q_terms or len(pages) <= top_k:
        return pages[:top_k]

    n_docs = len(pages)
    doc_freq: dict[str, int] = {}
    tokenized_pages: list[list[str]] = []
    for p in pages:
        toks = [t.lower() for t in _TERM_RE.findall(p.text)]
        tokenized_pages.append(toks)
        seen = set(toks)
        for qt in set(q_terms):
            if qt in seen:
                doc_freq[qt] = doc_freq.get(qt, 0) + 1

    scored: list[tuple[float, ExtractedPage]] = []
    for p, toks in zip(pages, tokenized_pages):
        if not toks:
            continue
        score = 0.0
        for qt in q_terms:
            tf = toks.count(qt)
            if tf > 0:
                df = doc_freq.get(qt, 1)
                idf = math.log((n_docs + 1) / (df + 0.5)) + 1.0
                score += idf * (1.0 + math.log(tf))
        scored.append((score, p))

    scored.sort(key=lambda item: item[0], reverse=True)
    selected = [p for score, p in scored[:top_k] if score > 0]
    if not selected:
        return pages[:top_k]
    selected.sort(key=lambda p: p.page_number)
    return selected
