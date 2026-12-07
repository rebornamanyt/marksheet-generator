"""Multi-format student marksheet parsers for Excel, CSV, Word (.docx), PDF, text, and paper images (OCR)."""

from __future__ import annotations

import csv
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

import openpyxl
import pymupdf
from docx import Document

from school_schema import PERSONAL_EVAL_ROWS, SKILLS_ROWS, SUBJECT_GROUPS, compute_student_record

OCR_SCRIPT_PATH = Path(__file__).resolve().parent / "ocr_helper.ps1"

STUDENT_META_ALIASES: dict[str, set[str]] = {
    "roll": {"roll", "rollno", "sno", "srno", "slno", "serialno"},
    "name": {"name", "studentname", "fullname", "student", "candidate"},
    "folio": {"folio", "foliono", "foio", "rollnumber", "regno", "admissionno", "admno", "id"},
    "std": {"std", "class", "classname", "grade", "standard", "sec", "section"},
    "house": {"house", "housename", "team"},
    "dob": {"dob", "dateofbirth", "birthdate"},
    "father_name": {"father", "fathername", "fathersname", "fname", "guardian"},
    "mother_name": {"mother", "mothername", "mothersname", "mname"},
    "gk": {"gk", "generalknowledge"},
    "art": {"art", "drawing"},
    "supw": {"supw"},
    "att": {"att", "attendance"},
    "msc": {"msc", "moralscience"},
    "height": {"height", "ht"},
    "weight": {"weight", "wt"},
    "remarks": {"remarks", "remark", "comment", "comments"},
}

SUBJECT_ALIASES: dict[str, str] = {}
for _grp in SUBJECT_GROUPS:
    for _sub in _grp["subjects"]:
        for _alias in _sub["aliases"]:
            SUBJECT_ALIASES[_alias] = _sub["key"]


def _norm(text: Any) -> str:
    return re.sub(r"[^a-z0-9]", "", str(text or "").strip().lower())


def _clean_cell(val: Any) -> str:
    if val is None:
        return ""
    s = re.sub(r"\s+", " ", str(val).replace("\r\n", " ").replace("\n", " ").strip())
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}\s+00:00:00", s):
        return s.split(" ", 1)[0]
    return s


def _parse_mark_token(val: Any) -> int | float | str:
    s = _clean_cell(val)
    if not s:
        return 0
    if s.upper() in {"AB", "ABSENT", "A"}:
        return "AB"
    m = re.search(r"\d+(?:\.\d+)?", s)
    if not m:
        return 0
    num = float(m.group(0))
    return int(num) if num.is_integer() else num


def _match_subject_and_part(header: str) -> tuple[str, str] | None:
    """Match header like 'Eng Lang T1', 'Physics Test-2', 'Mathematics Final', or 'Computer' -> (sub_key, part)."""
    nk = _norm(header)
    if not nk:
        return None

    part = "single"
    cleaned_nk = nk
    part_patterns = [
        ("t1", [r"(?:test1|t1|unittest1|ut1|pt1|test3|t3|unittest3|ut3|pt3)$"]),
        ("t2", [r"(?:test2|t2|unittest2|ut2|pt2|test4|t4|unittest4|ut4|pt4)$"]),
        ("final", [r"(?:final|fin|exam|80|80pct|term|halfyearly|annual)$"]),
    ]
    for p_name, pats in part_patterns:
        for pat in pats:
            if re.search(pat, cleaned_nk):
                part = p_name
                cleaned_nk = re.sub(pat, "", cleaned_nk)
                break
        if part != "single":
            break

    if cleaned_nk in SUBJECT_ALIASES:
        return SUBJECT_ALIASES[cleaned_nk], part
    for alias, sub_key in sorted(SUBJECT_ALIASES.items(), key=lambda x: len(x[0]), reverse=True):
        if alias in cleaned_nk or cleaned_nk == alias:
            return sub_key, part
    return None


