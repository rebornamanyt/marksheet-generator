"""Black & White A4 PDF generator replicating The Bishop's Heritage School marksheet format."""

from __future__ import annotations

import base64
from pathlib import Path
from typing import Any

import pymupdf

from school_schema import DEFAULT_SCHOOL_CONFIG, compute_student_record

PAGE_W = 595.0
PAGE_H = 842.0
OUTER_PAD = 22.0
FRAME_PAD = 36.0
DEFAULT_LOGO_PATH = Path(__file__).resolve().parent / "static" / "img" / "default_logo.jpg"

BLACK = (0.05, 0.05, 0.05)
DARK = (0.12, 0.12, 0.12)
MUTED = (0.28, 0.28, 0.28)
FRAME_GRAY = (0.83, 0.83, 0.83)
HEADER_GRAY = (0.93, 0.93, 0.93)
WHITE = (1.0, 1.0, 1.0)


def _decode_logo_color(config: dict[str, Any]) -> bytes | None:
    raw_bytes: bytes | None = None
    data_url = config.get("logo_data_url") or ""
    if data_url and "," in data_url:
        try:
            _, b64 = data_url.split(",", 1)
            raw_bytes = base64.b64decode(b64)
        except Exception:
            raw_bytes = None

    if raw_bytes is None and DEFAULT_LOGO_PATH.exists():
        raw_bytes = DEFAULT_LOGO_PATH.read_bytes()

    if not raw_bytes:
        return None

    try:
        pix = pymupdf.Pixmap(raw_bytes)
        if pix.alpha:
            return pix.tobytes("png")
        return raw_bytes
    except Exception:
        return raw_bytes


def _txt(
    page: pymupdf.Page,
    rect: pymupdf.Rect,
    text: str,
    size: float = 8.5,
    bold: bool = False,
    align: int = 1,
    color: tuple[float, float, float] = BLACK,
) -> None:
    fontname = "hebo" if bold else "helv"
    # Give generous bottom padding so PyMuPDF insert_textbox never drops a line
    safe_rect = pymupdf.Rect(rect.x0, rect.y0, rect.x1, max(rect.y1, rect.y0 + size * 1.6))
    rc = page.insert_textbox(safe_rect, text, fontsize=size, fontname=fontname, color=color, align=align)
    if rc < 0:
        page.insert_textbox(
            pymupdf.Rect(rect.x0, rect.y0, rect.x1, rect.y0 + size * 2.2),
            text,
            fontsize=max(6.2, size - 1.2),
            fontname=fontname,
            color=color,
            align=align,
        )


def _cell(
    page: pymupdf.Page,
    x0: float,
    y0: float,
    x1: float,
    y1: float,
    text: str = "",
    size: float = 8.2,
    bold: bool = False,
    align: int = 1,
    fill: tuple[float, float, float] | None = None,
    width: float = 0.75,
    pad_x: float = 3.0,
    pad_y: float = 1.5,
) -> None:
    rect = pymupdf.Rect(x0, y0, x1, y1)
    page.draw_rect(rect, color=BLACK, fill=fill, width=width)
    if text:
        h = y1 - y0
        top_offset = max(pad_y, (h - size * 1.35) / 2.0)
        t_rect = pymupdf.Rect(x0 + pad_x, y0 + top_offset, x1 - pad_x, y0 + top_offset + size * 1.8)
        _txt(page, t_rect, text, size=size, bold=bold, align=align)


def _draw_checkmarks(page: pymupdf.Page, x0: float, y0: float, x1: float, y1: float, count: int) -> None:
    if count <= 0:
        return
    cy = (y0 + y1) / 2.0 + 1.0
    total_w = count * 14.0
    start_x = (x0 + x1 - total_w) / 2.0 + 2.0
    for i in range(count):
        cx = start_x + i * 14.0
        p1 = pymupdf.Point(cx, cy)
        p2 = pymupdf.Point(cx + 3.0, cy + 3.0)
        p3 = pymupdf.Point(cx + 9.0, cy - 4.0)
        page.draw_line(p1, p2, color=DARK, width=0.9)
        page.draw_line(p2, p3, color=DARK, width=0.9)


