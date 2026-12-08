(() => {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const D = window.CampusData || { subjects: [], subjectColors: {} };

  function subjectInfo(code) {
    if (!code) return null;
    const s = (D.subjects || []).find(x => x.code === code);
    const c = (D.subjectColors || {})[code] || { accent: '#0066FF', soft: '#EBF3FF', ink: '#003D99' };
    return s ? { ...s, color: c } : null;
  }

  function addLightDismissFallback(dialog) {
    dialog.setAttribute('closedby', 'any');
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      dialog.addEventListener('click', event => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const inside = rect.top <= event.clientY && event.clientY <= rect.top + rect.height &&
                       rect.left <= event.clientX && event.clientX <= rect.left + rect.width;
        if (!inside) dialog.close();
      });
    }
  }

  // Local server connector (works from both localhost and Vercel)
  let apiBase = '', token = '', connected = false, pollTimer = null;
  async function connectLocal() {
    const isLocalHost = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (!isLocalHost) { connected = false; token = ''; return false; }
    for (const base of ['', 'http://127.0.0.1:4174']) {
      try {
        const r = await fetch(base + '/api/health', { cache: 'no-store' });
        const d = await r.json();
        if (d.app === 'uniovi-local-v1') {
          apiBase = base;
          token = d.token;
          connected = true;
          return true;
        }
      } catch (_) {}
    }
    connected = false;
    token = '';
    return false;
  }

  // =========================================================================
  // 1. REVISIÓN GENERAL DEL CAMPUS (#review-dialog)
  // =========================================================================
  const key = 'campus_review_v1';
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (_) {}
  let last = Number.isFinite(saved.last) && saved.last > 0 && saved.last <= Date.now() ? saved.last : null;

  const tasks = [
    { title: 'Actualizar el campus y comprobar asignaturas, avisos y grupos', sub: 'Revisa las 9 asignaturas de 1.º curso en Moodle y los foros de novedades.' },
    { title: 'Revisar tareas, entregas, exámenes y cambios de horario', sub: 'Comprueba nuevas hojas de problemas o entregas como Tarea 1 de Álgebra.' },
    { title: 'Consultar correo Outlook y sede electrónica', sub: 'Verifica avisos de Secretaría, fechas de exámenes y cambios de aulas.' },
    { title: 'Buscar archivos nuevos en las asignaturas activas', sub: 'Cálculo, Física Experimental I, Álgebra Lineal, Electromagnetismo, Mecánica e Informática Aplicada.' },
    { title: 'Descargar lo nuevo, evitar duplicados y actualizar carpetas', sub: 'Sincroniza desde la pestaña Novedades manteniendo tus carpetas al día.' }
  ];

  const card = document.createElement('dialog');
  card.id = 'review-dialog';
  card.setAttribute('aria-labelledby', 'review-title');
  card.className = 'review-card';
  addLightDismissFallback(card);

  card.innerHTML =
    '<div class="dialog-top">' +
      '<div class="dialog-title-group">' +
        '<span class="dialog-icon-badge campus">🧭</span>' +
        '<div>' +
          '<h2 id="review-title">Revisión guiada de mi campus</h2>' +
          '<p id="review-date" class="review-date"></p>' +
        '</div>' +
      '</div>' +
      '<button type="button" class="icon-button" data-close-review aria-label="Cerrar revisión">×</button>' +
    '</div>' +
    '<div class="review-body">' +
      '<div class="review-progress-box">' +
        '<div class="review-progress-head">' +
          '<strong id="review-progress-label">0 de 5 pasos verificados</strong>' +
          '<span class="review-exclusion-pill">9 asignaturas · 1.º</span>' +
        '</div>' +
        '<div class="review-progress-bar" aria-hidden="true"><i id="review-progress-fill" style="width:0%"></i></div>' +
      '</div>' +
      '<div class="review-checks">' +
        tasks.map((t, i) =>
          '<label class="review-check-row">' +
            '<input type="checkbox" data-review="' + i + '">' +
            '<div class="review-check-text">' +
              '<strong>' + esc(t.title) + '</strong>' +
              '<small>' + esc(t.sub) + '</small>' +
            '</div>' +
          '</label>'
        ).join('') +
      '</div>' +
      '<label class="review-notes-label">Notas de esta revisión (se guardan en tu Historial)' +
        '<textarea id="review-notes" rows="2" maxlength="1800" placeholder="Ej.: Descargada Tarea 1 de Álgebra y revisados correos de Secretaría…"></textarea>' +
      '</label>' +
      '<div class="review-actions">' +
        '<a class="button" href="https://www.campusvirtual.uniovi.es/" target="_blank" rel="noopener noreferrer">🌐 Abrir Moodle ↗</a>' +
        '<a class="button" href="#novedades" data-nav-close>🔍 Ir a Novedades</a>' +
        '<a class="button" href="#plazos" data-nav-close>📅 Revisar plazos</a>' +
        '<button type="button" class="button" id="review-outlook-btn">✉️ Revisar Outlook</button>' +
        '<button type="button" class="button primary" id="review-done" disabled>✓ Marcar revisión completa</button>' +
      '</div>' +
      '<p id="review-status" role="status"></p>' +
    '</div>';
  document.body.append(card);

  // =========================================================================
  // 2. REVISIÓN DE CORREO OUTLOOK (#outlook-dialog)
  // =========================================================================
  const outlookKey = 'outlook_review_v1';
  const defaultMessages = [
    {
      id: 'demo-msg-1',
      initials: 'AL',
      sender: 'Profesorado de Álgebra Lineal (vía Campus Virtual)',
      subject: 'AL - Tarea 1 disponible en el Campus Virtual',
      dateLabel: 'Mié 30/09, 10:15',
      preview: 'Ya está disponible la Tarea 1 en el Campus Virtual. Entrega individual en PDF antes de la fecha límite.',
      unread: true,
      hasAttachment: false,
      category: 'docencia',
      subjectCode: '03',
      excludedCourse: false
    },
    {
      id: 'demo-msg-2',
      initials: 'IN',
      sender: 'Profesorado de Informática Aplicada (vía Campus Virtual)',
      subject: 'Publicada Práctica 4 de Python (Simulación física)',
      dateLabel: 'Jue 01/10, 11:30',
      preview: 'Disponible el enunciado de la Práctica 4 (PL2) en el Campus Virtual para entregar antes del 18/12.',
      unread: false,
      hasAttachment: true,
      category: 'docencia',
      subjectCode: '07',
      excludedCourse: false
    },
    {
      id: 'demo-msg-3',
      initials: 'FC',
      sender: 'Facultad de Ciencias · Secretaría',
      subject: 'Calendario académico y fechas de exámenes publicados',
      dateLabel: 'Vie 02/10, 09:00',
      preview: 'Consulta el calendario oficial de exámenes y tutorías grupales del cuatrimestre (mensaje de demostración).',
      unread: false,
      hasAttachment: false,
      category: 'secretaria',
      subjectCode: '',
      excludedCourse: false
    }
  ];

  const officialMilestones = [
    { date: '10/09/2026', actor: 'Secretaría', title: 'Formalización de matrícula del curso (ejemplo demo)', status: 'Completado' },
    { date: '15/09/2026', actor: 'Campus Virtual', title: 'Activación de asignaturas y grupos asignados (ejemplo demo)', status: 'Completado' }
  ];

  let savedOutlook = {};
  try { savedOutlook = JSON.parse(localStorage.getItem(outlookKey) || '{}') || {}; } catch (_) {}
  let lastOutlook = Number.isFinite(savedOutlook.last) && savedOutlook.last > 0 ? savedOutlook.last : Date.parse('2026-10-06T09:08:14Z');
  let outlookMessages = Array.isArray(savedOutlook.messages) && savedOutlook.messages.length ? savedOutlook.messages : defaultMessages;
  let outlookFilter = 'important'; // 'important' | 'docencia' | 'secretaria' | 'facultad' | 'duo'
  let outlookSearch = '';
  let outlookScanning = false;
  let outlookStatusMsg = '';

  const categoryMeta = {
    docencia: { icon: '🎓', label: 'Docencia y Moodle', cls: 'cat-docencia' },
    secretaria: { icon: '🏛️', label: 'Secretaría y Sede', cls: 'cat-secretaria' },
    facultad: { icon: '📣', label: 'Facultad y Avisos', cls: 'cat-facultad' },
    duo: { icon: '📰', label: 'Boletín dUO', cls: 'cat-duo' }
  };

  function isTaskAlreadyAdded(msg) {
    try {
      const hub = JSON.parse(localStorage.getItem('campus_hub_v1') || '{}');
      const list = Array.isArray(hub.tasks) ? hub.tasks : [];
      const cleanTitle = msg.subject.slice(0, 80).toLowerCase();
      return list.some(t => String(t.title || '').toLowerCase().includes(cleanTitle) || String(t.notes || '').includes(msg.id));
    } catch (_) {
      return false;
    }
  }

  function addEmailToTasks(msgId) {
    const msg = outlookMessages.find(m => m.id === msgId);
    if (!msg) return;
    try {
      const hubKey = 'campus_hub_v1';
      const raw = JSON.parse(localStorage.getItem(hubKey) || '{}') || {};
      const tasksList = Array.isArray(raw.tasks) ? raw.tasks : [];
      const historyList = Array.isArray(raw.history) ? raw.history : [];
      const kind = msg.category === 'secretaria' ? 'Trámite' : (/\btarea\b|\bentrega\b/i.test(msg.subject) ? 'Entrega' : 'Tarea');
      const newTask = {
        id: (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : ('mail-' + Date.now()),
        title: msg.subject.slice(0, 280),
        subject: msg.subjectCode || '',
        kind,
        due: '',
        notes: 'Correo Outlook de ' + msg.sender + ' (' + msg.dateLabel + '): ' + msg.preview + ' [Ref:' + msg.id + ']',
        done: false
      };
      tasksList.unshift(newTask);
      historyList.unshift({ date: Date.now(), summary: 'Añadido pendiente desde correo Outlook: ' + msg.subject.slice(0, 90) });
      raw.tasks = tasksList;
      raw.history = historyList.slice(0, 2000);
      localStorage.setItem(hubKey, JSON.stringify(raw));
      window.dispatchEvent(new CustomEvent('campus-tasks-updated'));
      outlookStatusMsg = '✓ Añadido a tu lista de Pendientes: «' + msg.subject.slice(0, 60) + '»';
      renderOutlookBody(true);
    } catch (_) {
      outlookStatusMsg = '⚠️ No se pudo añadir el pendiente en este navegador.';
      renderOutlookBody(true);
    }
  }

  const outlookCard = document.createElement('dialog');
  outlookCard.id = 'outlook-dialog';
  outlookCard.setAttribute('aria-labelledby', 'outlook-title');
  outlookCard.className = 'review-card outlook-card';
  addLightDismissFallback(outlookCard);
  document.body.append(outlookCard);

  function renderEmailRow(m) {
    const meta = categoryMeta[m.category] || categoryMeta.facultad;
    const sub = subjectInfo(m.subjectCode);
    const added = isTaskAlreadyAdded(m);
    const avatarStyle = sub
      ? 'background:' + sub.color.soft + ';color:' + sub.color.ink + ';border-color:' + sub.color.accent
      : '';

    return '<article class="outlook-mail-card ' + (m.unread ? 'is-unread ' : '') + meta.cls + '">' +
      '<div class="outlook-mail-avatar" style="' + avatarStyle + '">' + esc(m.initials || '✉️') + '</div>' +
      '<div class="outlook-mail-main">' +
        '<div class="outlook-mail-top">' +
          '<div class="outlook-mail-badges">' +
            (m.unread ? '<span class="outlook-unread-dot" title="No leído en Outlook"></span>' : '') +
            '<span class="outlook-cat-pill ' + meta.cls + '">' + meta.icon + ' ' + esc(meta.label) + '</span>' +
            (sub ? '<span class="outlook-sub-pill" style="background:' + sub.color.soft + ';color:' + sub.color.ink + ';border-color:' + sub.color.accent + '">' + sub.code + ' · ' + esc(sub.short) + '</span>' : '') +
            (m.excludedCourse ? '<span class="outlook-excl-pill" title="Asignatura de 1.º reconocida/convalidada">Convalidada 1.º</span>' : '') +
            (m.hasAttachment ? '<span class="outlook-attach-pill">📎 Adjunto</span>' : '') +
          '</div>' +
          '<time class="outlook-mail-date">' + esc(m.dateLabel) + '</time>' +
        '</div>' +
        '<div class="outlook-mail-sender">' + esc(m.sender) + '</div>' +
        '<h4 class="outlook-mail-subject">' + esc(m.subject) + '</h4>' +
        (m.preview ? '<p class="outlook-mail-preview">' + esc(m.preview) + '</p>' : '') +
        '<div class="outlook-mail-actions">' +
          (m.category !== 'duo' ? (
            added
              ? '<span class="outlook-task-added">✓ Ya en Pendientes</span>'
              : '<button type="button" class="button compact" data-mail-task="' + esc(m.id) + '">➕ Añadir a Pendientes</button>'
          ) : '') +
          '<a class="text-button outlook-open-mail" href="https://outlook.office.com/mail/" target="_blank" rel="noopener noreferrer">Ver en Outlook ↗</a>' +
        '</div>' +
      '</div>' +
    '</article>';
  }

  function getFilteredEmails() {
    const q = norm(outlookSearch);
    return outlookMessages.filter(m => {
      if (outlookFilter === 'important' && m.category === 'duo') return false;
      if (outlookFilter !== 'important' && outlookFilter !== 'all' && m.category !== outlookFilter) return false;
      if (q) {
        const hay = norm(m.sender + ' ' + m.subject + ' ' + m.preview + ' ' + (subjectInfo(m.subjectCode)?.name || ''));
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderOutlookListOnly() {
    const listEl = outlookCard.querySelector('#outlook-mail-list');
    if (!listEl) return;
    const filtered = getFilteredEmails();
    if (!filtered.length) {
      listEl.innerHTML =
        '<div class="outlook-empty-state">' +
          '<strong>No hay correos en este filtro</strong>' +
          '<p>Prueba a cambiar de categoría o limpiar el cuadro de búsqueda.</p>' +
        '</div>';
      return;
    }
    listEl.innerHTML = filtered.map(renderEmailRow).join('');
  }

  function renderOutlookBody(keepSearchFocus = false) {
    const docenciaCount = outlookMessages.filter(m => m.category === 'docencia').length;
    const secretariaCount = outlookMessages.filter(m => m.category === 'secretaria').length;
    const facultadCount = outlookMessages.filter(m => m.category === 'facultad').length;
    const duoCount = outlookMessages.filter(m => m.category === 'duo').length;
    const importantCount = outlookMessages.length - duoCount;
    const lastStr = lastOutlook
      ? new Date(lastOutlook).toLocaleString('es-ES', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
      : 'Sin comprobaciones';

    if (keepSearchFocus && outlookCard.querySelector('#outlook-mail-list')) {
      renderOutlookListOnly();
      const st = outlookCard.querySelector('#outlook-status-banner');
      if (st) {
        st.hidden = !outlookStatusMsg && !outlookScanning;
        st.className = 'outlook-status-banner ' + (outlookScanning ? 'is-scanning' : 'is-ready');
        st.innerHTML = '<span class="outlook-status-dot"></span><span>' + esc(outlookStatusMsg) + '</span>';
      }
      outlookCard.querySelectorAll('[data-outlook-filter]').forEach(btn => {
        btn.setAttribute('aria-pressed', String(btn.dataset.outlookFilter === outlookFilter));
      });
      return;
    }

    outlookCard.innerHTML =
      '<div class="dialog-top outlook-dialog-top">' +
        '<div class="dialog-title-group">' +
          '<span class="dialog-icon-badge outlook">✉️</span>' +
          '<div>' +
            '<div class="outlook-title-row">' +
              '<h2 id="outlook-title">Buzón institucional Outlook · UniOvi</h2>' +
              '<span class="outlook-account-pill">estudiante@uniovi.es</span>' +
              '<span class="outlook-engine-pill ' + (connected ? 'is-online' : '') + '">' + (connected ? '🟢 Firefox local conectado' : '☁️ Vista sincronizada') + '</span>' +
            '</div>' +
            '<p id="outlook-date" class="review-date">Última sincronización del buzón: <strong>' + esc(lastStr) + '</strong> · Boletines dUO de las ~09:20 filtrados automáticamente</p>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="icon-button" data-close-outlook aria-label="Cerrar revisión de Outlook">×</button>' +
      '</div>' +

      '<div class="review-body outlook-body">' +
        '<div class="outlook-bento">' +
          '<article class="outlook-kpi-card blue">' +
            '<span class="kpi-label">🎓 DOCENCIA Y MOODLE</span>' +
            '<div class="kpi-main">' + docenciaCount + ' <span>avisos</span></div>' +
            '<p>Tareas, foros de asignaturas y grupos de TG/PA</p>' +
          '</article>' +
          '<article class="outlook-kpi-card emerald">' +
            '<span class="kpi-label">🏛️ SECRETARÍA Y SEDE</span>' +
            '<div class="kpi-main">' + secretariaCount + ' <span>comunicaciones</span></div>' +
            '<p>Matrícula 1.º curso (60 ECTS), horarios y avisos de Secretaría</p>' +
          '</article>' +
          '<article class="outlook-kpi-card slate">' +
            '<span class="kpi-label">🛡️ FILTRO ANTI-RUIDO dUO</span>' +
            '<div class="kpi-main">' + duoCount + ' <span>ocultos</span></div>' +
            '<p>Boletines diarios <em>dUO estudiantes</em> separados</p>' +
          '</article>' +
        '</div>' +

        '<div class="outlook-toolbar-card">' +
          '<div class="outlook-toolbar-actions">' +
            '<button type="button" class="button primary outlook-scan-btn" id="outlook-scan-now" ' + (outlookScanning ? 'disabled' : '') + '>' +
              (outlookScanning ? '⏳ Escaneando buzón con Firefox…' : '🔄 Escanear buzón ahora') +
            '</button>' +
            '<button type="button" class="button" id="outlook-mark-done">✓ Marcar revisado hoy</button>' +
            '<a class="button" href="https://outlook.office.com/mail/" target="_blank" rel="noopener noreferrer">📬 Abrir Outlook Web ↗</a>' +
          '</div>' +
          '<div id="outlook-status-banner" class="outlook-status-banner ' + (outlookScanning ? 'is-scanning' : 'is-ready') + '" ' + (!outlookStatusMsg && !outlookScanning ? 'hidden' : '') + '>' +
            '<span class="outlook-status-dot"></span>' +
            '<span>' + esc(outlookStatusMsg || 'Conectado con Firefox.') + '</span>' +
          '</div>' +
          '<div class="outlook-filter-bar">' +
            '<div class="outlook-filter-pills" role="group" aria-label="Filtrar correos por categoría">' +
              [
                ['important', '⭐ Importantes · ' + importantCount],
                ['docencia', '🎓 Docencia · ' + docenciaCount],
                ['secretaria', '🏛️ Secretaría · ' + secretariaCount],
                ['facultad', '📣 Facultad · ' + facultadCount],
                ['duo', '📰 Boletines dUO · ' + duoCount]
              ].map(([val, label]) =>
                '<button type="button" class="outlook-filter-pill" data-outlook-filter="' + val + '" aria-pressed="' + (outlookFilter === val) + '">' + label + '</button>'
              ).join('') +
            '</div>' +
            '<input type="search" id="outlook-search-input" class="outlook-search-input" placeholder="Buscar por profesor, asignatura o asunto…" aria-label="Buscar en los correos" value="' + esc(outlookSearch) + '">' +
          '</div>' +
        '</div>' +

        '<div id="outlook-mail-list" class="outlook-mail-list"></div>' +

        '<details class="outlook-milestones-box">' +
          '<summary>📌 Expedientes y resoluciones clave confirmadas en tu buzón (' + officialMilestones.length + ')</summary>' +
          '<div class="outlook-milestones-list">' +
            officialMilestones.map(m =>
              '<div class="outlook-milestone-row">' +
                '<span class="outlook-milestone-date">' + esc(m.date) + '</span>' +
                '<div class="outlook-milestone-info">' +
                  '<strong>' + esc(m.title) + '</strong>' +
                  '<small>' + esc(m.actor) + '</small>' +
                '</div>' +
                '<span class="outlook-milestone-badge">' + esc(m.status) + '</span>' +
              '</div>'
            ).join('') +
          '</div>' +
        '</details>' +

        '<div class="outlook-footer-note">' +
          '<small>🔒 <strong>Privacidad y lectura segura:</strong> El escáner local usa tu perfil de Firefox en modo solo lectura para listar los asuntos recientes sin abrir notificaciones formales de sede ni enviar ningún correo.</small>' +
          '<button type="button" class="text-button" id="outlook-copy">📋 Copiar prompt para IA</button>' +
        '</div>' +
      '</div>';

    renderOutlookListOnly();
  }

  function saveOutlookState() {
    try {
      localStorage.setItem(outlookKey, JSON.stringify({
        last: lastOutlook,
        messages: outlookMessages
      }));
    } catch (_) {}
  }

  async function syncOutlookFromServer() {
    if (!connected && !await connectLocal()) {
      renderOutlookBody();
      return;
    }
    try {
      const r = await fetch(apiBase + '/api/outlook-status', { cache: 'no-store' });
      if (!r.ok) return;
      const st = await r.json();
      outlookScanning = Boolean(st.running);
      if (st.report && Array.isArray(st.report.messages) && st.report.messages.length) {
        outlookMessages = st.report.messages;
        if (st.report.checkedAt) {
          const ts = Date.parse(st.report.checkedAt);
          if (Number.isFinite(ts)) lastOutlook = ts;
        }
        saveOutlookState();
      }
      if (st.running) {
        outlookStatusMsg = st.message || 'Escaneando tu buzón de Outlook en segundo plano con Firefox…';
        clearTimeout(pollTimer);
        pollTimer = setTimeout(syncOutlookFromServer, 1200);
      } else if (st.report && st.report.complete === false && st.report.error) {
        outlookStatusMsg = '⚠️ ' + st.report.error;
      }
      renderOutlookBody();
    } catch (_) {}
  }

  async function triggerOutlookScan() {
    outlookScanning = true;
    outlookStatusMsg = 'Conectando con Firefox en segundo plano para revisar tu buzón estudiante@uniovi.es…';
    renderOutlookBody();
    if (!connected && !await connectLocal()) {
      outlookScanning = false;
      outlookStatusMsg = '⚠️ El motor local no está activo. Ejecuta abrir_campus.command en tu Mac o abre Outlook Web directamente.';
      renderOutlookBody();
      return;
    }
    try {
      const r = await fetch(apiBase + '/api/outlook-scan', {
        method: 'POST',
        headers: { 'X-Campus-Token': token }
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error || 'No se pudo iniciar el escaneo de Outlook');
      outlookStatusMsg = d.message || 'Escaneando tu buzón de Outlook en segundo plano con Firefox…';
      renderOutlookBody();
      clearTimeout(pollTimer);
      pollTimer = setTimeout(async () => {
        await syncOutlookFromServer();
        if (!outlookScanning) {
          outlookStatusMsg = '✅ Buzón sincronizado ahora mismo (' + outlookMessages.filter(m => m.category !== 'duo').length + ' correos importantes, ' + outlookMessages.filter(m => m.category === 'duo').length + ' boletines dUO ocultos).';
          window.dispatchEvent(new CustomEvent('campus-reviewed', { detail: 'Sincronizado buzón de Outlook con Firefox.' }));
          renderOutlookBody();
        }
      }, 1400);
    } catch (e) {
      outlookScanning = false;
      outlookStatusMsg = '⚠️ ' + e.message;
      renderOutlookBody();
    }
  }

  // =========================================================================
  // 3. TOPBAR BUTTONS & EVENT LISTENERS
  // =========================================================================
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'button review-trigger';
  trigger.innerHTML = '<span aria-hidden="true" class="topbar-btn-icon">📋</span> <span class="topbar-btn-text">Revisión</span>';
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-controls', 'review-dialog');
  trigger.setAttribute('aria-label', 'Revisión del campus');
  trigger.title = 'Revisión del campus';

  const outlookTrigger = document.createElement('button');
  outlookTrigger.type = 'button';
  outlookTrigger.className = 'button outlook-trigger';
  outlookTrigger.id = 'outlook-topbar-btn';
  outlookTrigger.innerHTML = '<span aria-hidden="true" class="topbar-btn-icon">✉️</span> <span class="topbar-btn-text">Revisar Outlook</span>';
  outlookTrigger.setAttribute('aria-haspopup', 'dialog');
  outlookTrigger.setAttribute('aria-controls', 'outlook-dialog');
  outlookTrigger.setAttribute('aria-label', 'Revisar correo institucional Outlook');
  outlookTrigger.title = 'Revisar correo institucional Outlook (estudiante@uniovi.es)';

  // Los botones de Revisión y Outlook ya no se insertan en la barra superior a petición del usuario.

  function updateReviewDate() {
    card.querySelector('#review-date').textContent = last
      ? 'Última revisión completa: ' + new Date(last).toLocaleString('es-ES', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
      : 'Pendiente de tu primera revisión completa';
  }
  updateReviewDate();

  const inputs = [...card.querySelectorAll('input[type="checkbox"]')];
  function updateReviewProgress() {
    const done = inputs.filter(i => i.checked).length;
    const pct = Math.round((done / inputs.length) * 100);
    card.querySelector('#review-progress-label').textContent = done + ' de ' + inputs.length + ' pasos verificados (' + pct + '%)';
    card.querySelector('#review-progress-fill').style.width = pct + '%';
    card.querySelector('#review-done').disabled = done !== inputs.length;
  }
  inputs.forEach(input => input.addEventListener('change', updateReviewProgress));

  trigger.addEventListener('click', () => {
    updateReviewDate();
    updateReviewProgress();
    card.showModal();
  });
  card.querySelector('[data-close-review]').addEventListener('click', () => card.close());
  card.querySelectorAll('[data-nav-close]').forEach(a => a.addEventListener('click', () => card.close()));
  card.querySelector('#review-outlook-btn').addEventListener('click', () => {
    card.close();
    openOutlookModal();
  });
  card.addEventListener('close', () => trigger.focus());

  card.querySelector('#review-done').addEventListener('click', () => {
    if (!inputs.every(i => i.checked)) return;
    last = Date.now();
    let msg = '✓ Revisión completa registrada en tu Historial.';
    try { localStorage.setItem(key, JSON.stringify({ last })); } catch (_) { msg = 'Revisión marcada en esta sesión.'; }
    updateReviewDate();
    window.dispatchEvent(new CustomEvent('campus-reviewed', { detail: card.querySelector('#review-notes').value.trim() }));
    card.querySelector('#review-notes').value = '';
    inputs.forEach(i => { i.checked = false; });
    updateReviewProgress();
    card.querySelector('#review-status').textContent = msg;
  });

  function openOutlookModal() {
    renderOutlookBody();
    outlookCard.showModal();
    syncOutlookFromServer();
  }

  outlookTrigger.addEventListener('click', openOutlookModal);
  outlookCard.addEventListener('close', () => {
    clearTimeout(pollTimer);
    outlookTrigger.focus();
  });

  outlookCard.addEventListener('click', async e => {
    const closeBtn = e.target.closest('[data-close-outlook]');
    if (closeBtn) {
      outlookCard.close();
      return;
    }
    const filterBtn = e.target.closest('[data-outlook-filter]');
    if (filterBtn) {
      outlookFilter = filterBtn.dataset.outlookFilter;
      renderOutlookBody(true);
      return;
    }
    const taskBtn = e.target.closest('[data-mail-task]');
    if (taskBtn) {
      addEmailToTasks(taskBtn.dataset.mailTask);
      return;
    }
    if (e.target.closest('#outlook-scan-now')) {
      await triggerOutlookScan();
      return;
    }
    if (e.target.closest('#outlook-mark-done')) {
      lastOutlook = Date.now();
      saveOutlookState();
      outlookStatusMsg = '✓ Revisión de correo registrada con fecha de hoy en tu Historial.';
      window.dispatchEvent(new CustomEvent('campus-reviewed', { detail: 'Revisión de correo Outlook (estudiante@uniovi.es) marcada al día.' }));
      renderOutlookBody();
      return;
    }
    if (e.target.closest('#outlook-copy')) {
      const request = 'Revisa mis correos de Outlook universitario (estudiante@uniovi.es) en Firefox. Excluye los boletines matinales de las ~09:20 (dUO estudiantes) y resume en una tabla los nuevos correos de docencia, secretaría y trámites pendientes.';
      try {
        await navigator.clipboard.writeText(request);
        outlookStatusMsg = '✓ Petición copiada al portapapeles.';
        renderOutlookBody(true);
      } catch (_) {}
    }
  });

  outlookCard.addEventListener('input', e => {
    if (e.target.id === 'outlook-search-input') {
      outlookSearch = e.target.value;
      renderOutlookBody(true);
    }
  });

  // Connect quietly on load so status badge is ready
  connectLocal().then(ok => {
    if (ok) syncOutlookFromServer();
  });
})();