def _find_header_idx(rows: list[list[str]]) -> int:
    best_idx = 0
    best_score = -1
    for idx in range(min(len(rows), 10)):
        non_empty = [c for c in rows[idx] if _clean_cell(c)]
        if len(non_empty) < 2:
            continue
        score = len(non_empty)
        for c in non_empty:
            nk = _norm(c)
            if any(nk in aliases for aliases in STUDENT_META_ALIASES.values()):
                score += 4
            if _match_subject_and_part(c):
                score += 3
        if score > best_score:
            best_score = score
            best_idx = idx
    return best_idx


def _rows_to_school_students(rows: list[list[str]]) -> dict[str, Any]:
    cleaned = [[_clean_cell(c) for c in r] for r in rows if any(_clean_cell(c) for c in r)]
    if len(cleaned) < 2:
        return {"students": [], "warnings": ["Not enough table rows found."]}

    h_idx = _find_header_idx(cleaned)
    headers = cleaned[h_idx]
    data_rows = cleaned[h_idx + 1:]

    meta_cols: dict[str, int] = {}
    subject_cols: list[tuple[int, str, str]] = []

    for i, h in enumerate(headers):
        nk = _norm(h)
        if not nk:
            continue
        matched_meta = None
        for field, aliases in STUDENT_META_ALIASES.items():
            if nk in aliases:
                matched_meta = field
                break
        if matched_meta:
            if matched_meta not in meta_cols:
                meta_cols[matched_meta] = i
            continue

        subj_match = _match_subject_and_part(h)
        if subj_match:
            subject_cols.append((i, subj_match[0], subj_match[1]))

    students: list[dict[str, Any]] = []
    warnings: list[str] = []

    for r_idx, row in enumerate(data_rows):
        padded = row + [""] * max(0, len(headers) - len(row))
        if [_clean_cell(c).lower() for c in padded[:len(headers)]] == [_clean_cell(h).lower() for h in headers]:
            continue

        name = padded[meta_cols["name"]] if "name" in meta_cols else ""
        folio = padded[meta_cols["folio"]] if "folio" in meta_cols else ""
        if not name and not folio:
            continue

        marks_dict: dict[str, dict[str, Any]] = {}
        for col_idx, sub_key, part in subject_cols:
            raw_val = padded[col_idx] if col_idx < len(padded) else ""
            if not raw_val:
                continue
            entry = marks_dict.setdefault(sub_key, {"t1": 0, "t2": 0, "final": 0})
            if part == "single":
                val = _parse_mark_token(raw_val)
                if val == "AB":
                    entry["t1"], entry["t2"], entry["final"] = "AB", "AB", "AB"
                else:
                    num = float(val)
                    if num > 80:
                        t_part = round(num * 0.2)
                        entry["t1"] = t_part
                        entry["t2"] = t_part
                        entry["final"] = int(num - t_part) if (num - t_part).is_integer() else round(num - t_part, 1)
                    else:
                        entry["final"] = int(num) if num.is_integer() else num
            else:
                entry[part] = _parse_mark_token(raw_val)

        if not marks_dict:
            warnings.append(f"Row {r_idx + 2}: no subject marks found for {name or folio}.")
            continue

        raw_student: dict[str, Any] = {
            "name": name or f"STUDENT {len(students) + 1}",
            "folio": folio or str(600 + len(students) + 1),
            "std": padded[meta_cols["std"]] if "std" in meta_cols else "VII",
            "house": padded[meta_cols["house"]] if "house" in meta_cols else "",
            "dob": padded[meta_cols["dob"]] if "dob" in meta_cols else "",
            "father_name": padded[meta_cols["father_name"]] if "father_name" in meta_cols else "",
            "mother_name": padded[meta_cols["mother_name"]] if "mother_name" in meta_cols else "",
            "gk": padded[meta_cols["gk"]] if "gk" in meta_cols else "",
            "art": padded[meta_cols["art"]] if "art" in meta_cols else "A1",
            "supw": padded[meta_cols["supw"]] if "supw" in meta_cols else "A1",
            "att": padded[meta_cols["att"]] if "att" in meta_cols else "",
            "msc": padded[meta_cols["msc"]] if "msc" in meta_cols else "",
            "height": padded[meta_cols["height"]] if "height" in meta_cols else "",
            "weight": padded[meta_cols["weight"]] if "weight" in meta_cols else "",
            "remarks": padded[meta_cols["remarks"]] if "remarks" in meta_cols else "",
            "marks": marks_dict,
        }
        students.append(compute_student_record(raw_student))

    return {"students": students, "warnings": warnings}


