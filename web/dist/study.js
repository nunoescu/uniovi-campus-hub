/* Study Tracker Module - Simple, sensible, offline-first */
(() => {
  'use strict';

  const STORAGE_KEY = 'campus_study_v1';
  const Core = window.CampusStudyCore;
  const D = window.CampusData;

  if (!Core) {
    console.error('CampusStudyCore not found. Ensure study-core.js is loaded.');
    return;
  }

  // State
  let data = loadData();
  let timerMode = 'pomodoro'; // 'pomodoro' (25m), 'block' (50m), 'free' (cronómetro)
  let timerStatus = 'idle'; // 'idle', 'running', 'paused', 'finished'
  let timerSeconds = 25 * 60; // 25 mins by default
  let timerTargetSeconds = 25 * 60;
  let timerElapsedSeconds = 0;
  let timerInterval = null;
  let currentSubject = '04'; // Default to first semester subject EDAFI
  let manualExpanded = false;

  function loadData() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{"sessions":[]}');
      return Core.cleanStudyData(raw);
    } catch (_) {
      return { sessions: [] };
    }
  }

  function saveData() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      window.dispatchEvent(new CustomEvent('campus-study-updated'));
      if (window.CampusAuth && window.CampusAuth.pushUserData) {
        window.CampusAuth.pushUserData();
      }
    } catch (e) {
      console.error('Error saving study data:', e);
    }
  }

  function getSubjectsList() {
    const subs = (D && D.subjects) ? D.subjects.map(s => ({ code: s.code, name: s.name, short: s.code })) : [];
    return [{ code: 'general', name: 'Estudio general / Repaso' }, ...subs];
  }

  function getSubjectColor(code) {
    if (code === 'general') return { accent: '#475569', soft: '#F1F5F9', ink: '#1E293B' };
    return (D && D.subjectColors && D.subjectColors[code]) || { accent: '#0284C7', soft: '#E0F2FE', ink: '#0369A1' };
  }

  function getSubjectName(code) {
    if (code === 'general') return 'Estudio general';
    const s = D && D.subjects ? D.subjects.find(sub => sub.code === code) : null;
    return s ? s.name : code;
  }

  // Audio tone notification on timer finish
  function playBeep() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.15); // A5
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.6);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.6);
    } catch (_) {}
  }

  // Timer controls
  function setTimerMode(mode) {
    if (timerStatus === 'running') return;
    timerMode = mode;
    if (mode === 'pomodoro') {
      timerTargetSeconds = 25 * 60;
      timerSeconds = timerTargetSeconds;
    } else if (mode === 'block') {
      timerTargetSeconds = 50 * 60;
      timerSeconds = timerTargetSeconds;
    } else {
      timerTargetSeconds = 0;
      timerSeconds = 0;
    }
    timerElapsedSeconds = 0;
    timerStatus = 'idle';
    updateTimerDisplay();
  }

  function startTimer() {
    if (timerStatus === 'running') return;
    timerStatus = 'running';
    clearInterval(timerInterval);
    const startTime = Date.now() - (timerElapsedSeconds * 1000);

    timerInterval = setInterval(() => {
      const actualElapsed = Math.floor((Date.now() - startTime) / 1000);
      timerElapsedSeconds = actualElapsed;

      if (timerMode === 'free') {
        timerSeconds = actualElapsed;
      } else {
        const remaining = Math.max(0, timerTargetSeconds - actualElapsed);
        timerSeconds = remaining;
        if (remaining <= 0) {
          clearInterval(timerInterval);
          timerStatus = 'finished';
          playBeep();
          saveCurrentSession();
        }
      }
      updateTimerDisplay();
    }, 500);

    updateTimerDisplay();
  }

  function pauseTimer() {
    if (timerStatus !== 'running') return;
    clearInterval(timerInterval);
    timerStatus = 'paused';
    updateTimerDisplay();
  }

  function resetTimer() {
    clearInterval(timerInterval);
    timerStatus = 'idle';
    timerElapsedSeconds = 0;
    if (timerMode === 'pomodoro') {
      timerSeconds = 25 * 60;
    } else if (timerMode === 'block') {
      timerSeconds = 50 * 60;
    } else {
      timerSeconds = 0;
    }
    updateTimerDisplay();
  }

  function saveCurrentSession() {
    const mins = Math.max(1, Math.round(timerElapsedSeconds / 60));
    const noteInput = document.getElementById('study-quick-note-input');
    const note = noteInput ? noteInput.value.trim() : '';

    const newSession = {
      id: 'session-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
      subject: currentSubject,
      minutes: mins,
      date: Core.dateKey(new Date()),
      note: note,
      createdAt: new Date().toISOString()
    };

    data.sessions.unshift(newSession);
    data = Core.cleanStudyData(data);
    saveData();

    // Reset timer
    clearInterval(timerInterval);
    timerStatus = 'idle';
    timerElapsedSeconds = 0;
    if (timerMode === 'pomodoro') timerSeconds = 25 * 60;
    else if (timerMode === 'block') timerSeconds = 50 * 60;
    else timerSeconds = 0;

    if (noteInput) noteInput.value = '';
    renderStudy();
  }

  function updateTimerDisplay() {
    const displayEl = document.getElementById('study-timer-display');
    if (displayEl) {
      displayEl.textContent = Core.formatTimer(timerSeconds);
    }
    const statusEl = document.getElementById('study-timer-status');
    if (statusEl) {
      statusEl.className = 'study-timer-status ' + timerStatus;
      if (timerStatus === 'running') statusEl.textContent = 'En curso…';
      else if (timerStatus === 'paused') statusEl.textContent = 'En pausa';
      else if (timerStatus === 'finished') statusEl.textContent = '¡Sesión completada!';
      else statusEl.textContent = 'Listo para empezar';
    }

    const startBtn = document.getElementById('study-start-btn');
    const pauseBtn = document.getElementById('study-pause-btn');
    const saveBtn = document.getElementById('study-save-btn');

    if (startBtn && pauseBtn) {
      if (timerStatus === 'running') {
        startBtn.hidden = true;
        pauseBtn.hidden = false;
      } else {
        startBtn.hidden = false;
        pauseBtn.hidden = true;
        startBtn.textContent = timerStatus === 'paused' ? 'Reanudar' : 'Iniciar';
      }
    }

    if (saveBtn) {
      // Allow saving if elapsed is at least 30 seconds
      saveBtn.disabled = timerElapsedSeconds < 30;
    }
  }

  function logManualSession(subject, minutesVal, dateVal, noteVal) {
    const mins = Core.parseMinutes(minutesVal);
    if (!mins) return false;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(dateVal) ? dateVal : Core.dateKey(new Date());

    const newSession = {
      id: 'session-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
      subject: subject || 'general',
      minutes: mins,
      date: date,
      note: (noteVal || '').trim(),
      createdAt: new Date().toISOString()
    };

    data.sessions.unshift(newSession);
    data = Core.cleanStudyData(data);
    saveData();
    renderStudy();
    return true;
  }

  function deleteSession(id) {
    data.sessions = data.sessions.filter(s => s.id !== id);
    saveData();
    renderStudy();
  }

  // Render main screen
  function renderStudy() {
    const container = document.getElementById('screen-estudio');
    if (!container) return;

    const stats = Core.calculateStats(data.sessions, new Date());
    const subjects = getSubjectsList();
    const currentColor = getSubjectColor(currentSubject);

    // Subject breakdown sorted by minutes
    const breakdownEntries = Object.entries(stats.bySubject)
      .map(([code, mins]) => ({ code, mins, name: getSubjectName(code), color: getSubjectColor(code) }))
      .sort((a, b) => b.mins - a.mins);

    const todayStr = Core.dateKey(new Date());

    container.innerHTML = `
      <div class="study-container">
        <!-- Bento Stats -->
        <div class="study-bento">
          <article class="stat-card stat-today">
            <div class="stat-top"><span>Hoy</span><span data-icon="clock"></span></div>
            <div class="stat-main">${Core.formatDuration(stats.todayMinutes)}</div>
            <p class="stat-sub">${stats.todayMinutes > 0 ? '¡Buen trabajo hoy!' : 'Sin sesiones hoy'}</p>
          </article>
          <article class="stat-card">
            <div class="stat-top"><span>Esta semana</span><span data-icon="calendar"></span></div>
            <div class="stat-main">${Core.formatDuration(stats.weekMinutes)}</div>
            <p class="stat-sub">Semana en curso</p>
          </article>
          <article class="stat-card stat-streak">
            <div class="stat-top"><span>Racha de estudio</span><span>🔥</span></div>
            <div class="stat-main">${stats.streakDays} ${stats.streakDays === 1 ? 'día' : 'días'}</div>
            <p class="stat-sub">${stats.streakDays > 0 ? 'Días seguidos estudiando' : 'Estudia hoy para empezar'}</p>
          </article>
          <article class="stat-card">
            <div class="stat-top"><span>Total acumulado</span><span data-icon="check"></span></div>
            <div class="stat-main">${Core.formatDuration(stats.totalMinutes)}</div>
            <p class="stat-sub">${stats.totalSessions} ${stats.totalSessions === 1 ? 'sesión' : 'sesiones'}</p>
          </article>
        </div>

        <!-- Main Study Grid -->
        <div class="study-grid">
          <!-- Left: Timer & Manual Log -->
          <div style="display:flex;flex-direction:column;gap:18px;">
            <!-- Timer Card -->
            <div class="study-card study-timer-card" style="--active-subject-color: ${currentColor.accent};">
              <div class="study-timer-top">
                <div class="study-presets" role="tablist">
                  <button type="button" class="study-preset-btn" data-preset="pomodoro" aria-pressed="${timerMode === 'pomodoro'}">Pomodoro 25m</button>
                  <button type="button" class="study-preset-btn" data-preset="block" aria-pressed="${timerMode === 'block'}">Bloque 50m</button>
                  <button type="button" class="study-preset-btn" data-preset="free" aria-pressed="${timerMode === 'free'}">Libre</button>
                </div>
                <select id="study-subject-select" class="study-subject-select" aria-label="Asignatura de estudio">
                  ${subjects.map(s => `<option value="${s.code}" ${s.code === currentSubject ? 'selected' : ''}>${s.name}</option>`).join('')}
                </select>
              </div>

              <div id="study-timer-display" class="study-timer-display">${Core.formatTimer(timerSeconds)}</div>
              <div>
                <span id="study-timer-status" class="study-timer-status ${timerStatus}">
                  ${timerStatus === 'running' ? 'En curso…' : timerStatus === 'paused' ? 'En pausa' : 'Listo para empezar'}
                </span>
              </div>

              <div class="study-timer-controls">
                <button type="button" id="study-start-btn" class="button primary" ${timerStatus === 'running' ? 'hidden' : ''}>
                  ${timerStatus === 'paused' ? 'Reanudar' : 'Iniciar'}
                </button>
                <button type="button" id="study-pause-btn" class="button secondary" ${timerStatus === 'running' ? '' : 'hidden'}>
                  Pausar
                </button>
                <button type="button" id="study-save-btn" class="button secondary" ${timerElapsedSeconds < 30 ? 'disabled' : ''} title="Guardar sesión registrada en tu historial">
                  Guardar sesión
                </button>
                <button type="button" id="study-reset-btn" class="button compact text-button" title="Reiniciar cronómetro">
                  Reiniciar
                </button>
              </div>

              <div class="study-quick-note">
                <input type="text" id="study-quick-note-input" placeholder="Nota opcional de la sesión (ej. Problemas boletín 2, tema 3…)" maxlength="150" />
              </div>
            </div>

            <!-- Manual Log Toggle / Card -->
            <div class="study-card">
              <div class="study-manual-toggle">
                <div>
                  <strong style="font-size:15px;color:var(--ink);">¿Estudiaste sin el cronómetro?</strong>
                  <div style="font-size:13px;color:var(--muted);margin-top:2px;">Registra una sesión manual en segundos.</div>
                </div>
                <button type="button" id="study-toggle-manual-btn" class="button compact secondary">
                  ${manualExpanded ? 'Cerrar' : '+ Añadir sesión'}
                </button>
              </div>

              <form id="study-manual-form" class="study-manual-form" ${manualExpanded ? '' : 'hidden'}>
                <div>
                  <label>
                    Asignatura
                    <select name="subject" required>
                      ${subjects.map(s => `<option value="${s.code}" ${s.code === currentSubject ? 'selected' : ''}>${s.name}</option>`).join('')}
                    </select>
                  </label>
                </div>
                <div>
                  <label>
                    Tiempo (ej. 45 min, 1h 30m)
                    <input type="text" name="duration" placeholder="ej. 50 min, 1h 30m" required />
                  </label>
                </div>
                <div>
                  <label>
                    Fecha
                    <input type="date" name="date" value="${todayStr}" required />
                  </label>
                </div>
                <div>
                  <label>
                    Nota opcional
                    <input type="text" name="note" placeholder="ej. Repaso examen parcial" maxlength="150" />
                  </label>
                </div>
                <div class="full-width" style="display:flex;justify-content:flex-end;">
                  <button type="submit" class="button primary">Guardar sesión manual</button>
                </div>
              </form>
            </div>
          </div>

          <!-- Right: Breakdown & Recent History -->
          <div style="display:flex;flex-direction:column;gap:18px;">
            <!-- Breakdown by subject -->
            <div class="study-card">
              <h3 style="font-size:16px;font-weight:700;margin:0 0 12px;color:var(--ink);">Distribución por materia</h3>
              ${breakdownEntries.length === 0 ? `
                <p class="study-empty">Aún no hay tiempo registrado. ¡Inicia una sesión para ver tu reparto de horas!</p>
              ` : `
                <div class="study-breakdown-list">
                  ${breakdownEntries.map(b => `
                    <div class="study-breakdown-item" style="--item-color: ${b.color.accent};">
                      <div class="study-breakdown-info">
                        <span class="study-badge" style="--badge-bg: ${b.color.soft}; --badge-ink: ${b.color.ink};">${b.code}</span>
                        <span class="study-breakdown-name">${b.name}</span>
                      </div>
                      <span class="study-breakdown-time">${Core.formatDuration(b.mins)}</span>
                    </div>
                  `).join('')}
                </div>
              `}
            </div>

            <!-- History List -->
            <div class="study-card">
              <div class="study-history-header">
                <h3>Historial reciente</h3>
                <span style="font-size:12px;color:var(--muted);font-weight:500;">${data.sessions.length} sesiones</span>
              </div>
              ${data.sessions.length === 0 ? `
                <p class="study-empty">No hay sesiones anteriores registradas.</p>
              ` : `
                <div class="study-history-list">
                  ${data.sessions.slice(0, 30).map(s => {
                    const c = getSubjectColor(s.subject);
                    const isToday = s.date === todayStr;
                    return `
                      <div class="study-history-item">
                        <div class="study-history-left">
                          <span class="study-badge" style="--badge-bg: ${c.soft}; --badge-ink: ${c.ink};">${s.subject}</span>
                          <div class="study-history-details">
                            <div class="study-history-title">
                              <span>${isToday ? 'Hoy' : s.date}</span>
                              <span style="font-size:12px;font-weight:400;color:var(--muted);">· ${getSubjectName(s.subject)}</span>
                            </div>
                            ${s.note ? `<div class="study-history-note" title="${s.note}">${s.note}</div>` : ''}
                          </div>
                        </div>
                        <div class="study-history-right">
                          <span class="study-history-duration">${Core.formatDuration(s.minutes)}</span>
                          <button type="button" class="study-delete-btn" data-delete-session="${s.id}" title="Eliminar sesión" aria-label="Eliminar sesión">✕</button>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              `}
            </div>
          </div>
        </div>
      </div>
    `;

    // Hydrate icons in the container
    if (typeof window.hydrateIcons === 'function') {
      window.hydrateIcons();
    }
  }

  // Event delegations
  document.addEventListener('click', e => {
    // Preset buttons
    const presetBtn = e.target.closest('[data-preset]');
    if (presetBtn) {
      const mode = presetBtn.dataset.preset;
      setTimerMode(mode);
      document.querySelectorAll('[data-preset]').forEach(b => {
        b.setAttribute('aria-pressed', b.dataset.preset === mode ? 'true' : 'false');
      });
      return;
    }

    // Start
    if (e.target.closest('#study-start-btn')) {
      startTimer();
      return;
    }

    // Pause
    if (e.target.closest('#study-pause-btn')) {
      pauseTimer();
      return;
    }

    // Save
    if (e.target.closest('#study-save-btn')) {
      saveCurrentSession();
      return;
    }

    // Reset
    if (e.target.closest('#study-reset-btn')) {
      resetTimer();
      return;
    }

    // Toggle manual form
    if (e.target.closest('#study-toggle-manual-btn')) {
      manualExpanded = !manualExpanded;
      const form = document.getElementById('study-manual-form');
      const btn = document.getElementById('study-toggle-manual-btn');
      if (form) form.hidden = !manualExpanded;
      if (btn) btn.textContent = manualExpanded ? 'Cerrar' : '+ Añadir sesión';
      return;
    }

    // Delete session
    const delBtn = e.target.closest('[data-delete-session]');
    if (delBtn) {
      const id = delBtn.dataset.deleteSession;
      deleteSession(id);
      return;
    }
  });

  document.addEventListener('change', e => {
    if (e.target.id === 'study-subject-select') {
      currentSubject = e.target.value;
      const card = document.querySelector('.study-timer-card');
      if (card) {
        const c = getSubjectColor(currentSubject);
        card.style.setProperty('--active-subject-color', c.accent);
      }
    }
  });

  document.addEventListener('submit', e => {
    if (e.target.id === 'study-manual-form') {
      e.preventDefault();
      const form = new FormData(e.target);
      const sub = form.get('subject');
      const dur = form.get('duration');
      const date = form.get('date');
      const note = form.get('note');

      const ok = logManualSession(sub, dur, date, note);
      if (ok) {
        manualExpanded = false;
        renderStudy();
      } else {
        alert('Por favor introduce una duración válida (ej. 45 min, 1h 30m o 50).');
      }
    }
  });

  // Export public API
  window.CampusStudy = {
    render: renderStudy,
    getData: () => data,
    logManual: logManualSession,
    deleteSession: deleteSession,
    setMode: setTimerMode,
    start: startTimer,
    pause: pauseTimer,
    reset: resetTimer
  };

  // Listen to route changes
  window.addEventListener('campus-route', e => {
    if (e.detail === 'estudio') {
      renderStudy();
    }
  });

})();
