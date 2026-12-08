(() => {
  'use strict';

  const DCore = window.CampusDeadlinesCore;
  const D = window.CampusData;
  const H = window.CampusHubCore;
  const key = 'campus_hub_v1';

  const $ = selector => document.querySelector(selector);
  const esc = str => String(str ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  const kindIcons = {
    'Entrega': '📦',
    'Examen': '🎯',
    'Tarea': '📝',
    'Trámite': '📑'
  };

  const courseById = Object.fromEntries(D.subjects.map(s => [s.code, s]));
  const subjectName = code => courseById[code]?.name || 'General';

  function subjectStyle() {
    return '--subject-accent:#0066FF;--subject-soft:#EBF3FF;--subject-ink:#003D99;';
  }

  // Default demo deadlines to preload the calendar with sample milestones
  const officialDefaults = [
    {
        "id": "demo-al-t1",
        "title": "Entrega Tarea 1: Matrices y Sistemas",
        "subject": "03",
        "kind": "Entrega",
        "due": "2026-10-16T23:55",
        "done": true,
        "notes": "Entrega individual en PDF en el Campus Virtual (2.5% de la nota final)."
    },
    {
        "id": "demo-inf-p1",
        "title": "Práctica 1 (PL2 · Python): Fundamentos y bucles",
        "subject": "07",
        "kind": "Entrega",
        "due": "2026-10-21T23:55",
        "done": true,
        "notes": "Notebook .ipynb entregado en Moodle (10% de la nota final)."
    },
    {
        "id": "demo-fe-c1",
        "title": "1.er Control de Seminario: Fund. Electromagnetismo",
        "subject": "04",
        "kind": "Examen",
        "due": "2026-11-05T10:00",
        "done": true,
        "notes": "Control en aula B02 (PA1 · 10% de la nota final)."
    },
    {
        "id": "demo-cdi-c1",
        "title": "Control de problemas 1S: Cálculo Dif. e Integral",
        "subject": "01",
        "kind": "Examen",
        "due": "2026-11-12T09:00",
        "done": true,
        "notes": "Prueba de derivación y series en PA1 (10% de la nota final)."
    },
    {
        "id": "demo-al-mid",
        "title": "Control Intermedio: Álgebra Lineal",
        "subject": "03",
        "kind": "Examen",
        "due": "2026-11-19T09:00",
        "done": true,
        "notes": "Control de Bloques 1 y 2 en PA1 (20% de la nota final)."
    },
    {
        "id": "demo-fm-tracker",
        "title": "Entrega Trabajo Grupal Tracker: Fund. Mecánica",
        "subject": "05",
        "kind": "Entrega",
        "due": "2026-11-30T23:55",
        "done": true,
        "notes": "Fichero .trz y vídeo explicativo de análisis de trayectorias (15%)."
    },
    {
        "id": "demo-fe-tg4",
        "title": "4.ª Tutoría Grupal (TG3): Fund. Electromagnetismo",
        "subject": "04",
        "kind": "Examen",
        "due": "2026-12-10T13:00",
        "done": false,
        "notes": "Resolución evaluable de ejercicios de campo magnético en equipo (Aula S02)."
    },
    {
        "id": "demo-fe-c3",
        "title": "3.er Control de Seminario: Fund. Electromagnetismo",
        "subject": "04",
        "kind": "Examen",
        "due": "2026-12-16T10:00",
        "done": false,
        "notes": "Tercer y último control de seminario en Aula B02 (10% de la nota final)."
    },
    {
        "id": "demo-inf-p4",
        "title": "Práctica 4 (PL2 · Python): Simulación física",
        "subject": "07",
        "kind": "Entrega",
        "due": "2026-12-18T23:55",
        "done": false,
        "notes": "Entrega final de simulación numérica en Python (10% de la nota)."
    },
    {
        "id": "demo-exam-fm",
        "title": "Examen Ordinario: Fundamentos de Mecánica",
        "subject": "05",
        "kind": "Examen",
        "due": "2026-12-21T09:30",
        "done": false,
        "notes": "Convocatoria ordinaria 1S (70% de la nota final)."
    },
    {
        "id": "demo-al-t4",
        "title": "Entrega Tarea 4: Autovalores y Diagonalización",
        "subject": "03",
        "kind": "Entrega",
        "due": "2026-12-22T23:55",
        "done": false,
        "notes": "Última tarea del Campus Virtual (2.5% de la nota final)."
    },
    {
        "id": "demo-exam-cdi1",
        "title": "Examen Parcial 1: Cálculo Diferencial e Integral",
        "subject": "01",
        "kind": "Examen",
        "due": "2027-01-14T09:30",
        "done": false,
        "notes": "Primer parcial oficial de la asignatura anual (35% de la nota, mín. 3.5)."
    },
    {
        "id": "demo-exam-inf",
        "title": "Examen Práctico Ordinario: Informática Aplicada",
        "subject": "07",
        "kind": "Examen",
        "due": "2027-01-15T10:00",
        "done": false,
        "notes": "Examen en laboratorio de informática con Python (50%, mín. 4.0)."
    },
    {
        "id": "demo-exam-fe",
        "title": "Examen Ordinario: Fund. de Electromagnetismo",
        "subject": "04",
        "kind": "Examen",
        "due": "2027-01-18T09:30",
        "done": false,
        "notes": "Convocatoria ordinaria 1S (60% de la nota final)."
    },
    {
        "id": "demo-exam-al",
        "title": "Examen Ordinario: Álgebra Lineal",
        "subject": "03",
        "kind": "Examen",
        "due": "2027-01-22T09:30",
        "done": false,
        "notes": "Convocatoria ordinaria 1S (70%, nota mínima 4.0)."
    },
    {
        "id": "demo-exam-trlf",
        "title": "Examen Ordinario: Relatividad y Leyes Físicas",
        "subject": "08",
        "kind": "Examen",
        "due": "2027-05-14T09:30",
        "done": false,
        "notes": "Convocatoria ordinaria 2S (70%, mín. 4.0)."
    },
    {
        "id": "demo-exam-cdi2",
        "title": "Examen Parcial 2 / Final: Cálculo Dif. e Integral",
        "subject": "01",
        "kind": "Examen",
        "due": "2027-05-18T09:30",
        "done": false,
        "notes": "Segundo parcial / final de la asignatura anual (35%, mín. 3.5)."
    },
    {
        "id": "demo-exam-fex",
        "title": "Prueba Práctica Final: Física Experimental I",
        "subject": "02",
        "kind": "Examen",
        "due": "2027-05-20T10:00",
        "done": false,
        "notes": "Examen práctico en Laboratorio de Física L01 (30%, mín. 4.0)."
    },
    {
        "id": "demo-exam-qfis",
        "title": "Examen Ordinario: Química para Físicos",
        "subject": "10",
        "kind": "Examen",
        "due": "2027-05-24T09:30",
        "done": false,
        "notes": "Convocatoria ordinaria 2S (65%, mín. 4.0)."
    },
    {
        "id": "demo-exam-ffm",
        "title": "Examen Ordinario: Fundamentos de Física Moderna",
        "subject": "09",
        "kind": "Examen",
        "due": "2027-05-28T09:30",
        "done": false,
        "notes": "Convocatoria ordinaria 2S (70%, mín. 4.0)."
    }
];

  function getHubData() {
    let rawTasksCount = null;
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || 'null');
      if (parsed && Array.isArray(parsed.tasks)) rawTasksCount = parsed.tasks.length;
    } catch (_) {}

    let data;
    try {
      data = H.clean(JSON.parse(localStorage.getItem(key) || 'null'));
    } catch (_) {
      data = H.clean({});
    }

    // Exclusions belong in officialDefaults, never in the user's saved tasks.
    let modified = rawTasksCount !== null && Array.isArray(data.tasks) && data.tasks.length !== rawTasksCount;

    if (H.ensureDefaultTasks && Array.isArray(data.tasks)) {
      const ensured = H.ensureDefaultTasks(data.tasks);
      data.tasks = ensured.tasks;
      if (ensured.modified) modified = true;
    } else if (H.dedupTaskList && Array.isArray(data.tasks)) {
      const before = data.tasks.length;
      data.tasks = H.dedupTaskList(data.tasks).filter(t => t && t.id !== 'edafi-exp-tg' && t.id !== 'termo-exp-pa1');
      if (data.tasks.length !== before) modified = true;
    }

    // Migrate corrected official dates (e.g. QF 2nd year on 21/05/2027 instead of QM 3rd year on 13/05/2027)
    for (const t of (data.tasks || [])) {
      if (t.id === 'exam-qm-ord' && t.due === '2027-05-13T09:30') {
        t.due = '2027-05-21T09:30';
        t.notes = 'Convocatoria ordinaria 2S oficial (Facultad de Ciencias, QF 2.º curso). Examen final escrito 70%.';
        modified = true;
      }
      if (t.id === 'tracker-encuesta' && !t.done && officialDefaults.length > 0) {
        t.done = true;
        modified = true;
      }
    }

    // Merge official defaults if missing
    const taskIds = new Set((data.tasks || []).map(t => t.id));
    for (const def of officialDefaults) {
      if (!taskIds.has(def.id)) {
        data.tasks.push({ ...def, done: def.done === true });
        modified = true;
      }
    }
    if (modified) {
      saveHubData(data, false);
    }
    return data;
  }

  function saveHubData(data, notify = true) {
    try {
      localStorage.setItem(key, JSON.stringify(data));
      if (notify) {
        window.dispatchEvent(new CustomEvent('campus-tasks-updated'));
      }
      if (window.CampusAuth && window.CampusAuth.pushUserData) {
        window.CampusAuth.pushUserData();
      }
      setTimeout(() => syncDeadlinesToMac(false), 50);
      return true;
    } catch (e) {
      return false;
    }
  }

  // Calendar state
  const state = {
    date: new Date(2026, 8, 17), // Sept 2026 initial month (or current)
    view: localStorage.getItem('campus_deadlines_view') === 'agenda' ? 'agenda' : 'month',
    subject: 'all',
    kind: 'all',
    status: 'all',
    search: '',
    editingId: null
  };

  // Adjust initial date to active semester if outside 2026-2027
  const now = new Date();
  if (now >= new Date(2026, 8, 1) && now <= new Date(2027, 7, 31)) {
    state.date = new Date(now.getFullYear(), now.getMonth(), 1);
  } else {
    state.date = new Date(2026, 8, 1);
  }

  function formatMonthTitle(d) {
    return new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' }).format(d);
  }

  function formatFullDate(dateStr) {
    const d = DCore.parseDate(dateStr);
    if (!d) return 'Sin fecha';
    const hasTime = dateStr.includes('T');
    const opts = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' };
    if (hasTime) {
      opts.hour = '2-digit';
      opts.minute = '2-digit';
    }
    return new Intl.DateTimeFormat('es-ES', opts).format(d);
  }

  function navigateToSubject(subjectCode) {
    if (!subjectCode || !courseById[subjectCode]) return;
    location.hash = '#asignaturas';
    setTimeout(() => {
      const card = document.querySelector(`[data-subject-eval="${subjectCode}"]`);
      if (card) {
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        card.style.outline = '3px solid var(--subject-accent)';
        card.style.boxShadow = '0 0 16px rgba(0, 102, 255, 0.3)';
        setTimeout(() => {
          card.style.outline = '';
          card.style.boxShadow = '';
        }, 2200);
      }
    }, 150);
  }

  function renderBento(tasks) {
    const now = new Date();
    const pendingTasks = tasks.filter(t => !t.done && t.due);
    
    // Sort pending by due date ascending
    const sortedPending = [...pendingTasks].sort((a, b) => a.due.localeCompare(b.due));
    const nextUrgent = sortedPending[0];
    const urgentInfo = nextUrgent ? DCore.daysRemaining(nextUrgent.due, now) : null;
    
    const examsCount = tasks.filter(t => t.kind === 'Examen').length;
    const deliveriesCount = tasks.filter(t => t.kind === 'Entrega' && !t.done).length;
    const completedCount = tasks.filter(t => t.done).length;
    const totalCount = tasks.length;
    const percentDone = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

    return `
      <div class="deadlines-bento">
        <article class="stat-card ${urgentInfo ? 'urgent-stat' : ''}">
          <div class="stat-top">
            <span>Próximo vencimiento</span>
            <span data-icon="clock"></span>
          </div>
          <div class="stat-main" style="font-size: 20px;">
            ${nextUrgent ? esc(urgentInfo.text) : 'Todo al día'}
          </div>
          <div class="stat-sub" title="${nextUrgent ? esc(nextUrgent.title) : ''}">
            ${nextUrgent ? `${kindIcons[nextUrgent.kind] || ''} ${esc(nextUrgent.title)}` : 'No hay plazos pendientes'}
          </div>
        </article>

        <article class="stat-card">
          <div class="stat-top">
            <span>Entregas de trabajos</span>
            <span>📦</span>
          </div>
          <div class="stat-main">${deliveriesCount}</div>
          <div class="stat-sub">Pendientes de entrega</div>
        </article>

        <article class="stat-card">
          <div class="stat-top">
            <span>Exámenes y convocatorias</span>
            <span>🎯</span>
          </div>
          <div class="stat-main">${examsCount}</div>
          <div class="stat-sub">Parciales y oficiales</div>
        </article>

        <article class="stat-card">
          <div class="stat-top">
            <span>Progreso global</span>
            <span data-icon="check"></span>
          </div>
          <div class="stat-main">${percentDone}%</div>
          <div class="stat-sub">${completedCount} de ${totalCount} hitos completados</div>
        </article>
      </div>
    `;
  }

  function renderMonthView(filteredTasks) {
    const year = state.date.getFullYear();
    const month = state.date.getMonth();
    const days = DCore.monthCalendarDays(year, month);
    const visibleForMonth = (state.status === 'all' && state.kind === 'all')
      ? filteredTasks.filter(t => !(t.done && t.kind === 'Trámite'))
      : filteredTasks;
    const grouped = DCore.groupDeadlinesByDate(visibleForMonth);
    const todayStr = DCore.dateKey(new Date());

    const dayNames = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

    let html = `
      <div class="deadlines-month-container">
        <div class="deadlines-month-header">
          ${dayNames.map(name => `<div>${name}</div>`).join('')}
        </div>
        <div class="deadlines-month-grid">
    `;

    for (const day of days) {
      const dayTasks = grouped[day.date] || [];
      const isToday = day.date === todayStr;
      const cellClasses = [
        'deadlines-day-cell',
        !day.isCurrentMonth ? 'outside-month' : '',
        day.isWeekend ? 'weekend' : '',
        isToday ? 'is-today' : ''
      ].filter(Boolean).join(' ');

      html += `
        <div class="${cellClasses}" data-day-cell="${day.date}">
          <div class="deadlines-day-top">
            <button class="deadlines-day-number" data-add-date="${day.date}" title="Añadir plazo en esta fecha">
              ${day.dayNumber}
            </button>
            <button class="deadlines-add-mini-btn" data-add-date="${day.date}" title="Nuevo plazo">+</button>
          </div>
          <div class="deadlines-items-list">
      `;

      for (const t of dayTasks) {
        const icon = kindIcons[t.kind] || '📌';
        const isDone = t.done === true;
        const urgency = DCore.urgencyClass(t.due, isDone);
        const timePart = t.due.includes('T') ? t.due.split('T')[1].slice(0, 5) : '';
        const subBadge = t.subject ? `<b>${esc(t.subject)}</b> · ` : '';
        const pillClasses = [
          'deadline-pill',
          isDone ? 'is-done' : '',
          urgency === 'overdue' ? 'is-overdue' : ''
        ].filter(Boolean).join(' ');

        html += `
          <button class="${pillClasses}" style="${subjectStyle(t.subject)}" data-open-task="${esc(t.id)}" title="${esc(t.title)} (${esc(t.kind)} · ${esc(subjectName(t.subject))})">
            <div class="deadline-pill-top">
              <span class="deadline-pill-kind">${icon} ${subBadge}${esc(t.kind)}</span>
              ${timePart ? `<span class="deadline-pill-time">${timePart}</span>` : ''}
            </div>
            <div class="deadline-pill-title">${esc(t.title)}</div>
          </button>
        `;
      }

      html += `
          </div>
        </div>
      `;
    }

    html += `
        </div>
      </div>
    `;
    return html;
  }

  function renderAgendaView(filteredTasks) {
    if (!filteredTasks.length) {
      return '<p class="empty-state">No hay plazos ni exámenes que coincidan con los filtros seleccionados.</p>';
    }

    const now = new Date();
    // Sort chronologically by due date, no-date items at the end
    const sorted = [...filteredTasks].sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));

    const overdue = [];
    const thisWeek = [];
    const upcoming = [];
    const done = [];

    for (const t of sorted) {
      if (t.done) {
        done.push(t);
        continue;
      }
      const u = DCore.urgencyClass(t.due, false, now);
      if (u === 'overdue') overdue.push(t);
      else if (u === 'today' || u === 'week') thisWeek.push(t);
      else upcoming.push(t);
    }

    function renderGroup(title, items, customClass = '') {
      if (!items.length) return '';
      return `
        <div class="deadlines-group-section">
          <h3 class="deadlines-group-title ${customClass}">
            ${title} <span>(${items.length})</span>
          </h3>
          ${items.map(t => renderCard(t)).join('')}
        </div>
      `;
    }

    function renderCard(t) {
      const icon = kindIcons[t.kind] || '📌';
      const isDone = t.done === true;
      const urgency = DCore.urgencyClass(t.due, isDone, now);
      const remaining = DCore.daysRemaining(t.due, now);
      const subName = subjectName(t.subject);

      return `
        <article class="deadline-card ${isDone ? 'is-done' : ''}" style="${subjectStyle(t.subject)}">
          <div class="deadline-card-stripe"></div>
          <div class="deadline-card-body">
            <div class="deadline-card-left">
              <input type="checkbox" class="deadline-card-checkbox" data-toggle-done="${esc(t.id)}" ${isDone ? 'checked' : ''} aria-label="Marcar como completado">
              <div class="deadline-card-info">
                <div class="deadline-card-badges">
                  ${t.subject ? `<button class="badge-subject" data-goto-subject="${esc(t.subject)}" title="Ver asignatura ${esc(subName)} en el catálogo">${esc(subName)} ↗</button>` : `<span class="badge-subject">General</span>`}
                  <span class="badge-kind">${icon} ${esc(t.kind)}</span>
                  ${t.due && !isDone ? `<span class="badge-urgency ${urgency}">${esc(remaining.text)}</span>` : ''}
                  ${isDone ? `<span class="badge-urgency done">✓ Completado</span>` : ''}
                </div>
                <div class="deadline-card-title">${esc(t.title)}</div>
                ${t.notes ? `<div class="deadline-card-notes">${esc(t.notes)}</div>` : ''}
              </div>
            </div>
            <div class="deadline-card-right">
              <div class="deadline-card-date">
                ${t.due ? esc(formatFullDate(t.due)) : '<span style="color:var(--muted)">Sin fecha</span>'}
              </div>
              <div class="deadline-card-actions">
                ${t.subject ? `<button class="text-button" data-goto-subject="${esc(t.subject)}" style="font-weight:600;">Ver asignatura ↗</button>` : ''}
                <button class="button compact" data-edit-deadline="${esc(t.id)}">Editar</button>
                <button class="text-button" data-delete-deadline="${esc(t.id)}" style="color:#B91C1C">Eliminar</button>
              </div>
            </div>
          </div>
        </article>
      `;
    }

    return `
      <div class="deadlines-agenda-view">
        ${renderGroup('⚠️ Plazos vencidos pendientes', overdue, 'overdue-title')}
        ${renderGroup('⏳ Vencen próximamente (esta semana)', thisWeek, 'week-title')}
        ${renderGroup('📅 Próximos plazos y exámenes', upcoming)}
        ${renderGroup('✅ Hitos completados', done)}
      </div>
    `;
  }

  function renderDeadlines() {
    const container = $('#screen-plazos');
    if (!container) return;

    const data = getHubData();
    const allTasks = data.tasks || [];
    const filtered = DCore.filterDeadlines(allTasks, {
      subject: state.subject,
      kind: state.kind,
      status: state.status,
      search: state.search
    });

    const monthTitle = formatMonthTitle(state.date);

    container.innerHTML = `
      ${renderBento(allTasks)}

      <div class="deadlines-toolbar">
        <div class="nav-group">
          <button class="icon-button" id="deadline-prev" aria-label="Mes anterior"><span data-icon="left"></span></button>
          <button class="icon-button" id="deadline-next" aria-label="Mes siguiente"><span data-icon="right"></span></button>
          <h2>${monthTitle.charAt(0).toUpperCase() + monthTitle.slice(1)}</h2>
          <button class="button compact" id="deadline-today">Hoy</button>
        </div>

        <div class="view-group">
          <div class="segmented" aria-label="Vista de plazos">
            <button id="deadline-view-month" class="${state.view === 'month' ? 'active' : ''}" aria-pressed="${state.view === 'month'}">Mes</button>
            <button id="deadline-view-agenda" class="${state.view === 'agenda' ? 'active' : ''}" aria-pressed="${state.view === 'agenda'}">Agenda</button>
          </div>
          <button class="button primary" id="deadline-new-btn"><span data-icon="clock"></span>+ Nuevo plazo o examen</button>
          <button class="button mac-cal-btn" id="deadline-mac-sync-btn" title="Suscribir automáticamente Plazos y Exámenes en el Calendario del Mac en color Azul Universidad (#0066FF)">🍎 Suscribir en Calendario del Mac</button>
          <button class="button secondary compact" id="deadline-export-btn" title="Descargar archivo .ics para Apple Calendar / Google Calendar">Exportar .ics</button>
        </div>
      </div>

      <div id="deadline-mac-feedback" class="deadline-mac-feedback" hidden></div>

      <div class="deadlines-filterbar">
        <label>
          <span class="sr-only">Asignatura</span>
          <select id="deadline-filter-subject" aria-label="Filtrar por asignatura">
            <option value="all">Todas las asignaturas</option>
            ${D.subjects.map(s => `<option value="${s.code}" ${state.subject === s.code ? 'selected' : ''}>${s.code} · ${esc(s.name)}</option>`).join('')}
          </select>
        </label>

        <label>
          <span class="sr-only">Tipo</span>
          <select id="deadline-filter-kind" aria-label="Filtrar por tipo">
            <option value="all" ${state.kind === 'all' ? 'selected' : ''}>Todos los tipos</option>
            <option value="Entrega" ${state.kind === 'Entrega' ? 'selected' : ''}>📦 Entregas de trabajos</option>
            <option value="Examen" ${state.kind === 'Examen' ? 'selected' : ''}>🎯 Exámenes y parciales</option>
            <option value="Tarea" ${state.kind === 'Tarea' ? 'selected' : ''}>📝 Tareas y ejercicios</option>
            <option value="Trámite" ${state.kind === 'Trámite' ? 'selected' : ''}>📑 Trámites e hitos</option>
          </select>
        </label>

        <label>
          <span class="sr-only">Estado</span>
          <select id="deadline-filter-status" aria-label="Filtrar por estado">
            <option value="all" ${state.status === 'all' ? 'selected' : ''}>Todos los estados</option>
            <option value="pending" ${state.status === 'pending' ? 'selected' : ''}>Solo pendientes</option>
            <option value="done" ${state.status === 'done' ? 'selected' : ''}>Solo completados</option>
          </select>
        </label>

        <label>
          <span class="sr-only">Buscar</span>
          <input type="search" id="deadline-search" placeholder="Buscar por título o notas…" value="${esc(state.search)}" aria-label="Buscar plazos">
        </label>
      </div>

      <div id="deadlines-view-container">
        ${state.view === 'month' ? renderMonthView(filtered) : renderAgendaView(filtered)}
      </div>
    `;

    // Hydrate icons within deadlines screen
    container.querySelectorAll('[data-icon]').forEach(el => {
      const name = el.dataset.icon;
      if (name === 'left') el.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="m14 6-6 6 6 6"/></svg>';
      if (name === 'right') el.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="m10 6 6 6-6 6"/></svg>';
      if (name === 'clock') el.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
      if (name === 'check') el.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="m8 12 3 3 5-6M8 3v2h8V3"/></svg>';
    });
  }

  function getModalTargets() {
    const dialog = document.getElementById('detail-dialog') || document.getElementById('hub-dialog');
    if (!dialog) return null;
    if (!dialog.querySelector('#dialog-body')) {
      dialog.innerHTML = `
        <div class="dialog-top">
          <h2 id="dialog-title"></h2>
          <button class="icon-button" id="close-dialog" aria-label="Cerrar detalle">×</button>
        </div>
        <div id="dialog-body"></div>
      `;
      const closeBtn = dialog.querySelector('#close-dialog');
      if (closeBtn) closeBtn.onclick = () => dialog.close();
    }
    return {
      dialog,
      titleEl: dialog.querySelector('#dialog-title'),
      bodyEl: dialog.querySelector('#dialog-body')
    };
  }

  function openDeadlineDetailModal(taskId) {
    const data = getHubData();
    const task = (data.tasks || []).find(t => t.id === taskId);
    if (!task) return;

    const targets = getModalTargets();
    if (!targets) return;
    const { dialog, titleEl, bodyEl } = targets;

    const icon = kindIcons[task.kind] || '📌';
    const isDone = task.done === true;
    const now = new Date();
    const urgency = DCore.urgencyClass(task.due, isDone, now);
    const remaining = DCore.daysRemaining(task.due, now);
    const subObj = task.subject ? courseById[task.subject] : null;
    const subLabel = subObj ? `${subObj.code} · ${subObj.name}` : 'General · Universidad de Oviedo';

    const parsedDue = DCore.parseDate(task.due);
    const datePart = parsedDue
      ? new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(parsedDue)
      : 'Sin fecha asignada';
    const dateCap = datePart.charAt(0).toUpperCase() + datePart.slice(1);
    const timePart = (task.due && task.due.includes('T')) ? `${task.due.split('T')[1].slice(0, 5)} h` : 'Todo el día';
    const durationHint = task.kind === 'Examen' ? 'Convocatoria oficial (~2 h)' : (task.kind === 'Entrega' ? 'Hora límite de envío' : 'Hito académico');

    titleEl.textContent = `${icon} Detalle del ${task.kind ? task.kind.toLowerCase() : 'evento'}`;
    bodyEl.innerHTML = `
      <div class="event-modal-hero" style="${subjectStyle(task.subject)}">
        <div class="event-modal-pills">
          ${subObj ? `<span class="event-code-pill">${esc(subObj.code)}</span>` : '<span class="event-code-pill">UNIOVI</span>'}
          <span class="event-type-pill">${icon} ${esc(task.kind || 'Hito')}</span>
          ${task.due && !isDone ? `<span class="badge-urgency ${urgency}">${esc(remaining.text)}</span>` : ''}
          ${isDone ? `<span class="badge-urgency done">✓ Completado</span>` : ''}
        </div>
        <h3 class="event-modal-title">${esc(task.title)}</h3>
        <p class="event-modal-subtitle">
          <span>📚 ${esc(subLabel)}</span>
          ${subObj ? `<span>· ${subObj.year}.º curso (${subObj.credits} ECTS)</span>` : ''}
        </p>
      </div>

      <div class="event-bento-grid" style="${subjectStyle(task.subject)}">
        <div class="event-bento-card">
          <div class="event-bento-icon">📅</div>
          <div class="event-bento-content">
            <div class="event-bento-label">Fecha</div>
            <div class="event-bento-value">${esc(dateCap)}</div>
            <div class="event-bento-sub">${esc(remaining.text)}</div>
          </div>
        </div>

        <div class="event-bento-card">
          <div class="event-bento-icon">⏰</div>
          <div class="event-bento-content">
            <div class="event-bento-label">Hora límite / inicio</div>
            <div class="event-bento-value">${esc(timePart)}</div>
            <div class="event-bento-sub">${esc(durationHint)}</div>
          </div>
        </div>

        <div class="event-bento-card">
          <div class="event-bento-icon">${isDone ? '✅' : '⏳'}</div>
          <div class="event-bento-content">
            <div class="event-bento-label">Estado actual</div>
            <div class="event-bento-value">${isDone ? 'Completado' : 'Pendiente'}</div>
            <div class="event-bento-sub">${isDone ? 'Hito ya realizado' : 'Activo en tu calendario'}</div>
          </div>
        </div>

        <div class="event-bento-card">
          <div class="event-bento-icon">🏫</div>
          <div class="event-bento-content">
            <div class="event-bento-label">Ubicación / Canal</div>
            <div class="event-bento-value">${subObj ? 'Facultad de Ciencias' : 'Campus Virtual'}</div>
            <div class="event-bento-sub">${subObj ? `Aula habitual ${subObj.year === 1 ? 'B02' : 'S02'} · Campus Virtual` : 'Universidad de Oviedo'}</div>
          </div>
        </div>
      </div>

      ${task.notes ? `
        <div class="event-notes-box" style="${subjectStyle(task.subject)}">
          <div class="event-notes-header">📋 Instrucciones y detalles</div>
          <p class="event-notes-text">${esc(task.notes)}</p>
        </div>
      ` : ''}

      <div class="event-modal-footer">
        <div class="event-modal-footer-left">
          <button type="button" class="event-status-toggle-btn ${isDone ? 'is-done' : ''}" id="btn-detail-toggle-done">
            ${isDone ? '↩ Marcar como pendiente' : '✓ Marcar como completado'}
          </button>
          ${subObj ? `
            <button type="button" class="button secondary compact" data-modal-goto-subject="${esc(subObj.code)}">
              📚 Ficha de ${esc(subObj.short || subObj.name)} ↗
            </button>
          ` : ''}
        </div>
        <div class="event-modal-footer-right">
          <button type="button" class="button primary compact" id="btn-detail-edit">✏️ Editar</button>
          <button type="button" class="button secondary compact" id="btn-detail-delete" style="color:#B91C1C">Eliminar</button>
        </div>
      </div>
    `;

    if (!dialog.open) dialog.showModal();

    const toggleBtn = bodyEl.querySelector('#btn-detail-toggle-done');
    if (toggleBtn) {
      toggleBtn.onclick = () => {
        task.done = !task.done;
        saveHubData(data);
        renderDeadlines();
        openDeadlineDetailModal(task.id);
      };
    }

    const editBtn = bodyEl.querySelector('#btn-detail-edit');
    if (editBtn) {
      editBtn.onclick = () => {
        openDeadlineModal(task.id);
      };
    }

    const delBtn = bodyEl.querySelector('#btn-detail-delete');
    if (delBtn) {
      delBtn.onclick = () => {
        if (confirm(`¿Eliminar «${task.title}»?`)) {
          data.tasks = data.tasks.filter(t => t.id !== task.id);
          saveHubData(data);
          dialog.close();
          renderDeadlines();
        }
      };
    }

    const gotoBtn = bodyEl.querySelector('[data-modal-goto-subject]');
    if (gotoBtn) {
      gotoBtn.onclick = () => {
        dialog.close();
        navigateToSubject(gotoBtn.dataset.modalGotoSubject);
      };
    }
  }

  // Modal dialog for editing or creating a Deadline (Modern Event Editor)
  function openDeadlineModal(taskId = null, defaultDate = '') {
    const data = getHubData();
    const task = taskId ? (data.tasks || []).find(t => t.id === taskId) : null;
    state.editingId = taskId;

    let dueValue = '';
    if (task && task.due) {
      dueValue = task.due;
    } else if (defaultDate) {
      dueValue = defaultDate.includes('T') ? defaultDate : `${defaultDate}T23:55`;
    }

    const targets = getModalTargets();
    if (!targets) return;
    const { dialog, titleEl, bodyEl } = targets;

    const initialKind = task ? (task.kind || 'Entrega') : 'Entrega';
    const initialSubject = task ? (task.subject || '') : '';
    const initialTitle = task ? task.title : '';
    const initialNotes = task ? (task.notes || '') : '';
    const initialDone = task ? !!task.done : false;

    titleEl.innerHTML = task ? '✏️ Editar evento o plazo' : '✨ Nuevo evento o plazo';
    bodyEl.innerHTML = `
      <div class="event-editor-preview" id="editor-preview-card" style="${subjectStyle(initialSubject)}">
        <div class="editor-preview-badges">
          <span class="editor-preview-kind" id="preview-kind-badge">${kindIcons[initialKind] || '📌'} ${esc(initialKind)}</span>
          <span class="editor-preview-subject" id="preview-subject-badge">${esc(initialSubject ? (courseById[initialSubject]?.name || initialSubject) : 'General · UniOvi')}</span>
          <span class="editor-preview-countdown" id="preview-countdown-badge">⏳ Calculando…</span>
        </div>
        <h4 class="editor-preview-title ${!initialTitle ? 'is-placeholder' : ''}" id="preview-title-text">${esc(initialTitle || 'Escribe el título del evento…')}</h4>
        <div class="editor-preview-meta">
          <span id="preview-date-text">📅 Sin fecha asignada</span>
          <span id="preview-time-text">⏰ 23:55 h</span>
          <span id="preview-sub-hint">🏫 Facultad de Ciencias</span>
        </div>
      </div>

      <form id="deadline-form" class="event-editor-form">
        <div class="kind-selector-container">
          <span class="editor-field-label">
            <span>Tipo de evento o hito <strong style="color:#DC2626">*</strong></span>
            <small>Categoría en el calendario</small>
          </span>
          <div class="kind-chips-grid" role="radiogroup" aria-label="Tipo de evento">
            <button type="button" class="kind-chip-btn ${initialKind === 'Entrega' ? 'is-selected' : ''}" data-kind="Entrega" role="radio" aria-checked="${initialKind === 'Entrega'}">
              <span class="kind-chip-icon">📦</span>
              <span class="kind-chip-title">Entrega</span>
              <span class="kind-chip-desc">Trabajo / Práctica</span>
            </button>
            <button type="button" class="kind-chip-btn ${initialKind === 'Examen' ? 'is-selected' : ''}" data-kind="Examen" role="radio" aria-checked="${initialKind === 'Examen'}">
              <span class="kind-chip-icon">🎯</span>
              <span class="kind-chip-title">Examen</span>
              <span class="kind-chip-desc">Parcial / Control</span>
            </button>
            <button type="button" class="kind-chip-btn ${initialKind === 'Tarea' ? 'is-selected' : ''}" data-kind="Tarea" role="radio" aria-checked="${initialKind === 'Tarea'}">
              <span class="kind-chip-icon">📝</span>
              <span class="kind-chip-title">Tarea</span>
              <span class="kind-chip-desc">Ejercicios / Boletín</span>
            </button>
            <button type="button" class="kind-chip-btn ${initialKind === 'Trámite' ? 'is-selected' : ''}" data-kind="Trámite" role="radio" aria-checked="${initialKind === 'Trámite'}">
              <span class="kind-chip-icon">📑</span>
              <span class="kind-chip-title">Trámite</span>
              <span class="kind-chip-desc">Gestión / Encuesta</span>
            </button>
          </div>
          <input type="hidden" name="kind" id="editor-kind-input" value="${esc(initialKind)}">
        </div>

        <div class="editor-field-group">
          <label class="editor-field-label" for="editor-title-field">
            <span>Título o concepto <strong style="color:#DC2626">*</strong></span>
            <small>Nombre claro de la actividad</small>
          </label>
          <input id="editor-title-field" class="editor-input-hero" name="title" required maxlength="300" placeholder="Ej. Entrega boletín 2 de Mecánica, Parcial de Álgebra Lineal..." value="${esc(initialTitle)}">
        </div>

        <div class="editor-fields-row">
          <div class="editor-field-group">
            <label class="editor-field-label" for="editor-subject-field">
              <span>Asignatura vinculada</span>
              <small>Hereda sus colores oficiales</small>
            </label>
            <select id="editor-subject-field" class="editor-select-styled" name="subject">
              <option value="">General · Sin asignatura específica</option>
              <optgroup label="1.er Cuatrimestre y Anuales">
                ${D.subjects.filter(s => s.term === 'first' || s.term === 'annual').map(s => `<option value="${s.code}" ${initialSubject === s.code ? 'selected' : ''}>${s.code} · ${esc(s.name)} (${s.year}.º)</option>`).join('')}
              </optgroup>
              <optgroup label="2.º Cuatrimestre">
                ${D.subjects.filter(s => s.term === 'second').map(s => `<option value="${s.code}" ${initialSubject === s.code ? 'selected' : ''}>${s.code} · ${esc(s.name)} (${s.year}.º)</option>`).join('')}
              </optgroup>
            </select>
          </div>

          <div class="editor-field-group">
            <label class="editor-field-label" for="editor-due-field">
              <span>Fecha y hora límite</span>
              <small>Hora de Oviedo (peninsular)</small>
            </label>
            <input id="editor-due-field" class="editor-select-styled" style="font-size:13.5px;" name="due" type="datetime-local" value="${esc(dueValue)}">
          </div>
        </div>

        <div class="editor-shortcuts-section">
          <div class="editor-shortcuts-row">
            <span class="editor-shortcuts-label">⚡ Fecha rápida:</span>
            <button type="button" class="shortcut-chip-btn" data-set-date="today">Hoy</button>
            <button type="button" class="shortcut-chip-btn" data-set-date="tomorrow">Mañana</button>
            <button type="button" class="shortcut-chip-btn" data-set-date="friday">Este viernes</button>
            <button type="button" class="shortcut-chip-btn" data-set-date="next-monday">Próximo lunes</button>
          </div>
          <div class="editor-shortcuts-row">
            <span class="editor-shortcuts-label">🕒 Hora habitual:</span>
            <button type="button" class="shortcut-chip-btn accent" data-set-time="23:55">23:55 (Cierre Campus)</button>
            <button type="button" class="shortcut-chip-btn" data-set-time="14:00">14:00 (Fin mañana)</button>
            <button type="button" class="shortcut-chip-btn" data-set-time="18:00">18:00 (Fin tarde)</button>
            <button type="button" class="shortcut-chip-btn" data-set-time="09:00">09:00 (Mañana)</button>
          </div>
        </div>

        <div class="editor-field-group">
          <label class="editor-field-label" for="editor-notes-field">
            <span>Notas o instrucciones (opcional)</span>
            <small>Aula, enlaces, criterios de entrega, etc.</small>
          </label>
          <textarea id="editor-notes-field" class="editor-textarea-styled" name="notes" rows="3" maxlength="2000" placeholder="Ej.: Aula B02. Entrega en PDF a través del Campus Virtual. Máximo 5 páginas. Traer calculadora y apuntes...">${esc(initialNotes)}</textarea>
        </div>

        ${task ? `
          <label class="editor-done-toggle">
            <input type="checkbox" name="done" id="editor-done-checkbox" ${initialDone ? 'checked' : ''}>
            <span>${initialDone ? '✓ Evento completado' : 'Marcar este evento como completado'}</span>
          </label>
        ` : ''}

        <div class="editor-actions-bar">
          <div class="editor-actions-left">
            ${task ? `
              <button type="button" class="btn-editor-delete" id="btn-delete-task">
                <span>🗑️</span> Eliminar evento
              </button>
            ` : ''}
          </div>
          <div class="editor-actions-right">
            <button type="button" class="btn-editor-cancel" id="btn-editor-cancel">
              ${task ? '← Volver' : 'Cancelar'}
            </button>
            <button type="submit" class="btn-editor-save">
              <span>${task ? '✓' : '✨'}</span> ${task ? 'Guardar cambios' : 'Crear evento'}
            </button>
          </div>
        </div>
      </form>
    `;

    if (!dialog.open) dialog.showModal();

    // DOM References
    const previewCard = bodyEl.querySelector('#editor-preview-card');
    const previewKind = bodyEl.querySelector('#preview-kind-badge');
    const previewSubject = bodyEl.querySelector('#preview-subject-badge');
    const previewCountdown = bodyEl.querySelector('#preview-countdown-badge');
    const previewTitle = bodyEl.querySelector('#preview-title-text');
    const previewDate = bodyEl.querySelector('#preview-date-text');
    const previewTime = bodyEl.querySelector('#preview-time-text');
    const previewHint = bodyEl.querySelector('#preview-sub-hint');

    const formEl = bodyEl.querySelector('#deadline-form');
    const titleInput = bodyEl.querySelector('#editor-title-field');
    const kindInput = bodyEl.querySelector('#editor-kind-input');
    const subjectSelect = bodyEl.querySelector('#editor-subject-field');
    const dueInput = bodyEl.querySelector('#editor-due-field');
    const kindButtons = bodyEl.querySelectorAll('.kind-chip-btn');

    // Focus title field gracefully
    setTimeout(() => {
      if (titleInput) {
        titleInput.focus();
        if (titleInput.value) titleInput.select();
      }
    }, 60);

    // Live Preview Updater
    function updateLivePreview() {
      const currentTitleVal = (titleInput.value || '').trim();
      const currentKindVal = kindInput.value || 'Entrega';
      const currentSubVal = subjectSelect.value || '';
      const currentDueVal = dueInput.value || '';

      // Update Card Theme
      if (previewCard) {
        previewCard.setAttribute('style', subjectStyle(currentSubVal));
      }

      // Update Kind Badge
      if (previewKind) {
        previewKind.innerHTML = `${kindIcons[currentKindVal] || '📌'} ${esc(currentKindVal)}`;
      }

      // Update Subject Badge
      if (previewSubject) {
        const subObj = currentSubVal ? courseById[currentSubVal] : null;
        previewSubject.textContent = subObj ? `${subObj.code} · ${subObj.name}` : 'General · UniOvi';
      }

      // Update Title
      if (previewTitle) {
        if (currentTitleVal) {
          previewTitle.textContent = currentTitleVal;
          previewTitle.classList.remove('is-placeholder');
        } else {
          previewTitle.textContent = 'Escribe el título del evento…';
          previewTitle.classList.add('is-placeholder');
        }
      }

      // Update Dates & Countdown
      if (currentDueVal) {
        const parsed = DCore.parseDate(currentDueVal);
        if (parsed) {
          const dateStr = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }).format(parsed);
          const timeStr = currentDueVal.includes('T') ? `${currentDueVal.split('T')[1].slice(0, 5)} h` : 'Todo el día';
          if (previewDate) previewDate.textContent = `📅 ${dateStr.charAt(0).toUpperCase() + dateStr.slice(1)}`;
          if (previewTime) previewTime.textContent = `⏰ ${timeStr}`;
          const rem = DCore.daysRemaining(currentDueVal);
          if (previewCountdown) previewCountdown.textContent = rem.text;
        }
      } else {
        if (previewDate) previewDate.textContent = '📅 Sin fecha asignada';
        if (previewTime) previewTime.textContent = '⏰ Todo el día';
        if (previewCountdown) previewCountdown.textContent = '⏳ Sin fecha límite';
      }

      // Update Location Hint
      if (previewHint) {
        const subObj = currentSubVal ? courseById[currentSubVal] : null;
        if (subObj) {
          previewHint.textContent = `🏫 Aula ${subObj.year === 1 ? 'B02' : 'S02'} · Facultad de Ciencias`;
        } else {
          previewHint.textContent = '🏫 Universidad de Oviedo';
        }
      }
    }

    // Initialize Preview
    updateLivePreview();

    // Event Listeners for Reactive Form
    titleInput.addEventListener('input', updateLivePreview);
    subjectSelect.addEventListener('change', updateLivePreview);
    dueInput.addEventListener('input', updateLivePreview);
    dueInput.addEventListener('change', updateLivePreview);

    // Kind Chips Interaction
    kindButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        kindButtons.forEach(b => {
          b.classList.remove('is-selected');
          b.setAttribute('aria-checked', 'false');
        });
        btn.classList.add('is-selected');
        btn.setAttribute('aria-checked', 'true');
        kindInput.value = btn.dataset.kind;
        updateLivePreview();
      });
    });

    // Helper functions for date shortcuts
    function pad2(n) { return String(n).padStart(2, '0'); }
    function toISODate(d) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }

    // Date Shortcuts
    bodyEl.querySelectorAll('[data-set-date]').forEach(btn => {
      btn.addEventListener('click', () => {
        const type = btn.dataset.setDate;
        const now = new Date();
        let target = new Date(now.getFullYear(), now.getMonth(), now.getDate());

        if (type === 'today') {
          // today
        } else if (type === 'tomorrow') {
          target.setDate(target.getDate() + 1);
        } else if (type === 'friday') {
          const day = target.getDay(); // 0 is Sun, 5 is Fri
          let diff = (5 - day + 7) % 7;
          if (diff === 0) diff = 7;
          target.setDate(target.getDate() + diff);
        } else if (type === 'next-monday') {
          const day = target.getDay(); // 0 is Sun, 1 is Mon
          let diff = (1 - day + 7) % 7;
          if (diff === 0) diff = 7;
          target.setDate(target.getDate() + diff);
        }

        const datePart = toISODate(target);
        const curTime = dueInput.value.includes('T') ? dueInput.value.split('T')[1] : '23:55';
        dueInput.value = `${datePart}T${curTime}`;
        updateLivePreview();
      });
    });

    // Time Shortcuts
    bodyEl.querySelectorAll('[data-set-time]').forEach(btn => {
      btn.addEventListener('click', () => {
        const timePart = btn.dataset.setTime;
        let datePart = dueInput.value.includes('T') ? dueInput.value.split('T')[0] : (dueInput.value || toISODate(new Date()));
        if (!datePart) datePart = toISODate(new Date());
        dueInput.value = `${datePart}T${timePart}`;
        updateLivePreview();
      });
    });

    // Cancel / Back Button
    const cancelBtn = bodyEl.querySelector('#btn-editor-cancel');
    if (cancelBtn) {
      cancelBtn.onclick = () => {
        if (task) {
          openDeadlineDetailModal(task.id);
        } else {
          dialog.close();
        }
      };
    }

    // Delete Button
    const deleteBtn = bodyEl.querySelector('#btn-delete-task');
    if (deleteBtn && task) {
      deleteBtn.onclick = () => {
        if (confirm(`¿Eliminar definitivamente «${task.title}»?`)) {
          data.tasks = data.tasks.filter(t => t.id !== task.id);
          saveHubData(data);
          dialog.close();
          renderDeadlines();
        }
      };
    }

    // Form Submit
    formEl.onsubmit = e => {
      e.preventDefault();
      const title = (titleInput.value || '').trim();
      if (!title) {
        titleInput.focus();
        return;
      }

      const subject = String(subjectSelect.value || '');
      const kind = String(kindInput.value || 'Entrega');
      const due = String(dueInput.value || '');
      const notesEl = bodyEl.querySelector('#editor-notes-field');
      const notes = String(notesEl?.value || '').trim();
      const doneBox = bodyEl.querySelector('#editor-done-checkbox');
      const isDone = doneBox ? !!doneBox.checked : (task ? !!task.done : false);

      if (task) {
        task.title = title;
        task.subject = subject;
        task.kind = kind;
        task.due = due;
        task.notes = notes;
        task.done = isDone;
      } else {
        data.tasks.push({
          id: 'task-' + crypto.randomUUID(),
          title,
          subject,
          kind,
          due,
          notes,
          done: isDone
        });
      }

      saveHubData(data);
      dialog.close();
      renderDeadlines();
    };
  }


  const IS_LOCAL_HOST = typeof location !== 'undefined' && (location.hostname === 'localhost' || location.hostname === '127.0.0.1');
  const API_CANDIDATES = IS_LOCAL_HOST ? ['http://127.0.0.1:4174', ''] : [];

  function showMacSyncFeedback(msg) {
    const banner = document.getElementById('deadline-mac-feedback');
    if (!banner) return;
    banner.textContent = msg;
    banner.hidden = false;
    clearTimeout(banner._timer);
    banner._timer = setTimeout(() => {
      banner.hidden = true;
    }, 7000);
  }

  async function syncDeadlinesToMac(openCalendar = false) {
    const data = getHubData();
    const icsContent = DCore.generateICS(data.tasks || [], D.subjects);
    for (const base of API_CANDIDATES) {
      try {
        const res = await fetch(`${base}/api/sync-deadlines`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ics: icsContent, openCalendar })
        });
        if (res.ok) {
          const json = await res.json();
          if (openCalendar) {
            showMacSyncFeedback('🔵 Abriendo Calendario del Mac (webcal://your-campus-hub.vercel.app/plazos.ics) · Azul Universidad (#0066FF)…');
          }
          return json;
        }
      } catch (_) {}
    }
    if (openCalendar) {
      window.location.href = 'webcal://your-campus-hub.vercel.app/plazos.ics';
      showMacSyncFeedback('🔵 Abriendo Calendario del Mac (webcal://your-campus-hub.vercel.app/plazos.ics) · Azul Universidad (#0066FF)…');
    }
    return null;
  }

  function exportICS() {
    const data = getHubData();
    const icsContent = DCore.generateICS(data.tasks || [], D.subjects);
    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `uniovi-plazos-examenes-${new Date().toISOString().slice(0, 10)}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // Filter deadlines by subject directly
  function filterBySubject(subjectCode) {
    state.subject = subjectCode || 'all';
    if (location.hash !== '#plazos') {
      location.hash = '#plazos';
    } else {
      renderDeadlines();
    }
  }

  // Event Listeners
  document.addEventListener('click', e => {
    // Toolbar Month navigation
    if (e.target.closest('#deadline-prev')) {
      state.date = new Date(state.date.getFullYear(), state.date.getMonth() - 1, 1);
      renderDeadlines();
    }
    if (e.target.closest('#deadline-next')) {
      state.date = new Date(state.date.getFullYear(), state.date.getMonth() + 1, 1);
      renderDeadlines();
    }
    if (e.target.closest('#deadline-today')) {
      state.date = new Date();
      renderDeadlines();
    }

    // View switcher
    if (e.target.closest('#deadline-view-month')) {
      state.view = 'month';
      localStorage.setItem('campus_deadlines_view', 'month');
      renderDeadlines();
    }
    if (e.target.closest('#deadline-view-agenda')) {
      state.view = 'agenda';
      localStorage.setItem('campus_deadlines_view', 'agenda');
      renderDeadlines();
    }

    // Add button
    if (e.target.closest('#deadline-new-btn')) {
      openDeadlineModal();
    }

    // Mac Calendar live subscription button
    if (e.target.closest('#deadline-mac-sync-btn')) {
      syncDeadlinesToMac(true);
    }

    // Export button
    if (e.target.closest('#deadline-export-btn')) {
      exportICS();
    }

    // Add on specific date
    const addDateBtn = e.target.closest('[data-add-date]');
    if (addDateBtn) {
      openDeadlineModal(null, addDateBtn.dataset.addDate);
    }

    // Open task detail from month pill
    const openTaskBtn = e.target.closest('[data-open-task]');
    if (openTaskBtn) {
      openDeadlineDetailModal(openTaskBtn.dataset.openTask);
    }

    // Edit from agenda card
    const editBtn = e.target.closest('[data-edit-deadline]');
    if (editBtn) {
      openDeadlineModal(editBtn.dataset.editDeadline);
    }

    // Link to subject from card or badge
    const gotoSubBtn = e.target.closest('[data-goto-subject]');
    if (gotoSubBtn) {
      navigateToSubject(gotoSubBtn.dataset.gotoSubject);
    }

    // Filter deadlines from outside (e.g. from Asignaturas card)
    const filterSubBtn = e.target.closest('[data-filter-subject-deadlines]');
    if (filterSubBtn) {
      filterBySubject(filterSubBtn.dataset.filterSubjectDeadlines);
    }

    // Delete from agenda card
    const delBtn = e.target.closest('[data-delete-deadline]');
    if (delBtn) {
      const data = getHubData();
      const task = data.tasks.find(t => t.id === delBtn.dataset.deleteDeadline);
      if (task && confirm(`¿Eliminar «${task.title}»?`)) {
        data.tasks = data.tasks.filter(t => t.id !== task.id);
        saveHubData(data);
        renderDeadlines();
      }
    }
  });

  // Checkbox toggle done
  document.addEventListener('change', e => {
    if (e.target.classList.contains('deadline-card-checkbox')) {
      const id = e.target.dataset.toggleDone;
      const data = getHubData();
      const task = data.tasks.find(t => t.id === id);
      if (task) {
        task.done = e.target.checked;
        saveHubData(data);
        renderDeadlines();
      }
    }

    // Filter changes
    if (e.target.id === 'deadline-filter-subject') {
      state.subject = e.target.value;
      renderDeadlines();
    }
    if (e.target.id === 'deadline-filter-kind') {
      state.kind = e.target.value;
      renderDeadlines();
    }
    if (e.target.id === 'deadline-filter-status') {
      state.status = e.target.value;
      renderDeadlines();
    }
  });

  // Search input
  document.addEventListener('input', e => {
    if (e.target.id === 'deadline-search') {
      state.search = e.target.value;
      renderDeadlines();
    }
  });

  // Listen to navigation route
  window.addEventListener('campus-route', e => {
    if (e.detail === 'plazos') {
      renderDeadlines();
    }
  });

  // Listen to external task updates (from Pendientes / Novedades)
  window.addEventListener('campus-tasks-updated', () => {
    syncDeadlinesToMac(false);
    if (location.hash === '#plazos') {
      renderDeadlines();
    }
  });

  // Ensure defaults are initialized in storage & sync initial ICS
  getHubData();
  setTimeout(() => syncDeadlinesToMac(false), 600);

  // Initial render if already on #plazos
  if (location.hash === '#plazos') {
    renderDeadlines();
  }

  window.CampusDeadlines = {
    render: renderDeadlines,
    exportICS,
    syncToMac: syncDeadlinesToMac,
    openModal: openDeadlineModal,
    openDetail: openDeadlineDetailModal,
    filterBySubject,
    navigateToSubject
  };
})();
