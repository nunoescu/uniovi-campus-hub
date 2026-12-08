# UniOvi Campus Hub & Auto-Sync

[![CI](https://github.com/nunoescu/uniovi-campus-hub/actions/workflows/ci.yml/badge.svg)](https://github.com/nunoescu/uniovi-campus-hub/actions/workflows/ci.yml)
[![Demo en vivo](https://img.shields.io/badge/demo-Vercel-000000?logo=vercel)](https://uniovi-campus-hub-demo.vercel.app/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node >=20](https://img.shields.io/badge/node-%3E%3D20-339933?logo=node.js&logoColor=white)](package.json)
[![Python 3](https://img.shields.io/badge/python-3.9%2B-3776AB?logo=python&logoColor=white)](sync/requirements.txt)

**Demo en vivo (1.º curso · 60 ECTS ficticios):** https://uniovi-campus-hub-demo.vercel.app/

> **English summary:** A zero-build vanilla JavaScript academic hub (interactive weekly/monthly timetable with overlap detection, weighted grade simulator, deadline tracker with RFC 5545 `.ics` export, Pomodoro study tracker, and unified note library) paired with Python + Playwright local sync scripts for Moodle, Outlook, GoodNotes, and Wuolah, with optional Supabase RLS cloud sync and Vercel deployment.

![Recorrido rápido por la aplicación (Modo Demo · 1.º Física)](docs/preview-demo.gif)

---

## Capturas de la aplicación (Modo Demo · 1.º Curso)

| Horario interactivo y agenda diaria | Simulador de evaluación y nota objetivo |
| :---: | :---: |
| ![Horario semanal de clases](docs/preview-horario.png) | ![Calculadora y simulador de notas](docs/preview-evaluacion.png) |

| Calendario de entregas y exámenes (`.ics` / `webcal://`) |
| :---: |
| ![Plazos y exámenes](docs/preview-plazos.png) |

---

## Arquitectura

```mermaid
flowchart LR
  subgraph Cloud["Web Pública / Personal (Vercel)"]
    UI["SPA Vanilla JS\n(Horario · Notas · Plazos · Estudio · Biblioteca)"]
    LS["localStorage\n(Modo Demo / Offline)"]
    UI <--> LS
  end

  subgraph Supabase["Nube Opcional (Supabase)"]
    Auth["Supabase Auth"]
    DB["PostgreSQL + RLS\n(user_id = auth.uid)"]
    Auth --> DB
  end

  subgraph Local["Sincronización Local Opcional (sync/)"]
    Bridge["servidor.py\n127.0.0.1:4174 + X-Campus-Token"]
    PW["Playwright Scrapers\n(Moodle [Chromium] · Outlook [Firefox])"]
    PY["Indexadores Python\n(GoodNotes · Wuolah · Catálogo)"]
    Keychain["macOS Keychain / .env"]
    Bridge --> PW
    Bridge --> PY
    Keychain -.-> PW
  end

  UI <-->|"Opcional (supabase-config.js)"| Supabase
  UI <-->|"Solo en localhost"| Bridge
```

### Por qué SPA Vanilla JS sin bundler
Se ha diseñado deliberadamente con **0 dependencias de compilación en frontend** y separación estricta entre lógica pura testeable (`*-core.js`) y capa de interfaz (`app.js`, `eval.js`, `deadlines.js`, `hub.js`, `study.js`), permitiendo abrirla en cualquier navegador, desplegarla como estáticos en segundos, auditarla con **ESLint 9** y mantener **41 tests unitarios + smoke test E2E con Playwright** en CI.

---

## Estructura del proyecto

- **`web/`** — Aplicación web estática lista para Vercel:
  - `dist/index.html`, `dist/app.js`, `dist/calendar-core.js`: vista semanal/mensual, selector de grupos (`CE/PA/TG/PL`) y detección de solapamientos.
  - `dist/eval.js`, `dist/eval-core.js`: calculadora de notas con ponderaciones, notas mínimas, bloques semestrales y simulador de nota necesaria.
  - `dist/deadlines.js`, `dist/deadlines-core.js`: calendario de entregas/exámenes con exportación `.ics` (`RFC 5545`).
  - `dist/hub.js`, `dist/hub-core.js`: gestión de tareas, biblioteca unificada y respaldos JSON validados.
  - `dist/study.js`, `dist/study-core.js`: cronómetro Pomodoro, registro de sesiones de estudio y rachas.
  - `dist/auth.js`, `supabase-setup.sql`: autenticación opcional y sincronización con Supabase (`SELECT`, `INSERT`, `UPDATE`, `DELETE` con RLS).
  - `tests/`: 41 tests unitarios (`node --test`) + test E2E real en navegador headless (`e2e.smoke.cjs`).
- **`sync/`** — Scripts locales de automatización (Python 3 + Node/Playwright):
  - `servidor.py`: puente local seguro solo en `127.0.0.1:4174` con token CSRF por sesión y allowlist de documentos.
  - `catalogo.py`, `importar_lotes.py`: clasificación y deduplicación por SHA-256 de archivos descargados.
  - `revisar_campus.cjs` *(Chromium)*, `revisar_outlook.cjs` *(Firefox)*: revisión automatizada en solo lectura de Moodle y Outlook.
  - `revisar_goodnotes.py`, `revisar_wuolah.py`: indexación incremental de apuntes.
  - `test_catalogo.py`, `test_importar_lotes.py`: 12 tests unitarios (`unittest`).
- **[AGENTS.md](AGENTS.md)** — Guía estructurada para que **una IA / agente** (o un desarrollador) clone el repo y lo configure automáticamente para otro estudiante.
- **[SECURITY.md](SECURITY.md)** — Modelo de amenazas, políticas RLS, protección del servidor local y uso de Keychain.

---

## Guía paso a paso para configurarlo para ti

### Opción A — Probarlo al instante (sin instalar nada)
Abre https://uniovi-campus-hub-demo.vercel.app/. Entra directamente en **✨ Modo Demo** (1.º curso · 60 ECTS ficticios) y guarda tus cambios en el `localStorage` de tu navegador.

### Opción B — Montar tu propia web personal en Vercel (gratis, en 5 minutos)
1. **Haz Fork o clona el repositorio** (recomendado en un **repo privado** si vas a meter tus notas y horarios reales):
   ```bash
   git clone https://github.com/nunoescu/uniovi-campus-hub.git
   cd uniovi-campus-hub
   ```
2. **Personaliza tus datos** (puedes hacerlo a mano o pedirle a un agente IA que lea [AGENTS.md](AGENTS.md)):
   - `web/dist/data.js`: tus asignaturas, créditos, grupos (`CE/PA/TG/PL`) y baremos de evaluación (deben sumar 100 %).
   - `web/dist/schedule-data.js`: las sesiones de tu horario.
   - `web/dist/deadlines.js` y `web/dist/hub-core.js`: tus fechas de entregas y exámenes.
   - `web/dist/index.html`: total de ECTS mostrados en la portada.
3. **Pruébalo en local:**
   ```bash
   npm run serve
   # Abre http://localhost:8080
   ```
4. **Despliégalo en Vercel:**
   - Importa tu repositorio en [vercel.com](https://vercel.com), configura **Root Directory** = `web` y despliega.

### Opción C — Activar sincronización en la nube entre móvil y ordenador (Supabase)
1. Crea un proyecto gratuito en [supabase.com](https://supabase.com).
2. Ejecuta el SQL de `web/supabase-setup.sql` en el *SQL Editor* de Supabase (crea la tabla y las 4 políticas RLS `SELECT/INSERT/UPDATE/DELETE`).
3. Copia `web/dist/supabase-config.example.js` a `web/dist/supabase-config.js` (este archivo está en `.gitignore`) y rellena `url`, `anonKey` y `allowedEmail`.

### Opción D — Activar los scripts de autosincronización local (`sync/`)
1. **Instala dependencias de Python y navegadores de Playwright (Chromium para Moodle + Firefox para Outlook):**
   ```bash
   python3 -m pip install -r sync/requirements.txt
   npm install
   npx playwright install chromium firefox
   ```
2. **Configura variables de entorno:**
   ```bash
   cp .env.example .env
   # Edita .env con tus rutas locales y correo institucional
   ```
3. **Guarda tu contraseña de forma segura en macOS Keychain** *(recomendado; ver [SECURITY.md](SECURITY.md))*:
   ```bash
   security add-generic-password -U -s "uniovi-campus-hub" -a "tu-correo@uniovi.es" -w
   ```
4. **Arranca el puente local:**
   ```bash
   python3 sync/servidor.py
   ```

---

## Tests, Linter y E2E

```bash
# Comprobar sintaxis JS/Python y linter estático (ESLint 9)
npm run check
npm run lint

# Ejecutar los 53 tests unitarios (41 web + 12 sync)
npm test

# Ejecutar el smoke test E2E real con Playwright (Chromium headless)
npm run test:e2e
```