def _parse_text_fallback(text: str) -> dict[str, Any]:
    """Parse delimited text OR key-value paper lines like 'Language: 17 19 65' or 'Name: Aayushi'."""
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    if not lines:
        return {"students": [], "warnings": ["No readable text found."]}

    for sep in [r"\t+", r"\s*\|\s*", r",", r"\s{2,}"]:
        split_rows = [re.split(sep, ln.strip("| ")) for ln in lines]
        valid = [r for r in split_rows if len(r) >= 4]
        if len(valid) >= 2:
            res = _rows_to_school_students(valid)
            if res["students"]:
                return res

    students: list[dict[str, Any]] = []
    cur: dict[str, Any] = {"marks": {}}

    def _flush() -> None:
        if cur.get("marks"):
            students.append(compute_student_record(cur))

    for ln in lines:
        kv = re.match(r"^([A-Za-z0-9 /&._-]{2,36})\s*[:=\-]\s*(.+)$", ln)
        if not kv:
            continue
        k_raw, v_raw = kv.group(1).strip(), kv.group(2).strip()
        nk = _norm(k_raw)

        matched_meta = None
        for field, aliases in STUDENT_META_ALIASES.items():
            if nk in aliases:
                matched_meta = field
                break

        if matched_meta:
            if matched_meta == "name" and cur.get("marks"):
                _flush()
                cur = {"marks": {}}
            cur[matched_meta] = v_raw
            continue

        subj_match = _match_subject_and_part(k_raw)
        if subj_match:
            sub_key, part = subj_match
            tokens = re.findall(r"(?:AB|\d+(?:\.\d+)?)", v_raw.upper())
            if not tokens:
                continue
            entry = cur["marks"].setdefault(sub_key, {"t1": 0, "t2": 0, "final": 0})
            if part != "single":
                entry[part] = _parse_mark_token(tokens[0])
            elif len(tokens) >= 3:
                entry["t1"] = _parse_mark_token(tokens[0])
                entry["t2"] = _parse_mark_token(tokens[1])
                entry["final"] = _parse_mark_token(tokens[2])
            elif len(tokens) == 2:
                entry["t1"] = _parse_mark_token(tokens[0])
                entry["t2"] = _parse_mark_token(tokens[0])
                entry["final"] = _parse_mark_token(tokens[1])
            else:
                val = _parse_mark_token(tokens[0])
                if val == "AB":
                    entry["t1"], entry["t2"], entry["final"] = "AB", "AB", "AB"
                else:
                    num = float(val)
                    if num > 80:
                        t_part = round(num * 0.2)
                        entry["t1"], entry["t2"] = t_part, t_part
                        entry["final"] = int(num - t_part)
                    else:
                        entry["final"] = int(num) if num.is_integer() else num

    _flush()
    return {
        "students": students,
        "warnings": [] if students else ["Could not detect structured student rows in text."],
    }


def _extract_class_roman(text: str) -> str:
    m = re.search(r"class[\s\-_]*(\d{1,2}|[ivx]+)", text, re.IGNORECASE)
    if not m:
        return ""
    token = m.group(1).upper()
    num_map = {"1": "I", "2": "II", "3": "III", "4": "IV", "5": "V", "6": "VI", "7": "VII", "8": "VIII", "9": "IX", "10": "X", "11": "XI", "12": "XII"}
    return num_map.get(token, token)


