/* MarkForge — School B&W Marksheet Generator JS */

(() => {
  "use strict";

  const STORAGE_KEY = "bhs_marksheet_cfg_v1";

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

  const state = {
    students: [],
    selectedIndex: 0,
    activeStep: "upload",
    editMode: "student", // "student" | "subject"
    selectedGroup: localStorage.getItem("bhs_selected_group") || "english",
    selectedClassFilter: "",
    subjectSearchQuery: "",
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
        const entry = marksMap[sub.key] || { t1: 0, t2: 0, final: 0 };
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
    const personalEval = raw.personal_eval && raw.personal_eval.length
      ? raw.personal_eval
      : PERSONAL_EVAL_ROWS.map((trait) => ({ trait, ticks }));

    return {
      ...raw,
      groups,
      marks_percent: marksPercent,
      overall_grade: overallGrade,
      total_points: totalPts,
      overall_grade_point: `${overallGrade} - ${totalPts}`,
      skills,
      skills_manual: skillsManual,
      personal_eval: personalEval,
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
    renderClassFilterOptions();
    renderSelector();
    renderEditor();
    renderPreview();
  }

  function renderClassFilterOptions() {
    const sel = $("#classFilterSelect");
    if (!sel) return;
    const classes = Array.from(new Set(state.students.map((s) => (s.std || "").trim()).filter(Boolean))).sort();
    sel.innerHTML = `<option value="">All Classes</option>` +
      classes.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
    if (classes.includes(state.selectedClassFilter)) {
      sel.value = state.selectedClassFilter;
    } else {
      state.selectedClassFilter = "";
      sel.value = "";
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

  function renderEditor() {
    const body = $("#studentEditorBody");
    const isSubject = state.editMode === "subject";
    $("#subjectFilterBar").classList.toggle("hidden", !isSubject);
    $$(".mode-btn").forEach((b) => b.classList.toggle("active", b.dataset.editMode === state.editMode));

    if (!state.students.length) {
      body.innerHTML = `<p class="empty-note">Upload a file/photo or click <strong>Load Sample</strong> to edit student marks.</p>`;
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
        const entry = (stu.marks && stu.marks[sub.key]) || { t1: 0, t2: 0, final: 0 };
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

    body.innerHTML = `
      <div class="meta-edit-grid">
        <div class="field"><label>Name</label><input type="text" class="meta-input" data-field="name" value="${esc(stu.name)}" /></div>
        <div class="field"><label>Folio No.</label><input type="text" class="meta-input" data-field="folio" value="${esc(stu.folio)}" /></div>
        <div class="field"><label>Std</label><input type="text" class="meta-input" data-field="std" value="${esc(stu.std)}" /></div>
        <div class="field"><label>House</label><input type="text" class="meta-input" data-field="house" value="${esc(stu.house)}" /></div>
        <div class="field"><label>DOB</label><input type="text" class="meta-input" data-field="dob" value="${esc(stu.dob)}" /></div>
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
        const entry = (stu.marks && stu.marks[sub.key]) || { t1: 0, t2: 0, final: 0 };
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
    const isDesk = window.innerWidth >= 1024;
    if (isDesk && step === "preview") {
      $("#panel-upload").classList.remove("active");
      $("#panel-edit").classList.add("active");
      $("#panel-preview").classList.add("active");
      return;
    }
    $("#panel-upload").classList.toggle("active", step === "upload");
    $("#panel-edit").classList.toggle("active", step === "edit");
    $("#panel-preview").classList.toggle("active", step === "preview");
    if (step === "preview") {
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

  function bindEvents() {
    $$(".step-pill, .mob-nav-btn").forEach((b) => b.addEventListener("click", () => setStep(b.dataset.step)));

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
    $("#cfgExamTerm").addEventListener("change", (e) => {
      const term = e.target.value;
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
      saveConfig();
      renderEditor();
      renderPreview();
    });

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
        stu.marks[t.dataset.sub] = stu.marks[t.dataset.sub] || { t1: 0, t2: 0, final: 0 };
        stu.marks[t.dataset.sub][t.dataset.part] = t.value;
        const updated = recomputeStudent(stu);
        state.students[sIdx] = updated;
        state.selectedIndex = sIdx;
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
        renderSelector();
        renderPreview();
        return;
      }

      const stu = state.students[state.selectedIndex];
      if (!stu) return;
      if (t.classList.contains("meta-input")) {
        stu[t.dataset.field] = t.value;
        state.students[state.selectedIndex] = recomputeStudent(stu);
        renderClassFilterOptions();
        renderSelector();
        renderPreview();
      } else if (t.classList.contains("mark-input")) {
        stu.marks = stu.marks || {};
        stu.marks[t.dataset.sub] = stu.marks[t.dataset.sub] || { t1: 0, t2: 0, final: 0 };
        stu.marks[t.dataset.sub][t.dataset.part] = t.value;
        const updated = recomputeStudent(stu);
        state.students[state.selectedIndex] = updated;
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
        renderPreview();
      }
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
        renderEditor();
        renderPreview();
        showToast("Skills synced automatically from English & Hindi marks.");
      }
    });

    $("#btnAddStudent").addEventListener("click", () => {
      const blankMarks = {};
      for (const grp of SUBJECT_GROUPS) {
        for (const sub of grp.subjects) blankMarks[sub.key] = { t1: 15, t2: 15, final: 60 };
      }
      state.students.push(recomputeStudent({
        name: `STUDENT ${state.students.length + 1}`,
        folio: String(687 + state.students.length),
        std: "VII",
        house: "JORDAN",
        dob: "",
        father_name: "",
        mother_name: "",
        gk: "", art: "A1", supw: "A1", att: "", msc: "", height: "", weight: "",
        remarks: "",
        marks: blankMarks,
      }));
      state.selectedIndex = state.students.length - 1;
      renderAll();
      showToast("Added new student.");
    });

    // Switcher & Export
    $("#studentSelect").addEventListener("change", (e) => {
      state.selectedIndex = Number(e.target.value) || 0;
      renderEditor();
      renderPreview();
    });
    $("#btnPrevStudent").addEventListener("click", () => {
      if (!state.students.length) return;
      state.selectedIndex = (state.selectedIndex - 1 + state.students.length) % state.students.length;
      renderSelector();
      renderEditor();
      renderPreview();
    });
    $("#btnNextStudent").addEventListener("click", () => {
      if (!state.students.length) return;
      state.selectedIndex = (state.selectedIndex + 1) % state.students.length;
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
  bindEvents();
  window.addEventListener("resize", fitMarksheetToScreen);
  renderAll();
})();
