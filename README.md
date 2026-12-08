# UniOvi Campus Hub & Auto-Sync

[![CI](https://github.com/nunoescu/uniovi-campus-hub/actions/workflows/ci.yml/badge.svg)](https://github.com/nunoescu/uniovi-campus-hub/actions/workflows/ci.yml)
[![Demo en vivo](https://img.shields.io/badge/demo-Vercel-000000?logo=vercel)](https://uniovi-campus-hub-demo.vercel.app/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node >=20](https://img.shields.io/badge/node-%3E%3D20-339933?logo=node.js&logoColor=white)](package.json)
[![Python 3](https://img.shields.io/badge/python-3.9%2B-3776AB?logo=python&logoColor=white)](sync/requirements.txt)

**Demo interactiva en vivo (datos 100 % ficticios · 1.º Física · 60 ECTS):** https://uniovi-campus-hub-demo.vercel.app/

> **English summary:** A zero-build vanilla JavaScript academic hub (interactive weekly/monthly timetable with overlap detection, weighted grade simulator, deadline tracker with RFC 5545 `.ics` export, Pomodoro study tracker, and unified note library) paired with Python + Playwright local sync scripts for Moodle, Outlook, GoodNotes, and Wuolah, with optional Supabase RLS cloud sync and Vercel deployment.

![Recorrido rápido por la aplicación (Modo Demo · 1.º Física)](docs/preview-demo.gif)

---

## En 30 segundos: qué resuelve y qué puedes probar

- **Qué problema resuelve:** en grados con muchos subgrupos (`CE`, `PA`, `TG`, `PL`), evaluación continua fragmentada y materiales repartidos entre Moodle, correo institucional y tablet, llevar el día a día en hojas sueltas provoca solapamientos y errores de cálculo. Esta app unifica horario, simulador de notas, plazos exportables al calendario nativo (`.ics`) y control de estudio en una sola interfaz ligera.
- **Para quién es:** estudiantes universitarios (lista para clonar y adaptar a cualquier carrera o universidad, manualmente o mediante un agente IA leyendo [AGENTS.md](AGENTS.md)).
- **Qué puedes probar ahora mismo en la [Demo en vivo](https://uniovi-campus-hub-demo.vercel.app/):**
  1. **Horario (`#horario`):** navega por semanas/meses de un alumno ficticio de 1.º (60 ECTS, 9 asignaturas), cambia subgrupos y observa la detección visual de solapamientos.
  2. **Simulador de notas (`#asignaturas`):** abre *Álgebra Lineal*, introduce notas parciales (admite decimales con coma y notas mínimas de corte) y mira qué nota exacta necesitas en el examen final para aprobar, sacar notable o sobresaliente.
  3. **Plazos y `.ics` (`#plazos`):** crea o marca entregas/exámenes y descarga el calendario RFC 5545 (`.ics`).
  4. **Pomodoro y copias (`#estudio` / `#ajustes`):** registra sesiones de estudio o exporta/importa un respaldo JSON validado.
- **Límites del Modo Demo:** la demo pública funciona 100 % en tu navegador (`localStorage`), sin login ni llamadas externas. Para sincronizar entre móvil y ordenador se requiere configurar tu propio proyecto gratuito en Supabase; para descargar novedades reales de Moodle/Outlook se requiere ejecutar localmente los scripts de `sync/`.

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
    DB["PostgreSQL + RLS\n(user_id = auth.uid + merge updatedAt)"]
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

### Decisiones técnicas clave
- **SPA Vanilla JS sin bundler:** 0 dependencias de compilación en frontend y separación estricta entre lógica pura testeable (`*-core.js`) y capa de interfaz (`app.js`, `eval.js`, `deadlines.js`, `hub.js`, `study.js`). Se despliega como estáticos puros en segundos y se verifica con **ESLint 9**, **41 tests unitarios en Node** y **6 recorridos E2E reales en Chromium headless**.
- **Sincronización multi-dispositivo resiliente:** al conectar Supabase, `auth.js` fusiona las notas por marca temporal (`updatedAt` por asignatura) para que una pestaña antigua abierta en el ordenador nunca machaque una nota recién introducida desde el móvil, e incluye cola offline automática al recuperar conexión (`online`).

---

## Estructura del proyecto

- **`web/`** — Aplicación web estática lista para Vercel:
  - `dist/index.html`, `dist/app.js`, `dist/calendar-core.js`: vista semanal/mensual, selector de grupos (`CE/PA/TG/PL`) y detección de solapamientos.
  - `dist/eval.js`, `dist/eval-core.js`: calculadora de notas con ponderaciones, notas mínimas, bloques semestrales y simulador de nota necesaria.
  - `dist/deadlines.js`, `dist/deadlines-core.js`: calendario de entregas/exámenes con exportación `.ics` (`RFC 5545`).
  - `dist/hub.js`, `dist/hub-core.js`: gestión de tareas, biblioteca unificada y respaldos JSON validados.
  - `dist/study.js`, `dist/study-core.js`: cronómetro Pomodoro, registro de sesiones de estudio y rachas.
  - `dist/auth.js`, `supabase-setup.sql`: autenticación opcional y sincronización con Supabase (`SELECT`, `INSERT`, `UPDATE`, `DELETE` con RLS).
  - `tests/`: 41 tests unitarios (`node --test`) + suite E2E de 6 recorridos de usuario en navegador headless (`e2e.smoke.cjs`).
- **`sync/`** — Scripts locales de automatización (Python 3 + Node/Playwright):
  - `servidor.py`: puente local seguro solo en `127.0.0.1:4174` con token CSRF por sesión y allowlist de documentos.
  - `catalogo.py`, `importar_lotes.py`: clasificación y deduplicación por SHA-256 de archivos descargados.
  - `revisar_campus.cjs` *(Chromium)*, `revisar_outlook.cjs` *(Firefox)*: revisión automatizada en solo lectura de Moodle y Outlook.
  - `revisar_goodnotes.py`, `revisar_wuolah.py`: indexación incremental de apuntes.
  - `test_catalogo.py`, `test_importar_lotes.py`: 12 tests unitarios (`unittest`).
- **[AGENTS.md](AGENTS.md)** — Guía estructurada para que **una IA / agente** (o un desarrollador) clone el repo y lo configure automáticamente para otro estudiante.
- **[SECURITY.md](SECURITY.md)** — Modelo de amenazas, inventario de datos guardados, políticas RLS, protección del servidor local y uso de Keychain.

---

## Instalación y personalización (avanzado)

### 1. Montar tu propia web personal en Vercel (gratis, en 5 minutos)
1. **Haz Fork o clona el repositorio** (recomendado en un **repo privado** si vas a meter tus notas y horarios reales):
   ```bash
   git clone https://github.com/nunoescu/uniovi-campus-hub.git
   cd uniovi-campus-hub
   ```
2. **Personaliza tus datos** (a mano o pidiéndole a un agente IA que siga [AGENTS.md](AGENTS.md)):
   - `web/dist/data.js`: asignaturas, créditos, grupos (`CE/PA/TG/PL`) y baremos de evaluación (suma = 100 %).
   - `web/dist/schedule-data.js`: sesiones de tu horario.
   - `web/dist/deadlines.js` y `web/dist/hub-core.js`: fechas de entregas y exámenes.
   - `web/dist/index.html`: total de ECTS mostrados en portada.
3. **Pruébalo en local (`http://localhost:8080`) y despliégalo en Vercel** con **Root Directory** = `web`:
   ```bash
   npm run serve
   ```

### 2. Activar sincronización en la nube entre móvil y ordenador (Supabase)
1. Crea un proyecto gratuito en [supabase.com](https://supabase.com) y ejecuta `web/supabase-setup.sql` en el *SQL Editor*.
2. Copia `web/dist/supabase-config.example.js` a `web/dist/supabase-config.js` (gitignored) y rellena `url`, `anonKey` y `allowedEmail`.

### 3. Activar los scripts de autosincronización local (`sync/`)
```bash
python3 -m pip install -r sync/requirements.txt
npm install
npx playwright install chromium firefox
cp .env.example .env
security add-generic-password -U -s "uniovi-campus-hub" -a "tu-correo@uniovi.es" -w
python3 sync/servidor.py
```

---

## Calidad, Tests y Limitaciones

```bash
npm run check      # Sintaxis de todos los archivos JS/CJS y Python
npm run lint       # Análisis estático con ESLint 9
npm test           # 53 tests unitarios (41 web en Node + 12 sync en Python)
npm run test:e2e   # 6 recorridos E2E reales en Chromium headless (escritorio 1280x800 + móvil 390x844)
```

- **Entornos verificados:** Chromium headless (Linux CI & macOS ARM64), Firefox de escritorio (macOS) y viewport móvil `390×844` sin desbordamiento horizontal, con contraste de paleta verificado automáticamente según **WCAG AA (≥ 4.5:1)**.
- **Limitaciones conocidas:** los scrapers reales de Moodle/Outlook requieren sesión institucional válida en local y no se ejecutan en CI por privacidad.