def _match_banner_subject(cell: str) -> str | None:
    nk = _norm(cell)
    if not nk:
        return None
    if nk in SUBJECT_ALIASES:
        return SUBJECT_ALIASES[nk]
    return None


def _parse_multisheet_tabulation(all_sheets: list[tuple[str, list[list[str]]]]) -> dict[str, Any]:
    """Parse multi-sheet tabulation workbooks (Master + per-subject + Remarks + Skills/PE sheets)."""
    students_by_key: dict[str, dict[str, Any]] = {}
    roll_to_key: dict[str, str] = {}
    folio_to_key: dict[str, str] = {}
    name_to_key: dict[str, str] = {}
    detected_std = ""

    def _get_or_create(roll_s: str, folio_s: str, name_s: str) -> dict[str, Any] | None:
        key = None
        if folio_s and folio_s in folio_to_key:
            key = folio_to_key[folio_s]
        elif name_s and _norm(name_s) in name_to_key:
            key = name_to_key[_norm(name_s)]
        elif roll_s and roll_s in roll_to_key:
            key = roll_to_key[roll_s]

        if key is None:
            if not name_s and not folio_s:
                return None
            key = folio_s or _norm(name_s) or roll_s
            students_by_key[key] = {
                "roll": roll_s,
                "name": name_s or f"STUDENT {len(students_by_key) + 1}",
                "folio": folio_s,
                "std": detected_std or "VI",
                "house": "",
                "dob": "",
                "father_name": "",
                "mother_name": "",
                "gk": "",
                "art": "A1",
                "supw": "A1",
                "att": "",
                "msc": "",
                "height": "",
                "weight": "",
                "remarks": "",
                "marks": {},
            }
        stu = students_by_key[key]
        if roll_s:
            roll_to_key[roll_s] = key
        if folio_s:
            folio_to_key[folio_s] = key
            if not stu.get("folio"):
                stu["folio"] = folio_s
        if name_s:
            name_to_key[_norm(name_s)] = key
            if stu["name"].startswith("STUDENT "):
                stu["name"] = name_s
        return stu

    # Pass 1: Detect Master student info sheet & default Std
    for title, rows in all_sheets:
        for r in rows[:4]:
            for cell in r:
                cls = _extract_class_roman(cell)
                if cls:
                    detected_std = cls
                    break
            if detected_std:
                break

        for h_idx in range(min(5, len(rows))):
            hdr = [_norm(c) for c in rows[h_idx]]
            if "name" in hdr and ("folio" in hdr or "roll" in hdr) and ("fname" in hdr or "mname" in hdr or "house" in hdr or "dob" in hdr):
                col_map: dict[str, int] = {}
                for i, nk in enumerate(hdr):
                    for field, aliases in STUDENT_META_ALIASES.items():
                        if nk in aliases and field not in col_map:
                            col_map[field] = i
                for r in rows[h_idx + 1:]:
                    name_v = r[col_map["name"]] if "name" in col_map and col_map["name"] < len(r) else ""
                    folio_v = r[col_map["folio"]] if "folio" in col_map and col_map["folio"] < len(r) else ""
                    roll_v = r[col_map["roll"]] if "roll" in col_map and col_map["roll"] < len(r) else ""
                    if not name_v and not folio_v:
                        continue
                    stu = _get_or_create(roll_v, folio_v, name_v)
                    if not stu:
                        continue
                    for field in ["house", "dob", "father_name", "mother_name", "gk", "art", "supw", "att", "msc", "height", "weight", "std"]:
                        if field in col_map and col_map[field] < len(r) and r[col_map[field]]:
                            stu[field] = r[col_map[field]]
                break

    if not students_by_key:
        return {"students": [], "warnings": []}

    # Pass 2: Merge Subject sheets, Remarks sheet, and Skills/PE sheet
    for _title, rows in all_sheets:
        # 2A) Subject sheets: detect subject banners in top 4 rows + T-1/T-3 markers
        banners: list[tuple[int, str]] = []
        banner_row = -1
        for r_idx in range(min(4, len(rows))):
            found = []
            for c_idx, cell in enumerate(rows[r_idx]):
                sk = _match_banner_subject(cell)
                if sk:
                    found.append((c_idx, sk))
            if found:
                banners = found
                banner_row = r_idx
                break

        if banners:
            # Find T-1 / T-3 marker columns in rows below banner
            t1_cols: list[tuple[int, int]] = []  # (hdr_row, col_idx)
            for r_idx in range(banner_row + 1, min(banner_row + 4, len(rows))):
                for c_idx, cell in enumerate(rows[r_idx]):
                    if _norm(cell) in {"t1", "t3", "test1", "test3"}:
                        t1_cols.append((r_idx, c_idx))
            t1_cols.sort(key=lambda x: x[1])

            # Locate S.No / Folio / Name columns
            sno_col, fol_col, nam_col = 0, 1, 2
            data_start = banner_row + 2
            for r_idx in range(banner_row + 1, min(banner_row + 5, len(rows))):
                hdr = [_norm(c) for c in rows[r_idx]]
                if "sno" in hdr or "folio" in hdr or "foio" in hdr or "name" in hdr:
                    sno_col = next((i for i, k in enumerate(hdr) if k in {"sno", "roll"}), 0)
                    fol_col = next((i for i, k in enumerate(hdr) if k in {"folio", "foio"}), 1)
                    nam_col = next((i for i, k in enumerate(hdr) if k == "name"), 2)
                    data_start = r_idx + 1
                    break

            if len(t1_cols) == len(banners):
                # Pair each subject banner with its (t1_col, t2_col, fin_col)
                blocks: list[tuple[str, int, int, int]] = []
                for (_sub_col, sub_key), (h_row, t1_c) in zip(banners, t1_cols):
                    row_hdr = [_norm(c) for c in rows[h_row]]
                    t2_c = next(
                        (c for c in range(t1_c + 1, min(t1_c + 4, len(row_hdr))) if row_hdr[c] in {"t2", "t4", "test2", "test4"}),
                        t1_c + 1,
                    )
                    fin_c = next(
                        (c for c in range(t2_c + 1, min(t2_c + 6, len(row_hdr))) if row_hdr[c] in {"fin", "final", "80"}),
                        t2_c + 3,
                    )
                    blocks.append((sub_key, t1_c, t2_c, fin_c))

                for r in rows[data_start:]:
                    sno_v = r[sno_col] if sno_col < len(r) else ""
                    fol_v = r[fol_col] if fol_col < len(r) else ""
                    nam_v = r[nam_col] if nam_col < len(r) else ""
                    stu = None
                    if fol_v and fol_v in folio_to_key:
                        stu = students_by_key[folio_to_key[fol_v]]
                    elif nam_v and _norm(nam_v) in name_to_key:
                        stu = students_by_key[name_to_key[_norm(nam_v)]]
                    elif sno_v and sno_v in roll_to_key:
                        stu = students_by_key[roll_to_key[sno_v]]
                    if not stu:
                        continue

                    for sub_key, t1_c, t2_c, fin_c in blocks:
                        t1_raw = r[t1_c] if t1_c < len(r) else ""
                        t2_raw = r[t2_c] if t2_c < len(r) else ""
                        fin_raw = r[fin_c] if fin_c < len(r) else ""
                        if not any([t1_raw, t2_raw, fin_raw]):
                            continue
                        stu["marks"][sub_key] = {
                            "t1": _parse_mark_token(t1_raw),
                            "t2": _parse_mark_token(t2_raw),
                            "final": _parse_mark_token(fin_raw),
                        }
                continue

        # 2B) Remarks sheet
        for h_idx in range(min(4, len(rows))):
            hdr = [_norm(c) for c in rows[h_idx]]
            if ("comments" in hdr or "remarks" in hdr or "remark" in hdr) and ("sno" in hdr or "folio" in hdr):
                sno_c = next((i for i, k in enumerate(hdr) if k in {"sno", "roll"}), 0)
                fol_c = next((i for i, k in enumerate(hdr) if k in {"folio", "foio"}), 1)
                nam_c = next((i for i, k in enumerate(hdr) if k == "name"), 2)
                rem_c = next((i for i, k in enumerate(hdr) if k in {"comments", "remarks", "remark"}))
                for r in rows[h_idx + 1:]:
                    sno_v = r[sno_c] if sno_c < len(r) else ""
                    fol_v = r[fol_c] if fol_c < len(r) else ""
                    nam_v = r[nam_c] if nam_c < len(r) else ""
                    rem_v = r[rem_c] if rem_c < len(r) else ""
                    if not rem_v:
                        continue
                    stu = None
                    if fol_v and fol_v in folio_to_key:
                        stu = students_by_key[folio_to_key[fol_v]]
                    elif nam_v and _norm(nam_v) in name_to_key:
                        stu = students_by_key[name_to_key[_norm(nam_v)]]
                    elif sno_v and sno_v in roll_to_key:
                        stu = students_by_key[roll_to_key[sno_v]]
                    if stu:
                        stu["remarks"] = rem_v
                break

        # 2C) Skills & PE sheet
        for r_idx in range(min(3, len(rows) - 1)):
            hdr_top = [_norm(c) for c in rows[r_idx]]
            if "english" in hdr_top and "hindi" in hdr_top and "pe" in hdr_top:
                eng_start = hdr_top.index("english")
                hin_start = hdr_top.index("hindi")
                pe_start = hdr_top.index("pe")
                sub_hdr = [_norm(c) for c in rows[r_idx + 1]]
                sno_c = next((i for i, k in enumerate(sub_hdr) if k in {"sno", "roll"}), 0)
                fol_c = next((i for i, k in enumerate(sub_hdr) if k in {"folio", "foio"}), 1)
                nam_c = next((i for i, k in enumerate(sub_hdr) if k == "name"), 2)

                for r in rows[r_idx + 2:]:
                    sno_v = r[sno_c] if sno_c < len(r) else ""
                    fol_v = r[fol_c] if fol_c < len(r) else ""
                    nam_v = r[nam_c] if nam_c < len(r) else ""
                    stu = None
                    if fol_v and fol_v in folio_to_key:
                        stu = students_by_key[folio_to_key[fol_v]]
                    elif nam_v and _norm(nam_v) in name_to_key:
                        stu = students_by_key[name_to_key[_norm(nam_v)]]
                    elif sno_v and sno_v in roll_to_key:
                        stu = students_by_key[roll_to_key[sno_v]]
                    if not stu:
                        continue

                    skills_out = []
                    has_skills = False
                    for s_i, sk_name in enumerate(SKILLS_ROWS):
                        e_val = r[eng_start + s_i] if (eng_start + s_i) < len(r) else ""
                        h_val = r[hin_start + s_i] if (hin_start + s_i) < len(r) else ""
                        if e_val or h_val:
                            has_skills = True
                        skills_out.append({"skill": sk_name, "english": e_val or "A2", "hindi": h_val or "A2"})
                    if has_skills:
                        stu["skills"] = skills_out
                        stu["skills_manual"] = True

                    pe_out = []
                    has_pe = False
                    for p_i, pe_name in enumerate(PERSONAL_EVAL_ROWS):
                        cell = r[pe_start + p_i] if (pe_start + p_i) < len(r) else ""
                        ticks = cell.count("√") + cell.count("✓")
                        if ticks > 0:
                            has_pe = True
                        pe_out.append({"trait": pe_name, "ticks": ticks or 2})
                    if has_pe:
                        stu["personal_eval"] = pe_out
                break

    # Only return students if at least one subject mark was merged across sheets
    computed = [compute_student_record(s) for s in students_by_key.values()]
    has_any_marks = any(bool(s["marks"]) for s in students_by_key.values())
    if not has_any_marks:
        return {"students": [], "warnings": []}
    return {"students": computed, "warnings": []}


