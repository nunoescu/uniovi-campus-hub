# AGENTS.md — Guía de configuración automatizada para agentes IA y desarrolladores

Este documento permite que **cualquier agente de IA** (Antigravity, Claude Code, Codex, Cursor, etc.) o cualquier estudiante adapte este proyecto a su propio grado, universidad, asignaturas, horarios y entregas en pocos minutos, sin romper tests ni filtrar datos personales.

---

## 1. Arquitectura y regla de oro

- **Frontend (`web/dist/`):** SPA en JavaScript vanilla sin build step. La lógica pura y testeable vive en `*-core.js` (`calendar-core.js`, `eval-core.js`, `deadlines-core.js`, `hub-core.js`, `study-core.js`). Los datos del estudiante viven aislados en 5 archivos:
  1. `web/dist/data.js` (`window.CampusData`) — asignaturas, colores, grupos asignados, documentos y baremos de evaluación.
  2. `web/dist/schedule-data.js` (`window.CampusSchedule`) — sesiones fechadas del horario (`CE`, `PA`, `TG`, `PL`).
  3. `web/dist/deadlines.js` (`officialDefaults`) y `web/dist/hub-core.js` (`defaultTasks`) — calendario de entregas, controles y exámenes.
  4. `web/dist/catalog-data.js`, `goodnotes-data.js`, `wuolah-data.js` — índices de biblioteca/apuntes.
  5. `web/dist/supabase-config.js` *(gitignored; plantilla en `supabase-config.example.js`)* — sincronización opcional en la nube.
- **Automatización local (`sync/`):** scripts Python 3 + Node/Playwright para sincronizar Moodle, Outlook, GoodNotes y Wuolah.

> **Regla crítica de privacidad:** si el usuario quiere mantener su copia en un repositorio **público**, NUNCA añadas nombres reales, correos institucionales, expedientes, notas privadas ni `supabase-config.js`. Para uso personal privado, trabaja en un fork **Privado** o en una carpeta local separada.

---

## 2. Esquemas exactos de datos

### 2.1 `web/dist/data.js` (`window.CampusData`)
```js
window.CampusData = {
  reviewed: 'YYYY-MM-DD',
  degreeTotalCredits: 240,
  subjectColors: {
    // Una entrada por cada subject.code; contraste ink sobre soft y sobre #FFFFFF >= 4.5 (WCAG AA)
    '01': { accent: '#0066FF', soft: '#EBF2FF', ink: '#0046B0' }
  },
  subjects: [
    // term DEBE ser 'first' | 'second' | 'annual'. Evitar código '06' (reservado en filtros heredados).
    { code: '01', name: 'Nombre completo', short: 'Nombre corto', credits: 6, term: 'first', year: 1, folder: '1S/01_Asignatura' }
  ],
  assignedGroups: {
    // Turnos asignados oficialmente al estudiante para filtrar el horario por defecto
    '01': { CE: 'CE1', PA: 'PA1', TG: 'TG2', PL: 'PL1' }
  },
  recognition: [], // Opcional: asignaturas convalidadas/reconocidas
  documents: [
    { id: 'doc_1', title: 'Título', category: 'Horarios', path: 'ruta/al/archivo.pdf', detail: 'Subtítulo' }
  ],
  evaluations: {
    '01': {
      name: 'Nombre completo',
      ordinaria: {
        // La suma de weight DEBE ser exactamente 100.
        // En asignaturas anuales divididas por cuatrimestre, añadir term: 1 o term: 2 (50% + 50%).
        components: [
          { id: 'exam', name: 'Examen final', weight: 70, minScore: 4.0 },
          { id: 'cont', name: 'Evaluación continua', weight: 30 } // añadir score: 8.5 si ya está calificada
        ],
        notice: 'Resumen oficial de la guía docente.'
      },
      extra: {
        components: [{ id: 'exam_extra', name: 'Examen extraordinario', weight: 100 }]
      }
    }
  },
  scheduleExceptions: [] // Opcional: huelgas, cambios puntuales de TG o clases canceladas
};
```

### 2.2 `web/dist/schedule-data.js` (`window.CampusSchedule`)
```js
window.CampusSchedule = {
  coverage: { status: 'complete', start: 'YYYY-MM-DD', end: 'YYYY-MM-DD', reviewed: 'YYYY-MM-DD', message: '...' },
  events: [
    {
      id: 'unique-id',
      subject: '01',        // debe existir en CampusData.subjects
      date: '2026-09-14',   // día laborable lunes-viernes
      start: '09:00',       // formato HH:00 o HH:30
      end: '10:00',
      group: 'CE1',         // ^(CE|PA|TG|PL)[1-7]$
      room: 'B02',
      sourceFile: 'Horario.pdf',
      page: 1,
      semester: 1           // 1 o 2
    }
  ]
};
```

### 2.3 Plazos (`web/dist/deadlines.js` y `web/dist/hub-core.js`)
Cada elemento de `officialDefaults` / `defaultTasks` sigue:
```js
{
  id: 'al-tarea-1',
  title: 'Entrega Tarea 1',
  subject: '03',          // código de asignatura o '' para trámites generales
  kind: 'Entrega',        // 'Entrega' | 'Examen' | 'Tarea' | 'Trámite'
  due: '2026-10-16T23:55',
  done: false,
  notes: 'Detalles, aula o ponderación.'
}
```

---

## 3. Flujo paso a paso para adaptar el proyecto a un nuevo estudiante

1. **Recopila los datos del estudiante:** lista de asignaturas (créditos, cuatrimestre/anual), grupos asignados (`CE/PA/TG/PL`), horarios (PDF/XLS), baremos de evaluación y fechas de exámenes/entregas.
2. **Actualiza `web/dist/data.js`:** define `subjects`, `subjectColors` (únicos y con contraste ≥ 4.5), `assignedGroups`, `documents` y `evaluations` (verificando que cada asignatura sume **100 %**).
3. **Actualiza `web/dist/schedule-data.js`:** genera las sesiones fechadas de ambos cuatrimestres sin duplicados.
4. **Actualiza `web/dist/deadlines.js` y `web/dist/hub-core.js`:** sustituye los arrays demo por las entregas/exámenes del estudiante.
5. **Actualiza `web/dist/index.html`:** ajusta el resumen de créditos (`60 ECTS` → créditos reales) y sube el parámetro `?v=` en los `<script>` para invalidar caché.
6. **Valida con los tests automatizados:**
   ```bash
   npm run check
   npm test
   ```
7. **Despliega en Vercel:** configura `Root Directory` = `web` (output directory `dist` definido en `web/vercel.json`).
8. **(Opcional) Activa sincronización en la nube con Supabase:** ejecuta `web/supabase-setup.sql` y crea `web/dist/supabase-config.js` a partir de `supabase-config.example.js`.
9. **(Opcional) Activa scrapers locales (`sync/`):**
   - `python3 -m pip install -r sync/requirements.txt`
   - `npm install && npx playwright install chromium firefox`
   - Copia `.env.example` a `.env` y guarda la contraseña en macOS Keychain (`security add-generic-password -U -s "uniovi-campus-hub" -a "tu-correo@uniovi.es" -w`).
