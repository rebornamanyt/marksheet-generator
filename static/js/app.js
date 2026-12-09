/* MarkForge — School B&W Marksheet Generator JS */

(() => {
  "use strict";

  const STORAGE_KEY = "bhs_marksheet_cfg_v1";
  const STUDENTS_STORAGE_KEY = "bhs_marksheet_students_v1";

  const SUBJECT_GROUPS = [
    {
      key: "english",
      title: "ENGLISH",
      show_header: true,
      subjects: [
        { key: "eng_lang", label: "Language" },
        { key: "eng_lit", label: "Literature" },
      ],
    },
    {
      key: "hindi_sanskrit",
      title: "",
      show_header: false,
      subjects: [
        { key: "hindi", label: "HINDI" },
        { key: "sanskrit", label: "SANSKRIT" },
      ],
    },
    {
      key: "mathematics",
      title: "",
      show_header: false,
      subjects: [{ key: "math", label: "MATHEMATICS" }],
    },
    {
      key: "science",
      title: "SCIENCE",
      show_header: true,
      subjects: [
        { key: "physics", label: "PHYSICS" },
        { key: "chemistry", label: "CHEMISTRY" },
        { key: "biology", label: "BIOLOGY" },
      ],
    },
    {
      key: "social_studies",
      title: "SOCIAL STUDIES",
      show_header: true,
      subjects: [
        { key: "history_civics", label: "HISTORY/CIVICS" },
        { key: "geography", label: "GEOGRAPHY" },
      ],
    },
    {
      key: "computer",
      title: "",
      show_header: false,
      subjects: [{ key: "computer", label: "COMPUTER" }],
    },
  ];

  const SKILLS_ROWS = ["Reading", "Writing", "Spelling", "Dictation", "Recitation", "Elocution", "Conversation"];
  const PERSONAL_EVAL_ROWS = [
    "Respectfulness", "Personal Hygiene", "Neatness", "Regularity", "Co-operative",
    "Perseverance", "Application", "Personality", "Extra Cur. act.", "Conduct",
  ];
  const GRADES_LIST = ["", "A1", "A2", "B1", "B2", "C1", "C2", "D", "E"];
  const TICKS_LIST = [
    [0, "—"],
    [1, "✓"],
    [2, "✓✓"],
    [3, "✓✓✓"],
  ];

  const state = {
    students: [],
    selectedIndex: 0,
    activeStep: "upload",
    editMode: "student", // "student" | "subject"
    selectedGroup: localStorage.getItem("bhs_selected_group") || "english",
    marksTab: localStorage.getItem("bhs_marks_tab") || "english",
    marksSearchQuery: "",
    marksClassFilter: "",
    selectedClassFilter: "",
    subjectSearchQuery: "",
    clearRosterArmed: false,
    config: {
      school_name: "THE BISHOP'S HERITAGE SCHOOL",
      school_address: "ANANDPUR, BIHTA, PATNA- 801103",
      affiliation: "AFFILIATED TO CISCE, NEW DELHI",
      exam_term: "half_yearly",
      exam_title: "HALF YEARLY EXAMINATION 2026-27",
      test1_label: "TEST-1",
      test2_label: "TEST-2",
      logo_data_url: "",
    },
  };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatDobForSheet(val) {
    const s = String(val ?? "").trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      const [y, m, d] = s.split("-");
      return `${d}/${m}/${y}`;
    }
    return s;
  }

  function createBlankMarks() {
    const m = {};
    for (const grp of SUBJECT_GROUPS) {
      for (const sub of grp.subjects) m[sub.key] = { t1: "", t2: "", final: "" };
    }
    return m;
  }

  function suggestRemarkForStudent(name, pct) {
    const first = String(name || "").trim().split(/\s+/)[0];
    if (pct >= 90) return first ? `Outstanding ${first}! Keep shining.` : "Outstanding performance! Keep shining.";
    if (pct >= 75) return "Keep it up! Continue to improve.";
    if (pct >= 60) return "Good effort. Can do even better.";
    if (pct >= 35) return "Needs more regular practice and focus.";
    return "Requires extra attention and improvement.";
  }

  function showToast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.remove("hidden");
    clearTimeout(showToast._tm);
    showToast._tm = setTimeout(() => t.classList.add("hidden"), 2800);
  }

  function setStatus(msg, type = "loading") {
    const el = $("#uploadStatus");
    if (!msg) {
      el.classList.add("hidden");
      return;
    }
    el.className = `status-banner ${type}`;
    el.textContent = msg;
  }

  function roundHalfUp(v) {
    return Math.floor(v + 0.5);
  }

  function gradeAndPoint(pct) {
    const s = roundHalfUp(pct);
    if (s >= 91) return ["A1", 1];
    if (s >= 81) return ["A2", 2];
    if (s >= 71) return ["B1", 3];
    if (s >= 61) return ["B2", 4];
    if (s >= 51) return ["C1", 5];
    if (s >= 41) return ["C2", 6];
    if (s >= 33) return ["D", 7];
    return ["E", 8];
  }

  function parseMarkToken(val) {
    const s = String(val ?? "").trim().toUpperCase();
    if (s === "AB" || s === "ABSENT" || s === "A") return [0, true];
    const n = Number(s);
    return [Number.isFinite(n) ? n : 0, false];
  }

  function recomputeStudent(raw) {
    const marksMap = raw.marks || {};
    const groups = [];
    const grpPcts = [];
    let totalPts = 0;

    for (const grp of SUBJECT_GROUPS) {
      const rows = [];
      const subTotals = [];
      for (const sub of grp.subjects) {
        const entry = marksMap[sub.key] || { t1: "", t2: "", final: "" };
        const [t1v, t1ab] = parseMarkToken(entry.t1);
        const [t2v, t2ab] = parseMarkToken(entry.t2);
        const [fv, fab] = parseMarkToken(entry.final);

        const total20 = roundHalfUp((t1v + t2v) / 2);
        const sub100 = total20 + roundHalfUp(fv);
        subTotals.push(sub100);

        rows.push({
          key: sub.key,
          label: sub.label,
          t1: t1ab ? "AB" : t1v,
          t2: t2ab ? "AB" : t2v,
          total_20: total20,
          final: fab ? "AB" : fv,
          sub_100: sub100,
        });
      }
      const group100 = subTotals.length ? roundHalfUp(subTotals.reduce((a, b) => a + b, 0) / subTotals.length) : 0;
      const [grade, point] = gradeAndPoint(group100);
      grpPcts.push(group100);
      totalPts += point;

      groups.push({
        key: grp.key,
        title: grp.title,
        show_header: grp.show_header,
        rows,
        group_100: group100,
        grade,
        point,
      });
    }

    const marksPercent = grpPcts.length ? roundHalfUp(grpPcts.reduce((a, b) => a + b, 0) / grpPcts.length) : 0;
    const [overallGrade] = gradeAndPoint(marksPercent);

    const groupGrades = Object.fromEntries(groups.map((g) => [g.key, g.grade]));
    const engSkillGrade = groupGrades.english || overallGrade;
    const hinSkillGrade = groupGrades.hindi_sanskrit || overallGrade;
    const skillsManual = Boolean(raw.skills_manual);
    const skills = skillsManual && raw.skills && raw.skills.length
      ? raw.skills
      : SKILLS_ROWS.map((skill) => ({ skill, english: engSkillGrade, hindi: hinSkillGrade }));

    const ticks = marksPercent >= 75 ? 3 : 2;
    const peManual = Boolean(raw.personal_eval_manual) || (Boolean(raw.personal_eval?.length) && raw.personal_eval_manual !== false);
    const personalEval = peManual && raw.personal_eval && raw.personal_eval.length
      ? raw.personal_eval
      : PERSONAL_EVAL_ROWS.map((trait) => ({ trait, ticks }));

    return {
      ...raw,
      roll: raw.roll ?? "",
      art: raw.art !== undefined ? raw.art : "A1",
      supw: raw.supw !== undefined ? raw.supw : "A1",
      groups,
      marks_percent: marksPercent,
      overall_grade: overallGrade,
      total_points: totalPts,
      overall_grade_point: `${overallGrade} - ${totalPts}`,
      skills,
      skills_manual: skillsManual,
      personal_eval: personalEval,
      personal_eval_manual: Boolean(peManual && raw.personal_eval && raw.personal_eval.length),
    };
  }

  function loadConfig() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) Object.assign(state.config, JSON.parse(saved));
    } catch (_) {}
    $("#cfgSchoolName").value = state.config.school_name;
    $("#cfgSchoolAddress").value = state.config.school_address;
    $("#cfgAffiliation").value = state.config.affiliation;
    $("#cfgExamTerm").value = state.config.exam_term || "half_yearly";
    $("#cfgExamTitle").value = state.config.exam_title;
    $("#btnResetLogo").classList.toggle("hidden", !state.config.logo_data_url);
  }

  function saveConfig() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.config));
    } catch (_) {}
  }

  function saveStudents() {
    try {
      localStorage.setItem(
        STUDENTS_STORAGE_KEY,
        JSON.stringify({ students: state.students, selectedIndex: state.selectedIndex })
      );
    } catch (_) {}
  }

  function loadStudents() {
    try {
      const raw = localStorage.getItem(STUDENTS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.students) && parsed.students.length) {
        state.students = parsed.students;
        state.selectedIndex = Number(parsed.selectedIndex) || 0;
      }
    } catch (_) {}
  }

  function buildMarksheetHTML(stu) {
    const c = state.config;
    const logoSrc = c.logo_data_url || "/static/img/default_logo.jpg";

    let bodyRows = "";
    for (const grp of stu.groups) {
      if (grp.show_header) {
        bodyRows += `<tr><td colspan="8" class="grp-row">${esc(grp.title)}</td></tr>`;
      }
      grp.rows.forEach((r, idx) => {
        const mergedCells = idx === 0
          ? `<td rowspan="${grp.rows.length}" class="bold" style="font-size:12px;">${esc(grp.group_100)}</td>
             <td rowspan="${grp.rows.length}" class="bold" style="font-size:12px;">${esc(grp.grade)}</td>
             <td rowspan="${grp.rows.length}" class="bold" style="font-size:12px;">${esc(grp.point)}</td>`
          : "";
        const subjClass = grp.show_header ? "" : "left bold";
        bodyRows += `
          <tr>
            <td class="${subjClass}">${esc(r.label)}</td>
            <td>${esc(r.t1)}</td>
            <td>${esc(r.t2)}</td>
            <td class="bold">${esc(r.total_20)}</td>
            <td>${esc(r.final)}</td>
            ${mergedCells}
          </tr>`;
      });
    }

    // Skills + Personal Evaluation 11 combined rows
    let dualRows = "";
    for (let i = 0; i < 11; i++) {
      let leftHtml = "";
      if (i < stu.skills.length) {
        const sk = stu.skills[i];
        leftHtml = `<td class="left">${esc(sk.skill)}</td><td class="bold">${esc(sk.english)}</td><td class="bold">${esc(sk.hindi)}</td>`;
      } else if (i < 9) {
        leftHtml = `<td>&nbsp;</td><td></td><td></td>`;
      } else if (i === 9) {
        leftHtml = `<td class="left bold" style="font-size:9px;">FATHER'S NAME</td><td colspan="2" class="left bold">${esc((stu.father_name || "").toUpperCase())}</td>`;
      } else {
        leftHtml = `<td class="left bold" style="font-size:9px;">MOTHER'S NAME</td><td colspan="2" class="left bold">${esc((stu.mother_name || "").toUpperCase())}</td>`;
      }

      let rightHtml = "";
      if (i < stu.personal_eval.length) {
        const pe = stu.personal_eval[i];
        const ticksStr = "&#10003; ".repeat(Number(pe.ticks) || 0).trim();
        rightHtml = `<td colspan="3" class="left">${esc(pe.trait)}</td><td colspan="2" style="letter-spacing:2px;">${ticksStr}</td>`;
      } else {
        rightHtml = `<td colspan="3" class="left bold">MARKS PERCENT</td><td colspan="2" class="bold" style="font-size:12px;">${esc(stu.marks_percent)}%</td>`;
      }

      dualRows += `<tr>${leftHtml}${rightHtml}</tr>`;
    }

    return `
      <div class="bw-inner">
        <div class="bw-header">
          <img src="${logoSrc}" alt="School Crest" class="bw-logo" />
          <div class="bw-head-text">
            <h3 class="bw-school-name">${esc(c.school_name)}</h3>
            <p class="bw-school-sub">${esc(c.school_address)}</p>
            <p class="bw-school-sub">${esc(c.affiliation)}</p>
            <p class="bw-exam-title">${esc(c.exam_title)}</p>
          </div>
        </div>

        <table class="bw-table">
          <colgroup>
            <col style="width:24%" />
            <col style="width:12%" />
            <col style="width:12%" />
            <col style="width:12%" />
            <col style="width:12%" />
            <col style="width:10%" />
            <col style="width:9%" />
            <col style="width:9%" />
          </colgroup>
          <tbody>
            <tr>
              <td class="bold">NAME:</td>
              <td colspan="2" class="left bold">${esc((stu.name || "").toUpperCase())}</td>
              <td class="left bold">FOLIO- ${esc(stu.folio)}</td>
              <td class="left bold">STD- ${esc(stu.std)}</td>
              <td colspan="3" class="left bold">HOUSE- ${esc((stu.house || "").toUpperCase())}</td>
            </tr>
            <tr class="hdr-gray">
              <th rowspan="2">SUBJECTS</th>
              <th>${esc(c.test1_label || "TEST-1")}</th>
              <th>${esc(c.test2_label || "TEST-2")}</th>
              <th>TOTAL</th>
              <th>FINAL</th>
              <th rowspan="2">100%</th>
              <th rowspan="2"><span class="bw-vertical">GRADE</span></th>
              <th rowspan="2"><span class="bw-vertical">POINT</span></th>
            </tr>
            <tr class="hdr-gray">
              <th>20 MARKS</th>
              <th>20 MARKS</th>
              <th>20%</th>
              <th>80%</th>
            </tr>
            ${bodyRows}
            <tr>
              <td class="left bold">GK - ${esc(stu.gk)}</td>
              <td class="left bold">ART - ${esc(stu.art)}</td>
              <td colspan="2" class="left bold">SUPW - ${esc(stu.supw)}</td>
              <td colspan="4" class="left bold">OVERALL GRADE &amp; POINT &nbsp; ${esc(stu.overall_grade_point)}</td>
            </tr>
            <tr>
              <td class="left bold">ATT - ${esc(stu.att)}</td>
              <td class="left bold">M.SC - ${esc(stu.msc)}</td>
              <td colspan="2" class="left bold">DOB: ${esc(stu.dob)}</td>
              <td colspan="2" class="left bold">HEIGHT - ${esc(stu.height)}</td>
              <td colspan="2" class="left bold">WEIGHT - ${esc(stu.weight)}</td>
            </tr>
            <tr class="hdr-gray">
              <th class="left">SKILLS</th>
              <th>ENGLISH</th>
              <th>HINDI</th>
              <th colspan="5">PERSONAL EVALUATION</th>
            </tr>
            ${dualRows}
            <tr class="hdr-gray">
              <th colspan="8">REMARKS</th>
            </tr>
            <tr>
              <td colspan="8" class="bw-remarks-body">${esc(stu.remarks)}</td>
            </tr>
          </tbody>
        </table>

        <div class="bw-sig-grid">
          <div class="bw-sig-box">CLASS TEACHER'S SIGNATURE</div>
          <div class="bw-sig-box">PRINCIPAL'S SIGNATURE &amp; SCHOOL SEAL</div>
          <div class="bw-sig-box">PARENT'S SIGNATURE</div>
        </div>
      </div>
    `;
  }

  function renderAll() {
    state.students = state.students.map((s) => recomputeStudent(s));
    if (state.selectedIndex >= state.students.length) {
      state.selectedIndex = Math.max(0, state.students.length - 1);
    }
    saveStudents();
    renderClassFilterOptions();
    renderAddedRosterBar();
    renderSelector();
    renderEditor();
    if (state.activeStep === "marks") {
      renderMarksWorkspace();
    }
    renderPreview();
  }

  function renderAddedRosterBar() {
    const count = state.students.length;
    const badge = $("#rosterCountBadge");
    if (badge) badge.textContent = `${count} Student${count === 1 ? "" : "s"}`;
    const bar = $("#addedRosterBar");
    if (!bar) return;
    if (!count) {
      bar.classList.add("hidden");
      return;
    }
    bar.classList.remove("hidden");
    const cntEl = $("#rosterBarCount");
    if (cntEl) cntEl.textContent = String(count);
    const chipsEl = $("#addedRosterChips");
    if (chipsEl) {
      chipsEl.innerHTML = state.students
        .map(
          (s, i) => `<button type="button" class="roster-chip${i === state.selectedIndex ? " active" : ""}" data-roster-idx="${i}">${esc(s.folio || s.roll || i + 1)} &middot; ${esc(s.name)} (${esc(s.std || "–")})</button>`
        )
        .join("");
    }
    const rollIn = $("#addRoll");
    if (rollIn && document.activeElement !== rollIn && !rollIn.value) {
      rollIn.value = String(count + 1);
    }
  }

  function renderClassFilterOptions() {
    const classes = Array.from(new Set(state.students.map((s) => (s.std || "").trim()).filter(Boolean))).sort();
    const sel = $("#classFilterSelect");
    if (sel) {
      sel.innerHTML = `<option value="">All Classes</option>` +
        classes.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
      if (classes.includes(state.selectedClassFilter)) {
        sel.value = state.selectedClassFilter;
      } else {
        state.selectedClassFilter = "";
        sel.value = "";
      }
    }
    const msel = $("#marksClassFilter");
    if (msel) {
      msel.innerHTML = `<option value="">All Classes</option>` +
        classes.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
      if (classes.includes(state.marksClassFilter)) {
        msel.value = state.marksClassFilter;
      } else {
        state.marksClassFilter = "";
        msel.value = "";
      }
    }
  }

  function renderSelector() {
    const sel = $("#studentSelect");
    const has = state.students.length > 0;
    $("#exportCountBadge").textContent = String(state.students.length);
    $("#btnDownloadCurrentPdf").disabled = !has;
    $("#btnDownloadAllPdf").disabled = !has;
    $("#btnPrintSheet").disabled = !has;
    $("#btnPrevStudent").disabled = !has;
    $("#btnNextStudent").disabled = !has;

    if (!has) {
      sel.innerHTML = `<option value="">No student loaded</option>`;
      return;
    }
    sel.innerHTML = state.students
      .map((s, i) => `<option value="${i}">${esc(s.folio || i + 1)} — ${esc(s.name)} (${s.marks_percent}%)</option>`)
      .join("");
    sel.value = String(state.selectedIndex);
  }

  function fitMarksheetToScreen() {
    const wrap = $("#bwSheetWrapper");
    const sheet = $("#marksheetSheet");
    if (!wrap || !sheet || wrap.classList.contains("hidden")) return;
    const cs = getComputedStyle(wrap);
    const padL = parseFloat(cs.paddingLeft) || 0;
    const padR = parseFloat(cs.paddingRight) || 0;
    const padT = parseFloat(cs.paddingTop) || 0;
    const padB = parseFloat(cs.paddingBottom) || 0;
    const availW = wrap.clientWidth - padL - padR;
    if (availW <= 0) return;

    const baseW = 680;
    const scale = Math.min(1, availW / baseW);
    sheet.style.width = `${baseW}px`;
    sheet.style.transformOrigin = "top left";

    if (scale < 1) {
      sheet.style.position = "absolute";
      sheet.style.top = `${padT}px`;
      sheet.style.left = `${padL}px`;
      sheet.style.margin = "0";
      sheet.style.transform = `scale(${scale})`;
      const scaledH = Math.ceil(sheet.scrollHeight * scale);
      wrap.style.height = `${scaledH + padT + padB}px`;
    } else {
      sheet.style.position = "static";
      sheet.style.top = "";
      sheet.style.left = "";
      sheet.style.margin = "0 auto";
      sheet.style.transform = "none";
      wrap.style.height = "auto";
    }
  }

  function renderPreview() {
    const wrap = $("#bwSheetWrapper");
    const empty = $("#emptyPreviewState");
    const sheet = $("#marksheetSheet");
    if (!state.students.length) {
      wrap.classList.add("hidden");
      empty.classList.remove("hidden");
      return;
    }
    empty.classList.add("hidden");
    wrap.classList.remove("hidden");
    sheet.innerHTML = buildMarksheetHTML(state.students[state.selectedIndex]);
    fitMarksheetToScreen();
  }

  /* =========================================================
     STARTING TEACHER STUDENT ENTRY FORM
     ========================================================= */
  function initAddStudentForm() {
    const peGrid = $("#addPeGrid");
    if (peGrid) {
      peGrid.innerHTML = PERSONAL_EVAL_ROWS.map(
        (trait, i) => `
          <div class="pe-form-item">
            <label for="addPe_${i}">${esc(trait)}</label>
            <select id="addPe_${i}" class="add-pe-sel" data-pe-idx="${i}">
              ${TICKS_LIST.map(([v, lbl]) => `<option value="${v}"${v === 3 ? " selected" : ""}>${lbl}</option>`).join("")}
            </select>
          </div>`
      ).join("");
    }

    const skGrid = $("#addSkillsGrid");
    if (skGrid) {
      const gradeOpts = GRADES_LIST.map((g) => `<option value="${g}"${g === "A2" ? " selected" : ""}>${g || "—"}</option>`).join("");
      skGrid.innerHTML = `
        <table class="marks-edit-table">
          <thead><tr><th>Skill</th><th>English</th><th>Hindi</th></tr></thead>
          <tbody>
            ${SKILLS_ROWS.map(
              (sk, i) => `
                <tr>
                  <td>${esc(sk)}</td>
                  <td><select class="add-sk-sel" data-sk-idx="${i}" data-lang="english">${gradeOpts}</select></td>
                  <td><select class="add-sk-sel" data-sk-idx="${i}" data-lang="hindi">${gradeOpts}</select></td>
                </tr>`
            ).join("")}
          </tbody>
        </table>`;
    }

    renderAddQuickMarksTable();
    const rollIn = $("#addRoll");
    if (rollIn) rollIn.value = String(state.students.length + 1);
  }

  function renderAddQuickMarksTable() {
    const body = $("#addQuickMarksBody");
    if (!body) return;
    const t1Lbl = state.config.test1_label || "TEST-1";
    const t2Lbl = state.config.test2_label || "TEST-2";
    const rows = [];
    for (const grp of SUBJECT_GROUPS) {
      for (const sub of grp.subjects) {
        rows.push(`
          <tr>
            <td>${esc(sub.label)}</td>
            <td><input type="text" inputmode="decimal" class="add-qm-in" data-sub="${sub.key}" data-part="t1" placeholder="20" /></td>
            <td><input type="text" inputmode="decimal" class="add-qm-in" data-sub="${sub.key}" data-part="t2" placeholder="20" /></td>
            <td><input type="text" inputmode="decimal" class="add-qm-in" data-sub="${sub.key}" data-part="final" placeholder="80" /></td>
          </tr>`);
      }
    }
    body.innerHTML = `
      <table class="marks-edit-table">
        <thead><tr><th>Subject</th><th>${esc(t1Lbl)}</th><th>${esc(t2Lbl)}</th><th>Final</th></tr></thead>
        <tbody>${rows.join("")}</tbody>
      </table>`;
  }

  function collectStudentFromAddForm() {
    const name = ($("#addName")?.value || "").trim().toUpperCase();
    if (!name) {
      showToast("Please enter Student Name first.");
      $("#addName")?.focus();
      return null;
    }

    const marks = createBlankMarks();
    $$(".add-qm-in").forEach((inp) => {
      const val = inp.value.trim();
      if (val !== "") {
        marks[inp.dataset.sub][inp.dataset.part] = /^ab$/i.test(val) ? "AB" : val;
      }
    });

    const peAuto = $("#addPeAuto")?.checked ?? true;
    const personalEval = PERSONAL_EVAL_ROWS.map((trait, i) => {
      const sel = $(`#addPe_${i}`);
      return { trait, ticks: Number(sel?.value ?? 2) };
    });

    const skillsAuto = $("#addSkillsAuto")?.checked ?? true;
    const skills = SKILLS_ROWS.map((skill, i) => {
      const eSel = $(`.add-sk-sel[data-sk-idx="${i}"][data-lang="english"]`);
      const hSel = $(`.add-sk-sel[data-sk-idx="${i}"][data-lang="hindi"]`);
      return { skill, english: eSel?.value || "A2", hindi: hSel?.value || "A2" };
    });

    const rollRaw = ($("#addRoll")?.value || "").trim();
    const rawStudent = {
      roll: rollRaw ? Number(rollRaw) : state.students.length + 1,
      name,
      folio: ($("#addFolio")?.value || "").trim(),
      std: ($("#addStd")?.value || "").trim().toUpperCase(),
      house: ($("#addHouse")?.value || "").trim().toUpperCase(),
      father_name: ($("#addFather")?.value || "").trim().toUpperCase(),
      mother_name: ($("#addMother")?.value || "").trim().toUpperCase(),
      dob: formatDobForSheet($("#addDob")?.value || ""),
      att: ($("#addAtt")?.value || "").trim(),
      height: ($("#addHeight")?.value || "").trim(),
      weight: ($("#addWeight")?.value || "").trim(),
      gk: ($("#addGk")?.value || "").trim(),
      art: $("#addArt")?.value ?? "A1",
      supw: $("#addSupw")?.value ?? "A1",
      msc: ($("#addMsc")?.value || "").trim(),
      remarks: ($("#addRemarks")?.value || "").trim(),
      marks,
      skills_manual: !skillsAuto,
      skills,
      personal_eval_manual: !peAuto,
      personal_eval: personalEval,
    };

    return recomputeStudent(rawStudent);
  }

  function resetAddStudentForm(keepStd = true) {
    const prevStd = $("#addStd")?.value || "VII";
    $("#teacherAddForm")?.reset();
    if (keepStd && $("#addStd")) $("#addStd").value = prevStd;
    if ($("#addArt")) $("#addArt").value = "A1";
    if ($("#addSupw")) $("#addSupw").value = "A1";
    if ($("#addPeAuto")) $("#addPeAuto").checked = true;
    if ($("#addSkillsAuto")) $("#addSkillsAuto").checked = true;
    $$(".add-pe-sel").forEach((s) => (s.value = "3"));
    $$(".add-sk-sel").forEach((s) => (s.value = "A2"));
    $$(".add-qm-in").forEach((inp) => (inp.value = ""));
    if ($("#addRoll")) $("#addRoll").value = String(state.students.length + 1);
  }

  /* =========================================================
     DEDICATED FULL-WIDTH MARKS ENTRY UI (Result Manager Style)
     ========================================================= */
  function validateMarkValue(rawVal, max) {
    const s = String(rawVal ?? "").trim();
    if (s === "") return { valid: true, store: "" };
    if (/^ab$/i.test(s)) return { valid: true, store: "AB" };
    const n = Number(s);
    if (!Number.isFinite(n) || n < 0 || n > max) return { valid: false, store: s };
    return { valid: true, store: n };
  }

  function getFilteredStudentsForMarks() {
    const cls = state.marksClassFilter || "";
    const q = (state.marksSearchQuery || "").trim().toLowerCase();
    return state.students
      .map((stu, idx) => ({ stu, idx }))
      .filter(({ stu }) => {
        if (cls && (stu.std || "").trim() !== cls) return false;
        if (!q) return true;
        return (
          (stu.name || "").toLowerCase().includes(q) ||
          String(stu.folio || "").toLowerCase().includes(q) ||
          String(stu.roll || "").toLowerCase().includes(q)
        );
      });
  }

  function renderMarksWorkspace() {
    const container = $("#marksGridContainer");
    if (!container) return;

    const termSel = $("#marksExamTermQuick");
    if (termSel) termSel.value = state.config.exam_term || "half_yearly";

    const activeTab = state.marksTab || "english";
    $$(".marks-tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.marksTab === activeTab));

    const t1Lbl = state.config.test1_label || "TEST-1";
    const t2Lbl = state.config.test2_label || "TEST-2";
    const noteEl = $("#marksFormulaNote");

    if (!state.students.length) {
      if (noteEl) noteEl.textContent = "Add students in Step 1 first to start entering marks.";
      container.innerHTML = `<p class="empty-note">No students yet. Go to <strong>1. Add &amp; Upload</strong> to add students or load sample data.</p>`;
      return;
    }

    const filtered = getFilteredStudentsForMarks();
    if (activeTab === "merit") {
      if (noteEl) noteEl.textContent = "Live class statistics, subject averages, house points & merit ranking.";
      renderMeritListView(container, filtered);
      return;
    }

    if (!filtered.length) {
      container.innerHTML = `<p class="empty-note">No students match the search/class filter.</p>`;
      return;
    }

    if (activeTab === "cocurr") {
      if (noteEl) noteEl.textContent = "Enter Co-Scholastic grades (GK, ART, SUPW, M.SC), Attendance, Height, Weight & Remarks.";
      renderCoCurrSpreadsheet(container, filtered);
      return;
    }

    if (activeTab === "skills_pe") {
      if (noteEl) noteEl.textContent = "Edit Skills (English & Hindi) and Personal Evaluation (10 traits ✓ / ✓✓ / ✓✓✓) per student.";
      renderSkillsPeSpreadsheet(container, filtered);
      return;
    }

    const grpDef = SUBJECT_GROUPS.find((g) => g.key === activeTab) || SUBJECT_GROUPS[0];
    if (noteEl) {
      noteEl.innerHTML = `Type marks directly (<strong>${esc(t1Lbl)} /20</strong>, <strong>${esc(t2Lbl)} /20</strong>, <strong>Final /80</strong>) or <strong>AB</strong> for absent. Int = (${esc(t1Lbl)}+${esc(t2Lbl)})&divide;2, Tot = Int + Final${grpDef.subjects.length > 1 ? `, Subject = avg of ${grpDef.subjects.length} papers` : ""}. Use <strong>Enter / &uarr; / &darr;</strong> to move down rows.`;
    }
    renderMarksSpreadsheet(container, grpDef, filtered);
  }

  function renderMarksSpreadsheet(container, grpDef, filtered) {
    const t1Short = (state.config.test1_label || "TEST-1").replace("TEST-", "T");
    const t2Short = (state.config.test2_label || "TEST-2").replace("TEST-", "T");

    const topHeaders = grpDef.subjects
      .map((s) => `<th colspan="5">${esc(s.label.toUpperCase())}</th>`)
      .join("");
    const subHeaders = grpDef.subjects
      .map(() => `<th>${esc(t1Short)}/20</th><th>${esc(t2Short)}/20</th><th>Fin/80</th><th>Int/20</th><th>Tot/100</th>`)
      .join("");

    const rowsHtml = filtered
      .map(({ stu, idx }) => {
        const compGrp = (stu.groups || []).find((g) => g.key === grpDef.key) || {
          rows: [],
          group_100: 0,
          grade: "E",
          point: 8,
        };
        let colIdx = 0;
        const paperCells = grpDef.subjects
          .map((sub, pIdx) => {
            const rawEntry = (stu.marks && stu.marks[sub.key]) || { t1: "", t2: "", final: "" };
            const calcRow = compGrp.rows[pIdx] || { total_20: 0, sub_100: 0 };
            const inputsHtml = ["t1", "t2", "final"]
              .map((part) => {
                const v = rawEntry[part] ?? "";
                const max = part === "final" ? 80 : 20;
                const { valid } = validateMarkValue(v, max);
                const c = colIdx++;
                return `<td><input type="text" inputmode="decimal" class="mk${valid ? "" : " bad"}" data-stu-idx="${idx}" data-sub="${sub.key}" data-part="${part}" data-col-idx="${c}" value="${esc(v)}" /></td>`;
              })
              .join("");
            return `${inputsHtml}<td class="val-cell" data-out="${sub.key}_int">${calcRow.total_20}</td><td class="tot-cell" data-out="${sub.key}_tot">${calcRow.sub_100}</td>`;
          })
          .join("");

        return `
          <tr data-stu-idx="${idx}">
            <td>${esc(stu.roll || idx + 1)}</td>
            <td>${esc(stu.folio || "–")}</td>
            <td class="sticky-name" title="${esc(stu.name)}">${esc(stu.name)}</td>
            ${paperCells}
            <td class="tot-cell" data-out="grp_100">${compGrp.group_100}</td>
            <td class="grade-cell" data-out="grp_grade">${esc(compGrp.grade)}</td>
            <td class="val-cell" data-out="grp_pt">${compGrp.point}</td>
            <td><button type="button" class="btn btn-ghost btn-sm" data-open-card="${idx}">Card</button></td>
          </tr>`;
      })
      .join("");

    container.innerHTML = `
      <div class="marks-sheet-card">
        <table class="marks-grid-table">
          <thead>
            <tr>
              <th rowspan="2">Roll</th>
              <th rowspan="2">Folio</th>
              <th rowspan="2" class="sticky-name">Student Name</th>
              ${topHeaders}
              <th rowspan="2">Subject /100</th>
              <th rowspan="2">Grade</th>
              <th rowspan="2">Pt</th>
              <th rowspan="2">Card</th>
            </tr>
            <tr>${subHeaders}</tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>`;
  }

  function updateMarksGridRow(tr, stuIdx) {
    const stu = state.students[stuIdx];
    if (!stu || !tr) return;
    const grpKey = state.marksTab || "english";
    const compGrp = (stu.groups || []).find((g) => g.key === grpKey);
    if (!compGrp) return;
    for (const r of compGrp.rows) {
      const intEl = tr.querySelector(`[data-out="${r.key}_int"]`);
      const totEl = tr.querySelector(`[data-out="${r.key}_tot"]`);
      if (intEl) intEl.textContent = String(r.total_20);
      if (totEl) totEl.textContent = String(r.sub_100);
    }
    const g100 = tr.querySelector(`[data-out="grp_100"]`);
    const gGr = tr.querySelector(`[data-out="grp_grade"]`);
    const gPt = tr.querySelector(`[data-out="grp_pt"]`);
    if (g100) g100.textContent = String(compGrp.group_100);
    if (gGr) gGr.textContent = compGrp.grade;
    if (gPt) gPt.textContent = String(compGrp.point);
  }

  function renderCoCurrSpreadsheet(container, filtered) {
    const gradeSelect = (idx, field, val) => `
      <select class="mk-sel grid-meta-input" data-stu-idx="${idx}" data-field="${field}">
        ${GRADES_LIST.map((g) => `<option value="${g}"${g === (val || "") ? " selected" : ""}>${g || "—"}</option>`).join("")}
      </select>`;

    const rowsHtml = filtered
      .map(
        ({ stu, idx }) => `
        <tr data-stu-idx="${idx}">
          <td>${esc(stu.roll || idx + 1)}</td>
          <td class="sticky-name" title="${esc(stu.name)}">${esc(stu.name)}</td>
          <td>${gradeSelect(idx, "gk", stu.gk)}</td>
          <td>${gradeSelect(idx, "art", stu.art)}</td>
          <td>${gradeSelect(idx, "supw", stu.supw)}</td>
          <td>${gradeSelect(idx, "msc", stu.msc)}</td>
          <td><input type="text" class="mk-txt grid-meta-input" data-stu-idx="${idx}" data-field="att" placeholder="88/103" value="${esc(stu.att)}" /></td>
          <td><input type="text" class="mk grid-meta-input" data-stu-idx="${idx}" data-field="height" placeholder="cm" value="${esc(stu.height)}" /></td>
          <td><input type="text" class="mk grid-meta-input" data-stu-idx="${idx}" data-field="weight" placeholder="kg" value="${esc(stu.weight)}" /></td>
          <td><input type="text" class="mk-wide grid-meta-input" data-stu-idx="${idx}" data-field="remarks" value="${esc(stu.remarks)}" /></td>
          <td><button type="button" class="btn btn-ghost btn-sm" data-suggest-row="${idx}">Auto</button></td>
        </tr>`
      )
      .join("");

    container.innerHTML = `
      <div class="marks-sheet-card">
        <table class="marks-grid-table">
          <thead>
            <tr>
              <th>Roll</th><th class="sticky-name">Student Name</th>
              <th>GK</th><th>ART</th><th>SUPW</th><th>M.SC</th>
              <th>ATT</th><th>Height</th><th>Weight</th><th>Remarks</th><th>Suggest</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>`;
  }

  function renderSkillsPeSpreadsheet(container, filtered) {
    if (!filtered.some((x) => x.idx === state.selectedIndex)) {
      state.selectedIndex = filtered[0].idx;
    }
    const stu = state.students[state.selectedIndex];
    const idx = state.selectedIndex;

    const studentOptions = filtered
      .map(({ stu: s, idx: i }) => `<option value="${i}"${i === idx ? " selected" : ""}>${esc(s.folio || i + 1)} — ${esc(s.name)} (${s.marks_percent}%)</option>`)
      .join("");

    const peRows = (stu.personal_eval || [])
      .map(
        (pe, pIdx) => `
        <tr>
          <td class="left">${esc(pe.trait)}</td>
          <td>
            <select class="mk-sel grid-pe-sel" data-stu-idx="${idx}" data-pe-idx="${pIdx}">
              ${TICKS_LIST.map(([v, lbl]) => `<option value="${v}"${Number(pe.ticks) === v ? " selected" : ""}>${lbl}</option>`).join("")}
            </select>
          </td>
        </tr>`
      )
      .join("");

    const skRows = (stu.skills || [])
      .map(
        (sk, sIdx) => `
        <tr>
          <td class="left">${esc(sk.skill)}</td>
          <td>
            <select class="mk-sel grid-sk-sel" data-stu-idx="${idx}" data-sk-idx="${sIdx}" data-lang="english">
              ${GRADES_LIST.map((g) => `<option value="${g}"${g === sk.english ? " selected" : ""}>${g || "—"}</option>`).join("")}
            </select>
          </td>
          <td>
            <select class="mk-sel grid-sk-sel" data-stu-idx="${idx}" data-sk-idx="${sIdx}" data-lang="hindi">
              ${GRADES_LIST.map((g) => `<option value="${g}"${g === sk.hindi ? " selected" : ""}>${g || "—"}</option>`).join("")}
            </select>
          </td>
        </tr>`
      )
      .join("");

    container.innerHTML = `
      <div class="marks-filter-bar" style="margin-bottom:0.8rem;">
        <div class="marks-filter-inputs">
          <select id="skillsPeStudentPick" style="width:100%;">${studentOptions}</select>
        </div>
        <div class="marks-head-actions">
          <button type="button" class="btn btn-ghost btn-sm" data-grid-pe-auto="${idx}">Auto-Sync PE</button>
          <button type="button" class="btn btn-ghost btn-sm" data-grid-sk-auto="${idx}">Auto-Sync Skills</button>
          <button type="button" class="btn btn-secondary btn-sm" data-open-card="${idx}">Preview Card</button>
        </div>
      </div>
      <div class="form-grid">
        <div class="marks-sheet-card">
          <table class="marks-grid-table">
            <thead><tr><th class="left">Skills (${stu.skills_manual ? "Manual" : "Auto"})</th><th>English</th><th>Hindi</th></tr></thead>
            <tbody>${skRows}</tbody>
          </table>
        </div>
        <div class="marks-sheet-card">
          <table class="marks-grid-table">
            <thead><tr><th class="left">Personal Evaluation (${stu.personal_eval_manual ? "Manual" : "Auto"})</th><th>Ticks</th></tr></thead>
            <tbody>${peRows}</tbody>
          </table>
        </div>
      </div>`;
  }

  function renderMeritListView(container, filtered) {
    const list = filtered.map((x) => x);
    const n = list.length || 1;
    const avgPct = Math.round((list.reduce((a, { stu }) => a + (stu.marks_percent || 0), 0) / n) * 10) / 10;
    const topPct = list.reduce((m, { stu }) => Math.max(m, stu.marks_percent || 0), 0);
    const passed = list.filter(({ stu }) => !["D", "E"].includes(stu.overall_grade)).length;

    const ranked = [...list].sort((a, b) => (b.stu.marks_percent || 0) - (a.stu.marks_percent || 0) || (a.stu.total_points || 99) - (b.stu.total_points || 99));

    const subjAvgCards = SUBJECT_GROUPS.map((g) => {
      const sum = list.reduce((acc, { stu }) => {
        const found = (stu.groups || []).find((x) => x.key === g.key);
        return acc + (found ? found.group_100 : 0);
      }, 0);
      const label = g.title || g.subjects.map((s) => s.label).join(" & ");
      return `<div class="merit-stat-card">${esc(label)}<b>${Math.round((sum / n) * 10) / 10}</b></div>`;
    }).join("");

    const houses = {};
    for (const { stu } of list) {
      const h = (stu.house || "UNASSIGNED").toUpperCase();
      if (!houses[h]) houses[h] = { count: 0, pts: 0, pctSum: 0 };
      houses[h].count += 1;
      houses[h].pts += stu.total_points || 0;
      houses[h].pctSum += stu.marks_percent || 0;
    }

    const houseRows = Object.entries(houses)
      .sort((a, b) => a[1].pts / a[1].count - b[1].pts / b[1].count)
      .map(([h, d]) => `<tr><td class="left">${esc(h)}</td><td>${d.count}</td><td>${d.pts}</td><td>${Math.round((d.pctSum / d.count) * 10) / 10}%</td></tr>`)
      .join("");

    const meritRows = ranked
      .map(({ stu, idx }, rIdx) => {
        const isFail = ["D", "E"].includes(stu.overall_grade);
        return `
          <tr>
            <td>${rIdx + 1}</td>
            <td>${esc(stu.folio || "–")}</td>
            <td class="sticky-name">${esc(stu.name)}</td>
            <td>${esc(stu.std || "–")}</td>
            <td>${esc(stu.house || "–")}</td>
            <td>${esc(stu.att || "–")}</td>
            <td class="tot-cell">${stu.marks_percent}%</td>
            <td class="${isFail ? "status-np" : "status-ok"}">${esc(stu.overall_grade_point)}</td>
            <td><button type="button" class="btn btn-ghost btn-sm" data-open-card="${idx}">Card</button></td>
          </tr>`;
      })
      .join("");

    container.innerHTML = `
      <div class="merit-stats-grid">
        <div class="merit-stat-card">Students<b>${list.length}</b></div>
        <div class="merit-stat-card">Grade C2+ / Pass<b class="status-ok">${passed}</b></div>
        <div class="merit-stat-card">Class Average %<b>${avgPct}%</b></div>
        <div class="merit-stat-card">Highest %<b>${topPct}%</b></div>
      </div>

      <h3 class="merit-section-title">Subject Averages (out of 100)</h3>
      <div class="merit-stats-grid">${subjAvgCards}</div>

      <h3 class="merit-section-title">House Summary</h3>
      <div class="marks-sheet-card" style="margin-bottom:0.9rem;">
        <table class="marks-grid-table">
          <thead><tr><th class="left">House</th><th>Students</th><th>Total Points</th><th>Avg %</th></tr></thead>
          <tbody>${houseRows}</tbody>
        </table>
      </div>

      <h3 class="merit-section-title">Merit List</h3>
      <div class="marks-sheet-card">
        <table class="marks-grid-table">
          <thead>
            <tr><th>Rank</th><th>Folio</th><th class="sticky-name">Student Name</th><th>Std</th><th>House</th><th>Att</th><th>Marks %</th><th>Grade - Pt</th><th>Card</th></tr>
          </thead>
          <tbody>${meritRows}</tbody>
        </table>
      </div>`;
  }

  function renderEditor() {
    const body = $("#studentEditorBody");
    const isSubject = state.editMode === "subject";
    $("#subjectFilterBar").classList.toggle("hidden", !isSubject);
    $$(".mode-btn").forEach((b) => b.classList.toggle("active", b.dataset.editMode === state.editMode));

    if (!state.students.length) {
      body.innerHTML = `<p class="empty-note">Add a student using the form or upload a file to edit details &amp; marks.</p>`;
      return;
    }
    if (isSubject) {
      renderSubjectWiseEditor(body);
    } else {
      renderStudentWiseEditor(body);
    }
  }

  function renderStudentWiseEditor(body) {
    const stu = state.students[state.selectedIndex];
    const idx = state.selectedIndex;
    const t1Lbl = state.config.test1_label || "TEST-1";
    const t2Lbl = state.config.test2_label || "TEST-2";

    let markRows = "";
    for (const grp of SUBJECT_GROUPS) {
      for (const sub of grp.subjects) {
        const entry = (stu.marks && stu.marks[sub.key]) || { t1: "", t2: "", final: "" };
        markRows += `
          <tr>
            <td>${esc(sub.label)}</td>
            <td><input type="text" data-sub="${sub.key}" data-part="t1" class="mark-input" value="${esc(entry.t1)}" /></td>
            <td><input type="text" data-sub="${sub.key}" data-part="t2" class="mark-input" value="${esc(entry.t2)}" /></td>
            <td><input type="text" data-sub="${sub.key}" data-part="final" class="mark-input" value="${esc(entry.final)}" /></td>
          </tr>`;
      }
    }

    const skillRows = (stu.skills || []).map((sk, sIdx) => `
      <tr>
        <td>${esc(sk.skill)}</td>
        <td><input type="text" data-skill-idx="${sIdx}" data-lang="english" class="skill-input" value="${esc(sk.english)}" /></td>
        <td><input type="text" data-skill-idx="${sIdx}" data-lang="hindi" class="skill-input" value="${esc(sk.hindi)}" /></td>
      </tr>`).join("");

    const peRows = (stu.personal_eval || []).map((pe, pIdx) => `
      <tr>
        <td>${esc(pe.trait)}</td>
        <td>
          <select class="pe-tick-input" data-pe-idx="${pIdx}">
            ${TICKS_LIST.map(([v, lbl]) => `<option value="${v}"${Number(pe.ticks) === v ? " selected" : ""}>${lbl}</option>`).join("")}
          </select>
        </td>
      </tr>`).join("");

    body.innerHTML = `
      <div class="meta-edit-grid">
        <div class="field"><label>Name</label><input type="text" class="meta-input" data-field="name" value="${esc(stu.name)}" /></div>
        <div class="field"><label>Roll / Folio</label><div style="display:flex;gap:0.4rem;"><input type="number" class="meta-input" data-field="roll" placeholder="Roll" value="${esc(stu.roll)}" /><input type="text" class="meta-input" data-field="folio" placeholder="Folio" value="${esc(stu.folio)}" /></div></div>
        <div class="field"><label>Std</label><input type="text" class="meta-input" data-field="std" value="${esc(stu.std)}" /></div>
        <div class="field"><label>House</label><input type="text" class="meta-input" data-field="house" value="${esc(stu.house)}" /></div>
        <div class="field"><label>DOB</label><input type="text" class="meta-input" data-field="dob" placeholder="DD/MM/YYYY" value="${esc(stu.dob)}" /></div>
        <div class="field"><label>Father's Name</label><input type="text" class="meta-input" data-field="father_name" value="${esc(stu.father_name)}" /></div>
        <div class="field"><label>Mother's Name</label><input type="text" class="meta-input" data-field="mother_name" value="${esc(stu.mother_name)}" /></div>
        <div class="field"><label>GK (Manual)</label><input type="text" class="meta-input" data-field="gk" placeholder="A1 / A2" value="${esc(stu.gk)}" /></div>
        <div class="field"><label>M.Sc (Manual)</label><input type="text" class="meta-input" data-field="msc" placeholder="A1 / A2" value="${esc(stu.msc)}" /></div>
        <div class="field"><label>ART / SUPW</label><div style="display:flex;gap:0.4rem;"><input type="text" class="meta-input" data-field="art" placeholder="Art" value="${esc(stu.art)}" /><input type="text" class="meta-input" data-field="supw" placeholder="SUPW" value="${esc(stu.supw)}" /></div></div>
        <div class="field"><label>ATT / HT / WT</label><div style="display:flex;gap:0.35rem;"><input type="text" class="meta-input" data-field="att" placeholder="Att" value="${esc(stu.att)}" /><input type="text" class="meta-input" data-field="height" placeholder="Ht" value="${esc(stu.height)}" /><input type="text" class="meta-input" data-field="weight" placeholder="Wt" value="${esc(stu.weight)}" /></div></div>
        <div class="field"><label>Remarks</label><input type="text" class="meta-input" data-field="remarks" value="${esc(stu.remarks)}" /></div>
      </div>

      <table class="marks-edit-table">
        <thead>
          <tr><th>Subject</th><th>${esc(t1Lbl)} (20)</th><th>${esc(t2Lbl)} (20)</th><th>Final (80)</th></tr>
        </thead>
        <tbody>${markRows}</tbody>
      </table>

      <details class="skills-details">
        <summary>Skills Grades (${stu.skills_manual ? "Manual" : "Auto from English & Hindi Marks"})</summary>
        <div style="margin-top:0.6rem;">
          <table class="marks-edit-table">
            <thead>
              <tr><th>Skill</th><th>English</th><th>Hindi</th></tr>
            </thead>
            <tbody>${skillRows}</tbody>
          </table>
          <div style="margin-top:0.5rem;display:flex;justify-content:flex-end;">
            <button type="button" id="btnResetSkillsAuto" class="btn btn-ghost btn-sm">Auto-Sync from Marks</button>
          </div>
        </div>
      </details>

      <details class="skills-details">
        <summary>Personal Evaluation (${stu.personal_eval_manual ? "Manual" : "Auto from Marks %"})</summary>
        <div style="margin-top:0.6rem;">
          <table class="marks-edit-table">
            <thead>
              <tr><th>Trait</th><th>Ticks</th></tr>
            </thead>
            <tbody>${peRows}</tbody>
          </table>
          <div style="margin-top:0.5rem;display:flex;justify-content:flex-end;">
            <button type="button" id="btnResetPeAuto" class="btn btn-ghost btn-sm">Auto-Sync PE from Marks</button>
          </div>
        </div>
      </details>

      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
        <span style="font-size:0.78rem;color:var(--text-muted);">Student #${idx + 1} &bull; 6-Subject %: <strong id="stuLivePct">${stu.marks_percent}%</strong></span>
        <button type="button" id="btnDeleteCurrentStu" class="btn btn-ghost btn-sm">Delete Student</button>
      </div>
    `;
  }

  function renderSubjectWiseEditor(body) {
    const grpKey = state.selectedGroup || "english";
    const clsFilter = state.selectedClassFilter || "";
    const query = (state.subjectSearchQuery || "").trim().toLowerCase();
    const t1Lbl = state.config.test1_label || "TEST-1";
    const t2Lbl = state.config.test2_label || "TEST-2";

    $$(".subj-pill").forEach((p) => p.classList.toggle("active", p.dataset.group === grpKey));

    const filtered = state.students
      .map((stu, idx) => ({ stu, idx }))
      .filter(({ stu }) => {
        if (clsFilter && (stu.std || "").trim() !== clsFilter) return false;
        if (!query) return true;
        return (stu.name || "").toLowerCase().includes(query) || String(stu.folio || "").toLowerCase().includes(query);
      });

    if (!filtered.length) {
      body.innerHTML = `<p class="empty-note">No matching students found.</p>`;
      return;
    }

    if (grpKey === "__manual_cocurr") {
      const rowsHtml = filtered.map(({ stu, idx }) => `
        <tr>
          <td>
            <div class="subject-stu-name">${esc(stu.name)}</div>
            <div class="subject-stu-sub">Folio ${esc(stu.folio)} &bull; ${esc(stu.std)}</div>
          </td>
          <td><input type="text" data-stu-idx="${idx}" data-field="gk" class="subj-meta-input" placeholder="A1" value="${esc(stu.gk)}" /></td>
          <td><input type="text" data-stu-idx="${idx}" data-field="msc" class="subj-meta-input" placeholder="A1" value="${esc(stu.msc)}" /></td>
          <td><input type="text" data-stu-idx="${idx}" data-field="art" class="subj-meta-input" placeholder="A1" value="${esc(stu.art)}" /></td>
          <td><input type="text" data-stu-idx="${idx}" data-field="supw" class="subj-meta-input" placeholder="A1" value="${esc(stu.supw)}" /></td>
        </tr>`).join("");

      body.innerHTML = `
        <table class="marks-edit-table">
          <thead>
            <tr><th>Student</th><th>GK</th><th>M.Sc</th><th>Art</th><th>SUPW</th></tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>`;
      return;
    }

    const grpDef = SUBJECT_GROUPS.find((g) => g.key === grpKey) || SUBJECT_GROUPS[0];

    const cardsHtml = filtered.map(({ stu, idx }) => {
      const compGrp = (stu.groups || []).find((g) => g.key === grpDef.key);
      const grpBadgeText = compGrp ? `${compGrp.group_100}% (${compGrp.grade})` : "0%";
      const subRows = grpDef.subjects.map((sub) => {
        const entry = (stu.marks && stu.marks[sub.key]) || { t1: "", t2: "", final: "" };
        return `
          <tr>
            <td style="font-weight:600;">${esc(sub.label)}</td>
            <td><input type="text" data-stu-idx="${idx}" data-sub="${sub.key}" data-part="t1" class="subj-mark-input" value="${esc(entry.t1)}" /></td>
            <td><input type="text" data-stu-idx="${idx}" data-sub="${sub.key}" data-part="t2" class="subj-mark-input" value="${esc(entry.t2)}" /></td>
            <td><input type="text" data-stu-idx="${idx}" data-sub="${sub.key}" data-part="final" class="subj-mark-input" value="${esc(entry.final)}" /></td>
          </tr>`;
      }).join("");

      return `
        <div class="subj-group-card">
          <div class="subj-group-card-head">
            <div>
              <div class="subject-stu-name">${esc(stu.name)}</div>
              <div class="subject-stu-sub">Folio ${esc(stu.folio)} &bull; Std ${esc(stu.std)}</div>
            </div>
            <span id="grpTot_${idx}" class="subj-group-badge">${esc(grpBadgeText)}</span>
          </div>
          <table class="marks-edit-table">
            <thead>
              <tr><th>Subject</th><th>${esc(t1Lbl)} (20)</th><th>${esc(t2Lbl)} (20)</th><th>Final (80)</th></tr>
            </thead>
            <tbody>${subRows}</tbody>
          </table>
        </div>`;
    }).join("");

    body.innerHTML = cardsHtml;
  }

  function setStep(step) {
    state.activeStep = step;
    $$(".step-pill, .mob-nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.step === step));
    const root = $("#workspaceRoot");
    if (root) root.classList.toggle("is-marks-step", step === "marks");

    const isDesk = window.innerWidth >= 1024;
    if (step === "marks") {
      $("#panel-upload").classList.remove("active");
      $("#panel-edit").classList.remove("active");
      $("#panel-preview").classList.remove("active");
      $("#panel-marks").classList.add("active");
      renderMarksWorkspace();
      return;
    }

    $("#panel-marks").classList.remove("active");
    if (isDesk && step === "preview") {
      $("#panel-upload").classList.remove("active");
      $("#panel-edit").classList.add("active");
      $("#panel-preview").classList.add("active");
      fitMarksheetToScreen();
      return;
    }
    $("#panel-upload").classList.toggle("active", step === "upload");
    $("#panel-edit").classList.toggle("active", step === "edit");
    $("#panel-preview").classList.toggle("active", step === "preview");
    if (step === "preview" || isDesk) {
      fitMarksheetToScreen();
    }
  }

  function loadTesseractJs() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
      s.onload = () => resolve(window.Tesseract);
      s.onerror = () => reject(new Error("Could not load browser OCR library."));
      document.head.appendChild(s);
    });
  }

  async function runBrowserOcrFallback(file) {
    setStatus("Running browser OCR on paper photo (first run downloads English model)...", "loading");
    const Tesseract = await loadTesseractJs();
    const { data: ocrOut } = await Tesseract.recognize(file, "eng");
    const rawText = (ocrOut && ocrOut.text) || "";
    if (rawText) {
      $("#ocrRawText").textContent = rawText;
      $("#ocrRawBox").classList.remove("hidden");
    }
    if (!rawText.trim()) {
      setStatus("No readable text found in image.", "error");
      return;
    }
    const res = await fetch("/api/parse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: rawText }),
    });
    const parsed = await res.json();
    if (!res.ok) {
      setStatus(parsed.error || "Could not detect marks from OCR text.", "error");
      return;
    }
    applyLoadedStudents(parsed.students, `Loaded ${parsed.students.length} marksheet(s) from ${file.name} (Browser OCR).`);
  }

  async function handleFileUpload(file) {
    if (!file) return;
    setStatus(`Reading "${file.name}"...`, "loading");
    $("#ocrRawBox").classList.add("hidden");

    const fd = new FormData();
    fd.append("file", file);
    try {
      const res = await fetch("/api/parse", { method: "POST", body: fd });
      const data = await res.json();
      if (data.ocr_raw_text) {
        $("#ocrRawText").textContent = data.ocr_raw_text;
        $("#ocrRawBox").classList.remove("hidden");
      }
      if (!res.ok) {
        if (data.ocr_unavailable && /\.(jpg|jpeg|png|webp|bmp|tif|tiff)$/i.test(file.name)) {
          await runBrowserOcrFallback(file);
          return;
        }
        setStatus(data.error || "Could not parse file.", "error");
        return;
      }
      applyLoadedStudents(data.students, `Loaded ${data.students.length} marksheet(s) from ${file.name}.`);
    } catch (err) {
      setStatus(`Upload failed: ${err.message}`, "error");
    }
  }

  async function handlePaste() {
    const text = $("#pasteInput").value.trim();
    if (!text) {
      showToast("Paste marks data first.");
      return;
    }
    setStatus("Parsing pasted data...", "loading");
    try {
      const res = await fetch("/api/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus(data.error || "Could not parse pasted text.", "error");
        return;
      }
      applyLoadedStudents(data.students, `Generated ${data.students.length} marksheet(s).`);
    } catch (err) {
      setStatus(`Error: ${err.message}`, "error");
    }
  }

  async function loadSample() {
    setStatus("Loading sample data...", "loading");
    try {
      const res = await fetch("/api/sample-data");
      const data = await res.json();
      $("#ocrRawBox").classList.add("hidden");
      applyLoadedStudents(data.students || [], `Loaded ${data.students.length} sample marksheet(s).`);
    } catch (err) {
      setStatus(`Failed: ${err.message}`, "error");
    }
  }

  function applyExamTerm(term) {
    state.config.exam_term = term;
    if (term === "annual") {
      state.config.test1_label = "TEST-3";
      state.config.test2_label = "TEST-4";
      if (state.config.exam_title.includes("HALF YEARLY")) {
        state.config.exam_title = state.config.exam_title.replace("HALF YEARLY", "ANNUAL");
        $("#cfgExamTitle").value = state.config.exam_title;
      }
    } else {
      state.config.test1_label = "TEST-1";
      state.config.test2_label = "TEST-2";
      if (state.config.exam_title.includes("ANNUAL")) {
        state.config.exam_title = state.config.exam_title.replace("ANNUAL", "HALF YEARLY");
        $("#cfgExamTitle").value = state.config.exam_title;
      }
    }
    $("#cfgExamTerm").value = term;
    if ($("#marksExamTermQuick")) $("#marksExamTermQuick").value = term;
    saveConfig();
    renderAddQuickMarksTable();
    renderEditor();
    if (state.activeStep === "marks") renderMarksWorkspace();
    renderPreview();
  }

  function applyLoadedStudents(list, msg) {
    state.students = list;
    state.selectedIndex = 0;
    setStatus(msg, "success");
    renderAll();
    showToast(msg);
    setStep(window.innerWidth < 1024 ? "preview" : "edit");
  }

  async function exportPdf(studentsList, filename) {
    if (!studentsList.length) return;
    showToast("Generating Black & White PDF...");
    try {
      const res = await fetch("/api/export-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ students: studentsList, config: state.config, filename }),
      });
      if (!res.ok) {
        showToast("PDF export failed.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(`Downloaded ${filename}`);
    } catch (err) {
      showToast(`Export error: ${err.message}`);
    }
  }

  function addStudentFromForm(goToMarks = false) {
    const stu = collectStudentFromAddForm();
    if (!stu) return;
    state.students.push(stu);
    state.selectedIndex = state.students.length - 1;
    resetAddStudentForm(true);
    renderAll();
    showToast(`Added ${stu.name}.`);
    if (goToMarks) {
      setStep("marks");
    }
  }

  function bindEvents() {
    $$(".step-pill, .mob-nav-btn").forEach((b) => b.addEventListener("click", () => setStep(b.dataset.step)));

    // Starting Teacher Form listeners
    const addForm = $("#teacherAddForm");
    if (addForm) {
      addForm.addEventListener("submit", (e) => {
        e.preventDefault();
        addStudentFromForm(false);
      });
    }
    $("#btnFormAddAndMarks")?.addEventListener("click", () => addStudentFromForm(true));
    $("#btnFormReset")?.addEventListener("click", () => {
      resetAddStudentForm(false);
      showToast("Form cleared.");
    });
    $("#btnAddSuggestRemark")?.addEventListener("click", () => {
      const name = ($("#addName")?.value || "").trim();
      let sum = 0, cnt = 0;
      SUBJECT_GROUPS.forEach((grp) => {
        const vals = grp.subjects.map((sub) => {
          const t1 = parseMarkToken($(`.add-qm-in[data-sub="${sub.key}"][data-part="t1"]`)?.value)[0];
          const t2 = parseMarkToken($(`.add-qm-in[data-sub="${sub.key}"][data-part="t2"]`)?.value)[0];
          const fin = parseMarkToken($(`.add-qm-in[data-sub="${sub.key}"][data-part="final"]`)?.value)[0];
          return roundHalfUp((t1 + t2) / 2) + roundHalfUp(fin);
        });
        const g = roundHalfUp(vals.reduce((a, b) => a + b, 0) / vals.length);
        sum += g;
        cnt += 1;
      });
      const pct = cnt ? roundHalfUp(sum / cnt) : 75;
      if ($("#addRemarks")) $("#addRemarks").value = suggestRemarkForStudent(name, pct || 75);
    });

    $("#addPeGrid")?.addEventListener("change", () => {
      if ($("#addPeAuto")) $("#addPeAuto").checked = false;
    });
    $("#addSkillsGrid")?.addEventListener("change", () => {
      if ($("#addSkillsAuto")) $("#addSkillsAuto").checked = false;
    });
    $$("[data-pe-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const val = btn.dataset.pePreset;
        $$(".add-pe-sel").forEach((s) => (s.value = val));
        if ($("#addPeAuto")) $("#addPeAuto").checked = false;
      });
    });

    $("#addedRosterChips")?.addEventListener("click", (e) => {
      const chip = e.target.closest("[data-roster-idx]");
      if (!chip) return;
      state.selectedIndex = Number(chip.dataset.rosterIdx) || 0;
      renderAll();
    });
    $("#btnGoMarksFromRoster")?.addEventListener("click", () => setStep("marks"));
    $("#btnClearAllStudents")?.addEventListener("click", (e) => {
      if (!state.clearRosterArmed) {
        state.clearRosterArmed = true;
        e.target.textContent = "Click again to clear";
        setTimeout(() => {
          state.clearRosterArmed = false;
          if ($("#btnClearAllStudents")) $("#btnClearAllStudents").textContent = "Clear All";
        }, 3000);
        return;
      }
      state.clearRosterArmed = false;
      e.target.textContent = "Clear All";
      state.students = [];
      state.selectedIndex = 0;
      renderAll();
      showToast("Cleared all students.");
    });

    // Dedicated Marks Entry UI listeners
    $("#marksTabPills")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-marks-tab]");
      if (!btn) return;
      state.marksTab = btn.dataset.marksTab;
      try {
        localStorage.setItem("bhs_marks_tab", state.marksTab);
      } catch (_) {}
      renderMarksWorkspace();
    });

    $("#marksExamTermQuick")?.addEventListener("change", (e) => applyExamTerm(e.target.value));
    $("#marksSearchInput")?.addEventListener("input", (e) => {
      state.marksSearchQuery = e.target.value;
      renderMarksWorkspace();
    });
    $("#marksClassFilter")?.addEventListener("change", (e) => {
      state.marksClassFilter = e.target.value;
      renderMarksWorkspace();
    });
    $("#btnMarksAddStudent")?.addEventListener("click", () => {
      setStep("upload");
      setTimeout(() => $("#addName")?.focus(), 50);
    });
    $("#btnMarksGoPreview")?.addEventListener("click", () => setStep("preview"));
    $("#btnOpenMarksSheet")?.addEventListener("click", () => setStep("marks"));

    const marksGrid = $("#marksGridContainer");
    if (marksGrid) {
      marksGrid.addEventListener("focusin", (e) => {
        if (e.target.classList.contains("mk")) e.target.select();
      });

      marksGrid.addEventListener("keydown", (e) => {
        if (!e.target.classList.contains("mk")) return;
        if (e.key !== "Enter" && e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
        e.preventDefault();
        const tr = e.target.closest("tr");
        const col = e.target.dataset.colIdx;
        const targetRow = e.key === "ArrowUp" ? tr?.previousElementSibling : tr?.nextElementSibling;
        const nextInput = targetRow?.querySelector(`input.mk[data-col-idx="${col}"]`);
        if (nextInput) nextInput.focus();
      });

      marksGrid.addEventListener("input", (e) => {
        const t = e.target;
        if (t.classList.contains("mk")) {
          const sIdx = Number(t.dataset.stuIdx);
          const stu = state.students[sIdx];
          if (!stu) return;
          const part = t.dataset.part;
          const max = part === "final" ? 80 : 20;
          const { valid, store } = validateMarkValue(t.value, max);
          t.classList.toggle("bad", !valid);
          if (!valid) return;
          stu.marks = stu.marks || createBlankMarks();
          stu.marks[t.dataset.sub] = stu.marks[t.dataset.sub] || { t1: "", t2: "", final: "" };
          stu.marks[t.dataset.sub][part] = store;
          state.students[sIdx] = recomputeStudent(stu);
          state.selectedIndex = sIdx;
          saveStudents();
          updateMarksGridRow(t.closest("tr"), sIdx);
          renderSelector();
          renderPreview();
          return;
        }
        if (t.classList.contains("grid-meta-input") && t.tagName === "INPUT") {
          const sIdx = Number(t.dataset.stuIdx);
          const stu = state.students[sIdx];
          if (!stu) return;
          stu[t.dataset.field] = t.value;
          state.students[sIdx] = recomputeStudent(stu);
          state.selectedIndex = sIdx;
          saveStudents();
          renderSelector();
          renderPreview();
        }
      });

      marksGrid.addEventListener("change", (e) => {
        const t = e.target;
        if (t.id === "skillsPeStudentPick") {
          state.selectedIndex = Number(t.value) || 0;
          renderMarksWorkspace();
          renderSelector();
          renderPreview();
          return;
        }
        if (t.classList.contains("grid-meta-input") && t.tagName === "SELECT") {
          const sIdx = Number(t.dataset.stuIdx);
          const stu = state.students[sIdx];
          if (!stu) return;
          stu[t.dataset.field] = t.value;
          state.students[sIdx] = recomputeStudent(stu);
          state.selectedIndex = sIdx;
          saveStudents();
          renderSelector();
          renderPreview();
          return;
        }
        if (t.classList.contains("grid-pe-sel")) {
          const sIdx = Number(t.dataset.stuIdx);
          const pIdx = Number(t.dataset.peIdx);
          const stu = state.students[sIdx];
          if (!stu || !stu.personal_eval?.[pIdx]) return;
          stu.personal_eval_manual = true;
          stu.personal_eval[pIdx].ticks = Number(t.value) || 0;
          state.students[sIdx] = recomputeStudent(stu);
          saveStudents();
          renderMarksWorkspace();
          renderPreview();
          return;
        }
        if (t.classList.contains("grid-sk-sel")) {
          const sIdx = Number(t.dataset.stuIdx);
          const skIdx = Number(t.dataset.skIdx);
          const stu = state.students[sIdx];
          if (!stu || !stu.skills?.[skIdx]) return;
          stu.skills_manual = true;
          stu.skills[skIdx][t.dataset.lang] = t.value;
          state.students[sIdx] = recomputeStudent(stu);
          saveStudents();
          renderMarksWorkspace();
          renderPreview();
        }
      });

      marksGrid.addEventListener("click", (e) => {
        const cardBtn = e.target.closest("[data-open-card]");
        if (cardBtn) {
          state.selectedIndex = Number(cardBtn.dataset.openCard) || 0;
          renderSelector();
          renderEditor();
          renderPreview();
          setStep("preview");
          return;
        }
        const sugBtn = e.target.closest("[data-suggest-row]");
        if (sugBtn) {
          const sIdx = Number(sugBtn.dataset.suggestRow);
          const stu = state.students[sIdx];
          if (!stu) return;
          stu.remarks = suggestRemarkForStudent(stu.name, stu.marks_percent);
          state.students[sIdx] = recomputeStudent(stu);
          saveStudents();
          renderMarksWorkspace();
          renderPreview();
          return;
        }
        const peAutoBtn = e.target.closest("[data-grid-pe-auto]");
        if (peAutoBtn) {
          const sIdx = Number(peAutoBtn.dataset.gridPeAuto);
          const stu = state.students[sIdx];
          if (!stu) return;
          stu.personal_eval_manual = false;
          state.students[sIdx] = recomputeStudent(stu);
          saveStudents();
          renderMarksWorkspace();
          renderPreview();
          showToast("Personal evaluation synced from marks %.");
          return;
        }
        const skAutoBtn = e.target.closest("[data-grid-sk-auto]");
        if (skAutoBtn) {
          const sIdx = Number(skAutoBtn.dataset.gridSkAuto);
          const stu = state.students[sIdx];
          if (!stu) return;
          stu.skills_manual = false;
          state.students[sIdx] = recomputeStudent(stu);
          saveStudents();
          renderMarksWorkspace();
          renderPreview();
          showToast("Skills synced from English & Hindi marks.");
        }
      });
    }

    const drop = $("#dropZone");
    const fileIn = $("#fileInput");
    drop.addEventListener("click", () => fileIn.click());
    drop.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileIn.click(); }
    });
    drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("drag-over"); });
    drop.addEventListener("dragleave", () => drop.classList.remove("drag-over"));
    drop.addEventListener("drop", (e) => {
      e.preventDefault();
      drop.classList.remove("drag-over");
      if (e.dataTransfer?.files?.[0]) handleFileUpload(e.dataTransfer.files[0]);
    });
    fileIn.addEventListener("change", (e) => {
      if (e.target.files?.[0]) handleFileUpload(e.target.files[0]);
      fileIn.value = "";
    });

    $("#btnParsePaste").addEventListener("click", handlePaste);
    $("#btnLoadSample").addEventListener("click", loadSample);
    $("#btnLoadSampleTop").addEventListener("click", loadSample);
    $("#btnEmptyLoadSample").addEventListener("click", loadSample);

    // School config inputs
    [
      ["#cfgSchoolName", "school_name"],
      ["#cfgSchoolAddress", "school_address"],
      ["#cfgAffiliation", "affiliation"],
      ["#cfgExamTitle", "exam_title"],
    ].forEach(([sel, key]) => {
      $(sel).addEventListener("input", (e) => {
        state.config[key] = e.target.value;
        saveConfig();
        renderPreview();
      });
    });

    $("#cfgLogoUpload").addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = () => {
        state.config.logo_data_url = String(rd.result || "");
        $("#btnResetLogo").classList.remove("hidden");
        saveConfig();
        renderPreview();
      };
      rd.readAsDataURL(f);
    });

    $("#btnResetLogo").addEventListener("click", () => {
      state.config.logo_data_url = "";
      $("#cfgLogoUpload").value = "";
      $("#btnResetLogo").classList.add("hidden");
      saveConfig();
      renderPreview();
    });

    // Exam term preset (Half Yearly TEST-1/2 vs Final TEST-3/4)
    $("#cfgExamTerm").addEventListener("change", (e) => applyExamTerm(e.target.value));

    // Edit Mode & Subject Group Pill listeners
    $$(".mode-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.editMode = btn.dataset.editMode;
        renderEditor();
      });
    });

    $$(".subj-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        state.selectedGroup = pill.dataset.group;
        try {
          localStorage.setItem("bhs_selected_group", state.selectedGroup);
        } catch (_) {}
        renderEditor();
      });
    });

    $("#subjectStudentSearch").addEventListener("input", (e) => {
      state.subjectSearchQuery = e.target.value;
      renderEditor();
    });

    $("#classFilterSelect").addEventListener("change", (e) => {
      state.selectedClassFilter = e.target.value;
      renderEditor();
    });

    // Student & Subject editor live updates
    $("#studentEditorBody").addEventListener("input", (e) => {
      const t = e.target;

      // Subject-wise bulk marks input
      if (t.classList.contains("subj-mark-input")) {
        const sIdx = Number(t.dataset.stuIdx);
        const stu = state.students[sIdx];
        if (!stu) return;
        stu.marks = stu.marks || {};
        stu.marks[t.dataset.sub] = stu.marks[t.dataset.sub] || { t1: "", t2: "", final: "" };
        stu.marks[t.dataset.sub][t.dataset.part] = t.value;
        const updated = recomputeStudent(stu);
        state.students[sIdx] = updated;
        state.selectedIndex = sIdx;
        saveStudents();
        const grpBadge = $(`#grpTot_${sIdx}`);
        const compGrp = (updated.groups || []).find((g) => g.key === (state.selectedGroup || "english"));
        if (grpBadge && compGrp) grpBadge.textContent = `${compGrp.group_100}% (${compGrp.grade})`;
        renderSelector();
        renderPreview();
        return;
      }

      // Subject-wise GK/M.Sc/Art/SUPW manual input
      if (t.classList.contains("subj-meta-input")) {
        const sIdx = Number(t.dataset.stuIdx);
        const stu = state.students[sIdx];
        if (!stu) return;
        stu[t.dataset.field] = t.value;
        state.students[sIdx] = recomputeStudent(stu);
        state.selectedIndex = sIdx;
        saveStudents();
        renderSelector();
        renderPreview();
        return;
      }

      const stu = state.students[state.selectedIndex];
      if (!stu) return;
      if (t.classList.contains("meta-input")) {
        stu[t.dataset.field] = t.value;
        state.students[state.selectedIndex] = recomputeStudent(stu);
        saveStudents();
        renderClassFilterOptions();
        renderAddedRosterBar();
        renderSelector();
        renderPreview();
      } else if (t.classList.contains("mark-input")) {
        stu.marks = stu.marks || {};
        stu.marks[t.dataset.sub] = stu.marks[t.dataset.sub] || { t1: "", t2: "", final: "" };
        stu.marks[t.dataset.sub][t.dataset.part] = t.value;
        const updated = recomputeStudent(stu);
        state.students[state.selectedIndex] = updated;
        saveStudents();
        const pctEl = $("#stuLivePct");
        if (pctEl) pctEl.textContent = `${updated.marks_percent}%`;
        // Sync auto-updated skills inputs if not manually overridden
        if (!updated.skills_manual) {
          $$(".skill-input").forEach((inp) => {
            const sk = updated.skills[Number(inp.dataset.skillIdx)];
            if (sk) inp.value = sk[inp.dataset.lang] || "";
          });
        }
        renderSelector();
        renderPreview();
      } else if (t.classList.contains("skill-input")) {
        const skIdx = Number(t.dataset.skillIdx);
        stu.skills_manual = true;
        if (stu.skills && stu.skills[skIdx]) {
          stu.skills[skIdx][t.dataset.lang] = t.value.toUpperCase();
        }
        state.students[state.selectedIndex] = recomputeStudent(stu);
        saveStudents();
        renderPreview();
      }
    });

    $("#studentEditorBody").addEventListener("change", (e) => {
      const t = e.target;
      if (!t.classList.contains("pe-tick-input")) return;
      const stu = state.students[state.selectedIndex];
      if (!stu) return;
      const pIdx = Number(t.dataset.peIdx);
      stu.personal_eval_manual = true;
      if (stu.personal_eval && stu.personal_eval[pIdx]) {
        stu.personal_eval[pIdx].ticks = Number(t.value) || 0;
      }
      state.students[state.selectedIndex] = recomputeStudent(stu);
      saveStudents();
      renderPreview();
    });

    $("#studentEditorBody").addEventListener("click", (e) => {
      if (e.target.id === "btnDeleteCurrentStu") {
        state.students.splice(state.selectedIndex, 1);
        renderAll();
      } else if (e.target.id === "btnResetSkillsAuto") {
        const stu = state.students[state.selectedIndex];
        if (!stu) return;
        stu.skills_manual = false;
        state.students[state.selectedIndex] = recomputeStudent(stu);
        renderAll();
        showToast("Skills synced automatically from English & Hindi marks.");
      } else if (e.target.id === "btnResetPeAuto") {
        const stu = state.students[state.selectedIndex];
        if (!stu) return;
        stu.personal_eval_manual = false;
        state.students[state.selectedIndex] = recomputeStudent(stu);
        renderAll();
        showToast("Personal evaluation synced automatically from marks %.");
      }
    });

    $("#btnAddStudent").addEventListener("click", () => {
      state.students.push(recomputeStudent({
        roll: state.students.length + 1,
        name: `STUDENT ${state.students.length + 1}`,
        folio: String(687 + state.students.length),
        std: "VII",
        house: "JORDAN",
        dob: "",
        father_name: "",
        mother_name: "",
        gk: "", art: "A1", supw: "A1", att: "", msc: "", height: "", weight: "",
        remarks: "",
        marks: createBlankMarks(),
      }));
      state.selectedIndex = state.students.length - 1;
      renderAll();
      showToast("Added new student.");
    });

    // Switcher & Export
    $("#studentSelect").addEventListener("change", (e) => {
      state.selectedIndex = Number(e.target.value) || 0;
      renderAddedRosterBar();
      renderEditor();
      renderPreview();
    });
    $("#btnPrevStudent").addEventListener("click", () => {
      if (!state.students.length) return;
      state.selectedIndex = (state.selectedIndex - 1 + state.students.length) % state.students.length;
      renderAddedRosterBar();
      renderSelector();
      renderEditor();
      renderPreview();
    });
    $("#btnNextStudent").addEventListener("click", () => {
      if (!state.students.length) return;
      state.selectedIndex = (state.selectedIndex + 1) % state.students.length;
      renderAddedRosterBar();
      renderSelector();
      renderEditor();
      renderPreview();
    });

    $("#btnDownloadCurrentPdf").addEventListener("click", () => {
      const stu = state.students[state.selectedIndex];
      if (!stu) return;
      const safe = (stu.name || "student").replace(/[^a-z0-9_-]+/gi, "_");
      exportPdf([stu], `marksheet_${stu.folio || "1"}_${safe}.pdf`);
    });
    $("#btnDownloadAllPdf").addEventListener("click", () => {
      exportPdf(state.students, "all_school_marksheets.pdf");
    });
    $("#btnPrintSheet").addEventListener("click", () => {
      if (!state.students.length) return;
      $("#printAllContainer").innerHTML = state.students
        .map((stu) => `<article class="bw-marksheet">${buildMarksheetHTML(stu)}</article>`)
        .join("");
      window.print();
    });
  }

  loadConfig();
  loadStudents();
  initAddStudentForm();
  bindEvents();
  window.addEventListener("resize", fitMarksheetToScreen);
  renderAll();
})();
