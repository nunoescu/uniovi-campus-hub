# UniOvi Campus Hub & Auto-Sync

[![CI](https://github.com/nunoescu/uniovi-campus-hub/actions/workflows/ci.yml/badge.svg)](https://github.com/nunoescu/uniovi-campus-hub/actions/workflows/ci.yml)
[![Demo en vivo](https://img.shields.io/badge/demo-Vercel-000000?logo=vercel)](https://uniovi-campus-hub-demo.vercel.app/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**Demo en vivo (1.º curso · 60 ECTS ficticios):** https://uniovi-campus-hub-demo.vercel.app/

Aplicación web estática (SPA sin frameworks pesados) + conjunto de scripts de sincronización local para gestionar un grado universitario completo: horario semanal/mensual con detección de solapamientos, calculadora de evaluación continua, calendario de entregas exportable a `.ics`, catálogo de apuntes y sincronización en la nube con Supabase.

> **Nota de privacidad:** Esta versión del repositorio incluye únicamente el motor de la aplicación, los scripts de automatización parametrizados y **datos ficticios de demostración** (`demo`). No contiene horarios reales, matrículas, notas, expedientes ni credenciales personales.

## Estructura del proyecto

- **`web/`** — Aplicación web lista para desplegar en Vercel (o abrir en local):
  - `dist/index.html`, `dist/app.js`, `dist/styles.css`: núcleo de la interfaz y vista de horarios (semanal/mensual).
  - `dist/eval.js`, `dist/eval-core.js`: calculadora de notas con pesos por asignatura, convocatoria ordinaria/extraordinaria y bloques semestrales.
  - `dist/deadlines.js`, `dist/deadlines-core.js`: agenda de exámenes y entregas con exportación `.ics` (`webcal://`).
  - `dist/hub.js`, `dist/hub-core.js`: panel de tareas, catálogo unificado y respaldos JSON.
  - `dist/study.js`, `dist/study-core.js`: registro de sesiones de estudio y estadísticas.
  - `dist/review.js`: panel de revisión de novedades del Campus Virtual y avisos.
  - `dist/auth.js`, `supabase-setup.sql`: autenticación opcional y sincronización en la nube mediante Supabase con RLS.
  - `tests/`: pruebas unitarias con Node (`node --test`).
- **`sync/`** — Scripts de automatización y sincronización local (Python 3 + Node/Playwright):
  - `servidor.py`: servidor puente local (`127.0.0.1:4174`) que conecta la web con las herramientas locales y la sincronización de calendarios.
  - `catalogo.py`, `importar_lotes.py`: clasificación automática de descargas por asignatura y generación de índices JS/JSON.
  - `revisar_campus.cjs`, `revisar_outlook.cjs`: comprobación automatizada de novedades en Moodle y correo institucional.
  - `revisar_goodnotes.py`, `revisar_wuolah.py`: indexación incremental de apuntes sincronizados.

## Puesta en marcha rápida (modo Demo)

1. **Ver la web en local:**
   ```bash
   cd web/dist
   python3 -m http.server 8080
   ```
   Abre `http://localhost:8080` en tu navegador. Funcionará en modo local con los datos de ejemplo incluidos.

2. **Configurar sincronización opcional con Supabase:**
   - Ejecuta `web/supabase-setup.sql` en tu proyecto de Supabase.
   - Copia `web/dist/supabase-config.example.js` a `web/dist/supabase-config.js` y añade tu `url`, `anonKey` y correo autorizado.

3. **Configurar los scripts de `sync/`:**
   - Copia `.env.example` a `.env` y ajusta las rutas locales (`UNIOVI_BASE_DIR`, `UNIOVI_EMAIL`, etc.).

## Tests

```bash
# Tests de la aplicación web (Node >= 20)
cd web && node --test tests/*.test.cjs

# Tests de los scripts de sincronización (Python 3)
cd sync && python3 -m unittest discover -s . -p "test_*.py" -v
```