def parse_excel_bytes(data: bytes) -> dict[str, Any]:
    wb = openpyxl.load_workbook(io.BytesIO(data), data_only=True, read_only=True)
    all_sheets: list[tuple[str, list[list[str]]]] = []
    for ws in wb.worksheets:
        rows = [[_clean_cell(c) for c in r] for r in ws.iter_rows(values_only=True)]
        if any(any(c for c in r) for r in rows):
            all_sheets.append((ws.title, rows))
    wb.close()

    # Try multi-sheet tabulation merge first when workbook has multiple sheets
    if len(all_sheets) > 1:
        multi_res = _parse_multisheet_tabulation(all_sheets)
        if multi_res["students"]:
            return multi_res

    best: dict[str, Any] = {"students": [], "warnings": []}
    for _title, rows in all_sheets:
        res = _rows_to_school_students(rows)
        if len(res["students"]) > len(best["students"]):
            best = res

    if not best["students"] and all_sheets:
        best = _parse_multisheet_tabulation(all_sheets)

    return best


def parse_csv_bytes(data: bytes) -> dict[str, Any]:
    text = data.decode("utf-8-sig", errors="replace")
    try:
        dialect = csv.Sniffer().sniff(text[:4096], delimiters=",\t;|")
    except csv.Error:
        dialect = csv.excel
    rows = [[_clean_cell(c) for c in r] for r in csv.reader(io.StringIO(text), dialect)]
    return _rows_to_school_students(rows)


