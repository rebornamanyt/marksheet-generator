"""Exact schema, grouping, CISCE grade/point calculations, and defaults for The Bishop's Heritage School marksheet."""

from __future__ import annotations

import math
from typing import Any

DEFAULT_SCHOOL_CONFIG: dict[str, Any] = {
    "school_name": "THE BISHOP'S HERITAGE SCHOOL",
    "school_address": "ANANDPUR, BIHTA, PATNA- 801103",
    "affiliation": "AFFILIATED TO CISCE, NEW DELHI",
    "exam_title": "HALF YEARLY EXAMINATION 2026-27",
    "test1_label": "TEST-1",
    "test2_label": "TEST-2",
    "logo_url": "/static/img/default_logo.jpg",
}

SUBJECT_GROUPS: list[dict[str, Any]] = [
    {
        "key": "english",
        "title": "ENGLISH",
        "show_header": True,
        "subjects": [
            {"key": "eng_lang", "label": "Language", "aliases": ["englishlanguage", "language", "englang", "eng1"]},
            {"key": "eng_lit", "label": "Literature", "aliases": ["englishliterature", "literature", "englit", "eng2"]},
        ],
    },
    {
        "key": "hindi_sanskrit",
        "title": "",
        "show_header": False,
        "subjects": [
            {"key": "hindi", "label": "HINDI", "aliases": ["hindi", "hin"]},
            {"key": "sanskrit", "label": "SANSKRIT", "aliases": ["sanskrit", "sans", "skt"]},
        ],
    },
    {
        "key": "mathematics",
        "title": "",
        "show_header": False,
        "subjects": [
            {"key": "math", "label": "MATHEMATICS", "aliases": ["mathematics", "math", "maths"]},
        ],
    },
    {
        "key": "science",
        "title": "SCIENCE",
        "show_header": True,
        "subjects": [
            {"key": "physics", "label": "PHYSICS", "aliases": ["physics", "phy"]},
            {"key": "chemistry", "label": "CHEMISTRY", "aliases": ["chemistry", "chem"]},
            {"key": "biology", "label": "BIOLOGY", "aliases": ["biology", "bio"]},
        ],
    },
    {
        "key": "social_studies",
        "title": "SOCIAL STUDIES",
        "show_header": True,
        "subjects": [
            {"key": "history_civics", "label": "HISTORY/CIVICS", "aliases": ["historycivics", "history", "civics", "hist"]},
            {"key": "geography", "label": "GEOGRAPHY", "aliases": ["geography", "geo"]},
        ],
    },
    {
        "key": "computer",
        "title": "",
        "show_header": False,
        "subjects": [
            {"key": "computer", "label": "COMPUTER", "aliases": ["computer", "computerscience", "comp", "cs", "it"]},
        ],
    },
]

ALL_SUBJECT_KEYS: list[str] = [
    sub["key"] for grp in SUBJECT_GROUPS for sub in grp["subjects"]
]

SKILLS_ROWS: list[str] = [
    "Reading",
    "Writing",
    "Spelling",
    "Dictation",
    "Recitation",
    "Elocution",
    "Conversation",
]

PERSONAL_EVAL_ROWS: list[str] = [
    "Respectfulness",
    "Personal Hygiene",
    "Neatness",
    "Regularity",
    "Co-operative",
    "Perseverance",
    "Application",
    "Personality",
    "Extra Cur. act.",
    "Conduct",
]


def round_half_up(value: float) -> int:
    return int(math.floor(value + 0.5))


def grade_and_point(percent: float) -> tuple[str, int]:
    score = round_half_up(percent)
    if score >= 91:
        return "A1", 1
    if score >= 81:
        return "A2", 2
    if score >= 71:
        return "B1", 3
    if score >= 61:
        return "B2", 4
    if score >= 51:
        return "C1", 5
    if score >= 41:
        return "C2", 6
    if score >= 33:
        return "D", 7
    return "E", 8


