/* Demo dataset — Estudiante ficticio de 1.º curso del Grado en Física (60 ECTS). */
window.CampusData = {
  reviewed: '2026-12-08',
  connections: {
    verifiedOn: '2026-12-08',
    campusUrl: 'https://www.campusvirtual.uniovi.es/',
    campusImportedAt: '2026-12-08T09:00:00Z',
    automaticSync: false,
    driveRootUrl: '',
    driveFolderIds: {}
  },
  degreeTotalCredits: 240,
  subjectColors: {
    '01': { accent: '#0066FF', soft: '#EBF2FF', ink: '#0046B0' },
    '02': { accent: '#0D9488', soft: '#DEF5F1', ink: '#115E59' },
    '03': { accent: '#8B5CF6', soft: '#F0E9FF', ink: '#5B21B6' },
    '04': { accent: '#16824B', soft: '#E5F5EB', ink: '#14633A' },
    '05': { accent: '#EA6B13', soft: '#FFF0E1', ink: '#9A3F09' },
    '07': { accent: '#0891B2', soft: '#E2F6FC', ink: '#155E75' },
    '08': { accent: '#4F46E5', soft: '#EAEAFF', ink: '#3730A3' },
    '09': { accent: '#E44069', soft: '#FDE6ED', ink: '#9F1239' },
    '10': { accent: '#D69B08', soft: '#FFF3CE', ink: '#795400' }
  },
  recognitionColors: {},
  subjects: [
    { code: '01', name: 'Cálculo Diferencial e Integral', short: 'Cálculo dif. e integral', credits: 12, term: 'annual', year: 1, folder: 'Anual/01_Calculo_Diferencial_e_Integral' },
    { code: '02', name: 'Física Experimental I', short: 'Física experimental I', credits: 6, term: 'annual', year: 1, folder: 'Anual/02_Fisica_Experimental_I' },
    { code: '03', name: 'Álgebra Lineal', short: 'Álgebra lineal', credits: 6, term: 'first', year: 1, folder: 'Primer_cuatrimestre/03_Algebra_Lineal' },
    { code: '04', name: 'Fundamentos de Electromagnetismo', short: 'Fund. electromagnetismo', credits: 6, term: 'first', year: 1, folder: 'Primer_cuatrimestre/04_Fundamentos_de_Electromagnetismo' },
    { code: '05', name: 'Fundamentos de Mecánica', short: 'Fund. mecánica', credits: 6, term: 'first', year: 1, folder: 'Primer_cuatrimestre/05_Fundamentos_de_Mecanica' },
    { code: '07', name: 'Informática Aplicada a la Física', short: 'Informática aplicada', credits: 6, term: 'first', year: 1, folder: 'Primer_cuatrimestre/07_Informatica_Aplicada_a_la_Fisica' },
    { code: '08', name: 'Teoría de la Relatividad y Leyes Físicas', short: 'Relatividad y leyes físicas', credits: 6, term: 'second', year: 1, folder: 'Segundo_cuatrimestre/08_Relatividad_y_Leyes_Fisicas' },
    { code: '09', name: 'Fundamentos de Física Moderna', short: 'Fund. física moderna', credits: 6, term: 'second', year: 1, folder: 'Segundo_cuatrimestre/09_Fundamentos_de_Fisica_Moderna' },
    { code: '10', name: 'Química para Físicos', short: 'Química para físicos', credits: 6, term: 'second', year: 1, folder: 'Segundo_cuatrimestre/10_Quimica_para_Fisicos' }
  ],
  assignedGroups: {
    '01': { CE: 'CE1', PA: 'PA1', TG: 'TG2' },
    '02': { CE: 'CE1', PL: 'PL2', TG: 'TG2' },
    '03': { CE: 'CE1', PA: 'PA1', TG: 'TG2' },
    '04': { CE: 'CE1', PA: 'PA1', TG: 'TG3' },
    '05': { CE: 'CE1', PA: 'PA1', TG: 'TG3' },
    '07': { CE: 'CE1', PL: 'PL2', TG: 'TG1' },
    '08': { CE: 'CE1', PA: 'PA1', TG: 'TG2' },
    '09': { CE: 'CE1', PA: 'PA1', TG: 'TG3' },
    '10': { CE: 'CE1', PA: 'PA1', PL: 'PL2' }
  },
  recognition: [],
  documents: [
    { id: 'doc_matricula', title: 'Resguardo de matrícula · 1.º Curso (60 ECTS)', category: 'Matrícula', path: '#documentos', detail: 'Ejemplo demo · Curso 2026–2027 · Grado en Física (9 asignaturas)' },
    { id: 'doc_horario_1f', title: 'Horario oficial 1.º Curso (CE, PA, TG y PL)', category: 'Horarios', path: '#horario', detail: 'Ejemplo demo · Turno de mañana · Facultad de Ciencias' },
    { id: 'doc_lab_inf', title: 'Calendario de prácticas de Informática y Laboratorio', category: 'Horarios', path: '#horario', detail: 'Ejemplo demo · Grupos PL2 (Informática A02 y Lab. Física L01)' },
    { id: 'doc_exam_enero', title: 'Calendario de exámenes · Convocatoria Enero 2027', category: 'Exámenes', path: '#plazos', detail: 'Ejemplo demo · Ordinaria 1.er cuatrimestre y parciales de anuales' },
    { id: 'doc_exam_mayo', title: 'Calendario de exámenes · Convocatoria Mayo 2027', category: 'Exámenes', path: '#plazos', detail: 'Ejemplo demo · Ordinaria 2.º cuatrimestre y finales de anuales' },
    { id: 'doc_guia_fisica', title: 'Guías docentes y baremos de evaluación (1.º Curso)', category: 'Guías', path: '#asignaturas', detail: 'Ejemplo demo · Criterios oficiales de ordinaria y extraordinaria' }
  ],
  evaluations: {
    '01': {
      name: 'Cálculo Diferencial e Integral',
      ordinaria: {
        components: [
          { id: 'exam1', term: 1, name: 'Examen Parcial 1 (1.er Cuatrimestre · 14/01/2027)', weight: 35, minScore: 3.5 },
          { id: 'ctrl1', term: 1, name: 'Control de problemas 1S (12/11/2026 · PA1)', weight: 10, score: 7.8 },
          { id: 'tg1', term: 1, name: 'Tutorías Grupales 1S (TG2)', weight: 5, score: 8.5 },
          { id: 'exam2', term: 2, name: 'Examen Parcial 2 / Final (2.º Cuatrimestre · 18/05/2027)', weight: 35, minScore: 3.5 },
          { id: 'ctrl2', term: 2, name: 'Control de problemas 2S (PA1)', weight: 10 },
          { id: 'tg2', term: 2, name: 'Tutorías Grupales 2S (TG2)', weight: 5 }
        ],
        notice: 'Asignatura anual (12 ECTS): cada cuatrimestre pondera el 50% (35% examen parcial [mín. 3.5] + 10% control + 5% TG).'
      },
      extra: {
        components: [
          { id: 'exam_extra', name: 'Prueba escrita extraordinaria', weight: 80, minScore: 4.0 },
          { id: 'cont_extra', name: 'Evaluación continua conservada', weight: 20 }
        ],
        notice: 'Convocatoria extraordinaria: 80% prueba escrita + 20% evaluación continua.'
      }
    },
    '02': {
      name: 'Física Experimental I',
      ordinaria: {
        components: [
          { id: 'lab1', name: 'Informes y cuaderno de laboratorio 1S (PL2)', weight: 30, score: 8.6 },
          { id: 'lab2', name: 'Informes y cuaderno de laboratorio 2S (PL2)', weight: 30 },
          { id: 'exam_lab', name: 'Prueba práctica individual de laboratorio (20/05/2027)', weight: 30, minScore: 4.0 },
          { id: 'tg', name: 'Seminarios de análisis de errores (TG2)', weight: 10, score: 8.0 }
        ],
        notice: 'Asignatura anual (6 ECTS): 60% informes de laboratorio + 30% examen práctico (mín. 4.0) + 10% seminarios de errores.'
      },
      extra: {
        components: [
          { id: 'exam_extra', name: 'Prueba práctica y teórica extraordinaria', weight: 60 },
          { id: 'lab_extra', name: 'Informes de laboratorio realizados', weight: 40 }
        ]
      }
    },
    '03': {
      name: 'Álgebra Lineal',
      ordinaria: {
        components: [
          { id: 'exam', name: 'Prueba objetiva final teórico-práctica (22/01/2027)', weight: 70, minScore: 4.0 },
          { id: 'mid', name: 'Control Intermedio (19/11/2026 · PA1)', weight: 20, score: 7.4 },
          { id: 'task1', name: 'Tarea 1 Campus Virtual (16/10/2026)', weight: 2.5, score: 8.5 },
          { id: 'task2', name: 'Tarea 2 Campus Virtual (06/11/2026)', weight: 2.5, score: 9.0 },
          { id: 'task3', name: 'Tarea 3 Campus Virtual (26/11/2026)', weight: 2.5, score: 8.0 },
          { id: 'task4', name: 'Tarea 4 Campus Virtual (22/12/2026)', weight: 2.5 }
        ],
        notice: '1.er cuatrimestre (6 ECTS): 70% examen final (mín. 4.0) + 20% control intermedio + 10% en 4 tareas (4 × 2.5%).'
      },
      extra: {
        components: [
          { id: 'exam_extra', name: 'Prueba objetiva sobre toda la materia', weight: 75 },
          { id: 'skills_extra', name: 'Prueba de competencias', weight: 25 }
        ]
      }
    },
    '04': {
      name: 'Fundamentos de Electromagnetismo',
      ordinaria: {
        components: [
          { id: 'exam', name: 'Examen final escrito (18/01/2027)', weight: 60 },
          { id: 'ctrl1', name: '1.er Control de seminario (05/11/2026 · PA1)', weight: 10, score: 6.8 },
          { id: 'ctrl2', name: '2.º Control de seminario (26/11/2026 · PA1)', weight: 10, score: 8.2 },
          { id: 'ctrl3', name: '3.er Control de seminario (16/12/2026 · PA1)', weight: 10 },
          { id: 'tg', name: 'Ejercicios en equipo en TG (TG3)', weight: 10 }
        ],
        notice: '1.er cuatrimestre (6 ECTS): 60% examen final (sin nota mínima) + 3 controles (3 × 10%) + 10% Tutorías Grupales.'
      },
      extra: {
        components: [
          { id: 'exam_extra', name: 'Prueba escrita extraordinaria', weight: 60 },
          { id: 'cont_extra', name: 'Controles de seminario', weight: 30 },
          { id: 'tg_extra', name: 'Tutorías Grupales', weight: 10 }
        ]
      }
    },
    '05': {
      name: 'Fundamentos de Mecánica',
      ordinaria: {
        components: [
          { id: 'exam', name: 'Prueba escrita final de problemas (21/12/2026)', weight: 70 },
          { id: 'tracker', name: 'Trabajo grupal Tracker (30/11/2026)', weight: 15, score: 8.8 },
          { id: 'prob1', name: 'Hojas de problemas · Parte 1', weight: 5, score: 8.0 },
          { id: 'prob2', name: 'Hojas de problemas · Parte 2', weight: 5 },
          { id: 'tg', name: 'Participación en Tutorías Grupales (TG3)', weight: 5 }
        ],
        notice: '1.er cuatrimestre (6 ECTS): 70% examen final + 15% trabajo Tracker + 10% hojas de problemas + 5% TG.'
      },
      extra: {
        components: [
          { id: 'exam_extra', name: 'Prueba escrita extraordinaria', weight: 70 },
          { id: 'cont_extra', name: 'Evaluación continua conservada', weight: 30 }
        ]
      }
    },
    '07': {
      name: 'Informática Aplicada a la Física',
      ordinaria: {
        components: [
          { id: 'exam', name: 'Examen práctico de programación en Python (15/01/2027)', weight: 50, minScore: 4.0 },
          { id: 'pl1', name: 'Práctica 1 · Fundamentos y bucles (PL2)', weight: 10, score: 9.2 },
          { id: 'pl2', name: 'Práctica 2 · NumPy y ajuste de datos (PL2)', weight: 10, score: 8.5 },
          { id: 'pl3', name: 'Práctica 3 · Métodos numéricos y Matplotlib (PL2)', weight: 10, score: 9.0 },
          { id: 'pl4', name: 'Práctica 4 · Simulación física (PL2 · 18/12/2026)', weight: 10 },
          { id: 'proj', name: 'Mini-proyecto en pareja (TG1)', weight: 10 }
        ],
        notice: '1.er cuatrimestre (6 ECTS): 50% examen práctico en ordenador (mín. 4.0) + 40% entregas de prácticas (PL2) + 10% mini-proyecto.'
      },
      extra: {
        components: [
          { id: 'exam_extra', name: 'Examen práctico extraordinario en laboratorio', weight: 70 },
          { id: 'pl_extra', name: 'Prácticas entregadas', weight: 30 }
        ]
      }
    },
    '08': {
      name: 'Teoría de la Relatividad y Leyes Físicas',
      ordinaria: {
        components: [
          { id: 'exam', name: 'Examen final escrito (14/05/2027)', weight: 70, minScore: 4.0 },
          { id: 'ctrl', name: 'Controles de problemas (PA1)', weight: 20 },
          { id: 'tg', name: 'Tutorías Grupales (TG2)', weight: 10 }
        ],
        notice: '2.º cuatrimestre (6 ECTS): 70% examen final (mín. 4.0) + 20% controles + 10% Tutorías Grupales.'
      },
      extra: {
        components: [
          { id: 'exam_extra', name: 'Examen escrito extraordinario', weight: 80 },
          { id: 'cont_extra', name: 'Evaluación continua', weight: 20 }
        ]
      }
    },
    '09': {
      name: 'Fundamentos de Física Moderna',
      ordinaria: {
        components: [
          { id: 'exam', name: 'Examen final escrito (28/05/2027)', weight: 70, minScore: 4.0 },
          { id: 'probs', name: 'Hojas de problemas y seminarios (PA1)', weight: 20 },
          { id: 'tg', name: 'Tutorías Grupales (TG3)', weight: 10 }
        ],
        notice: '2.º cuatrimestre (6 ECTS): 70% examen final (mín. 4.0) + 20% problemas + 10% TG.'
      },
      extra: {
        components: [
          { id: 'exam_extra', name: 'Examen escrito extraordinario', weight: 75 },
          { id: 'cont_extra', name: 'Evaluación continua', weight: 25 }
        ]
      }
    },
    '10': {
      name: 'Química para Físicos',
      ordinaria: {
        components: [
          { id: 'exam', name: 'Examen final escrito (24/05/2027)', weight: 65, minScore: 4.0 },
          { id: 'lab', name: 'Prácticas de laboratorio de Química (PL2)', weight: 20 },
          { id: 'sem', name: 'Seminarios y cuestionarios (PA1)', weight: 15 }
        ],
        notice: '2.º cuatrimestre (6 ECTS): 65% examen final (mín. 4.0) + 20% laboratorio (PL2) + 15% seminarios.'
      },
      extra: {
        components: [
          { id: 'exam_extra', name: 'Examen extraordinario', weight: 80 },
          { id: 'lab_extra', name: 'Prácticas de laboratorio', weight: 20 }
        ]
      }
    }
  },
  scheduleExceptions: []
};