def parse_docx_bytes(data: bytes) -> dict[str, Any]:
    doc = Document(io.BytesIO(data))
    students: list[dict[str, Any]] = []
    warnings: list[str] = []

    for tbl in doc.tables:
        rows = [[_clean_cell(c.text) for c in row.cells] for row in tbl.rows]
        res = _rows_to_school_students(rows)
        if res["students"]:
            students.extend(res["students"])
            warnings.extend(res["warnings"])

    if students:
        return {"students": students, "warnings": warnings}

    text = "\n".join(p.text for p in doc.paragraphs if p.text.strip())
    return _parse_text_fallback(text)


def parse_pdf_bytes(data: bytes) -> dict[str, Any]:
    doc = pymupdf.open(stream=data, filetype="pdf")
    merged_rows: list[list[str]] = []
    text_chunks: list[str] = []

    for page in doc:
        text_chunks.append(page.get_text("text"))
        try:
            for tbl in page.find_tables().tables:
                for row in tbl.extract():
                    cleaned = [_clean_cell(c) for c in row]
                    if any(cleaned):
                        merged_rows.append(cleaned)
        except Exception:
            pass
    doc.close()

    if merged_rows:
        res = _rows_to_school_students(merged_rows)
        if res["students"]:
            return res

    return _parse_text_fallback("\n".join(text_chunks))