def _parse_mark_val(val: Any) -> tuple[float, bool]:
    """Return (numeric_value, is_absent)."""
    if val is None:
        return 0.0, False
    if isinstance(val, (int, float)):
        return float(val), False
    s = str(val).strip().upper()
    if s in {"AB", "ABSENT", "A"}:
        return 0.0, True
    if not s or s in {"-", "--", "NA"}:
        return 0.0, False
    try:
        return float(s), False
    except ValueError:
        return 0.0, False


def default_skills(english_grade: str = "A2", hindi_grade: str = "A2") -> list[dict[str, str]]:
    return [{"skill": name, "english": english_grade, "hindi": hindi_grade} for name in SKILLS_ROWS]


def default_personal_eval(percent: int = 75) -> list[dict[str, Any]]:
    ticks = 3 if percent >= 75 else 2
    return [{"trait": name, "ticks": ticks} for name in PERSONAL_EVAL_ROWS]


def build_aayushi_sample() -> dict[str, Any]:
    """Return the exact sample student matching the user's uploaded marksheet photo."""
    return compute_student_record({
        "name": "AAYUSHI GUPTA",
        "folio": "687",
        "std": "VII",
        "house": "JORDAN",
        "dob": "11/10/2013",
        "father_name": "UMESH KUMAR SAH",
        "mother_name": "PRITY GUPTA",
        "gk": "A1",
        "art": "A1",
        "supw": "A1",
        "att": "",
        "msc": "A1",
        "height": "",
        "weight": "",
        "remarks": "Keep it up! Continue to improve.",
        "skills_manual": True,
        "marks": {
            "eng_lang": {"t1": 17, "t2": 19, "final": 65},
            "eng_lit": {"t1": 15, "t2": 16, "final": 66},
            "hindi": {"t1": 10, "t2": 9, "final": 59},
            "sanskrit": {"t1": "AB", "t2": 17, "final": 70},
            "math": {"t1": "AB", "t2": 20, "final": 53},
            "physics": {"t1": 18, "t2": 17, "final": 62},
            "chemistry": {"t1": "AB", "t2": 20, "final": 74},
            "biology": {"t1": "AB", "t2": 20, "final": 70},
            "history_civics": {"t1": 19, "t2": 18, "final": 76},
            "geography": {"t1": 18, "t2": 19, "final": 77},
            "computer": {"t1": 15, "t2": 15, "final": 62},
        },
        "skills": [
            {"skill": "Reading", "english": "A2", "hindi": "A2"},
            {"skill": "Writing", "english": "A2", "hindi": "A2"},
            {"skill": "Spelling", "english": "B1", "hindi": "A2"},
            {"skill": "Dictation", "english": "A2", "hindi": "A2"},
            {"skill": "Recitation", "english": "A1", "hindi": "B1"},
            {"skill": "Elocution", "english": "A1", "hindi": "B1"},
            {"skill": "Conversation", "english": "A1", "hindi": "A2"},
        ],
        "personal_eval": [
            {"trait": "Respectfulness", "ticks": 3},
            {"trait": "Personal Hygiene", "ticks": 3},
            {"trait": "Neatness", "ticks": 3},
            {"trait": "Regularity", "ticks": 3},
            {"trait": "Co-operative", "ticks": 2},
            {"trait": "Perseverance", "ticks": 2},
            {"trait": "Application", "ticks": 2},
            {"trait": "Personality", "ticks": 3},
            {"trait": "Extra Cur. act.", "ticks": 2},
            {"trait": "Conduct", "ticks": 3},
        ],
    })


