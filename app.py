"""Flask web application for The Bishop's Heritage School Automatic Marksheet Generator."""

from __future__ import annotations

import io
import os
from pathlib import Path
from flask import Flask, jsonify, render_template, request, send_file

from parsers import _parse_text_fallback, parse_uploaded_file
from pdf_generator import generate_marksheets_pdf
from sample_generator import (
    build_sample_csv,
    build_sample_docx,
    build_sample_pdf,
    build_sample_xlsx,
)
from school_schema import DEFAULT_SCHOOL_CONFIG, SUBJECT_GROUPS, build_aayushi_sample, compute_student_record

BASE_DIR = Path(__file__).resolve().parent
app = Flask(
    __name__,
    template_folder=str(BASE_DIR / "templates"),
    static_folder=str(BASE_DIR / "static"),
)
app.config["MAX_CONTENT_LENGTH"] = 25 * 1024 * 1024  # 25 MB max upload


@app.route("/")
def index():
    return render_template("index.html", default_config=DEFAULT_SCHOOL_CONFIG)


@app.route("/api/health")
def health():
    return jsonify({"status": "ok"})


@app.route("/api/schema")
def api_schema():
    return jsonify({"default_config": DEFAULT_SCHOOL_CONFIG, "subject_groups": SUBJECT_GROUPS})


@app.route("/api/parse", methods=["POST"])
def api_parse():
    if "file" in request.files and request.files["file"].filename:
        uploaded = request.files["file"]
        raw_bytes = uploaded.read()
        if not raw_bytes:
            return jsonify({"error": "Uploaded file is empty."}), 400
        try:
            parsed = parse_uploaded_file(uploaded.filename, raw_bytes)
        except ValueError as exc:
            return jsonify({"error": str(exc)}), 400
        except Exception as exc:
            msg = str(exc)
            if "No OCR engine available" in msg:
                return jsonify({"error": msg, "ocr_unavailable": True}), 422
            return jsonify({"error": f"Failed to parse '{uploaded.filename}': {msg}"}), 422

        if not parsed.get("students"):
            return jsonify({
                "error": "No student marks could be detected. Make sure the file or paper image has Name and Subject marks.",
                "warnings": parsed.get("warnings", []),
                "ocr_raw_text": parsed.get("ocr_raw_text", ""),
            }), 422
        return jsonify(parsed)

    payload = request.get_json(silent=True) or {}
    raw_text = (payload.get("text") or "").strip()
    if not raw_text:
        return jsonify({"error": "Please upload a file, paper photo, or paste marks data."}), 400

    parsed = _parse_text_fallback(raw_text)
    parsed["source_filename"] = "pasted-data.txt"
    parsed["source_format"] = "text"
    if not parsed.get("students"):
        return jsonify({
            "error": "Could not detect student marks from the pasted text.",
            "warnings": parsed.get("warnings", []),
        }), 422
    return jsonify(parsed)


@app.route("/api/sample-data")
def api_sample_data():
    parsed = parse_uploaded_file("sample_marks.xlsx", build_sample_xlsx())
    # Keep Aayushi's exact skills/eval from reference photo on first sample record
    if parsed.get("students"):
        parsed["students"][0] = build_aayushi_sample()
    return jsonify(parsed)


@app.route("/api/compute", methods=["POST"])
def api_compute():
    payload = request.get_json(silent=True) or {}
    raw_student = payload.get("student") or {}
    return jsonify(compute_student_record(raw_student))


@app.route("/api/samples/<fmt>")
def api_sample_download(fmt: str):
    fmt_lower = fmt.lower()
    builders = {
        "xlsx": (build_sample_xlsx, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "school_marks_template.xlsx"),
        "docx": (build_sample_docx, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "school_marks_template.docx"),
        "pdf": (build_sample_pdf, "application/pdf", "school_marks_template.pdf"),
        "csv": (build_sample_csv, "text/csv", "school_marks_template.csv"),
    }
    if fmt_lower not in builders:
        return jsonify({"error": "Unsupported sample format."}), 404
    builder, mime, fname = builders[fmt_lower]
    return send_file(io.BytesIO(builder()), mimetype=mime, as_attachment=True, download_name=fname)


@app.route("/api/export-pdf", methods=["POST"])
def api_export_pdf():
    payload = request.get_json(silent=True) or {}
    students = payload.get("students") or []
    config = payload.get("config") or {}
    filename = payload.get("filename") or "marksheets_bw.pdf"

    if not students:
        return jsonify({"error": "No student data provided for PDF export."}), 400

    pdf_bytes = generate_marksheets_pdf(students, config)
    return send_file(
        io.BytesIO(pdf_bytes),
        mimetype="application/pdf",
        as_attachment=True,
        download_name=filename,
    )


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=False)
