from __future__ import annotations

import re
from io import BytesIO
from xml.sax.saxutils import escape

from fastapi import HTTPException
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, LETTER
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import (
    HRFlowable,
    Paragraph,
    Preformatted,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

_INLINE_CODE_RE = re.compile(r"`([^`]+)`")
_BOLD_RE = re.compile(r"\*\*(.+?)\*\*|__(.+?)__")
_ITALIC_RE = re.compile(r"(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)|(?<!_)_(?!_)(.+?)(?<!_)_(?!_)")
_LINK_RE = re.compile(r"\[([^\]]+)\]\((https?://[^)\s]+)\)")


def _format_inline_md(text: str) -> str:
    """Convert inline Markdown (**bold**, *italic*, `code`, [label](url)) into ReportLab XML."""
    placeholders: dict[str, str] = {}

    def hold_code(match: re.Match[str]) -> str:
        key = f"\x00CODE{len(placeholders)}\x00"
        placeholders[key] = f'<font face="Courier" backColor="#f1f5f9" color="#4338ca"> {escape(match.group(1))} </font>'
        return key

    s = _INLINE_CODE_RE.sub(hold_code, text)
    s = escape(s)
    s = _LINK_RE.sub(lambda m: f'<a href="{m.group(2)}" color="#4f46e5"><u>{m.group(1)}</u></a>', s)
    s = _BOLD_RE.sub(lambda m: f"<b>{m.group(1) or m.group(2)}</b>", s)
    s = _ITALIC_RE.sub(lambda m: f"<i>{m.group(1) or m.group(2)}</i>", s)
    for k, val in placeholders.items():
        s = s.replace(k, val)
    return s


def markdown_to_pdf(
    md_content: str,
    *,
    title: str = "Markdown Document",
    page_size: str = "a4",
) -> tuple[bytes, dict[str, object]]:
    if not md_content or not md_content.strip():
        raise HTTPException(status_code=400, detail="Markdown content is empty.")

    size = LETTER if page_size.lower() == "letter" else A4
    margin = 0.72 * inch
    avail_w = size[0] - 2 * margin

    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=size,
        leftMargin=margin,
        rightMargin=margin,
        topMargin=margin,
        bottomMargin=margin,
        title=title,
    )

    body = ParagraphStyle("MD_Body", fontName="Helvetica", fontSize=10.5, leading=15.5, textColor=colors.HexColor("#1e293b"), spaceAfter=6)
    h_styles = {
        1: ParagraphStyle("MD_H1", fontName="Helvetica-Bold", fontSize=22, leading=27, textColor=colors.HexColor("#0f172a"), spaceBefore=14, spaceAfter=8),
        2: ParagraphStyle("MD_H2", fontName="Helvetica-Bold", fontSize=16, leading=21, textColor=colors.HexColor("#0f172a"), spaceBefore=12, spaceAfter=6),
        3: ParagraphStyle("MD_H3", fontName="Helvetica-Bold", fontSize=13, leading=18, textColor=colors.HexColor("#1e293b"), spaceBefore=10, spaceAfter=5),
        4: ParagraphStyle("MD_H4", fontName="Helvetica-Bold", fontSize=11, leading=15, textColor=colors.HexColor("#334155"), spaceBefore=8, spaceAfter=4),
    }
    quote_style = ParagraphStyle(
        "MD_Quote",
        parent=body,
        leftIndent=14,
        textColor=colors.HexColor("#475569"),
        borderColor=colors.HexColor("#6366f1"),
        borderWidth=2,
        borderPadding=6,
        backColor=colors.HexColor("#f8fafc"),
        spaceBefore=4,
        spaceAfter=8,
    )
    code_style = ParagraphStyle(
        "MD_Code",
        fontName="Courier",
        fontSize=9,
        leading=12.5,
        textColor=colors.HexColor("#0f172a"),
        backColor=colors.HexColor("#f1f5f9"),
        borderColor=colors.HexColor("#e2e8f0"),
        borderWidth=0.6,
        borderPadding=8,
        spaceBefore=4,
        spaceAfter=8,
    )
    list_style = ParagraphStyle("MD_List", parent=body, leftIndent=18, spaceAfter=3)

    lines = md_content.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    story = []
    i = 0
    in_code = False
    code_buf: list[str] = []

    while i < len(lines):
        line = lines[i]
        stripped = line.strip()

        # Fenced code block
        if stripped.startswith("```"):
            if in_code:
                story.append(Preformatted("\n".join(code_buf), code_style))
                story.append(Spacer(1, 4))
                code_buf = []
                in_code = False
            else:
                in_code = True
            i += 1
            continue

        if in_code:
            code_buf.append(line)
            i += 1
            continue

        if not stripped:
            story.append(Spacer(1, 5))
            i += 1
            continue

        # Horizontal rule
        if re.match(r"^(-{3,}|\*{3,}|_{3,})$", stripped):
            story.append(HRFlowable(width="100%", thickness=0.8, color=colors.HexColor("#cbd5e1"), spaceBefore=8, spaceAfter=8))
            i += 1
            continue

        # Headings
        h_match = re.match(r"^(#{1,6})\s+(.*)$", stripped)
        if h_match:
            lvl = min(len(h_match.group(1)), 4)
            story.append(Paragraph(_format_inline_md(h_match.group(2)), h_styles[lvl]))
            i += 1
            continue

        # Blockquote
        if stripped.startswith(">"):
            q_lines = []
            while i < len(lines) and lines[i].strip().startswith(">"):
                q_lines.append(lines[i].strip().lstrip(">").strip())
                i += 1
            story.append(Paragraph(_format_inline_md("<br/>".join(q_lines)), quote_style))
            continue

        # GFM Table
        if "|" in stripped and i + 1 < len(lines) and re.match(r"^\|?[\s:\-|]+\|?$", lines[i + 1].strip()) and "-" in lines[i + 1]:
            table_lines = [stripped]
            i += 2  # skip separator row
            while i < len(lines) and "|" in lines[i].strip() and lines[i].strip():
                table_lines.append(lines[i].strip())
                i += 1
            parsed_rows = []
            max_cols = 0
            for tl in table_lines:
                cells = [c.strip() for c in tl.strip("|").split("|")]
                max_cols = max(max_cols, len(cells))
                parsed_rows.append(cells)
            if parsed_rows and max_cols > 0:
                rl_rows = []
                for r_idx, row in enumerate(parsed_rows):
                    padded = row + [""] * (max_cols - len(row))
                    fmt_cells = [
                        Paragraph(f"<b>{_format_inline_md(c)}</b>" if r_idx == 0 else _format_inline_md(c), body)
                        for c in padded
                    ]
                    rl_rows.append(fmt_cells)
                tbl = Table(rl_rows, colWidths=[avail_w / max_cols] * max_cols, repeatRows=1)
                tbl.setStyle(
                    TableStyle(
                        [
                            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#eef2ff")),
                            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                            ("VALIGN", (0, 0), (-1, -1), "TOP"),
                            ("TOPPADDING", (0, 0), (-1, -1), 5),
                            ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                        ]
                    )
                )
                story.append(tbl)
                story.append(Spacer(1, 8))
            continue

        # Bullet / numbered list
        ul_match = re.match(r"^[-*+]\s+(.*)$", stripped)
        ol_match = re.match(r"^(\d+)[.)]\s+(.*)$", stripped)
        if ul_match:
            story.append(Paragraph(f"•  {_format_inline_md(ul_match.group(1))}", list_style))
            i += 1
            continue
        if ol_match:
            story.append(Paragraph(f"<b>{ol_match.group(1)}.</b>  {_format_inline_md(ol_match.group(2))}", list_style))
            i += 1
            continue

        # Normal paragraph (collect consecutive lines)
        para_lines = [stripped]
        i += 1
        while i < len(lines):
            nxt = lines[i].strip()
            if (
                not nxt
                or nxt.startswith("#")
                or nxt.startswith("```")
                or nxt.startswith(">")
                or re.match(r"^[-*+]\s+", nxt)
                or re.match(r"^\d+[.)]\s+", nxt)
            ):
                break
            para_lines.append(nxt)
            i += 1
        story.append(Paragraph(_format_inline_md(" ".join(para_lines)), body))

    if in_code and code_buf:
        story.append(Preformatted("\n".join(code_buf), code_style))

    if not story:
        story.append(Paragraph("(Empty markdown)", body))

    doc.build(story)
    return buf.getvalue(), {"char_count": len(md_content), "line_count": len(lines)}