def compute_student_record(raw: dict[str, Any]) -> dict[str, Any]:
    """Compute Test Total (20%), group 100%, Grade, Point, Overall Grade & Point, and Marks Percent."""
    marks_map = raw.get("marks") or {}
    computed_groups: list[dict[str, Any]] = []
    group_pcts: list[int] = []
    total_points = 0

    for grp in SUBJECT_GROUPS:
        rows_out: list[dict[str, Any]] = []
        sub_totals: list[int] = []

        for sub in grp["subjects"]:
            entry = marks_map.get(sub["key"]) or {}
            t1_raw = entry.get("t1", 0)
            t2_raw = entry.get("t2", 0)
            fin_raw = entry.get("final", 0)

            t1_val, t1_ab = _parse_mark_val(t1_raw)
            t2_val, t2_ab = _parse_mark_val(t2_raw)
            fin_val, fin_ab = _parse_mark_val(fin_raw)

            # Only show/count non-empty subjects; if all 3 are blank/missing and not explicitly provided, treat as 0
            total_20 = round_half_up((t1_val + t2_val) / 2.0)
            sub_100 = total_20 + round_half_up(fin_val)
            sub_totals.append(sub_100)

            rows_out.append({
                "key": sub["key"],
                "label": sub["label"],
                "t1": "AB" if t1_ab else (int(t1_val) if t1_val.is_integer() else t1_val),
                "t2": "AB" if t2_ab else (int(t2_val) if t2_val.is_integer() else t2_val),
                "total_20": total_20,
                "final": "AB" if fin_ab else (int(fin_val) if fin_val.is_integer() else fin_val),
                "sub_100": sub_100,
            })

        group_100 = round_half_up(sum(sub_totals) / len(sub_totals)) if sub_totals else 0
        grp_grade, grp_point = grade_and_point(group_100)
        group_pcts.append(group_100)
        total_points += grp_point

        computed_groups.append({
            "key": grp["key"],
            "title": grp["title"],
            "show_header": grp["show_header"],
            "rows": rows_out,
            "group_100": group_100,
            "grade": grp_grade,
            "point": grp_point,
        })

    marks_percent = round_half_up(sum(group_pcts) / len(group_pcts)) if group_pcts else 0
    overall_grade, _ = grade_and_point(marks_percent)
    overall_grade_point = f"{overall_grade} - {total_points}"

    remarks = (raw.get("remarks") or "").strip()
    if not remarks:
        if marks_percent >= 90:
            remarks = "Outstanding performance! Keep shining."
        elif marks_percent >= 75:
            remarks = "Keep it up! Continue to improve."
        elif marks_percent >= 60:
            remarks = "Good effort. Can do even better."
        elif marks_percent >= 35:
            remarks = "Needs more regular practice and focus."
        else:
            remarks = "Requires extra attention and improvement."

    group_grades = {g["key"]: g["grade"] for g in computed_groups}
    eng_skill_grade = group_grades.get("english", overall_grade)
    hin_skill_grade = group_grades.get("hindi_sanskrit", overall_grade)

    skills_manual = bool(raw.get("skills_manual"))
    if skills_manual and raw.get("skills"):
        skills = raw["skills"]
    else:
        skills = default_skills(eng_skill_grade, hin_skill_grade)
    personal_eval_manual = bool(raw.get("personal_eval_manual"))
    personal_eval = raw.get("personal_eval") or default_personal_eval(marks_percent)

    art_val = raw["art"] if ("art" in raw and raw["art"] is not None) else "A1"
    supw_val = raw["supw"] if ("supw" in raw and raw["supw"] is not None) else "A1"

    return {
        "roll": raw.get("roll", ""),
        "name": str(raw.get("name") or "").strip() or "STUDENT NAME",
        "folio": str(raw.get("folio") or "").strip(),
        "std": str(raw.get("std") or "").strip(),
        "house": str(raw.get("house") or "").strip(),
        "dob": str(raw.get("dob") or "").strip(),
        "father_name": str(raw.get("father_name") or "").strip(),
        "mother_name": str(raw.get("mother_name") or "").strip(),
        "gk": str(raw.get("gk") or "").strip(),
        "art": str(art_val).strip(),
        "supw": str(supw_val).strip(),
        "att": str(raw.get("att") or "").strip(),
        "msc": str(raw.get("msc") or "").strip(),
        "height": str(raw.get("height") or "").strip(),
        "weight": str(raw.get("weight") or "").strip(),
        "remarks": remarks,
        "marks": marks_map,
        "groups": computed_groups,
        "marks_percent": marks_percent,
        "overall_grade": overall_grade,
        "total_points": total_points,
        "overall_grade_point": overall_grade_point,
        "skills": skills,
        "skills_manual": skills_manual,
        "personal_eval": personal_eval,
        "personal_eval_manual": personal_eval_manual,
    }