def _parse_tesseract_tsv(tsv_text: str) -> dict[str, Any]:
    """Convert Tesseract TSV output into word-coordinate lines matching ocr_helper.ps1."""
    reader = csv.DictReader(io.StringIO(tsv_text), delimiter="\t")
    words_by_line: dict[tuple[str, str, str, str], list[dict[str, Any]]] = {}
    for row in reader:
        txt = (row.get("text") or "").strip()
        if not txt:
            continue
        key = (
            row.get("block_num", "0"),
            row.get("par_num", "0"),
            row.get("line_num", "0"),
            row.get("page_num", "1"),
        )
        words_by_line.setdefault(key, []).append({
            "text": txt,
            "x": float(row.get("left") or 0),
            "y": float(row.get("top") or 0),
            "w": float(row.get("width") or 0),
            "h": float(row.get("height") or 12),
        })
    lines = [{"text": " ".join(w["text"] for w in ws), "words": ws} for ws in words_by_line.values()]
    return {"text": "\n".join(ln["text"] for ln in lines), "lines": lines}


def _run_tesseract_ocr(image_path: str) -> dict[str, Any]:
    tesseract_bin = shutil.which("tesseract")
    if not tesseract_bin:
        raise RuntimeError("No OCR engine available (tesseract not found).")
    proc = subprocess.run(
        [tesseract_bin, image_path, "stdout", "--psm", "6", "tsv"],
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )
    if proc.returncode != 0 or not proc.stdout.strip():
        raise RuntimeError(proc.stderr.strip() or "Tesseract OCR returned no text.")
    return _parse_tesseract_tsv(proc.stdout)


