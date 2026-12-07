"""Generate sample student marksheets datasets matching The Bishop's Heritage School schema."""

from __future__ import annotations

import csv
import io

import openpyxl
import pymupdf
from docx import Document

SAMPLE_HEADERS = [
    "Name", "Folio", "Std", "House", "DOB", "Father Name", "Mother Name",
    "Eng Lang T1", "Eng Lang T2", "Eng Lang Final",
    "Eng Lit T1", "Eng Lit T2", "Eng Lit Final",
    "Hindi T1", "Hindi T2", "Hindi Final",
    "Sanskrit T1", "Sanskrit T2", "Sanskrit Final",
    "Math T1", "Math T2", "Math Final",
    "Physics T1", "Physics T2", "Physics Final",
    "Chemistry T1", "Chemistry T2", "Chemistry Final",
    "Biology T1", "Biology T2", "Biology Final",
    "History/Civics T1", "History/Civics T2", "History/Civics Final",
    "Geography T1", "Geography T2", "Geography Final",
    "Computer T1", "Computer T2", "Computer Final",
    "GK", "Art", "SUPW", "MSc", "Remarks",
]

SAMPLE_ROWS = [
    [
        "AAYUSHI GUPTA", "687", "VII", "JORDAN", "11/10/2013", "UMESH KUMAR SAH", "PRITY GUPTA",
        17, 19, 65,
        15, 16, 66,
        10, 9, 59,
        "AB", 17, 70,
        "AB", 20, 53,
        18, 17, 62,
        "AB", 20, 74,
        "AB", 20, 70,
        19, 18, 76,
        18, 19, 77,
        15, 15, 62,
        "A1", "A1", "A1", "A1", "Keep it up! Continue to improve.",
    ],
    [
        "AARAV VERMA", "688", "VII", "NILE", "04/05/2013", "RAJESH VERMA", "SUNITA VERMA",
        18, 19, 71,
        17, 18, 73,
        16, 17, 68,
        15, 16, 66,
        19, 20, 76,
        17, 18, 70,
        18, 19, 72,
        17, 17, 69,
        18, 19, 74,
        19, 18, 75,
        18, 19, 74,
        "A1", "A1", "A1", "A1", "Outstanding performance! Keep shining.",
    ],
]


def build_sample_xlsx() -> bytes:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Marks Register"
    ws.append(SAMPLE_HEADERS)
    for row in SAMPLE_ROWS:
        ws.append(row)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def build_sample_csv() -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(SAMPLE_HEADERS)
    writer.writerows(SAMPLE_ROWS)
    return buf.getvalue().encode("utf-8")


def build_sample_docx() -> bytes:
    doc = Document()
    doc.add_heading("THE BISHOP'S HERITAGE SCHOOL - Marks Register", level=2)
    # Compact key-value blocks in Word (easier to read/edit for wide school marks)
    for row in SAMPLE_ROWS:
        data = dict(zip(SAMPLE_HEADERS, row))
        doc.add_paragraph(f"Name: {data['Name']}")
        doc.add_paragraph(f"Folio: {data['Folio']}")
        doc.add_paragraph(f"Std: {data['Std']}")
        doc.add_paragraph(f"House: {data['House']}")
        doc.add_paragraph(f"DOB: {data['DOB']}")
        doc.add_paragraph(f"Father Name: {data['Father Name']}")
        doc.add_paragraph(f"Mother Name: {data['Mother Name']}")
        doc.add_paragraph(f"Language: {data['Eng Lang T1']} {data['Eng Lang T2']} {data['Eng Lang Final']}")
        doc.add_paragraph(f"Literature: {data['Eng Lit T1']} {data['Eng Lit T2']} {data['Eng Lit Final']}")
        doc.add_paragraph(f"Hindi: {data['Hindi T1']} {data['Hindi T2']} {data['Hindi Final']}")
        doc.add_paragraph(f"Sanskrit: {data['Sanskrit T1']} {data['Sanskrit T2']} {data['Sanskrit Final']}")
        doc.add_paragraph(f"Mathematics: {data['Math T1']} {data['Math T2']} {data['Math Final']}")
        doc.add_paragraph(f"Physics: {data['Physics T1']} {data['Physics T2']} {data['Physics Final']}")
        doc.add_paragraph(f"Chemistry: {data['Chemistry T1']} {data['Chemistry T2']} {data['Chemistry Final']}")
        doc.add_paragraph(f"Biology: {data['Biology T1']} {data['Biology T2']} {data['Biology Final']}")
        doc.add_paragraph(f"History/Civics: {data['History/Civics T1']} {data['History/Civics T2']} {data['History/Civics Final']}")
        doc.add_paragraph(f"Geography: {data['Geography T1']} {data['Geography T2']} {data['Geography Final']}")
        doc.add_paragraph(f"Computer: {data['Computer T1']} {data['Computer T2']} {data['Computer Final']}")
        doc.add_paragraph(f"Remarks: {data['Remarks']}")
        doc.add_paragraph("")
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def build_sample_pdf() -> bytes:
    doc = pymupdf.open()
    for row in SAMPLE_ROWS:
        data = dict(zip(SAMPLE_HEADERS, row))
        page = doc.new_page(width=595, height=842)
        lines = [
            "THE BISHOP'S HERITAGE SCHOOL - Marks Input Sheet",
            f"Name: {data['Name']}",
            f"Folio: {data['Folio']}",
            f"Std: {data['Std']}",
            f"House: {data['House']}",
            f"DOB: {data['DOB']}",
            f"Father Name: {data['Father Name']}",
            f"Mother Name: {data['Mother Name']}",
            f"Language: {data['Eng Lang T1']} {data['Eng Lang T2']} {data['Eng Lang Final']}",
            f"Literature: {data['Eng Lit T1']} {data['Eng Lit T2']} {data['Eng Lit Final']}",
            f"Hindi: {data['Hindi T1']} {data['Hindi T2']} {data['Hindi Final']}",
            f"Sanskrit: {data['Sanskrit T1']} {data['Sanskrit T2']} {data['Sanskrit Final']}",
            f"Mathematics: {data['Math T1']} {data['Math T2']} {data['Math Final']}",
            f"Physics: {data['Physics T1']} {data['Physics T2']} {data['Physics Final']}",
            f"Chemistry: {data['Chemistry T1']} {data['Chemistry T2']} {data['Chemistry Final']}",
            f"Biology: {data['Biology T1']} {data['Biology T2']} {data['Biology Final']}",
            f"History/Civics: {data['History/Civics T1']} {data['History/Civics T2']} {data['History/Civics Final']}",
            f"Geography: {data['Geography T1']} {data['Geography T2']} {data['Geography Final']}",
            f"Computer: {data['Computer T1']} {data['Computer T2']} {data['Computer Final']}",
            f"Remarks: {data['Remarks']}",
        ]
        page.insert_text((40, 50), "\n".join(lines), fontsize=11, fontname="helv")
    pdf_bytes = doc.tobytes(deflate=True)
    doc.close()
    return pdf_bytes
