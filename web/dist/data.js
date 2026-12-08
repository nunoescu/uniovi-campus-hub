/* Demo dataset — generic Physics degree structure (no personal student data). */
window.CampusData = {
  reviewed: '2026-09-10',
  connections: {
    verifiedOn: '2026-09-10',
    moodle: { status: 'demo', label: 'Campus Virtual (Demo)' },
    outlook: { status: 'demo', label: 'Correo institucional (Demo)' },
    goodnotes: { status: 'demo', label: 'GoodNotes (Demo)' },
    wuolah: { status: 'demo', label: 'Wuolah (Demo)' },
    supabase: { status: 'demo', label: 'Supabase (Opcional)' }
  },
  degreeTotalCredits: 240,
  subjectColors: {
    '01': { bg: '#E3F2FD', border: '#1976D2', text: '#0D47A1' },
    '02': { bg: '#FFF3E0', border: '#F57C00', text: '#E65100' },
    '03': { bg: '#E8F5E9', border: '#388E3C', text: '#1B5E20' },
    '04': { bg: '#F3E5F5', border: '#7B1FA2', text: '#4A148C' },
    '12': { bg: '#E0F7FA', border: '#0097A7', text: '#006064' },
    '13': { bg: '#FFEBEE', border: '#D32F2F', text: '#B71C1C' }
  },
  recognitionColors: {},
  subjects: [
    { code: '01', short: 'AL', name: 'Álgebra Lineal', term: '1S', year: 1, credits: 6, room: 'B02', folder: 'demo/01_Algebra_Lineal' },
    { code: '02', short: 'FE', name: 'Fundamentos de Electromagnetismo', term: '1S', year: 1, credits: 6, room: 'B02', folder: 'demo/02_Fundamentos_de_Electromagnetismo' },
    { code: '03', short: 'FMFis', name: 'Fundamentos de Mecánica', term: '1S', year: 1, credits: 6, room: 'B02', folder: 'demo/03_Fundamentos_de_Mecanica' },
    { code: '04', short: 'EDAFI', name: 'Ecuaciones Diferenciales Aplicadas I', term: '1S', year: 2, credits: 6, room: 'S02', folder: 'demo/04_EDAF_I' },
    { code: '12', short: 'EM', name: 'Electromagnetismo', term: 'Anual', year: 2, credits: 12, room: 'S02', folder: 'demo/12_Electromagnetismo' },
    { code: '13', short: 'Ter', name: 'Termodinámica', term: 'Anual', year: 2, credits: 12, room: 'S02', folder: 'demo/13_Termodinamica' }
  ],
  assignedGroups: {
    '01': { CE: 'CE1', PA: 'PA1', TG: 'TG1' },
    '02': { CE: 'CE1', PA: 'PA1', TG: 'TG1' },
    '03': { CE: 'CE1', PA: 'PA1', TG: 'TG1' },
    '04': { CE: 'CE1', PA: 'PA1', PL: 'PL1', TG: 'TG1' },
    '12': { CE: 'CE1', PA: 'PA1', TG: 'TG1' },
    '13': { CE: 'CE1', PA: 'PA1', TG: 'TG1' }
  },
  recognition: [],
  documents: [],
  evaluations: {
    '01': {
      name: 'Álgebra Lineal',
      ordinaria: {
        components: [
          { id: 'exam', name: 'Prueba objetiva final teórico-práctica', weight: 70, minScore: 4.0 },
          { id: 'mid', name: 'Control Intermedio', weight: 20 },
          { id: 'task1', name: 'Tarea 1 Campus Virtual', weight: 2.5 },
          { id: 'task2', name: 'Tarea 2 Campus Virtual', weight: 2.5 },
          { id: 'task3', name: 'Tarea 3 Campus Virtual', weight: 2.5 },
          { id: 'task4', name: 'Tarea 4 Campus Virtual', weight: 2.5 }
        ],
        notice: 'Ejemplo demo: 70% examen final (mín. 4.0) + 20% control intermedio + 10% en 4 tareas.'
      },
      extra: {
        components: [
          { id: 'exam_extra', name: 'Prueba objetiva extraordinaria', weight: 75 },
          { id: 'skills_extra', name: 'Prueba de competencias', weight: 25 }
        ]
      }
    },
    '02': {
      name: 'Fundamentos de Electromagnetismo',
      ordinaria: {
        components: [
          { id: 'exam', name: 'Examen final escrito', weight: 60 },
          { id: 'ctrl1', name: '1.er Control de seminario', weight: 10 },
          { id: 'ctrl2', name: '2.º Control de seminario', weight: 10 },
          { id: 'ctrl3', name: '3.er Control de seminario', weight: 10 },
          { id: 'tg', name: 'Tutorías Grupales', weight: 10 }
        ]
      },
      extra: {
        components: [
          { id: 'exam_extra', name: 'Examen final extraordinario', weight: 60 },
          { id: 'cont_extra', name: 'Controles de seminario', weight: 30 },
          { id: 'tg_extra', name: 'Tutorías Grupales', weight: 10 }
        ]
      }
    },
    '03': {
      name: 'Fundamentos de Mecánica',
      ordinaria: {
        components: [
          { id: 'exam', name: 'Prueba escrita final', weight: 70 },
          { id: 'tracker', name: 'Trabajo grupal de laboratorio', weight: 15 },
          { id: 'prob1', name: 'Hojas de problemas · Parte 1', weight: 5 },
          { id: 'prob2', name: 'Hojas de problemas · Parte 2', weight: 5 },
          { id: 'tg', name: 'Tutorías grupales', weight: 5 }
        ]
      },
      extra: {
        components: [
          { id: 'exam_extra', name: 'Prueba escrita extraordinaria', weight: 70 },
          { id: 'cont_extra', name: 'Evaluación continua', weight: 30 }
        ]
      }
    },
    '04': {
      name: 'Ecuaciones Diferenciales Aplicadas I',
      ordinaria: {
        components: [
          { id: 'exam', name: 'Examen final escrito', weight: 75, minScore: 4.0 },
          { id: 'tg', name: 'Exposición en Tutoría Grupal', weight: 15 },
          { id: 'pl', name: 'Prácticas de Laboratorio', weight: 10 }
        ]
      },
      extra: {
        components: [
          { id: 'exam_extra', name: 'Examen extraordinario', weight: 100 }
        ]
      }
    },
    '12': {
      name: 'Electromagnetismo',
      ordinaria: {
        components: [
          { id: 'exam1', term: 1, name: 'Examen Parcial 1 (1S)', weight: 35, minScore: 3.0 },
          { id: 'tg1s', term: 1, name: 'Tutorías Grupales 1S', weight: 10 },
          { id: 'tasks1', term: 1, name: 'Asistencia y trabajos 1S', weight: 5 },
          { id: 'exam2', term: 2, name: 'Examen Parcial 2 (2S)', weight: 35, minScore: 3.0 },
          { id: 'tg2s', term: 2, name: 'Tutorías Grupales 2S', weight: 10 },
          { id: 'tasks2', term: 2, name: 'Asistencia y trabajos 2S', weight: 5 }
        ],
        notice: 'Ejemplo demo de asignatura anual dividida 50% / 50% por cuatrimestres.'
      },
      extra: {
        components: [
          { id: 'exam_extra', name: 'Prueba escrita extraordinaria', weight: 70, minScore: 3.0 },
          { id: 'cont_extra', name: 'Evaluación continua', weight: 30 }
        ]
      }
    },
    '13': {
      name: 'Termodinámica',
      ordinaria: {
        components: [
          { id: 'exam1', name: 'Examen Parcial 1', weight: 35, minScore: 3.0 },
          { id: 'exam2', name: 'Examen Parcial 2 / Final', weight: 35, minScore: 3.0 },
          { id: 'tg', name: 'Tutorías Grupales', weight: 15 },
          { id: 'seminar', name: 'Seminarios / Prácticas de Aula', weight: 15 }
        ]
      },
      extra: {
        components: [
          { id: 'exam_extra', name: 'Prueba escrita extraordinaria', weight: 70, minScore: 3.0 },
          { id: 'cont_extra', name: 'Evaluación continua', weight: 30 }
        ]
      }
    }
  },
  scheduleExceptions: []
};