def _run_windows_ocr(image_path: str) -> dict[str, Any]:
    proc = subprocess.run(
        [
            "powershell",
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            str(OCR_SCRIPT_PATH),
            "-ImagePath",
            image_path,
        ],
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )
    if proc.returncode != 0 or not proc.stdout.strip():
        raise RuntimeError(proc.stderr.strip() or "Windows OCR engine returned no text.")
    return json.loads(proc.stdout)


def parse_image_bytes(filename: str, data: bytes) -> dict[str, Any]:
    """Run cross-platform OCR (Windows OCR locally, Tesseract on Linux/Docker) on an uploaded image."""
    suffix = Path(filename).suffix.lower() or ".jpg"
    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(data)
            tmp_path = tmp.name

        if sys.platform.startswith("win") and OCR_SCRIPT_PATH.exists():
            ocr_json = _run_windows_ocr(tmp_path)
        else:
            ocr_json = _run_tesseract_ocr(tmp_path)
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.unlink(tmp_path)

    all_words = []
    for ln in ocr_json.get("lines", []):
        for w in ln.get("words", []):
            all_words.append(w)

    row_lines: list[str] = []
    if all_words:
        all_words.sort(key=lambda w: w["y"])
        bands: list[list[dict[str, Any]]] = []
        for word in all_words:
            placed = False
            tol = max(12.0, word["h"] * 0.65)
            for band in bands:
                avg_y = sum(b["y"] for b in band) / len(band)
                if abs(word["y"] - avg_y) <= tol:
                    band.append(word)
                    placed = True
                    break
            if not placed:
                bands.append([word])

        for band in bands:
            band.sort(key=lambda w: w["x"])
            row_lines.append("  ".join(w["text"] for w in band))

    reconstructed_text = "\n".join(row_lines) if row_lines else ocr_json.get("text", "")
    res = _parse_text_fallback(reconstructed_text)
    if not res["students"] and ocr_json.get("text"):
        res = _parse_text_fallback(ocr_json["text"])
    res["ocr_raw_text"] = ocr_json.get("text", "")
    return res


def parse_uploaded_file(filename: str, data: bytes) -> dict[str, Any]:
    ext = Path(filename).suffix.lower()
    if ext in {".xlsx", ".xlsm", ".xltx"}:
        result = parse_excel_bytes(data)
    elif ext in {".csv", ".tsv", ".txt"}:
        result = parse_csv_bytes(data) if ext != ".txt" else _parse_text_fallback(data.decode("utf-8", errors="replace"))
    elif ext == ".docx":
        result = parse_docx_bytes(data)
    elif ext == ".pdf":
        result = parse_pdf_bytes(data)
    elif ext in {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff"}:
        result = parse_image_bytes(filename, data)
    else:
        raise ValueError(
            f"Unsupported format '{ext}'. Upload Excel (.xlsx), Word (.docx), PDF (.pdf), CSV, or Paper Photo (.jpg/.png)."
        )

    result["source_filename"] = filename
    result["source_format"] = ext.lstrip(".")
    return result
