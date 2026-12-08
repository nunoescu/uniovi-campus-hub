(() => {
  'use strict';

  const E = window.CampusEvalCore;
  const D = window.CampusData;
  const STORAGE_KEY = 'campus_evaluations_v1';
  const HUB_KEY = 'campus_hub_v1';

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
  const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  let storage = {};
  try {
    storage = E.cleanEvaluations(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'));
  } catch (_) {
    storage = {};
  }

  function saveStorage() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(storage));
      window.dispatchEvent(new CustomEvent('campus-eval-updated'));
      if (window.CampusAuth && window.CampusAuth.pushUserData) {
        window.CampusAuth.pushUserData();
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  const folderMeta = {
    '00_Informacion': { icon: 'ℹ️', name: '00_Informacion', label: 'Guías e información', color: '#0284C7' },
    '01_Teoria': { icon: '📖', name: '01_Teoria', label: 'Teoría y apuntes', color: '#2563EB' },
    '02_Problemas': { icon: '✏️', name: '02_Problemas', label: 'Hojas de problemas', color: '#D97706' },
    '03_Practicas': { icon: '🔬', name: '03_Practicas', label: 'Prácticas de laboratorio', color: '#059669' },
    '04_Evaluacion': { icon: '🎯', name: '04_Evaluacion', label: 'Controles y evaluación', color: '#7C3AED' },
    '05_Trabajos': { icon: '📤', name: '05_Trabajos', label: 'Mis trabajos y entregas', color: '#10B981' },
    '06_Apuntes_propios': { icon: '📝', name: '06_Apuntes_propios', label: 'Apuntes propios', color: '#EC4899' },
    '99_Archivo': { icon: '🗄️', name: '99_Archivo', label: 'Archivo de cursos previos', color: '#64748B' }
  };

  const topicMeta = {
    '01_Cinematica': '01 · Cinemática',
    '02_Dinamica': '02 · Dinámica',
    '03_Energia': '03 · Energía',
    '04_Sistemas_de_particulas': '04 · Sistemas de partículas',
    '05_Fluidos': '05 · Fluidos'
  };

  const groupTypeLabels = {
    CE: 'Clases Expositivas (Teoría)',
    PA: 'Prácticas de Aula / Seminarios',
    TG: 'Tutorías Grupales',
    PL: 'Prácticas de Laboratorio'
  };

  const kindIcons = { Entrega: '📦', Examen: '🎯', Tarea: '📝', Trámite: '📑' };

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1).replace('.', ',') + ' MB';
  }

  function formatDue(dueStr) {
    if (!dueStr) return 'Sin fecha límite';
    const d = new Date(dueStr);
    if (!Number.isFinite(d.getTime())) return 'Sin fecha límite';
    const opts = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' };
    if (dueStr.includes('T')) { opts.hour = '2-digit'; opts.minute = '2-digit'; }
    return new Intl.DateTimeFormat('es-ES', opts).format(d);
  }

  function formatShortDue(dueStr) {
    if (!dueStr) return '';
    const d = new Date(dueStr);
    if (!Number.isFinite(d.getTime())) return '';
    return new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' }).format(d);
  }

  function relativeDue(dueStr, done) {
    if (done) return { cls: 'done', text: '✓ Completado', days: 9999 };
    if (!dueStr) return { cls: 'nodate', text: 'Sin plazo fijo', days: 999 };
    const now = new Date();
    const target = new Date(dueStr.includes('T') ? dueStr : dueStr + 'T23:59:59');
    if (!Number.isFinite(target.getTime())) return { cls: 'nodate', text: 'Sin plazo fijo', days: 999 };
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const targetDay = new Date(target.getFullYear(), target.getMonth(), target.getDate());
    const diffDays = Math.round((targetDay - todayStart) / 86400000);
    if (target < now && diffDays <= 0) {
      return {
        cls: 'overdue',
        text: diffDays === 0 ? 'Vence hoy' : 'Vencido hace ' + Math.abs(diffDays) + (Math.abs(diffDays) === 1 ? ' día' : ' días'),
        days: diffDays
      };
    }
    if (diffDays === 0) return { cls: 'today', text: '¡Vence hoy!', days: 0 };
    if (diffDays === 1) return { cls: 'today', text: '¡Mañana!', days: 1 };
    if (diffDays <= 7) return { cls: 'soon', text: 'En ' + diffDays + ' días', days: diffDays };
    return { cls: 'upcoming', text: 'En ' + diffDays + ' días', days: diffDays };
  }

  function fileUrl(r) {
    if (location.protocol === 'https:' && r.driveId) {
      return 'https://drive.google.com/file/d/' + encodeURIComponent(r.driveId) + '/view';
    }
    return window.CampusApp ? window.CampusApp.localURL(r.path) : r.path;
  }

  function getHubData() {
    const H = window.CampusHubCore;
    let raw = {};
    try { raw = JSON.parse(localStorage.getItem(HUB_KEY) || 'null') || {}; } catch (_) { raw = {}; }
    const cleaned = H && H.clean ? H.clean(raw) : { tasks: Array.isArray(raw.tasks) ? raw.tasks : [], history: [], procedures: {} };
    if (H && H.ensureDefaultTasks) {
      const ens = H.ensureDefaultTasks(cleaned.tasks);
      cleaned.tasks = ens.tasks;
    }
    return cleaned;
  }

  function saveHubData(hubData) {
    try {
      localStorage.setItem(HUB_KEY, JSON.stringify(hubData));
      window.dispatchEvent(new CustomEvent('campus-tasks-updated'));
      if (window.CampusAuth && window.CampusAuth.pushUserData) {
        window.CampusAuth.pushUserData();
      }
    } catch (_) {}
  }

  function getSubjectTasks(code) {
    const H = window.CampusHubCore;
    const hubData = getHubData();
    const list = (hubData.tasks || []).filter(t => t.subject === code);
    return H && H.sortTasks ? H.sortTasks(list) : list;
  }

  // Create Dialog
  const dialog = document.createElement('dialog');
  dialog.id = 'eval-dialog';
  dialog.setAttribute('closedby', 'any');
  dialog.setAttribute('aria-labelledby', 'eval-dialog-title');
  document.body.append(dialog);

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    dialog.addEventListener('click', (event) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const isInside = (
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width
      );
      if (!isInside) dialog.close();
    });
  }

  let activeSubject = null;
  let activeMode = 'ordinaria';
  let activeTab = 'eval'; // 'eval' | 'materials' | 'deadlines' | 'schedule'
  let activeMatFolder = ''; // '' (root of subject) | '01_Teoria' | '99_Archivo' | '99_Archivo/01_Cinematica' | '__all__'
  let matSearch = '';
  let showNewTaskForm = false;

  function findAnySubject(code) {
    const enrolled = (D.subjects || []).find(x => x.code === code);
    if (enrolled) return { ...enrolled, isRecognized: false };
    const rec = (D.recognition || []).find((x, i) => (x.code || ('R' + (i + 1))) === code);
    if (rec) {
      return {
        ...rec,
        code: rec.code || code,
        short: rec.short || rec.name,
        term: rec.term || 'annual',
        year: rec.year || 1,
        isRecognized: true
      };
    }
    return null;
  }

  function getSubjectData(code) {
    const subj = findAnySubject(code);
    const isRecognized = Boolean(subj && subj.isRecognized);
    const defaultData = D.evaluations?.[code];
    const saved = storage[code];
    const mode = saved?.mode || activeMode || 'ordinaria';

    let components = [];
    if (isRecognized) {
      const origList = Array.isArray(subj.originBreakdown) && subj.originBreakdown.length
        ? subj.originBreakdown
        : [{ id: 'orig1', name: subj.from || 'Asignatura de origen', weight: 100, score: subj.defaultGrade ?? 5.0 }];
      const savedList = saved && Array.isArray(saved.components) ? saved.components : [];
      const savedById = new Map(savedList.map(c => [c.id, c]));
      const customComps = savedList.filter(c => String(c.id).startsWith('custom-'));
      components = origList.map(c => ({
        id: c.id,
        name: c.name,
        weight: c.weight,
        score: savedById.has(c.id) && savedById.get(c.id).score !== null ? savedById.get(c.id).score : c.score
      })).concat(customComps);
    } else if (defaultData && defaultData[mode]) {
      const savedList = saved && saved.mode === mode && Array.isArray(saved.components) ? saved.components : [];
      const savedById = new Map(savedList.map(c => [c.id, c]));
      const customComps = savedList.filter(c => String(c.id).startsWith('custom-'));
      components = defaultData[mode].components.map(c => ({
        id: c.id,
        term: c.term,
        name: c.name,
        weight: c.weight,
        score: savedById.has(c.id) ? savedById.get(c.id).score : (c.score ?? null),
        minScore: c.minScore
      })).concat(customComps);
    } else if (saved && saved.components && saved.components.length > 0 && saved.mode === mode) {
      components = saved.components;
    } else {
      components = [
        { id: 'exam', name: 'Examen final', weight: 70, score: null, minScore: 4.0 },
        { id: 'continuous', name: 'Evaluación continua', weight: 30, score: null }
      ];
    }

    const completed = saved && typeof saved.completed === 'boolean'
      ? saved.completed
      : (isRecognized ? true : undefined);
    const finalGradeOverride = E.parseGrade(saved?.finalGradeOverride);

    return { mode, components, completed, finalGradeOverride, isRecognized };
  }

  function getSubjectGrade(code) {
    const subj = findAnySubject(code);
    const { components, completed, finalGradeOverride, isRecognized } = getSubjectData(code);
    const calc = E.calculateGrade(components);

    const hasOverride = finalGradeOverride !== null;
    const effectiveGrade = hasOverride
      ? finalGradeOverride
      : (calc.gradedWeight > 0 ? calc.finalGrade : (isRecognized && subj?.defaultGrade !== undefined ? E.parseGrade(subj.defaultGrade) : 0));
    const effectiveGradedWeight = hasOverride || (isRecognized && effectiveGrade !== null) ? 100 : calc.gradedWeight;
    const isComplete = hasOverride || isRecognized || calc.isComplete;
    const isCompleted = typeof completed === 'boolean'
      ? completed
      : Boolean(isRecognized);
    const passed = hasOverride ? (finalGradeOverride >= 5.0) : (isRecognized ? (effectiveGrade >= 5.0) : calc.passed);

    return {
      ...calc,
      gradedWeight: effectiveGradedWeight,
      currentWeightedScore: hasOverride ? finalGradeOverride : calc.currentWeightedScore,
      normalizedScore: hasOverride ? finalGradeOverride : calc.normalizedScore,
      isComplete,
      finalGrade: effectiveGrade ?? 0,
      passed,
      completed: isCompleted,
      finalGradeOverride,
      isRecognized,
      label: effectiveGradedWeight > 0 ? E.academicLabel(effectiveGrade) : 'Sin calificar',
      color: effectiveGradedWeight > 0 ? E.gradeColor(effectiveGrade) : 'neutral'
    };
  }

  function getAcademicSummary() {
    return E.computeAcademicSummary(D.subjects, D.recognition, storage, D.degreeTotalCredits || 240);
  }

  function setSubjectStatusAndGrade(code, completed, finalGradeVal) {
    const subj = findAnySubject(code);
    if (!subj) return null;
    const cur = getSubjectData(code);
    const nextCompleted = typeof completed === 'boolean' ? completed : (cur.completed ?? false);
    const parsedOverride = finalGradeVal === undefined
      ? cur.finalGradeOverride
      : E.parseGrade(finalGradeVal);

    const entry = {
      mode: cur.mode || 'ordinaria',
      components: cur.components,
      completed: nextCompleted,
      updatedAt: Date.now()
    };
    if (parsedOverride !== null) {
      entry.finalGradeOverride = parsedOverride;
    } else if (nextCompleted && !cur.isRecognized && E.calculateGrade(cur.components).gradedWeight === 0) {
      entry.finalGradeOverride = 5.0;
    }
    storage[code] = entry;
    saveStorage();
    const g = getSubjectGrade(code);
    window.dispatchEvent(new CustomEvent('campus-eval-updated', {
      detail: { subjectCode: code, grade: g }
    }));
    return g;
  }

  function renderEvalTab(s, colors, components, result, hasExtra, officialNotice) {
    const examItem = !s.isRecognized && result.finalGradeOverride === null
      ? components.find(c => (c.minScore || c.weight >= 50) && E.parseGrade(c.score) === null)
      : null;
    const rawPass = examItem ? E.requiredGrade(5.0, components, examItem.id) : null;
    const rawNotable = examItem ? E.requiredGrade(7.0, components, examItem.id) : null;
    const rawSobre = examItem ? E.requiredGrade(9.0, components, examItem.id) : null;
    const minReq = examItem?.minScore || 0;

    const formatNeeded = (rawVal) => {
      if (rawVal === null) return { text: 'No alcanzable', sub: 'Supera el 10 en el examen', cls: 'unreachable' };
      if (rawVal <= 0 && minReq <= 0) return { text: '¡Ya alcanzado!', sub: 'Con los puntos actuales', cls: 'achieved' };
      const effective = Math.max(rawVal, minReq);
      const isMinBound = rawVal < minReq;
      return {
        text: effective.toFixed(2) + ' / 10',
        sub: isMinBound ? 'Por nota mínima exigida (' + minReq + ')' : 'Nota necesaria en examen',
        cls: effective <= 5 ? 'easy' : effective <= 7.5 ? 'medium' : 'hard'
      };
    };

    const segColors = [colors.accent, '#0284C7', '#16A34A', '#D97706', '#7C3AED'];
    const weightBarSegments = components.map((c, idx) => {
      const col = segColors[idx % segColors.length];
      return `<div class="eval-wbar-seg" style="width:${Math.max(4, c.weight)}%;background:${col}" title="${esc(c.name)}: ${c.weight}%"></div>`;
    }).join('');
    const weightLegend = components.map((c, idx) => {
      const col = segColors[idx % segColors.length];
      return `<span class="eval-wlegend-item"><i style="background:${col}"></i><b>${c.weight}%</b> ${esc(c.name)}</span>`;
    }).join('');

    const hasTerms = components.some(c => c.term === 1) && components.some(c => c.term === 2);
    const termSummaryHtml = (() => {
      if (!hasTerms) return '';
      const calcGroup = (pred) => {
        const list = components.filter(pred);
        const totalW = list.reduce((a, c) => a + (c.weight || 0), 0);
        let gradedW = 0, pts = 0;
        for (const c of list) {
          const sc = E.parseGrade(c.score);
          if (sc !== null) { gradedW += (c.weight || 0); pts += sc * ((c.weight || 0) / 100); }
        }
        const over10 = totalW > 0 ? (pts / (totalW / 100)) : 0;
        const norm10 = gradedW > 0 ? (pts / (gradedW / 100)) : null;
        return { totalW, gradedW, pts, over10, norm10 };
      };
      const t1 = calcGroup(c => c.term === 1);
      const t2 = calcGroup(c => c.term === 2);
      const tc = calcGroup(c => c.term !== 1 && c.term !== 2);
      const totalPts = t1.pts + t2.pts + tc.pts;
      const totalGraded = t1.gradedW + t2.gradedW + tc.gradedW;
      return `
        <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:12px;">
          <div style="background:var(--panel-2,#F8FAFC);border:1px solid var(--line,#E2E8F0);border-radius:10px;padding:10px 12px;">
            <div style="font-size:11px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.03em;">1.er Cuatrimestre (${t1.totalW}%)</div>
            <div style="font-size:18px;font-weight:800;color:var(--ink);margin-top:2px;">${t1.gradedW > 0 ? t1.over10.toFixed(2) : '—'} <small style="font-size:11px;font-weight:600;color:var(--muted);">/ 10</small></div>
            <div style="font-size:11px;color:var(--muted);margin-top:2px;">${t1.gradedW > 0 ? 'Media eval.: ' + t1.norm10.toFixed(2) + ' · ' + Math.round(t1.gradedW / t1.totalW * 100) + '% calif.' : 'Sin calificar aún'}</div>
          </div>
          <div style="background:var(--panel-2,#F8FAFC);border:1px solid var(--line,#E2E8F0);border-radius:10px;padding:10px 12px;">
            <div style="font-size:11px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.03em;">2.º Cuatrimestre (${t2.totalW}%)</div>
            <div style="font-size:18px;font-weight:800;color:var(--ink);margin-top:2px;">${t2.gradedW > 0 ? t2.over10.toFixed(2) : '—'} <small style="font-size:11px;font-weight:600;color:var(--muted);">/ 10</small></div>
            <div style="font-size:11px;color:var(--muted);margin-top:2px;">${t2.gradedW > 0 ? 'Media eval.: ' + t2.norm10.toFixed(2) + ' · ' + Math.round(t2.gradedW / t2.totalW * 100) + '% calif.' : 'Sin calificar aún'}</div>
          </div>
          <div style="background:var(--panel-2,#F8FAFC);border:1px solid var(--line,#E2E8F0);border-radius:10px;padding:10px 12px;">
            <div style="font-size:11px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.03em;">${tc.totalW > 0 ? 'Nota Anual Global' : 'Media Anual (1S + 2S) / 2'}</div>
            <div style="font-size:18px;font-weight:800;color:${colors.accent};margin-top:2px;">${totalGraded > 0 ? totalPts.toFixed(2) : '—'} <small style="font-size:11px;font-weight:600;color:var(--muted);">/ 10</small></div>
            <div style="font-size:11px;color:var(--muted);margin-top:2px;">${tc.totalW > 0 ? t1.totalW + '% + ' + t2.totalW + '% + ' + tc.totalW + '% común' : 'Reparto 50% + 50%'}</div>
          </div>
        </div>`;
    })();

    let lastTermRendered = null;
    const componentsHtml = termSummaryHtml + components.map((c, idx) => {
      const scoreVal = E.parseGrade(c.score);
      const maxPts = (c.weight / 10).toFixed(1).replace('.0', '');
      const points = scoreVal !== null ? (scoreVal * (c.weight / 100)).toFixed(2) : '—';
      const isCustom = String(c.id).startsWith('custom-');
      const col = segColors[idx % segColors.length];
      let termHeader = '';
      const grpKey = (c.term === 1 || c.term === 2) ? c.term : 'common';
      if (hasTerms && grpKey !== lastTermRendered) {
        lastTermRendered = grpKey;
        const grpW = components.filter(x => ((x.term === 1 || x.term === 2) ? x.term : 'common') === grpKey).reduce((a, x) => a + (x.weight || 0), 0);
        const grpLabel = grpKey === 1 ? `📘 1.er Cuatrimestre (${grpW}% de la nota final)` : (grpKey === 2 ? `📗 2.º Cuatrimestre (${grpW}% de la nota final)` : `📌 Común a todo el curso (${grpW}% de la nota final)`);
        termHeader = `<div style="font-size:11.5px;font-weight:800;color:var(--muted);text-transform:uppercase;letter-spacing:.04em;margin:${idx === 0 ? '4px' : '14px'} 0 6px;padding-bottom:4px;border-bottom:1px solid var(--line,#E2E8F0);">${grpLabel}</div>`;
      }
      return termHeader + `
        <div class="eval-component-row ${scoreVal !== null ? 'is-graded' : ''}" data-comp-id="${esc(c.id)}" style="--comp-color:${col}">
          <div class="eval-comp-info">
            <div class="eval-comp-header">
              <span class="eval-comp-name">${esc(c.name)}</span>
              ${isCustom ? `<button type="button" class="eval-del-btn" data-eval-del-item="${esc(c.id)}" title="Eliminar este concepto">×</button>` : ''}
            </div>
            <div class="eval-comp-meta">
              <span class="eval-weight-tag" style="border-left:3px solid ${col}">Peso: ${c.weight}%</span>
              ${c.minScore ? `<span class="eval-min-tag">⚠️ Nota mín.: ${c.minScore}</span>` : ''}
            </div>
          </div>
          <div class="eval-comp-input-wrapper">
            <label for="score-${esc(c.id)}" class="sr-only">Nota de ${esc(c.name)}</label>
            <input
              id="score-${esc(c.id)}"
              type="text"
              inputmode="decimal"
              autocomplete="off"
              placeholder="0 – 10"
              class="eval-grade-input"
              data-comp-score="${esc(c.id)}"
              value="${scoreVal !== null ? scoreVal : ''}"
            >
          </div>
          <div class="eval-comp-points">
            <span>${points}</span>
            <small>de ${maxPts} pts</small>
          </div>
        </div>
      `;
    }).join('');

    const passInfo = examItem ? formatNeeded(rawPass) : null;
    const notInfo = examItem ? formatNeeded(rawNotable) : null;
    const sobInfo = examItem ? formatNeeded(rawSobre) : null;

    const resDocUrl = s.docPath && window.CampusApp ? window.CampusApp.localURL(s.docPath) : '';

    return `
      <div class="eval-tab-panel">
        <div class="eval-expediente-bar ${result.completed ? 'is-completed' : ''}">
          <div class="eval-exp-left">
            <span class="eval-card-kicker">ESTADO EN TU EXPEDIENTE (${s.credits} ECTS)</span>
            <div class="eval-exp-toggle-group" role="group" aria-label="Estado de la asignatura">
              <button type="button" class="eval-exp-status-btn ${!result.completed ? 'is-active' : ''}" data-eval-set-completed="false">
                ⏳ En curso
              </button>
              <button type="button" class="eval-exp-status-btn is-pass ${result.completed ? 'is-active' : ''}" data-eval-set-completed="true">
                ✅ Ya cursada / Superada
              </button>
            </div>
          </div>
          <div class="eval-exp-right">
            <label for="eval-final-override-input" class="eval-exp-grade-label">
              <span>Nota final directa (0–10)</span>
              <small>${result.finalGradeOverride !== null ? 'Fijada manualmente' : (s.isRecognized ? 'Media oficial ponderada' : 'Opcional (sobreescribe desglose)')}</small>
            </label>
            <div class="eval-exp-grade-control">
              <input
                id="eval-final-override-input"
                type="text"
                inputmode="decimal"
                autocomplete="off"
                placeholder="${result.gradedWeight > 0 ? result.finalGrade.toFixed(2) : 'Ej. 7.50'}"
                class="eval-grade-input eval-final-direct-input"
                data-final-grade-override
                value="${result.finalGradeOverride !== null ? result.finalGradeOverride : ''}"
              >
              ${result.finalGradeOverride !== null ? `<button type="button" class="button compact" data-clear-final-override title="Volver al cálculo por componentes">Auto</button>` : ''}
            </div>
          </div>
        </div>

        ${s.isRecognized ? `
          <div class="eval-notice-box eval-notice-recognized">
            <span>🏛️</span>
            <div style="flex:1">
              <strong>Asignatura reconocida oficialmente (${esc(s.unioviCode || '')} · ${s.credits} ECTS · ${esc(s.character || 'Formación Básica')}):</strong>
              Resolución de la Facultad de Ciencias de <b>29/09/2026</b> (<code>${esc(s.expediente || 'EXP-DEMO-001')}</code>). Procedencia: <b>${esc(s.from)}</b> en <b>${esc(s.origin)}</b>.
            </div>
            ${resDocUrl ? `<a class="button compact" href="${esc(resDocUrl)}" target="_blank" rel="noopener">Resolución PDF ↗</a>` : ''}
          </div>
        ` : `
          <div class="eval-toolbar-row">
            <div class="eval-mode-selector" role="tablist" aria-label="Convocatoria">
              <button type="button" class="eval-mode-btn" data-eval-mode="ordinaria" aria-pressed="${activeMode === 'ordinaria'}">
                Convocatoria Ordinaria
              </button>
              ${hasExtra ? `
                <button type="button" class="eval-mode-btn" data-eval-mode="extra" aria-pressed="${activeMode === 'extra'}">
                  Convocatoria Extraordinaria
                </button>
              ` : ''}
            </div>
            <span class="eval-toolbar-hint">Cálculo automático en tiempo real</span>
          </div>
        `}

        <div class="eval-wbar-card">
          <div class="eval-wbar-track">${weightBarSegments}</div>
          <div class="eval-wbar-legend">${weightLegend}</div>
        </div>

        <div class="eval-hero-grid">
          <div class="eval-result-card color-${result.color}">
            <div class="eval-score-header">
              <div>
                <span class="eval-card-kicker">${result.completed ? 'CALIFICACIÓN EN EXPEDIENTE' : (result.isComplete ? 'NOTA FINAL CALCULADA' : 'NOTA ACUMULADA ACTUAL')}</span>
                <div class="eval-score-main">
                  <span class="eval-score-number">${result.gradedWeight > 0 ? result.finalGrade.toFixed(2) : '—'}</span>
                  <span class="eval-score-total">/ 10</span>
                </div>
              </div>
              <span class="eval-status-pill status-pill-${result.color}">
                ${esc(result.label)}
              </span>
            </div>
            <div class="eval-progress-bar">
              <div class="eval-progress-fill fill-${result.color}" style="width:${Math.min(100, Math.max(0, (result.finalGrade / 10) * 100))}%"></div>
            </div>
            <div class="eval-score-details">
              <span>Estado: <b>${result.completed ? '✅ Superada (' + s.credits + ' ECTS)' : 'Evaluado ' + result.gradedWeight + '%'}</b></span>
              <span>Puntos: <b>${result.finalGrade.toFixed(2)} / 10</b></span>
            </div>
          </div>

          ${examItem ? `
            <div class="eval-simulator-box">
              <div class="eval-sim-header">
                <span class="eval-card-kicker">SIMULADOR DE OBJETIVO EN EXAMEN (${examItem.weight}%)</span>
                <strong>¿Qué nota necesitas en «${esc(examItem.name)}»?</strong>
              </div>
              <div class="eval-sim-targets">
                <div class="eval-sim-target ${passInfo.cls}">
                  <span class="sim-target-label">Aprobar (5,0)</span>
                  <strong class="sim-target-val">${passInfo.text}</strong>
                  <small>${passInfo.sub}</small>
                </div>
                <div class="eval-sim-target ${notInfo.cls}">
                  <span class="sim-target-label">Notable (7,0)</span>
                  <strong class="sim-target-val">${notInfo.text}</strong>
                  <small>${notInfo.sub}</small>
                </div>
                <div class="eval-sim-target ${sobInfo.cls}">
                  <span class="sim-target-label">Sobresaliente (9,0)</span>
                  <strong class="sim-target-val">${sobInfo.text}</strong>
                  <small>${sobInfo.sub}</small>
                </div>
              </div>
            </div>
          ` : `
            <div class="eval-simulator-box is-complete">
              <span class="eval-card-kicker">${result.completed ? 'CRÉDITOS CONSOLIDADOS EN EL GRADO' : 'EVALUACIÓN COMPLETA'}</span>
              <strong>${result.completed ? `Suma ${s.credits} ECTS superados a tu expediente (${((s.credits / (D.degreeTotalCredits || 240)) * 100).toFixed(1).replace('.', ',')}% de la carrera)` : 'Todos los bloques tienen calificación asignada'}</strong>
              <p style="margin:6px 0 0;font-size:13px;color:var(--muted)">${s.isRecognized ? 'Puedes ajustar las notas de origen o fijar otra calificación directa si deseas simular cambios en tu media.' : 'Puedes modificar cualquier nota o fijar la calificación final directamente arriba.'}</p>
            </div>
          `}
        </div>

        ${result.failedMinRequirement && result.finalGradeOverride === null ? `
          <div class="eval-notice-box eval-notice-warning">
            <span>⚠️</span>
            <div><strong>Requisito mínimo no alcanzado:</strong> ${esc(result.minRequirementNotice)}</div>
          </div>
        ` : ''}

        ${officialNotice ? `
          <div class="eval-notice-box eval-notice-info">
            <span>ℹ️</span>
            <div><strong>Criterio oficial de la guía docente:</strong> ${esc(officialNotice)}</div>
          </div>
        ` : ''}

        <div class="eval-components-section">
          <div class="eval-section-head">
            <h3>${s.isRecognized ? 'Asignaturas de origen reconocidas' : 'Desglose de calificaciones'}</h3>
            <div class="eval-actions-secondary">
              <button type="button" class="button compact" data-eval-add-item>+ Añadir concepto</button>
              <button type="button" class="button compact" data-eval-clear-scores>Borrar notas</button>
              <button type="button" class="text-button" data-eval-reset-criteria>Restablecer valores oficiales</button>
            </div>
          </div>
          <div class="eval-components-list" id="eval-components-container">
            ${componentsHtml}
          </div>
        </div>
      </div>
    `;
  }

  function renderMaterialsContent(s, catItems) {
    const driveId = D.connections?.driveFolderIds?.[s.code];
    const driveUrl = driveId ? 'https://drive.google.com/drive/folders/' + encodeURIComponent(driveId) : D.connections?.driveRootUrl;

    if (!catItems.length) {
      const termNames = { first: 'primer cuatrimestre', second: 'segundo cuatrimestre', annual: 'curso anual' };
      return `
        <div class="drive-empty-card">
          <div class="drive-empty-icon">📁</div>
          <h3>Carpeta lista para el ${termNames[s.term] || 'curso'}</h3>
          <p>Esta asignatura aún no tiene documentos PDF importados desde el Campus Virtual (los cursos del 2.º cuatrimestre se activan en enero/febrero).</p>
          <div class="drive-empty-actions">
            ${driveUrl ? `<a class="button primary" href="${esc(driveUrl)}" target="_blank" rel="noopener noreferrer">Abrir carpeta en Google Drive ↗</a>` : ''}
            <a class="button" href="${esc(D.connections.campusUrl)}" target="_blank" rel="noopener noreferrer">Ir al Campus Virtual ↗</a>
          </div>
        </div>
      `;
    }

    const q = norm(matSearch);
    const renderFileRow = (r) => {
      const sz = formatBytes(r.sizeBytes);
      const fileName = String(r.localFile || r.path || '').split('/').pop() || 'Documento.pdf';
      const extMatch = fileName.match(/\.([a-z0-9]+)$/i);
      const extTag = extMatch ? extMatch[1].toUpperCase() : 'PDF';
      const parts = String(r.targetFolder || '').split('/');
      const topInfo = folderMeta[parts[0]] || { icon: '📄', label: parts[0] };
      const subBadge = parts[0] === '99_Archivo' && parts[1]
        ? (topicMeta[parts[1]] || parts[1]) + (parts[2] ? ' · Curso ' + parts[2] : '')
        : topInfo.label;

      return `
        <article class="drive-file-card">
          <div class="drive-file-icon" aria-hidden="true">${esc(extTag)}</div>
          <div class="drive-file-info">
            <div class="drive-file-badges">
              <span class="drive-folder-tag">${topInfo.icon} ${esc(subBadge)}</span>
              ${sz ? `<span class="drive-size-tag">${esc(sz)}</span>` : ''}
            </div>
            <h4 class="drive-file-title">${esc(r.title)}</h4>
            <span class="drive-file-name" title="${esc(fileName)}">${esc(fileName)}</span>
          </div>
          <div class="drive-file-actions">
            ${r.exists
              ? `<a class="button compact primary" href="${esc(fileUrl(r))}" target="_blank" rel="noopener">Abrir ${esc(extTag)} ↗</a>`
              : `<span class="task-urgency-pill overdue">No local</span>`}
            ${r.sourceUrl
              ? `<a class="library-moodle-link" href="${esc(r.sourceUrl)}" target="_blank" rel="noopener noreferrer">Moodle ↗</a>`
              : ''}
          </div>
        </article>
      `;
    };

    // If user is searching or selected '__all__', show matching files directly
    if (q || activeMatFolder === '__all__') {
      const filtered = q
        ? catItems.filter(r => norm(r.title + ' ' + r.targetFolder + ' ' + (r.localFile || '')).includes(q))
        : catItems;
      return `
        <div class="drive-section">
          <div class="drive-section-header">
            <h4>${q ? `Resultados de búsqueda (${filtered.length})` : `Todos los archivos de ${esc(s.short)} (${filtered.length})`}</h4>
            ${activeMatFolder === '__all__' && !q ? `<button type="button" class="text-button" data-mat-folder="">← Volver a vista por carpetas</button>` : ''}
          </div>
          ${filtered.length
            ? `<div class="drive-files-grid">${filtered.map(renderFileRow).join('')}</div>`
            : `<div class="panel empty-state"><p>No hay archivos que coincidan con «${esc(matSearch)}».</p></div>`}
        </div>
      `;
    }

    // Root of subject: show top-level folders (00_Informacion, 01_Teoria, 02_Problemas, 03_Practicas, 04_Evaluacion, 99_Archivo)
    if (!activeMatFolder) {
      const topFolders = [...new Set(catItems.map(r => r.targetFolder.split('/')[0]))].sort();
      const folderCards = topFolders.map(fKey => {
        const items = catItems.filter(r => r.targetFolder.split('/')[0] === fKey);
        const bytes = items.reduce((acc, r) => acc + (Number(r.sizeBytes) || 0), 0);
        const info = folderMeta[fKey] || { icon: '📁', name: fKey, label: fKey, color: '#0066FF' };
        const subTopics = fKey === '99_Archivo'
          ? [...new Set(items.map(r => r.targetFolder.split('/')[1]).filter(Boolean))].length
          : 0;
        return `
          <button type="button" class="drive-folder-card" data-mat-folder="${esc(fKey)}" style="--folder-color:${info.color}">
            <div class="drive-folder-top">
              <span class="drive-folder-svg" aria-hidden="true">📁</span>
              <span class="drive-folder-count">${items.length} ${items.length === 1 ? 'archivo' : 'archivos'}</span>
            </div>
            <strong class="drive-folder-title">${esc(info.label)}</strong>
            <small class="drive-folder-sub">${esc(info.name)}${subTopics ? ` · ${subTopics} subcarpetas` : ''}${bytes ? ` · ${formatBytes(bytes)}` : ''}</small>
          </button>
        `;
      }).join('');

      return `
        <div class="drive-section">
          <div class="drive-section-header">
            <h4>Carpetas de la asignatura (${topFolders.length})</h4>
            <button type="button" class="text-button" data-mat-folder="__all__">Ver los ${catItems.length} PDFs juntos →</button>
          </div>
          <div class="drive-folders-grid">${folderCards}</div>
        </div>
      `;
    }

    // Inside 99_Archivo: check if it has topic subfolders (e.g. 01_Cinematica, 02_Dinamica...)
    if (activeMatFolder === '99_Archivo') {
      const archiveItems = catItems.filter(r => r.targetFolder.split('/')[0] === '99_Archivo');
      const topics = [...new Set(archiveItems.map(r => r.targetFolder.split('/')[1]).filter(Boolean))].sort();
      if (topics.length > 0) {
        const topicCards = topics.map(tKey => {
          const tItems = archiveItems.filter(r => r.targetFolder.split('/')[1] === tKey);
          const bytes = tItems.reduce((acc, r) => acc + (Number(r.sizeBytes) || 0), 0);
          const label = topicMeta[tKey] || tKey.replace(/_/g, ' ');
          return `
            <button type="button" class="drive-folder-card" data-mat-folder="99_Archivo/${esc(tKey)}" style="--folder-color:#64748B">
              <div class="drive-folder-top">
                <span class="drive-folder-svg" aria-hidden="true">📁</span>
                <span class="drive-folder-count">${tItems.length} ${tItems.length === 1 ? 'archivo' : 'archivos'}</span>
              </div>
              <strong class="drive-folder-title">${esc(label)}</strong>
              <small class="drive-folder-sub">99_Archivo/${esc(tKey)}${bytes ? ` · ${formatBytes(bytes)}` : ''}</small>
            </button>
          `;
        }).join('');
        return `
          <div class="drive-section">
            <div class="drive-section-header">
              <h4>Subcarpetas por tema en 99_Archivo (${topics.length})</h4>
              <button type="button" class="text-button" data-mat-folder="">⬅ Subir a carpetas de la asignatura</button>
            </div>
            <div class="drive-folders-grid">${topicCards}</div>
          </div>
        `;
      }
    }

    // Inside a specific folder (e.g. '01_Teoria' or '99_Archivo/01_Cinematica')
    const folderItems = catItems.filter(r => r.targetFolder === activeMatFolder || r.targetFolder.startsWith(activeMatFolder + '/'));
    const parentFolder = activeMatFolder.includes('/') ? activeMatFolder.split('/')[0] : '';
    const folderTitle = activeMatFolder.includes('/')
      ? (topicMeta[activeMatFolder.split('/')[1]] || activeMatFolder)
      : (folderMeta[activeMatFolder]?.label || activeMatFolder);

    return `
      <div class="drive-section">
        <div class="drive-section-header">
          <h4>📄 ${esc(folderTitle)} (${folderItems.length})</h4>
          <button type="button" class="text-button" data-mat-folder="${esc(parentFolder)}">⬅ Subir nivel</button>
        </div>
        <div class="drive-files-grid">
          ${folderItems.map(renderFileRow).join('')}
        </div>
      </div>
    `;
  }

  function renderMaterialsTab(s, catItems) {
    const driveId = D.connections?.driveFolderIds?.[s.code];
    const parts = activeMatFolder && activeMatFolder !== '__all__' ? activeMatFolder.split('/') : [];

    let breadcrumbsHtml = `
      <button type="button" class="drive-crumb ${!activeMatFolder ? 'is-current' : ''}" data-mat-folder="">
        📁 ${s.code} · ${esc(s.short)}
      </button>
    `;
    if (activeMatFolder === '__all__') {
      breadcrumbsHtml += `<span class="drive-crumb-sep">/</span><span class="drive-crumb is-current">Todos los archivos (${catItems.length})</span>`;
    } else if (parts.length > 0) {
      const topKey = parts[0];
      const topLabel = folderMeta[topKey]?.label || topKey;
      breadcrumbsHtml += `
        <span class="drive-crumb-sep">/</span>
        <button type="button" class="drive-crumb ${parts.length === 1 ? 'is-current' : ''}" data-mat-folder="${esc(topKey)}">
          ${esc(topLabel)}
        </button>
      `;
      if (parts.length > 1) {
        const subLabel = topicMeta[parts[1]] || parts[1];
        breadcrumbsHtml += `
          <span class="drive-crumb-sep">/</span>
          <span class="drive-crumb is-current">${esc(subLabel)}</span>
        `;
      }
    }

    return `
      <div class="eval-tab-panel">
        <div class="drive-explorer-bar">
          <nav class="drive-breadcrumbs" aria-label="Ruta de carpetas de la asignatura">
            ${breadcrumbsHtml}
          </nav>
          <div class="drive-explorer-actions">
            ${catItems.length ? `
              <input
                id="subject-mat-search"
                type="search"
                class="drive-search-input"
                placeholder="Buscar PDF en ${esc(s.short)}…"
                aria-label="Buscar PDF en esta asignatura"
                value="${esc(matSearch)}"
              >
            ` : ''}
            <button type="button" class="button compact" data-open-library-subject="${s.code}">Biblioteca ↗</button>
            ${driveId ? `<a class="button compact" href="https://drive.google.com/drive/folders/${encodeURIComponent(driveId)}" target="_blank" rel="noopener noreferrer">Google Drive ↗</a>` : ''}
          </div>
        </div>
        <div id="subject-materials-container">
          ${renderMaterialsContent(s, catItems)}
        </div>
      </div>
    `;
  }

  function renderWuolahTab(s, colors) {
    const wData = window.CampusWuolah?.subjects?.[s.code];
    if (!wData || !wData.documents || !wData.documents.length) {
      return `
        <div class="eval-tab-panel">
          <div class="panel empty-state" style="padding:32px 20px;text-align:center">
            <span style="font-size:36px;display:block;margin-bottom:12px">🎓</span>
            <p><strong>No se encontraron documentos en Wuolah para ${esc(s.name)}.</strong></p>
            <p style="margin-top:6px;color:var(--muted)">Ejecuta <code>python3 Gestion_y_Herramientas/sincronizacion_campus/revisar_wuolah.py</code> para refrescar los apuntes y exámenes.</p>
          </div>
        </div>
      `;
    }

    const docs = wData.documents;
    const exams = docs.filter(d => d.category === 'examenes');
    const exercises = docs.filter(d => d.category === 'ejercicios');
    const notes = docs.filter(d => d.category === 'apuntes');
    const others = docs.filter(d => d.category === 'otros');

    function renderDocCard(doc) {
      const prof = doc.teacher ? `Prof. ${esc(doc.teacher)}` : `Subido por ${esc(doc.author)}`;
      const pages = doc.numPages ? `${doc.numPages} pág.` : '';
      const dls = `${doc.downloads || 0} descargas`;
      const meta = [prof, pages, dls].filter(Boolean).join(' · ');

      let filesHtml = '';
      if (doc.files && doc.files.length > 1) {
        filesHtml = `
          <div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border-soft);display:flex;flex-direction:column;gap:4px">
            <small style="color:var(--muted);font-weight:600">Archivos incluidos (${doc.files.length}):</small>
            ${doc.files.map(f => `
              <a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer" style="font-size:12px;color:var(--primary);text-decoration:none;display:flex;align-items:center;gap:6px">
                📄 <span>${esc(f.title)}</span> <span style="color:var(--muted)">↗</span>
              </a>
            `).join('')}
          </div>
        `;
      }

      const mainUrl = doc.files && doc.files[0] ? doc.files[0].url : `https://wuolah.com/apuntes/${wData.slug}`;
      return `
        <article class="wuolah-doc-card" style="background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:14px 16px;display:flex;flex-direction:column;gap:6px">
          <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px">
            <div style="min-width:0">
              <h4 style="margin:0;font-size:14px;font-weight:600;color:var(--ink);white-space:normal;word-break:break-word">
                <a href="${esc(mainUrl)}" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:none">
                  ${esc(doc.title)}
                </a>
              </h4>
              <p style="margin:4px 0 0;font-size:12px;color:var(--muted)">${meta}</p>
            </div>
            <a class="button compact" href="${esc(mainUrl)}" target="_blank" rel="noopener noreferrer" style="flex-shrink:0;font-size:12px;font-weight:600">
              Ver / Descargar ↗
            </a>
          </div>
          ${filesHtml}
        </article>
      `;
    }

    return `
      <div class="eval-tab-panel">
        <div style="background:var(--surface-soft);border:1px solid var(--border);border-radius:12px;padding:12px 16px;margin-bottom:16px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
          <div>
            <strong style="color:var(--ink);font-size:14px">🎓 Catálogo Wuolah de ${esc(s.short)}</strong>
            <p style="margin:2px 0 0;font-size:12px;color:var(--muted)">
              ${docs.length} documentos indexados · ${exams.length} exámenes y controles resueltos disponibles.
            </p>
          </div>
          <div style="display:flex;gap:8px;align-items:center">
            <a class="button compact" href="https://wuolah.com/apuntes/${esc(wData.slug)}?communityId=45662" target="_blank" rel="noopener noreferrer">
              Abrir en Wuolah ↗
            </a>
          </div>
        </div>

        ${exams.length ? `
          <div style="margin-bottom:20px">
            <h3 style="font-size:15px;margin:0 0 10px;display:flex;align-items:center;gap:8px">
              <span>📝</span> <span>Exámenes, Parciales y Pruebas Anteriores (${exams.length})</span>
            </h3>
            <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(280px, 1fr));gap:10px">
              ${exams.map(renderDocCard).join('')}
            </div>
          </div>
        ` : ''}

        ${exercises.length ? `
          <div style="margin-bottom:20px">
            <h3 style="font-size:15px;margin:0 0 10px;display:flex;align-items:center;gap:8px">
              <span>✏️</span> <span>Ejercicios y Problemas Resueltos (${exercises.length})</span>
            </h3>
            <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(280px, 1fr));gap:10px">
              ${exercises.map(renderDocCard).join('')}
            </div>
          </div>
        ` : ''}

        ${notes.length ? `
          <div style="margin-bottom:20px">
            <h3 style="font-size:15px;margin:0 0 10px;display:flex;align-items:center;gap:8px">
              <span>📚</span> <span>Apuntes Completos y Formularios (${notes.length})</span>
            </h3>
            <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(280px, 1fr));gap:10px">
              ${notes.map(renderDocCard).join('')}
            </div>
          </div>
        ` : ''}

        ${others.length ? `
          <div style="margin-bottom:20px">
            <h3 style="font-size:15px;margin:0 0 10px;display:flex;align-items:center;gap:8px">
              <span>📁</span> <span>Otros Documentos (${others.length})</span>
            </h3>
            <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(280px, 1fr));gap:10px">
              ${others.map(renderDocCard).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderDeadlinesTab(s, colors, tasks) {
    const pending = tasks.filter(t => !t.done);
    const done = tasks.filter(t => t.done);
    const styleStr = `--subject-accent:${colors.accent};--subject-soft:${colors.soft};--subject-ink:${colors.ink};`;

    const renderCard = (t) => {
      const rel = relativeDue(t.due, t.done);
      return `
        <article class="task-card ${t.done ? 'is-done' : ''}" style="${styleStr}">
          <div class="task-check-wrap">
            <input type="checkbox" class="task-toggle" data-subject-task-done="${esc(t.id)}" ${t.done ? 'checked' : ''} aria-label="Completar ${esc(t.title)}">
          </div>
          <div class="task-body">
            <div class="task-badges">
              <span class="task-kind-badge">${kindIcons[t.kind] || '📌'} ${esc(t.kind || 'Tarea')}</span>
              <span class="task-urgency-pill ${rel.cls}">${esc(rel.text)}</span>
            </div>
            <h4 class="task-title">${esc(t.title)}</h4>
            ${t.notes ? `<p class="task-notes">${esc(t.notes)}</p>` : ''}
          </div>
          <div class="task-side">
            <span class="task-due-label ${rel.cls === 'overdue' ? 'overdue' : !t.due ? 'muted' : ''}">
              ${t.due ? '🗓️ ' + esc(formatDue(t.due)) : 'Sin fecha límite'}
            </span>
            <div class="task-actions">
              <button type="button" class="text-button danger" data-subject-task-del="${esc(t.id)}" aria-label="Eliminar ${esc(t.title)}">Eliminar</button>
            </div>
          </div>
        </article>
      `;
    };

    return `
      <div class="eval-tab-panel">
        <div class="eval-section-head">
          <div>
            <h3>Exámenes, controles y entregas de ${esc(s.short)}</h3>
            <p style="font-size:13px;color:var(--muted);margin-top:2px">${pending.length} pendientes · ${done.length} completados</p>
          </div>
          <div class="eval-actions-secondary">
            <button type="button" class="button compact primary" data-toggle-subject-task-form>
              ${showNewTaskForm ? 'Cancelar' : '+ Añadir plazo'}
            </button>
            <button type="button" class="button compact" data-filter-subject-deadlines="${s.code}">
              Ver en calendario de plazos ↗
            </button>
          </div>
        </div>

        ${showNewTaskForm ? `
          <form id="subject-inline-task-form" class="subject-inline-form">
            <h4>Nuevo plazo para ${s.code} · ${esc(s.name)}</h4>
            <div class="subject-inline-grid">
              <label>Título del examen, control o entrega
                <input name="title" required maxlength="300" placeholder="Ej.: Entrega Boletín Tema 2, Control parcial…">
              </label>
              <label>Tipo
                <select name="kind">
                  <option value="Entrega">📦 Entrega</option>
                  <option value="Examen">🎯 Examen / Control</option>
                  <option value="Tarea">📝 Tarea</option>
                </select>
              </label>
              <label>Fecha y hora límite
                <input name="due" type="datetime-local">
              </label>
            </div>
            <label>Notas, aula o instrucciones
              <input name="notes" maxlength="1000" placeholder="Aula, enlace de entrega o detalles…">
            </label>
            <div class="subject-inline-actions">
              <button type="submit" class="button compact primary">Guardar en ${esc(s.short)}</button>
              <button type="button" class="button compact" data-toggle-subject-task-form>Cancelar</button>
            </div>
          </form>
        ` : ''}

        ${tasks.length ? `
          <div class="tasks-grid">
            ${tasks.map(renderCard).join('')}
          </div>
        ` : `
          <div class="panel empty-state">
            <p><strong>No hay plazos registrados para esta asignatura.</strong></p>
            <p style="margin-top:6px">Pulsa en «+ Añadir plazo» para registrar una entrega, control o tarea.</p>
          </div>
        `}
      </div>
    `;
  }

  function renderScheduleTab(s, colors, overview) {
    const groupsMap = overview.availableGroups || {};
    const groupTypes = Object.keys(groupsMap);

    const groupSelectorsHtml = groupTypes.length ? groupTypes.map(type => {
      const items = groupsMap[type] || [];
      const siesGroup = D.assignedGroups?.[s.code]?.[type] || (type + '1');
      const selected = overview.selectedGroups?.[type] || siesGroup;
      const isConfirmed = overview.confirmed?.[s.code + ':' + type] && overview.confirmed[s.code + ':' + type] === selected;
      return `
        <div class="subject-group-selector-card">
          <div class="sgs-head">
            <span class="sgs-badge">${esc(type)}</span>
            <strong>${esc(groupTypeLabels[type] || ('Grupo ' + type))}</strong>
          </div>
          <label class="sgs-select-label">
            <span class="sr-only">Seleccionar grupo ${esc(type)}</span>
            <select data-group-subject="${s.code}" data-group-type="${esc(type)}">
              <option value="all" ${selected === 'all' ? 'selected' : ''}>Todos los grupos (${items.length} alternativas)</option>
              ${items.map(g => {
                const stat = (overview.groupStats || []).find(x => x.group === g);
                const info = stat ? ` · Aula ${stat.rooms.join('/')} (${stat.hours} h)` : '';
                const siesTag = g === siesGroup ? ' [oficial SIES]' : '';
                return `<option value="${esc(g)}" ${selected === g ? 'selected' : ''}>${esc(g)}${esc(info)}${siesTag}</option>`;
              }).join('')}
            </select>
          </label>
          <label class="group-confirm">
            <input type="checkbox" data-confirm-subject="${s.code}" data-confirm-type="${esc(type)}" ${isConfirmed ? 'checked' : ''}>
            Asignación confirmada por mí
          </label>
        </div>
      `;
    }).join('') : '<p>No hay grupos transcritos para esta asignatura.</p>';

    const statsCardsHtml = (overview.groupStats || []).map(st => `
      <div class="subject-gstat-pill ${st.isSelected ? 'is-selected' : ''}">
        <div class="gstat-top">
          <strong>${esc(st.group)}</strong>
          ${st.isConfirmed ? '<span class="gstat-tag confirmed">✓ Oficial SIES</span>' : st.isSelected ? '<span class="gstat-tag active">Activo</span>' : ''}
        </div>
        <span class="gstat-room">🏫 Aula ${esc(st.rooms.join(', ') || '—')}</span>
        <small>${st.hours} h totales · ${st.sessions} sesiones</small>
      </div>
    `).join('');

    const upcomingHtml = (overview.upcomingSessions || []).length ? overview.upcomingSessions.map(ev => `
      <div class="subject-session-row">
        <div class="ss-date">
          <strong>${esc(ev.dateShort)}</strong>
          <span>${ev.start}–${ev.end}</span>
        </div>
        <div class="ss-meta">
          <span class="ss-group-badge">${esc(ev.group)}</span>
          <span class="ss-room">🏫 Aula <b>${esc(ev.room)}</b></span>
        </div>
        <a class="button compact" href="${esc(ev.sourceUrl)}" target="_blank" rel="noopener">PDF pág. ${ev.page} ↗</a>
      </div>
    `).join('') : '<p class="footnote">No hay sesiones próximas con los filtros actuales.</p>';

    return `
      <div class="eval-tab-panel">
        <div class="eval-section-head">
          <div>
            <h3>Tus grupos asignados en ${esc(s.short)}</h3>
            <p style="font-size:13px;color:var(--muted);margin-top:2px">Sincronizados con tu horario individualizado oficial SIES (estudiante@uniovi.es).</p>
          </div>
          <button type="button" class="button compact primary" data-subject-calendar="${s.code}">
            🗓️ Ver en horario semanal →
          </button>
        </div>

        <div class="subject-groups-selector-grid">
          ${groupSelectorsHtml}
        </div>

        <div class="subject-schedule-block">
          <h4>Aulas y horas oficiales por grupo</h4>
          <div class="subject-gstats-grid">
            ${statsCardsHtml}
          </div>
        </div>

        <div class="subject-schedule-block">
          <h4>Próximas sesiones en el calendario</h4>
          <div class="subject-sessions-list">
            ${upcomingHtml}
          </div>
        </div>
      </div>
    `;
  }

  function renderDialog(code, mode, tab) {
    const isNewSubject = code && code !== activeSubject;
    activeSubject = code || activeSubject;
    if (isNewSubject) {
      activeMode = mode || 'ordinaria';
      activeTab = tab || 'eval';
      activeMatFolder = '';
      matSearch = '';
      showNewTaskForm = false;
    } else {
      if (mode) activeMode = mode;
      if (tab) activeTab = tab;
    }

    const s = findAnySubject(activeSubject);
    if (!s) return;
    if (s.isRecognized) activeTab = 'eval';

    const colors = D.subjectColors?.[activeSubject] || D.recognitionColors?.[activeSubject] || { accent: '#059669', soft: '#ECFDF5', ink: '#065F46' };
    const defaultData = D.evaluations?.[activeSubject];
    const { components } = getSubjectData(activeSubject);
    const result = getSubjectGrade(activeSubject);
    const hasExtra = !!defaultData?.extra;
    const officialNotice = defaultData?.[activeMode]?.notice || '';

    const overview = !s.isRecognized && window.CampusApp && window.CampusApp.getSubjectOverview
      ? window.CampusApp.getSubjectOverview(activeSubject)
      : { mainRoom: s.year === 1 ? 'B02' : 'S02', mainCeGroup: 'CE1', activeGroupsList: ['CE1'], availableGroups: {}, groupStats: [], upcomingSessions: [], totalSessions: 0 };

    const catItems = (window.CampusCatalog || []).filter(r => r.subject === activeSubject);
    const catBytes = catItems.reduce((acc, r) => acc + (Number(r.sizeBytes) || 0), 0);
    const tasks = getSubjectTasks(activeSubject);
    const pendingTasks = tasks.filter(t => !t.done);
    const nextTask = pendingTasks.find(t => t.due) || pendingTasks[0];
    const driveId = D.connections?.driveFolderIds?.[activeSubject];
    const termNames = { first: 'Primer cuatrimestre', second: 'Segundo cuatrimestre', annual: 'Anual' };
    const wData = window.CampusWuolah?.subjects?.[activeSubject];
    const wuolahExamsCount = wData?.stats?.exams || 0;
    const resDocUrl = s.docPath && window.CampusApp ? window.CampusApp.localURL(s.docPath) : '';

    let tabBodyHtml = '';
    if (activeTab === 'materials') {
      tabBodyHtml = renderMaterialsTab(s, catItems);
    } else if (activeTab === 'deadlines') {
      tabBodyHtml = renderDeadlinesTab(s, colors, tasks);
    } else if (activeTab === 'schedule') {
      tabBodyHtml = renderScheduleTab(s, colors, overview);
    } else if (activeTab === 'wuolah') {
      tabBodyHtml = renderWuolahTab(s, colors);
    } else {
      tabBodyHtml = renderEvalTab(s, colors, components, result, hasExtra, officialNotice);
    }

    dialog.innerHTML = `
      <div class="eval-container" style="--subject-accent:${colors.accent};--subject-soft:${colors.soft};--subject-ink:${colors.ink}">
        <header class="subject-modal-hero">
          <div class="subject-modal-top">
            <div class="subject-modal-identity">
              <span class="subject-modal-code">${esc(s.code)}</span>
              <div class="subject-modal-title-wrap">
                <div class="subject-modal-pills">
                  <span class="smodal-pill accent">${s.year}.º curso</span>
                  <span class="smodal-pill">${termNames[s.term] || ''}</span>
                  <span class="smodal-pill">${s.credits} ECTS</span>
                  ${s.isRecognized
                    ? `<span class="smodal-pill">🏛️ Reconocida (${esc(s.origin)})</span>`
                    : `<span class="smodal-pill">🏫 Aula ${esc(overview.mainRoom)} (${esc(overview.mainCeGroup)})</span>`}
                  ${result.completed ? `<span class="smodal-pill" style="background:#DCFCE7;border-color:#86EFAC;color:#14532D">✅ Superada · ${result.finalGrade.toFixed(2)}</span>` : ''}
                </div>
                <h2 id="eval-dialog-title">${esc(s.name)}</h2>
              </div>
            </div>
            <div class="subject-modal-header-actions">
              ${!s.isRecognized ? `<button type="button" class="button compact" data-subject-calendar="${s.code}" title="Ver en el horario de clases">🗓️ Horario</button>` : ''}
              ${resDocUrl ? `<a class="button compact" href="${esc(resDocUrl)}" target="_blank" rel="noopener">📄 Resolución ↗</a>` : ''}
              ${driveId ? `<a class="button compact" href="https://drive.google.com/drive/folders/${encodeURIComponent(driveId)}" target="_blank" rel="noopener noreferrer" title="Abrir carpeta en Google Drive">📁 Drive ↗</a>` : ''}
              <button type="button" class="icon-button" data-eval-close aria-label="Cerrar ventana">×</button>
            </div>
          </div>

          ${!s.isRecognized ? `
            <div class="subject-modal-kpis">
              <button type="button" class="smodal-kpi ${activeTab === 'eval' ? 'is-active' : ''}" data-subject-tab-btn="eval">
                <span class="kpi-top"><span>🎯 Evaluación</span><span class="kpi-dot"></span></span>
                <strong class="kpi-val">${result.gradedWeight > 0 ? result.finalGrade.toFixed(2) + ' / 10' : (components[0]?.weight || 70) + '% / ' + (100 - (components[0]?.weight || 70)) + '%'}</strong>
                <small class="kpi-sub">${esc(result.completed ? '✅ Ya cursada · ' + result.label : (result.gradedWeight > 0 ? result.label + ' (' + result.gradedWeight + '% eval.)' : 'Calculadora y simulador'))}</small>
              </button>
              <button type="button" class="smodal-kpi ${activeTab === 'materials' ? 'is-active' : ''}" data-subject-tab-btn="materials">
                <span class="kpi-top"><span>📁 Materiales Drive</span><span class="kpi-dot"></span></span>
                <strong class="kpi-val">${catItems.length} ${catItems.length === 1 ? 'archivo' : 'archivos'}</strong>
                <small class="kpi-sub">${catItems.length ? formatBytes(catBytes) + ' por carpetas' : 'Apertura en 2.º cuat.'}</small>
              </button>
              <button type="button" class="smodal-kpi ${activeTab === 'deadlines' ? 'is-active' : ''}" data-subject-tab-btn="deadlines">
                <span class="kpi-top"><span>⏳ Plazos y exámenes</span><span class="kpi-dot"></span></span>
                <strong class="kpi-val">${pendingTasks.length} ${pendingTasks.length === 1 ? 'pendiente' : 'pendientes'}</strong>
                <small class="kpi-sub">${nextTask ? 'Próx.: ' + esc(formatShortDue(nextTask.due) || nextTask.title) : 'Todo al día'}</small>
              </button>
              <button type="button" class="smodal-kpi ${activeTab === 'schedule' ? 'is-active' : ''}" data-subject-tab-btn="schedule">
                <span class="kpi-top"><span>🗓️ Aulas y grupos</span><span class="kpi-dot"></span></span>
                <strong class="kpi-val">Aula ${esc(overview.mainRoom)}</strong>
                <small class="kpi-sub">Grupos: ${esc(overview.activeGroupsList.join(' · '))}</small>
              </button>
            </div>

            <nav class="subject-modal-tabs" role="tablist" aria-label="Secciones de la asignatura">
              <button type="button" class="subject-modal-tab" role="tab" data-subject-tab-btn="eval" aria-selected="${activeTab === 'eval'}">
                🎯 Evaluación y notas
              </button>
              <button type="button" class="subject-modal-tab" role="tab" data-subject-tab-btn="materials" aria-selected="${activeTab === 'materials'}">
                📁 Carpetas y PDFs <span class="smodal-tab-count">${catItems.length}</span>
              </button>
              <button type="button" class="subject-modal-tab" role="tab" data-subject-tab-btn="deadlines" aria-selected="${activeTab === 'deadlines'}">
                ⏳ Plazos y exámenes <span class="smodal-tab-count">${pendingTasks.length}</span>
              </button>
              <button type="button" class="subject-modal-tab" role="tab" data-subject-tab-btn="schedule" aria-selected="${activeTab === 'schedule'}">
                🗓️ Horario y grupos
              </button>
              <button type="button" class="subject-modal-tab" role="tab" data-subject-tab-btn="wuolah" aria-selected="${activeTab === 'wuolah'}">
                🎓 Wuolah <span class="smodal-tab-count">${wuolahExamsCount}</span>
              </button>
            </nav>
          ` : `
            <nav class="subject-modal-tabs" role="tablist" aria-label="Secciones de la asignatura">
              <button type="button" class="subject-modal-tab" role="tab" data-subject-tab-btn="eval" aria-selected="true">
                🏛️ Expediente y reconocimiento oficial (${s.credits} ECTS)
              </button>
            </nav>
          `}
        </header>

        <div class="eval-body">
          ${tabBodyHtml}
        </div>

        <footer class="eval-footer">
          <span class="eval-footer-meta">${esc(s.code)} · ${esc(s.name)} · ${s.isRecognized ? 'Reconocimiento de créditos (' + esc(s.expediente || 'EXP-DEMO-001') + ')' : 'Curso 2026–2027'}</span>
          <button type="button" class="button primary" data-eval-close>Listo</button>
        </footer>
      </div>
    `;

    if (!dialog.open) {
      dialog.showModal();
    }
  }

  function updateGradeLive(rerender = false) {
    if (!activeSubject) return;
    const cur = getSubjectData(activeSubject);
    const { components } = cur;
    const inputs = dialog.querySelectorAll('[data-comp-score]');

    inputs.forEach(input => {
      const compId = input.dataset.compScore;
      const comp = components.find(c => c.id === compId);
      if (comp) {
        const raw = String(input.value || '').trim();
        const parsed = raw === '' ? null : E.parseGrade(raw);
        comp.score = parsed;
        const row = input.closest('.eval-component-row');
        if (row) {
          row.classList.toggle('is-graded', parsed !== null);
          const ptsEl = row.querySelector('.eval-comp-points span');
          if (ptsEl) ptsEl.textContent = parsed !== null ? (parsed * (comp.weight / 100)).toFixed(2) : '—';
        }
      }
    });

    const overrideInput = dialog.querySelector('[data-final-grade-override]');
    const nextOverride = overrideInput ? (String(overrideInput.value || '').trim() === '' ? null : E.parseGrade(overrideInput.value)) : cur.finalGradeOverride;

    const entry = {
      mode: activeMode,
      components,
      updatedAt: Date.now()
    };
    if (typeof cur.completed === 'boolean') entry.completed = cur.completed;
    if (nextOverride !== null) {
      entry.finalGradeOverride = nextOverride;
      if (nextOverride >= 5.0 && entry.completed === undefined) {
        entry.completed = true;
      }
    }
    storage[activeSubject] = entry;
    saveStorage();

    if (rerender) {
      renderDialog(activeSubject, activeMode, 'eval');
    }

    window.dispatchEvent(new CustomEvent('campus-eval-updated', {
      detail: { subjectCode: activeSubject, grade: getSubjectGrade(activeSubject) }
    }));
  }

  // Event Listeners inside Modal
  dialog.addEventListener('input', e => {
    if (e.target.hasAttribute('data-comp-score') || e.target.hasAttribute('data-final-grade-override')) {
      updateGradeLive(false);
    }
    if (e.target.id === 'subject-mat-search') {
      matSearch = e.target.value;
      const s = D.subjects.find(x => x.code === activeSubject);
      const catItems = (window.CampusCatalog || []).filter(r => r.subject === activeSubject);
      const container = dialog.querySelector('#subject-materials-container');
      if (s && container) {
        container.innerHTML = renderMaterialsContent(s, catItems);
      }
    }
  });

  dialog.addEventListener('change', e => {
    if (e.target.hasAttribute('data-comp-score') || e.target.hasAttribute('data-final-grade-override')) {
      updateGradeLive(true);
    }
    if (e.target.dataset.subjectTaskDone) {
      const taskId = e.target.dataset.subjectTaskDone;
      const hubData = getHubData();
      const t = (hubData.tasks || []).find(x => x.id === taskId);
      if (t) {
        t.done = e.target.checked;
        saveHubData(hubData);
        renderDialog(activeSubject, activeMode, 'deadlines');
      }
    }
    if (e.target.dataset.groupSubject || e.target.dataset.confirmSubject) {
      setTimeout(() => {
        if (dialog.open && activeSubject) {
          renderDialog(activeSubject, activeMode, 'schedule');
        }
      }, 10);
    }
  });

  dialog.addEventListener('submit', e => {
    if (e.target.id === 'subject-inline-task-form') {
      e.preventDefault();
      const form = new FormData(e.target);
      const title = String(form.get('title') || '').trim();
      if (!title) return;
      const hubData = getHubData();
      hubData.tasks.push({
        id: crypto.randomUUID(),
        title,
        subject: activeSubject,
        kind: String(form.get('kind') || 'Entrega'),
        due: String(form.get('due') || ''),
        notes: String(form.get('notes') || '').trim(),
        done: false
      });
      const H = window.CampusHubCore;
      const cleaned = H && H.clean ? H.clean(hubData) : hubData;
      saveHubData(cleaned);
      showNewTaskForm = false;
      renderDialog(activeSubject, activeMode, 'deadlines');
    }
  });

  dialog.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;

    if (b.hasAttribute('data-eval-close')) {
      dialog.close();
      return;
    }

    if (b.dataset.subjectTabBtn) {
      activeTab = b.dataset.subjectTabBtn;
      renderDialog(activeSubject, activeMode, activeTab);
      return;
    }

    if (b.dataset.evalSetCompleted !== undefined) {
      const wantCompleted = b.dataset.evalSetCompleted === 'true';
      const cur = getSubjectData(activeSubject);
      let nextOverride = cur.finalGradeOverride;
      if (wantCompleted && !cur.isRecognized && nextOverride === null && E.calculateGrade(cur.components).gradedWeight === 0) {
        const asked = prompt('Introduce la calificación final obtenida (0–10):', '6.5');
        if (asked === null) return;
        nextOverride = E.parseGrade(asked) ?? 5.0;
      }
      setSubjectStatusAndGrade(activeSubject, wantCompleted, nextOverride);
      renderDialog(activeSubject, activeMode, 'eval');
      return;
    }

    if (b.hasAttribute('data-clear-final-override')) {
      const cur = getSubjectData(activeSubject);
      setSubjectStatusAndGrade(activeSubject, cur.completed, null);
      renderDialog(activeSubject, activeMode, 'eval');
      return;
    }

    if (b.dataset.matFolder !== undefined) {
      activeMatFolder = b.dataset.matFolder;
      matSearch = '';
      renderDialog(activeSubject, activeMode, 'materials');
      return;
    }

    if (b.dataset.openLibrarySubject) {
      const code = b.dataset.openLibrarySubject;
      dialog.close();
      window.dispatchEvent(new CustomEvent('campus-open-library-subject', { detail: code }));
      return;
    }

    if (b.hasAttribute('data-toggle-subject-task-form')) {
      showNewTaskForm = !showNewTaskForm;
      renderDialog(activeSubject, activeMode, 'deadlines');
      return;
    }

    if (b.dataset.subjectTaskDel) {
      const taskId = b.dataset.subjectTaskDel;
      const hubData = getHubData();
      const t = (hubData.tasks || []).find(x => x.id === taskId);
      if (t && confirm('¿Eliminar «' + t.title + '»?')) {
        hubData.tasks = hubData.tasks.filter(x => x.id !== taskId);
        saveHubData(hubData);
        renderDialog(activeSubject, activeMode, 'deadlines');
      }
      return;
    }

    if (b.dataset.evalMode) {
      activeMode = b.dataset.evalMode;
      if (storage[activeSubject]) {
        storage[activeSubject].mode = activeMode;
        saveStorage();
      }
      renderDialog(activeSubject, activeMode, 'eval');
      return;
    }

    if (b.dataset.evalDelItem) {
      const delId = b.dataset.evalDelItem;
      const cur = getSubjectData(activeSubject);
      const nextComps = cur.components.filter(c => c.id !== delId);
      const entry = { mode: activeMode, components: nextComps, updatedAt: Date.now() };
      if (typeof cur.completed === 'boolean') entry.completed = cur.completed;
      if (cur.finalGradeOverride !== null) entry.finalGradeOverride = cur.finalGradeOverride;
      storage[activeSubject] = entry;
      saveStorage();
      renderDialog(activeSubject, activeMode, 'eval');
      window.dispatchEvent(new CustomEvent('campus-eval-updated', {
        detail: { subjectCode: activeSubject, grade: getSubjectGrade(activeSubject) }
      }));
      return;
    }

    if (b.hasAttribute('data-eval-clear-scores')) {
      const cur = getSubjectData(activeSubject);
      cur.components.forEach(c => { c.score = null; });
      const entry = { mode: activeMode, components: cur.components, updatedAt: Date.now() };
      if (typeof cur.completed === 'boolean') entry.completed = cur.completed;
      storage[activeSubject] = entry;
      saveStorage();
      renderDialog(activeSubject, activeMode, 'eval');
      window.dispatchEvent(new CustomEvent('campus-eval-updated', {
        detail: { subjectCode: activeSubject, grade: getSubjectGrade(activeSubject) }
      }));
      return;
    }

    if (b.hasAttribute('data-eval-reset-criteria')) {
      delete storage[activeSubject];
      saveStorage();
      renderDialog(activeSubject, activeMode, 'eval');
      window.dispatchEvent(new CustomEvent('campus-eval-updated', {
        detail: { subjectCode: activeSubject, grade: getSubjectGrade(activeSubject) }
      }));
      return;
    }

    if (b.hasAttribute('data-eval-add-item')) {
      const name = prompt('Nombre del nuevo concepto (ej. Control adicional, Bonus, etc.):', 'Tarea adicional');
      if (!name || !name.trim()) return;
      const weightStr = prompt('Porcentaje sobre el total (%):', '10');
      const weight = Math.max(0, Math.min(100, parseFloat(weightStr) || 0));
      const cur = getSubjectData(activeSubject);
      cur.components.push({
        id: 'custom-' + Date.now(),
        name: name.trim(),
        weight: weight,
        score: null
      });
      const entry = { mode: activeMode, components: cur.components, updatedAt: Date.now() };
      if (typeof cur.completed === 'boolean') entry.completed = cur.completed;
      if (cur.finalGradeOverride !== null) entry.finalGradeOverride = cur.finalGradeOverride;
      storage[activeSubject] = entry;
      saveStorage();
      renderDialog(activeSubject, activeMode, 'eval');
      window.dispatchEvent(new CustomEvent('campus-eval-updated', {
        detail: { subjectCode: activeSubject, grade: getSubjectGrade(activeSubject) }
      }));
    }
  });

  window.addEventListener('campus-evaluations-updated', () => {
    try {
      storage = E.cleanEvaluations(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'));
    } catch (_) {}
    window.dispatchEvent(new CustomEvent('campus-eval-updated'));
  });

  // Global triggers for opening subject modal
  document.addEventListener('click', e => {
    const otherAction = e.target.closest('button:not([data-subject-eval]), a, input');
    if (otherAction) return;

    const trigger = e.target.closest('[data-subject-eval]');
    if (trigger) {
      const code = trigger.dataset.subjectEval;
      const tab = trigger.dataset.subjectTab || 'eval';
      if (code) {
        renderDialog(code, null, tab);
      }
    }
  });

  window.CampusEval = {
    openEvaluation: (code, mode, tab) => renderDialog(code, mode, tab),
    getSubjectGrade,
    getAcademicSummary,
    setSubjectStatusAndGrade,
    getAllEvaluations: () => storage
  };
})();