def _draw_page(doc: pymupdf.Document, raw_student: dict[str, Any], config: dict[str, Any], logo_bytes: bytes | None) -> None:
    stu = compute_student_record(raw_student) if "groups" not in raw_student else raw_student
    page = doc.new_page(width=PAGE_W, height=PAGE_H)

    # Outer gray border band matching reference photo
    outer_rect = pymupdf.Rect(OUTER_PAD, OUTER_PAD, PAGE_W - OUTER_PAD, PAGE_H - OUTER_PAD)
    page.draw_rect(outer_rect, color=FRAME_GRAY, fill=FRAME_GRAY, width=0)
    inner_bg = pymupdf.Rect(FRAME_PAD, FRAME_PAD, PAGE_W - FRAME_PAD, PAGE_H - FRAME_PAD)
    page.draw_rect(inner_bg, color=BLACK, fill=WHITE, width=1.1)

    x_left = FRAME_PAD
    x_right = PAGE_W - FRAME_PAD
    full_w = x_right - x_left

    # 1. Header Banner (Logo top-left + School details)
    hdr_h = 74.0
    y = FRAME_PAD
    page.draw_rect(pymupdf.Rect(x_left, y, x_right, y + hdr_h), color=BLACK, fill=WHITE, width=1.0)
    if logo_bytes:
        try:
            page.insert_image(pymupdf.Rect(x_left + 14, y + 6, x_left + 76, y + 68), stream=logo_bytes)
        except Exception:
            pass

    text_x0 = x_left + 84
    school_name = str(config.get("school_name") or DEFAULT_SCHOOL_CONFIG["school_name"]).upper()
    school_addr = str(config.get("school_address") or DEFAULT_SCHOOL_CONFIG["school_address"]).upper()
    affiliation = str(config.get("affiliation") or DEFAULT_SCHOOL_CONFIG["affiliation"]).upper()
    exam_title = str(config.get("exam_title") or DEFAULT_SCHOOL_CONFIG["exam_title"]).upper()

    _txt(page, pymupdf.Rect(text_x0, y + 7, x_right - 10, y + 24), school_name, size=12.0, bold=True, align=1)
    _txt(page, pymupdf.Rect(text_x0, y + 23, x_right - 10, y + 37), school_addr, size=8.6, bold=False, align=1, color=DARK)
    _txt(page, pymupdf.Rect(text_x0, y + 37, x_right - 10, y + 51), affiliation, size=8.3, bold=False, align=1, color=DARK)
    _txt(page, pymupdf.Rect(text_x0, y + 52, x_right - 10, y + 68), exam_title, size=9.4, bold=True, align=1)

    y += hdr_h

    # 2. Student Identity Row
    info_h = 20.0
    col_info = [
        x_left,
        x_left + 70,     # NAME:
        x_left + 236,    # Name value
        x_left + 326,    # FOLIO-
        x_left + 402,    # STD-
        x_right,         # HOUSE-
    ]
    _cell(page, col_info[0], y, col_info[1], y + info_h, "NAME:", size=8.3, bold=True, align=1)
    _cell(page, col_info[1], y, col_info[2], y + info_h, stu["name"].upper(), size=8.8, bold=True, align=0, pad_x=6)
    _cell(page, col_info[2], y, col_info[3], y + info_h, f"FOLIO- {stu['folio']}", size=8.2, bold=True, align=0, pad_x=5)
    _cell(page, col_info[3], y, col_info[4], y + info_h, f"STD- {stu['std']}", size=8.2, bold=True, align=0, pad_x=5)
    _cell(page, col_info[4], y, col_info[5], y + info_h, f"HOUSE- {stu['house']}", size=8.2, bold=True, align=0, pad_x=5)
    y += info_h

    # 3. Academic Marks Table Header (2 rows)
    # Column boundaries matching photo proportions across full_w (523 pt)
    c = [
        x_left,
        x_left + 128,  # SUBJECTS
        x_left + 190,  # TEST-1
        x_left + 252,  # TEST-2
        x_left + 314,  # TOTAL 20%
        x_left + 378,  # FINAL 80%
        x_left + 428,  # 100%
        x_left + 476,  # GRADE
        x_right,       # POINT
    ]
    th1, th2 = 17.0, 17.0
    t1_label = str(config.get("test1_label") or DEFAULT_SCHOOL_CONFIG["test1_label"]).upper()
    t2_label = str(config.get("test2_label") or DEFAULT_SCHOOL_CONFIG["test2_label"]).upper()
    _cell(page, c[0], y, c[1], y + th1 + th2, "SUBJECTS", size=9.0, bold=True, align=1, fill=HEADER_GRAY)
    _cell(page, c[1], y, c[2], y + th1, t1_label, size=7.8, bold=True, fill=HEADER_GRAY)
    _cell(page, c[1], y + th1, c[2], y + th1 + th2, "20 MARKS", size=7.2, bold=True, fill=HEADER_GRAY)
    _cell(page, c[2], y, c[3], y + th1, t2_label, size=7.8, bold=True, fill=HEADER_GRAY)
    _cell(page, c[2], y + th1, c[3], y + th1 + th2, "20 MARKS", size=7.2, bold=True, fill=HEADER_GRAY)
    _cell(page, c[3], y, c[4], y + th1, "TOTAL", size=7.8, bold=True, fill=HEADER_GRAY)
    _cell(page, c[3], y + th1, c[4], y + th1 + th2, "20%", size=7.5, bold=True, fill=HEADER_GRAY)
    _cell(page, c[4], y, c[5], y + th1, "FINAL", size=7.8, bold=True, fill=HEADER_GRAY)
    _cell(page, c[4], y + th1, c[5], y + th1 + th2, "80%", size=7.5, bold=True, fill=HEADER_GRAY)
    _cell(page, c[5], y, c[6], y + th1 + th2, "100%", size=8.2, bold=True, fill=HEADER_GRAY)
    _cell(page, c[6], y, c[7], y + th1 + th2, "GRADE", size=7.8, bold=True, fill=HEADER_GRAY)
    _cell(page, c[7], y, c[8], y + th1 + th2, "POINT", size=7.8, bold=True, fill=HEADER_GRAY)
    y += th1 + th2

    # 4. Subject Groups & Rows
    grp_hdr_h = 15.5
    row_h = 19.5

    for grp in stu["groups"]:
        if grp["show_header"]:
            _cell(page, c[0], y, c[8], y + grp_hdr_h, grp["title"], size=7.8, bold=True, align=0, fill=HEADER_GRAY, pad_x=5)
            y += grp_hdr_h

        rows = grp["rows"]
        grp_start_y = y
        for r in rows:
            is_sub = grp["show_header"]
            label_align = 1 if is_sub else 0
            _cell(page, c[0], y, c[1], y + row_h, r["label"], size=7.8, bold=(not is_sub), align=label_align, pad_x=5)
            _cell(page, c[1], y, c[2], y + row_h, str(r["t1"]), size=8.4)
            _cell(page, c[2], y, c[3], y + row_h, str(r["t2"]), size=8.4)
            _cell(page, c[3], y, c[4], y + row_h, str(r["total_20"]), size=8.4, bold=True)
            _cell(page, c[4], y, c[5], y + row_h, str(r["final"]), size=8.4)
            y += row_h

        # Merged group cells for 100%, GRADE, POINT
        _cell(page, c[5], grp_start_y, c[6], y, str(grp["group_100"]), size=9.2, bold=True)
        _cell(page, c[6], grp_start_y, c[7], y, grp["grade"], size=9.2, bold=True)
        _cell(page, c[7], grp_start_y, c[8], y, str(grp["point"]), size=9.2, bold=True)

    # 5. Co-Curricular & Overall Grade Strip (2 rows)
    meta_h = 16.5
    # Row 1: GK | ART | SUPW | OVERALL GRADE & POINT
    _cell(page, x_left, y, x_left + 92, y + meta_h, f"GK - {stu['gk']}", size=7.8, bold=True, align=0, pad_x=5)
    _cell(page, x_left + 92, y, x_left + 172, y + meta_h, f"ART - {stu['art']}", size=7.8, bold=True, align=0, pad_x=5)
    _cell(page, x_left + 172, y, x_left + 266, y + meta_h, f"SUPW - {stu['supw']}", size=7.8, bold=True, align=0, pad_x=5)
    _cell(
        page,
        x_left + 266,
        y,
        x_right,
        y + meta_h,
        f"OVERALL GRADE & POINT   {stu['overall_grade_point']}",
        size=8.2,
        bold=True,
        align=0,
        pad_x=6,
    )
    y += meta_h

    # Row 2: ATT | M.SC | DOB | HEIGHT | WEIGHT
    _cell(page, x_left, y, x_left + 84, y + meta_h, f"ATT - {stu['att']}", size=7.8, bold=True, align=0, pad_x=5)
    _cell(page, x_left + 84, y, x_left + 172, y + meta_h, f"M.SC - {stu['msc']}", size=7.8, bold=True, align=0, pad_x=5)
    _cell(page, x_left + 172, y, x_left + 286, y + meta_h, f"DOB: {stu['dob']}", size=7.8, bold=True, align=0, pad_x=5)
    _cell(page, x_left + 286, y, x_left + 404, y + meta_h, f"HEIGHT - {stu['height']}", size=7.8, bold=True, align=0, pad_x=5)
    _cell(page, x_left + 404, y, x_right, y + meta_h, f"WEIGHT - {stu['weight']}", size=7.8, bold=True, align=0, pad_x=5)
    y += meta_h

    # 6. SKILLS & PERSONAL EVALUATION Dual Table
    mid_split = x_left + 262  # Left side = Skills + Parents; Right side = Personal Eval + Marks Percent
    sk_cols = [x_left, x_left + 98, x_left + 180, mid_split]
    pe_cols = [mid_split, mid_split + 150, x_right]

    sk_hdr_h = 16.0
    _cell(page, sk_cols[0], y, sk_cols[1], y + sk_hdr_h, "SKILLS", size=7.8, bold=True, align=0, fill=HEADER_GRAY, pad_x=5)
    _cell(page, sk_cols[1], y, sk_cols[2], y + sk_hdr_h, "ENGLISH", size=7.6, bold=True, fill=HEADER_GRAY)
    _cell(page, sk_cols[2], y, sk_cols[3], y + sk_hdr_h, "HINDI", size=7.6, bold=True, fill=HEADER_GRAY)
    _cell(page, pe_cols[0], y, pe_cols[2], y + sk_hdr_h, "PERSONAL EVALUATION", size=7.8, bold=True, fill=HEADER_GRAY)
    y += sk_hdr_h

    # Left has 8 rows (7 skills + 1 blank) + 2 parent rows = 10 rows total, matching 10 Personal Eval rows + Marks Percent!
    # Actually let's check alignment in photo:
    # Right side has 10 Personal Eval rows + 1 Marks Percent row = 11 rows total.
    # Left side has 7 skills + 2 blank rows + Father's Name + Mother's Name = 11 rows total!
    eval_row_h = 18.0
    skills_list = stu["skills"]
    pe_list = stu["personal_eval"]

    for i in range(11):
        ry0 = y + i * eval_row_h
        ry1 = ry0 + eval_row_h

        # Left side
        if i < len(skills_list):
            sk = skills_list[i]
            _cell(page, sk_cols[0], ry0, sk_cols[1], ry1, sk.get("skill", ""), size=7.5, align=0, pad_x=5)
            _cell(page, sk_cols[1], ry0, sk_cols[2], ry1, sk.get("english", ""), size=7.8, bold=True)
            _cell(page, sk_cols[2], ry0, sk_cols[3], ry1, sk.get("hindi", ""), size=7.8, bold=True)
        elif i < 9:
            _cell(page, sk_cols[0], ry0, sk_cols[1], ry1, "")
            _cell(page, sk_cols[1], ry0, sk_cols[2], ry1, "")
            _cell(page, sk_cols[2], ry0, sk_cols[3], ry1, "")
        elif i == 9:
            _cell(page, sk_cols[0], ry0, sk_cols[1], ry1, "FATHER'S NAME", size=7.2, bold=True, align=0, pad_x=4)
            _cell(page, sk_cols[1], ry0, sk_cols[3], ry1, stu["father_name"].upper(), size=7.8, bold=True, align=0, pad_x=5)
        else:
            _cell(page, sk_cols[0], ry0, sk_cols[1], ry1, "MOTHER'S NAME", size=7.2, bold=True, align=0, pad_x=4)
            _cell(page, sk_cols[1], ry0, sk_cols[3], ry1, stu["mother_name"].upper(), size=7.8, bold=True, align=0, pad_x=5)

        # Right side
        if i < len(pe_list):
            pe = pe_list[i]
            _cell(page, pe_cols[0], ry0, pe_cols[1], ry1, pe.get("trait", ""), size=7.5, align=0, pad_x=5)
            _cell(page, pe_cols[1], ry0, pe_cols[2], ry1, "")
            _draw_checkmarks(page, pe_cols[1], ry0, pe_cols[2], ry1, int(pe.get("ticks", 0)))
        else:
            _cell(page, pe_cols[0], ry0, pe_cols[1], ry1, "MARKS PERCENT", size=7.6, bold=True, align=0, pad_x=5)
            _cell(page, pe_cols[1], ry0, pe_cols[2], ry1, f"{stu['marks_percent']}%", size=8.8, bold=True)

    y += 11 * eval_row_h

    # 7. REMARKS Section
    rem_hdr_h = 15.0
    rem_body_h = 34.0
    _cell(page, x_left, y, x_right, y + rem_hdr_h, "REMARKS", size=7.8, bold=True, fill=HEADER_GRAY)
    y += rem_hdr_h
    _cell(page, x_left, y, x_right, y + rem_body_h, stu["remarks"], size=8.8, bold=False, align=0, pad_x=8)
    y += rem_body_h

    # 8. Signature & School Seal Boxes (EMPTY for manual signatures & stamp)
    sig_h = max(62.0, PAGE_H - FRAME_PAD - y)
    s1 = x_left + full_w * 0.31
    s2 = x_left + full_w * 0.72
    sig_boxes = [
        (x_left, s1, "CLASS TEACHER'S SIGNATURE"),
        (s1, s2, "PRINCIPAL'S SIGNATURE & SCHOOL SEAL"),
        (s2, x_right, "PARENT'S SIGNATURE"),
    ]
    for sx0, sx1, label in sig_boxes:
        page.draw_rect(pymupdf.Rect(sx0, y, sx1, y + sig_h), color=BLACK, width=0.8)
        _txt(page, pymupdf.Rect(sx0 + 4, y + 5, sx1 - 4, y + 26), label, size=7.2, bold=True, align=1)


def generate_marksheets_pdf(students: list[dict[str, Any]], config: dict[str, Any]) -> bytes:
    """Generate Black & White A4 PDF marksheets with colourful school logo."""
    doc = pymupdf.open()
    logo_bytes = _decode_logo_color(config)
    for stu in students:
        _draw_page(doc, stu, config, logo_bytes)
    pdf_bytes = doc.tobytes(deflate=True)
    doc.close()
    return pdf_bytes
