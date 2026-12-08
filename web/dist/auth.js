(function() {
  'use strict';

  var config = window.SUPABASE_CONFIG || {};
  var isLocal = typeof location !== 'undefined' && (location.hostname === 'localhost' || location.hostname === '127.0.0.1' || location.protocol === 'file:');
  var client = null;
  var currentUser = null;
  var syncDebounceTimer = null;
  var isPulling = false;
  var pendingOfflinePush = false;

  function mergeEvaluationsByTimestamp(cloudEvals, localEvals) {
    var cObj = (cloudEvals && typeof cloudEvals === 'object') ? cloudEvals : {};
    var lObj = (localEvals && typeof localEvals === 'object') ? localEvals : {};
    var out = {};
    var keys = new Set(Object.keys(cObj).concat(Object.keys(lObj)));
    keys.forEach(function(k) {
      if (k === '06') return;
      var cEntry = cObj[k];
      var lEntry = lObj[k];
      if (cEntry && lEntry) {
        var cTs = Number(cEntry.updatedAt) || 0;
        var lTs = Number(lEntry.updatedAt) || 0;
        out[k] = (cTs > lTs) ? cEntry : lEntry;
      } else {
        out[k] = lEntry || cEntry;
      }
    });
    return out;
  }

  function initClient() {
    if (typeof window !== 'undefined' && window.supabase && window.supabase.createClient && config.url && config.anonKey) {
      try {
        client = window.supabase.createClient(config.url, config.anonKey, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
          }
        });
        return client;
      } catch (err) {
        console.error('Error al inicializar Supabase:', err);
      }
    }
    return null;
  }

  function isEmailAllowed(email) {
    if (!email) return false;
    var norm = email.trim().toLowerCase();
    var allowed = (config.allowedEmail || 'demo@example.com').trim().toLowerCase();
    return norm === allowed;
  }

  function showApp() {
    var app = document.getElementById('app');
    var authScreen = document.getElementById('auth-screen');
    if (app) app.style.display = '';
    if (authScreen) authScreen.remove();
    renderUserBadge();
    if (currentUser) {
      pullUserData();
    }
  }

  function hideApp() {
    var app = document.getElementById('app');
    if (app) app.style.display = 'none';
  }

  function renderUserBadge() {
    var topbarRight = document.querySelector('.topbar-right');
    if (!topbarRight) return;
    var existing = document.getElementById('user-pill');
    if (existing) existing.remove();

    var pill = document.createElement('div');
    pill.id = 'user-pill';
    pill.className = 'user-auth-pill';
    
    if (currentUser && currentUser.email) {
      pill.innerHTML = '<span>☁️</span><strong>' + escapeHtml(currentUser.email) + '</strong><button class="user-logout-button" id="logout-btn" title="Cerrar sesión">Salir</button>';
      topbarRight.insertBefore(pill, topbarRight.firstChild);
      var btn = document.getElementById('logout-btn');
      if (btn) {
        btn.addEventListener('click', function() {
          logout();
        });
      }
    } else if (!client) {
      pill.innerHTML = '<span>✨</span><strong>Modo Demo</strong>' + (isLocal ? '<button class="user-logout-button" id="login-pill-btn" title="Conectar nube de Supabase" style="margin-left:6px;background:none;border:none;color:#0066FF;cursor:pointer;text-decoration:underline;font-size:0.75rem;">Sincronizar</button>' : '');
      topbarRight.insertBefore(pill, topbarRight.firstChild);
      var loginPillBtn = document.getElementById('login-pill-btn');
      if (loginPillBtn) {
        loginPillBtn.addEventListener('click', function() {
          renderAuthUI();
        });
      }
    } else if (isLocal) {
      pill.innerHTML = '<span>🏠</span><strong>Modo local</strong>';
      topbarRight.insertBefore(pill, topbarRight.firstChild);
    }
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, function(m) {
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];
    });
  }

  function renderAuthUI(errorMsg, successMsg) {
    hideApp();
    var existing = document.getElementById('auth-screen');
    if (existing) existing.remove();

    var wrap = document.createElement('div');
    wrap.id = 'auth-screen';

    var allowedEmail = config.allowedEmail || 'demo@example.com';
    var isConfigured = Boolean(config.url && config.anonKey);

    var html = '<div class="auth-card">' +
      '<div class="auth-brand">' +
        '<img class="auth-logo" src="assets/universidad_de_oviedo.png" alt="Universidad de Oviedo" width="64" height="70">' +
        '<h1 class="auth-title">Campus Física</h1>' +
        '<p class="auth-subtitle">Universidad de Oviedo · 2026–2027</p>' +
        '<div><span class="auth-badge">🔒 Acceso Privado</span></div>' +
      '</div>';

    if (!isConfigured) {
      html += '<div class="auth-alert error">' +
        '<strong>Configuración pendiente:</strong><br>' +
        'Añade el <code>url</code> y <code>anonKey</code> de tu proyecto Supabase en <code>supabase-config.js</code> para activar el acceso en la nube.' +
      '</div>';
      if (isLocal) {
        html += '<button type="button" class="auth-button" id="bypass-btn">Continuar en modo local</button>';
      }
      html += '</div>';
      wrap.innerHTML = html;
      document.body.appendChild(wrap);

      var bypass = document.getElementById('bypass-btn');
      if (bypass) {
        bypass.addEventListener('click', function() {
          showApp();
        });
      }
      return;
    }

    if (errorMsg) {
      html += '<div class="auth-alert error">' + escapeHtml(errorMsg) + '</div>';
    }
    if (successMsg) {
      html += '<div class="auth-alert success">' + escapeHtml(successMsg) + '</div>';
    }

    html += '<form class="auth-form" id="auth-form">' +
      '<div class="auth-field">' +
        '<label class="auth-label" for="auth-email">Correo autorizado</label>' +
        '<input class="auth-input" type="email" id="auth-email" required value="' + escapeHtml(allowedEmail) + '" autocomplete="email">' +
      '</div>' +
      '<div class="auth-field">' +
        '<label class="auth-label" for="auth-password">Contraseña</label>' +
        '<input class="auth-input" type="password" id="auth-password" required placeholder="Tu contraseña" autocomplete="current-password">' +
      '</div>' +
      '<button type="submit" class="auth-button" id="submit-btn">Entrar al Campus</button>' +
      '<button type="button" class="auth-secondary-btn" id="magic-btn">O recibir enlace mágico por correo</button>' +
      '<button type="button" class="auth-secondary-btn" id="signup-btn" style="border:none; color:#94a3b8; font-size:0.775rem;">¿Primera vez? Crear contraseña para este correo</button>';

    if (isLocal) {
      html += '<button type="button" class="auth-secondary-btn" id="cancel-local-btn" style="border:none; color:#0066FF; font-size:0.8rem; margin-top:8px;">Volver al modo local sin sincronizar</button>';
    }

    html += '</form></div>';

    wrap.innerHTML = html;
    document.body.appendChild(wrap);

    bindAuthEvents();
  }

  function bindAuthEvents() {
    var form = document.getElementById('auth-form');
    var emailInput = document.getElementById('auth-email');
    var passInput = document.getElementById('auth-password');
    var submitBtn = document.getElementById('submit-btn');
    var magicBtn = document.getElementById('magic-btn');
    var signupBtn = document.getElementById('signup-btn');
    var cancelLocalBtn = document.getElementById('cancel-local-btn');

    if (cancelLocalBtn) {
      cancelLocalBtn.addEventListener('click', function() {
        showApp();
      });
    }

    if (form) {
      form.addEventListener('submit', async function(e) {
        e.preventDefault();
        var email = (emailInput.value || '').trim();
        var password = passInput.value;

        if (!isEmailAllowed(email)) {
          renderAuthUI('Acceso denegado: solo el correo ' + config.allowedEmail + ' tiene autorización.');
          return;
        }

        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="auth-spinner"></span> Verificando...';

        try {
          var res = await client.auth.signInWithPassword({ email: email, password: password });
          if (res.error) throw res.error;
          if (res.data && res.data.user) {
            currentUser = res.data.user;
            showApp();
          }
        } catch (err) {
          renderAuthUI(err.message || 'Contraseña incorrecta o usuario no encontrado.');
        }
      });
    }

    if (magicBtn) {
      magicBtn.addEventListener('click', async function() {
        var email = (emailInput.value || '').trim();
        if (!isEmailAllowed(email)) {
          renderAuthUI('Acceso denegado: solo el correo ' + config.allowedEmail + ' tiene autorización.');
          return;
        }

        magicBtn.disabled = true;
        magicBtn.innerHTML = '<span class="auth-spinner"></span> Enviando enlace...';

        try {
          var res = await client.auth.signInWithOtp({
            email: email,
            options: { emailRedirectTo: location.origin }
          });
          if (res.error) throw res.error;
          renderAuthUI(null, 'Te hemos enviado un enlace de acceso a ' + email + '. Revisa tu bandeja de entrada o spam.');
        } catch (err) {
          renderAuthUI(err.message || 'Error al enviar enlace de acceso.');
        }
      });
    }

    if (signupBtn) {
      signupBtn.addEventListener('click', async function() {
        var email = (emailInput.value || '').trim();
        var password = passInput.value;
        if (!password || password.length < 6) {
          renderAuthUI('Escribe una contraseña de al menos 6 caracteres en el campo de contraseña antes de registrarte.');
          return;
        }
        if (!isEmailAllowed(email)) {
          renderAuthUI('Acceso denegado: solo el correo ' + config.allowedEmail + ' puede registrarse.');
          return;
        }

        signupBtn.disabled = true;
        signupBtn.textContent = 'Registrando usuario...';

        try {
          var res = await client.auth.signUp({ email: email, password: password });
          if (res.error) throw res.error;
          if (res.data && res.data.session) {
            currentUser = res.data.user;
            showApp();
          } else {
            renderAuthUI(null, 'Usuario registrado. Ya puedes iniciar sesión con tu correo y contraseña.');
          }
        } catch (err) {
          renderAuthUI(err.message || 'Error en el registro.');
        }
      });
    }
  }

  async function logout() {
    if (client) {
      try {
        await client.auth.signOut();
      } catch (e) {
        console.warn('Error al cerrar sesión:', e);
      }
    }
    currentUser = null;
    if (isLocal) {
      showApp();
    } else {
      renderAuthUI(null, 'Sesión cerrada correctamente.');
    }
  }

  async function pullUserData() {
    if (!client || !currentUser) return;
    try {
      var res = await client.from('user_app_data').select('data').eq('user_id', currentUser.id).maybeSingle();
      var cloud = (res && res.data && res.data.data) ? res.data.data : null;
      
      var localHub = null;
      try { localHub = JSON.parse(localStorage.getItem('campus_hub_v1')); } catch(_) {}
      
      var localPrefs = null;
      try { localPrefs = JSON.parse(localStorage.getItem('campus_preferences_v2')); } catch(_) {}
      
      var localEvals = null;
      try { localEvals = JSON.parse(localStorage.getItem('campus_evaluations_v1')); } catch(_) {}
      
      var localReview = null;
      try { localReview = JSON.parse(localStorage.getItem('campus_review_v1')); } catch(_) {}

      var cloudHasTasks = Boolean(cloud && cloud.hub && Array.isArray(cloud.hub.tasks) && cloud.hub.tasks.length > 0);
      var localHasTasks = Boolean(localHub && Array.isArray(localHub.tasks) && localHub.tasks.length > 0);

      // If cloud is empty or cloud.hub has 0 tasks, but local has tasks, push local to cloud
      if (!cloudHasTasks) {
        if (localHasTasks) {
          pushUserData();
        }
        return;
      }

      var updated = false;

      // 1. Merge Hub
      if (cloud.hub && typeof cloud.hub === 'object') {
        var mergedHub = localHasTasks ? localHub : { tasks: [], history: [], procedures: {} };
        var taskMap = new Map();
        var obsoleteSet = (window.CampusHubCore && window.CampusHubCore.obsoleteTaskIds) ? window.CampusHubCore.obsoleteTaskIds : new Set(['exam-elec-ord','fe-tg-1','fe-tg-2','fe-tg-3','fe-tg-4','myo-tg-1s','em-tg-1s','em-tg-2s','ffm-tg-2s','qm-tg-2s','trlf-tg-2s','myo-tg-2s','edafii-tg-2s']);
        var isExcludedTask = function(t) {
          return !t || !t.id || obsoleteSet.has(t.id) || t.subject === '06';
        };
        
        // Populate from cloud first
        (cloud.hub.tasks || []).forEach(function(t) {
          if (!isExcludedTask(t)) taskMap.set(t.id, Object.assign({}, t));
        });
        
        // Merge with local tasks
        (mergedHub.tasks || []).forEach(function(t) {
          if (isExcludedTask(t)) return;
          if (taskMap.has(t.id)) {
            var ct = taskMap.get(t.id);
            if (t.done && !ct.done) ct.done = true;
            if (t.notes && !ct.notes) ct.notes = t.notes;
            if (t.due && !ct.due) ct.due = t.due;
          } else {
            taskMap.set(t.id, t);
          }
        });
        
        mergedHub.tasks = Array.from(taskMap.values());
        if (window.CampusHubCore && window.CampusHubCore.dedupTaskList) {
          mergedHub.tasks = window.CampusHubCore.dedupTaskList(mergedHub.tasks);
        }
        if (window.CampusHubCore && window.CampusHubCore.ensureDefaultTasks) {
          mergedHub.tasks = window.CampusHubCore.ensureDefaultTasks(mergedHub.tasks).tasks;
        }
        mergedHub.procedures = Object.assign({}, (cloud.hub.procedures || {}), (mergedHub.procedures || {}));
        
        // Merge history
        var historyMap = new Map();
        ((cloud.hub.history || []).concat(mergedHub.history || [])).forEach(function(h) {
          if (h && h.date && h.summary) {
            historyMap.set(h.date + ':' + h.summary, h);
          }
        });
        mergedHub.history = Array.from(historyMap.values()).sort(function(a, b) { return b.date - a.date; }).slice(0, 2000);
        
        localStorage.setItem('campus_hub_v1', JSON.stringify(mergedHub));
        updated = true;
      }

      // 2. Merge Preferences
      if (cloud.preferences && typeof cloud.preferences === 'object') {
        var curPrefs = localPrefs || {};
        var mergedGroups = Object.assign({}, cloud.preferences.groups || {}, curPrefs.groups || {});
        delete mergedGroups['06'];
        var mergedConfirmed = Object.assign({}, cloud.preferences.confirmed || {}, curPrefs.confirmed || {});
        Object.keys(mergedConfirmed).forEach(function(k) {
          if (k.indexOf('06:') === 0) delete mergedConfirmed[k];
        });
        var mergedPrefs = {
          view: curPrefs.view || cloud.preferences.view || 'week',
          groups: mergedGroups,
          collapsed: curPrefs.collapsed !== undefined ? curPrefs.collapsed : (cloud.preferences.collapsed || false),
          confirmed: mergedConfirmed,
          onlyConfirmed: curPrefs.onlyConfirmed !== undefined ? curPrefs.onlyConfirmed : (cloud.preferences.onlyConfirmed || false),
          showAllSubgroups: curPrefs.showAllSubgroups !== undefined ? curPrefs.showAllSubgroups : (cloud.preferences.showAllSubgroups || false)
        };
        localStorage.setItem('campus_preferences_v2', JSON.stringify(mergedPrefs));
        updated = true;
      }

      // 3. Merge Evaluations (newest updatedAt per subject wins across devices)
      if (cloud.evaluations && typeof cloud.evaluations === 'object') {
        var mergedEvals = mergeEvaluationsByTimestamp(cloud.evaluations, localEvals);
        localStorage.setItem('campus_evaluations_v1', JSON.stringify(mergedEvals));
        updated = true;
      }

      // 4. Merge Study sessions (union by session id)
      if (cloud.study && Array.isArray(cloud.study.sessions)) {
        var localStudy = null;
        try { localStudy = JSON.parse(localStorage.getItem('campus_study_v1')); } catch(_) {}
        var sMap = new Map();
        cloud.study.sessions.concat((localStudy && Array.isArray(localStudy.sessions)) ? localStudy.sessions : []).forEach(function(s) {
          if (s && s.id) sMap.set(s.id, s);
        });
        var mergedSessions = Array.from(sMap.values()).sort(function(a, b) { return (b.ts || 0) - (a.ts || 0); });
        localStorage.setItem('campus_study_v1', JSON.stringify({ sessions: mergedSessions }));
        updated = true;
      }

      // 5. Merge Attendance
      if (cloud.attendance && typeof cloud.attendance === 'object') {
        var localAtt = null;
        try { localAtt = JSON.parse(localStorage.getItem('campus_attendance_v1')); } catch(_) {}
        localStorage.setItem('campus_attendance_v1', JSON.stringify(Object.assign({}, cloud.attendance, localAtt || {})));
        updated = true;
      }

      // 6. Merge Review
      if (cloud.review && cloud.review.last) {
        var curLast = localReview ? localReview.last : null;
        var latestLast = curLast ? Math.max(curLast, cloud.review.last) : cloud.review.last;
        localStorage.setItem('campus_review_v1', JSON.stringify({ last: latestLast }));
        updated = true;
      }

      if (updated) {
        isPulling = true;
        try {
          window.dispatchEvent(new CustomEvent('campus-tasks-updated'));
          window.dispatchEvent(new CustomEvent('campus-eval-updated'));
          window.dispatchEvent(new CustomEvent('campus-preferences-updated'));
          window.dispatchEvent(new CustomEvent('campus-study-updated'));
          window.dispatchEvent(new CustomEvent('campus-reviewed'));
        } finally {
          isPulling = false;
        }
      }

      if (pendingOfflinePush) {
        pushUserData();
      }
    } catch (e) {
      console.warn('Error al sincronizar datos desde la nube:', e);
    }
  }

  async function pushUserData() {
    if (!client || !currentUser || isPulling) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      pendingOfflinePush = true;
      return;
    }
    clearTimeout(syncDebounceTimer);
    syncDebounceTimer = setTimeout(async function() {
      try {
        var hub = null;
        try { hub = JSON.parse(localStorage.getItem('campus_hub_v1') || '{}'); } catch(_) {}
        
        // Safety guard: never push an empty task list to cloud
        if (!hub || !Array.isArray(hub.tasks) || hub.tasks.length === 0) {
          return;
        }

        var payload = {
          preferences: JSON.parse(localStorage.getItem('campus_preferences_v2') || '{}'),
          evaluations: JSON.parse(localStorage.getItem('campus_evaluations_v1') || '{}'),
          study: JSON.parse(localStorage.getItem('campus_study_v1') || '{"sessions":[]}'),
          attendance: JSON.parse(localStorage.getItem('campus_attendance_v1') || '{}'),
          review: JSON.parse(localStorage.getItem('campus_review_v1') || '{}'),
          hub: hub
        };

        var res = await client.from('user_app_data').upsert({
          user_id: currentUser.id,
          email: currentUser.email,
          data: payload,
          updated_at: new Date().toISOString()
        });
        if (res && res.error) throw res.error;
        pendingOfflinePush = false;
      } catch (e) {
        pendingOfflinePush = true;
        console.warn('Error al guardar datos en la nube (se reintentará al recuperar conexión):', e);
      }
    }, 800);
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('online', function() {
      if (pendingOfflinePush) pushUserData();
    });
    window.addEventListener('storage', function(e) {
      if (e.key && e.key.startsWith('campus_')) {
        pushUserData();
      }
    });
    window.addEventListener('campus-tasks-updated', function() {
      pushUserData();
    });
    window.addEventListener('campus-eval-updated', function() {
      pushUserData();
    });
    window.addEventListener('campus-preferences-updated', function() {
      pushUserData();
    });
    window.addEventListener('campus-study-updated', function() {
      pushUserData();
    });
    window.addEventListener('campus-reviewed', function() {
      pushUserData();
    });
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', function() {
        if (document.visibilityState === 'visible') {
          pullUserData();
        }
      });
    }
  }

  async function checkAuth() {
    initClient();

    if (!client) {
      showApp();
      return;
    }

    try {
      var sessionRes = await client.auth.getSession();
      var session = sessionRes.data ? sessionRes.data.session : null;

      if (session && session.user && isEmailAllowed(session.user.email)) {
        currentUser = session.user;
        showApp();
      } else if (session && session.user && !isEmailAllowed(session.user.email)) {
        await client.auth.signOut();
        currentUser = null;
        if (isLocal) showApp();
        else renderAuthUI('Acceso denegado: ' + session.user.email + ' no tiene permiso.');
      } else {
        if (isLocal) {
          showApp();
        } else {
          renderAuthUI();
        }
      }

      client.auth.onAuthStateChange(function(event, currentSession) {
        if (event === 'SIGNED_IN' && currentSession && currentSession.user) {
          if (isEmailAllowed(currentSession.user.email)) {
            currentUser = currentSession.user;
            showApp();
          } else {
            client.auth.signOut();
            currentUser = null;
            if (isLocal) showApp();
            else renderAuthUI('Acceso denegado: usuario no autorizado.');
          }
        } else if (event === 'SIGNED_OUT') {
          currentUser = null;
          if (isLocal) showApp();
          else renderAuthUI();
        }
      });
    } catch (err) {
      console.warn('Verificación de sesión omitida:', err);
      if (isLocal) showApp();
      else renderAuthUI('Error al verificar sesión.');
    }
  }

  // Inicializar al cargar el DOM
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', checkAuth);
    } else {
      checkAuth();
    }
  }

  window.CampusAuth = {
    getUser: function() { return currentUser; },
    getClient: function() { return client; },
    logout: logout,
    pushUserData: pushUserData,
    pullUserData: pullUserData
  };
})();
