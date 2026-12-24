from __future__ import annotations

from io import BytesIO
from xml.sax.saxutils import escape

from fastapi import HTTPException
from openpyxl import load_workbook
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import (
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from app.processors.document.libreoffice import convert_with_libreoffice


def _fallback_xlsx_to_pdf(xlsx_bytes: bytes, filename: str) -> tuple[bytes, dict[str, object]]:
    try:
        wb = load_workbook(BytesIO(xlsx_bytes), data_only=True, read_only=True)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Unable to parse XLSX workbook '{filename}'.") from exc

    sheet_names = list(wb.sheetnames)
    # Determine orientation based on widest sheet
    max_cols_overall = 1
    sheets_data: list[tuple[str, list[list[str]]]] = []
    try:
        for name in sheet_names:
            ws = wb[name]
            rows: list[list[str]] = []
            max_cols = 0
            for row in ws.iter_rows(values_only=True):
                str_row = ["" if v is None else str(v) for v in row]
                # Trim trailing completely empty columns per row
                while str_row and str_row[-1] == "":
                    str_row.pop()
                if str_row:
                    rows.append(str_row)
                    max_cols = max(max_cols, len(str_row))
                if len(rows) >= 1500:  # guard against huge sheets
                    rows.append(["... (truncated at 1,500 rows for PDF preview)"])
                    break
            # Pad rows to max_cols (cap columns at 20 per page fit)
            capped_cols = min(max_cols, 20)
            if max_cols > 20:
                padded = [r[:20] for r in rows]
            else:
                padded = [r + [""] * (max_cols - len(r)) for r in rows]
            max_cols_overall = max(max_cols_overall, capped_cols or 1)
            sheets_data.append((name, padded))
    finally:
        wb.close()

    page_size = landscape(A4) if max_cols_overall > 5 else A4
    margin = 0.45 * inch
    avail_w = page_size[0] - 2 * margin

    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=page_size,
        leftMargin=margin,
        rightMargin=margin,
        topMargin=margin,
        bottomMargin=margin,
        title=filename,
    )

    title_style = ParagraphStyle("FNSheetTitle", fontName="Helvetica-Bold", fontSize=14, leading=18, textColor=colors.HexColor("#0f172a"), spaceAfter=8)
    empty_style = ParagraphStyle("FNEmpty", fontName="Helvetica-Oblique", fontSize=10, textColor=colors.HexColor("#64748b"))

    story = []
    for idx, (name, rows) in enumerate(sheets_data):
        if idx > 0:
            story.append(PageBreak())
        story.append(Paragraph(f"Worksheet: {escape(name)}", title_style))
        if not rows:
            story.append(Paragraph("(This worksheet is empty)", empty_style))
            continue

        ncols = max(len(r) for r in rows)
        font_size = 8.5 if ncols <= 8 else (7.0 if ncols <= 14 else 6.0)
        cell_style = ParagraphStyle(
            f"FNXlsCell{idx}",
            fontName="Helvetica",
            fontSize=font_size,
            leading=font_size * 1.25,
            textColor=colors.HexColor("#1e293b"),
        )
        hdr_style = ParagraphStyle(
            f"FNXlsHdr{idx}",
            fontName="Helvetica-Bold",
            fontSize=font_size,
            leading=font_size * 1.25,
            textColor=colors.HexColor("#312e81"),
        )

        # Estimate proportional column widths
        weights = []
        sample_rows = rows[:40]
        for c_idx in range(ncols):
            max_len = max((len(r[c_idx]) if c_idx < len(r) else 0) for r in sample_rows)
            weights.append(max(5, min(max_len + 2, 36)))
        total_w = sum(weights) or 1
        col_widths = [avail_w * (w / total_w) for w in weights]

        table_rows = []
        for r_idx, row in enumerate(rows):
            style = hdr_style if r_idx == 0 else cell_style
            table_rows.append([Paragraph(escape(cell)[:300], style) for cell in row])

        tbl = Table(table_rows, colWidths=col_widths, repeatRows=1)
        tbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e0e7ff")),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                    ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#cbd5e1")),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("TOPPADDING", (0, 0), (-1, -1), 3),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
                    ("LEFTPADDING", (0, 0), (-1, -1), 4),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        story.append(tbl)
        story.append(Spacer(1, 8))

    if not story:
        story.append(Paragraph("(Empty workbook)", empty_style))

    doc.build(story)
    return buf.getvalue(), {"sheet_count": len(sheet_names), "sheets": sheet_names}


def excel_to_pdf(xlsx_bytes: bytes, filename: str) -> tuple[bytes, str, dict[str, object], list[str]]:
    lo_pdf = convert_with_libreoffice(xlsx_bytes, filename)
    if lo_pdf is not None:
        return lo_pdf, "libreoffice-headless", {"engine": "libreoffice-headless"}, [
            "Converted using LibreOffice headless for high-fidelity spreadsheet layout preservation."
        ]

    pdf_bytes, meta = _fallback_xlsx_to_pdf(xlsx_bytes, filename)
    notes = [
        "Converted using FileNest's built-in Python XLSX→PDF renderer (LibreOffice is not installed on this server).",
        "Handles multiple worksheets, repeating header rows, and automatic landscape orientation. Install LibreOffice for embedded charts, borders, and formulas print layout.",
    ]
    return pdf_bytes, "openpyxl+reportlab", meta, notes
