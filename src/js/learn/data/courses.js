// Cursos gratuitos de "Aprender" (contenido portado tal cual desde la app Flutter de GI Setlist:
// lib/data/course_videos.dart, lib/data/course_templates.dart y lib/data/course_extras.dart).
// Solo datos: no renderiza nada. Generado a partir del código Dart; no editar el texto a mano.
//
// ── COURSES ─────────────────────────────────────────────────────────────────────────────────────
// Orden de kAllCourseTemplates: primero los 11 cursos en video (kVideoCourses), luego los 11 de
// lecciones prácticas (kCourseTemplates).
//   {
//     id: string,            // p. ej. 'v-teoria', 'voz-calentamiento'
//     title: string,
//     description: string,
//     category: string,      // 'Música' | 'Audio' | 'Ministerio' | …
//     level: string,         // 'Principiante' | 'Intermedio' | 'Todos' | …
//     audience: string,      // 'Cantantes' | 'Músicos' | 'Todo el equipo' | 'Sonido y monitores' | …
//     kind: 'video' | 'text',// 'video' = venía de kVideoCourses (incluye 'v-biblioteca', cuyas lecciones
//                            //   no tienen video sino un [enlace:…]); 'text' = kCourseTemplates
//     lessons: [{
//       title: string,
//       module?: string,     // agrupador opcional dentro del curso (solo cursos 'text')
//       minutes?: number,    // duración estimada (solo cursos 'text')
//       content: string,     // markdown ligero SIN renderizar: '## ', '- ', '1. ', '> ', '**negrita**',
//                            //   y marcadores '[bpm:NN]' (botón "Practicar con metrónomo") y
//                            //   '[enlace:URL|Texto]' (botón que abre un enlace)
//       video?: string,      // URL de YouTube (solo cursos 'video')
//     }],
//   }
//
// ── LESSON_EXTRAS ───────────────────────────────────────────────────────────────────────────────
// Material interactivo de cada lección en video, indexado por el ID de YouTube (youtubeId(lesson.video)).
//   {
//     [youtubeId]: {
//       practice: [{ label: string, route: string, icon: string }],
//         // route: 'ex:<id del ejercicio>' · 'tool:<herramienta>' · 'guide:<guía>'
//         //   (guide:campo = campo armónico, guide:checklists, guide:versiculos)
//         // icon: nombre del icono Lucide en camelCase de Flutter (p. ej. 'arrowUpDown', 'keyboardMusic')
//       quiz: [{ q: string, options: string[], answer: 0, why: string }],
//         // La opción correcta es SIEMPRE la primera (answer === 0); la app original las mezcla al mostrarlas.
//         // why = explicación que se muestra tras responder.
//       reflect: string[],   // preguntas de reflexión (puede estar vacío)
//       verse?: { ref: string, text: string },
//     }
//   }
// Lecciones sin extras propios: usar EMPTY_EXTRA (equivale a kEmptyExtra).

import { MORE_COURSES } from './coursesMore.js';
import { VIDEO_ADDS, NEW_VIDEO_COURSES, MORE_EXTRAS } from './videosMore.js';

const BASE_COURSES = [
  {
    id: "v-teoria",
    title: "Teoría musical desde cero",
    description: "Intervalos, escalas y campo armónico explicados paso a paso. La base para entender las canciones, transportar y servir con confianza.",
    category: "Música",
    level: "Principiante",
    audience: "Todo el equipo",
    kind: "video",
    lessons: [
      {
        title: "Los intervalos",
        content: "La distancia entre notas: base de escalas y acordes.\n\nVideo de ChordHouse en YouTube.",
        video: "https://www.youtube.com/watch?v=3tE78JZ_6Lg",
      },
      {
        title: "La escala mayor y sus modos",
        content: "Qué es la escala mayor y cómo se relacionan sus modos, en 6 minutos.\n\nVideo de ChordHouse en YouTube.",
        video: "https://www.youtube.com/watch?v=uLJ7TDJPQUY",
      },
      {
        title: "Cómo armonizar una escala mayor",
        content: "Forma los acordes de una tonalidad: el campo armónico.\n\nVideo de Cresciente en YouTube.",
        video: "https://www.youtube.com/watch?v=dMwVB3BWcjI",
      },
      {
        title: "Campo armónico y funciones tonales",
        content: "Qué papel cumple cada acorde dentro del tono.\n\nVideo de Cresciente en YouTube.",
        video: "https://www.youtube.com/watch?v=RuIGPyCI1mg",
      },
      {
        title: "Cómo sacar los acordes de una escala",
        content: "Otra mirada práctica al mismo tema, con ejemplos.\n\nVideo de Isaac · Teoría Musical y Composición en YouTube.",
        video: "https://www.youtube.com/watch?v=s3xW6MVclnA",
      },
      {
        title: "Curso completo de teoría básica",
        content: "Unos 48 minutos con todos los fundamentos juntos.\n\nVideo de Juan Martinez en YouTube.",
        video: "https://www.youtube.com/watch?v=H4ExA_lJbv0",
      },
    ],
  },
  {
    id: "v-oido",
    title: "Desarrolla tu oído musical",
    description: "Aprende a reconocer intervalos y acordes escuchando. Combínalo con los Ejercicios de la app (Más → Ejercicios) para practicar cada día.",
    category: "Música",
    level: "Principiante",
    audience: "Todo el equipo",
    kind: "video",
    lessons: [
      {
        title: "Práctica de intervalos",
        content: "Ejercicio para reconocer intervalos de oído.\n\nVideo de Entrenamiento Auditivo en YouTube.",
        video: "https://www.youtube.com/watch?v=k_T6m_3EeXk",
      },
      {
        title: "Intervalos a través de melodías",
        content: "Asocia cada intervalo con una melodía conocida.\n\nVideo de Mike Bland · Profe de música en YouTube.",
        video: "https://www.youtube.com/watch?v=xpzVinOtYZk",
      },
      {
        title: "Reconocer acordes mayores, menores y más",
        content: "Distinguir la calidad de un acorde al escucharlo.\n\nVideo de Alex Salas Música en YouTube.",
        video: "https://www.youtube.com/watch?v=5aPSm_EGO_Q",
      },
      {
        title: "Dos formas de reconocer acordes",
        content: "Los dos mecanismos para identificar acordes de oído.\n\nVideo de Oído Absoluto en YouTube.",
        video: "https://www.youtube.com/watch?v=GHhJ3TkbRtY",
      },
      {
        title: "Reconocer acordes y progresiones",
        content: "Cómo escuchar una progresión y saber qué acordes son.\n\nVideo de Pere Hernàndez Music en YouTube.",
        video: "https://www.youtube.com/watch?v=Jxd_eyT71Sc",
      },
      {
        title: "3 trucos para mejorar tu oído",
        content: "Consejos prácticos para entrenar el oído cada día.\n\nVideo de Jaime Altozano en YouTube.",
        video: "https://www.youtube.com/watch?v=bOIgFXLVauY",
      },
    ],
  },
  {
    id: "v-voz",
    title: "Voz y coros para adoradores",
    description: "Técnica vocal, respiración, afinación y cómo armar las voces del coro. Para cantantes y coristas que sirven con la voz.",
    category: "Música",
    level: "Principiante",
    audience: "Cantantes",
    kind: "video",
    lessons: [
      {
        title: "Técnica vocal para cantantes cristianos",
        content: "Fundamentos de técnica vocal para quien canta en la iglesia.\n\nVideo de SOYCORISTA en YouTube.",
        video: "https://www.youtube.com/watch?v=npNIq5VUw2I",
      },
      {
        title: "Técnica vocal, parte 1",
        content: "La base de la técnica para cantantes cristianos.\n\nVideo de Astrid Ventura en YouTube.",
        video: "https://www.youtube.com/watch?v=pKGEsHO8ZdE",
      },
      {
        title: "Calentamiento vocal de 20 minutos",
        content: "Rutina para despertar la voz antes de servir.\n\nVideo de Nadia Constanza · Vocal Coach en YouTube.",
        video: "https://www.youtube.com/watch?v=JlpqNqWOTj8",
      },
      {
        title: "5 ejercicios de respiración",
        content: "Para practicar todos los días y cantar con más aire.\n\nVideo de Yeka Coach en YouTube.",
        video: "https://www.youtube.com/watch?v=WKhhnfz0W0o",
      },
      {
        title: "Mejora tu afinación en 4 pasos",
        content: "Ejercicios y pasos concretos para afinar mejor.\n\nVideo de Astrid Ventura en YouTube.",
        video: "https://www.youtube.com/watch?v=ZGpKcvKTZ2U",
      },
      {
        title: "Cómo hacer las voces de coro",
        content: "Primeros pasos para armar segundas voces.\n\nVideo de Astrid Ventura en YouTube.",
        video: "https://www.youtube.com/watch?v=kmWBDf0RKD4",
      },
    ],
  },
  {
    id: "v-guitarra",
    title: "Guitarra para la alabanza",
    description: "Ritmos, acompañamiento de la adoración, cejilla y cómo transportar canciones. Pensado para el guitarrista de iglesia.",
    category: "Música",
    level: "Principiante",
    audience: "Músicos",
    kind: "video",
    lessons: [
      {
        title: "4 ritmos de guitarra más usados en alabanzas",
        content: "Cuatro rasgueos básicos para acompañar.\n\nVideo de Maranatha Music TV en YouTube.",
        video: "https://www.youtube.com/watch?v=E3hbhEgvx6U",
      },
      {
        title: "Si tocas guitarra en una iglesia",
        content: "Consejos para el guitarrista que sirve en el ministerio.\n\nVideo de EMA Worship en YouTube.",
        video: "https://www.youtube.com/watch?v=4V8VAXuahVY",
      },
      {
        title: "Adoración con guitarra eléctrica",
        content: "Recursos de guitarra eléctrica para los momentos de adoración.\n\nVideo de Oscar Armonía en YouTube.",
        video: "https://www.youtube.com/watch?v=-lydTLMzHIM",
      },
      {
        title: "Un buen acompañamiento en la adoración",
        content: "Cómo acompañar la adoración sin tapar la voz.\n\nVideo de Tutoriales Cristianos en YouTube.",
        video: "https://www.youtube.com/watch?v=wCQmzLB1L4o",
      },
      {
        title: "Acompañar la predicación con guitarra",
        content: "Para ministraciones y momentos de oración, para principiantes.\n\nVideo de Henry Healmont en YouTube.",
        video: "https://www.youtube.com/watch?v=XCamjSaiD08",
      },
      {
        title: "El capotraste, más que un transportador",
        content: "Usos de la cejilla para cuidar la voz y variar el sonido.\n\nVideo de Clasesdeguitarra.com.co en YouTube.",
        video: "https://www.youtube.com/watch?v=ISenOfwQddU",
      },
      {
        title: "Cómo transportar acordes",
        content: "Cambia de tono y toca la canción sin capo.\n\nVideo de Guitarra Viva en YouTube.",
        video: "https://www.youtube.com/watch?v=4Bgy7vroIgk",
      },
    ],
  },
  {
    id: "v-bajo",
    title: "El bajo en la iglesia",
    description: "El rol del bajista, cómo tocar coros y construir un groove firme que una la batería con la armonía.",
    category: "Música",
    level: "Principiante",
    audience: "Músicos",
    kind: "video",
    lessons: [
      {
        title: "Cómo tocar coros en el bajo, nivel básico",
        content: "Para empezar a tocar los coros de la iglesia.\n\nVideo de Sam On Bass en YouTube.",
        video: "https://www.youtube.com/watch?v=fED0zDgT0W8",
      },
      {
        title: "Cómo tocar coros en el bajo, enfoque práctico",
        content: "La forma de entender los coros que casi nadie explica.\n\nVideo de Sam On Bass en YouTube.",
        video: "https://www.youtube.com/watch?v=fy_SGsUMBi0",
      },
      {
        title: "10 puntos clave de todo bajista",
        content: "Los fundamentos que todo bajista debe saber.\n\nVideo de Tutoriales Cristianos en YouTube.",
        video: "https://www.youtube.com/watch?v=jgMuSdBLfr4",
      },
      {
        title: "3 tips para ser mejor bajista",
        content: "Tres consejos y el tono del bajo.\n\nVideo de Emmanuel Espinosa en YouTube.",
        video: "https://www.youtube.com/watch?v=h5F96VJAaUY",
      },
      {
        title: "Cómo hacer un groove básico",
        content: "Construye un groove sencillo y sólido.\n\nVideo de Vox & Soul en YouTube.",
        video: "https://www.youtube.com/watch?v=lvxOiIeGbmA",
      },
    ],
  },
  {
    id: "v-bateria",
    title: "Batería para la adoración",
    description: "Consejos y dinámica para el baterista de iglesia: acompañar sin tapar y sostener el tiempo.",
    category: "Música",
    level: "Principiante",
    audience: "Músicos",
    kind: "video",
    lessons: [
      {
        title: "3 tips para bateristas en la iglesia",
        content: "Tres consejos de Jean González de Yamaha.\n\nVideo de TecnoIglesia en YouTube.",
        video: "https://www.youtube.com/watch?v=EEPcECXZ1Wg",
      },
      {
        title: "Tres recursos de dinámica para la adoración",
        content: "Cómo construir y soltar la intensidad con la batería.\n\nVideo de Carlos Dima en YouTube.",
        video: "https://www.youtube.com/watch?v=LzpjCEd5wq4",
      },
    ],
  },
  {
    id: "v-teclado",
    title: "Teclado y pads para la adoración",
    description: "Pads, colchones y piano para crear atmósfera, armonizar coros lentos e improvisar en la ministración.",
    category: "Música",
    level: "Principiante",
    audience: "Músicos",
    kind: "video",
    lessons: [
      {
        title: "Cómo usar pads ambientales en la alabanza",
        content: "Cuándo y cómo usar los pads durante el servicio.\n\nVideo de Francisco Solano en YouTube.",
        video: "https://www.youtube.com/watch?v=zNdP7zhCAos",
      },
      {
        title: "Pads y strings para sonar worship",
        content: "Sonidos para hacer colchón en las canciones.\n\nVideo de El Profe Gustavo en YouTube.",
        video: "https://www.youtube.com/watch?v=CprQ5kSoRwE",
      },
      {
        title: "Cómo tocar adoración en el piano",
        content: "Tutorial de piano para los tiempos de adoración.\n\nVideo de Felix Productions en YouTube.",
        video: "https://www.youtube.com/watch?v=KogzuFXvd4Y",
      },
      {
        title: "Crear atmósfera de adoración",
        content: "Cómo ambientar con el piano.\n\nVideo de Felix Productions en YouTube.",
        video: "https://www.youtube.com/watch?v=AfHhngkcCWU",
      },
      {
        title: "Improvisar durante la ministración",
        content: "Improvisa con acordes cuando el pastor ora o ministra.\n\nVideo de Emanuel Blanco Piano en YouTube.",
        video: "https://www.youtube.com/watch?v=x6OclxURQWQ",
      },
      {
        title: "3 formas de armonizar coros de adoración lentos",
        content: "Tres maneras de acompañar coros lentos.\n\nVideo de Clases de Piano Fácil en YouTube.",
        video: "https://www.youtube.com/watch?v=-XDPuHfWxlc",
      },
    ],
  },
  {
    id: "v-sonido",
    title: "Sonido en la iglesia: mezcla y monitores",
    description: "Ganancia, ecualización y monitoreo explicados para quien opera el sonido del servicio.",
    category: "Audio",
    level: "Principiante",
    audience: "Sonido y monitores",
    kind: "video",
    lessons: [
      {
        title: "5 errores de audio en las iglesias",
        content: "Errores comunes y cómo evitarlos.\n\nVideo de Leniam Roldan en YouTube.",
        video: "https://www.youtube.com/watch?v=n6wA5dKJAVI",
      },
      {
        title: "Ajuste de ganancias en la mesa",
        content: "Cómo ajustar la ganancia de cada canal.\n\nVideo de Hispasonic en YouTube.",
        video: "https://www.youtube.com/watch?v=npgmRuTcU5Y",
      },
      {
        title: "Qué frecuencias ocupa cada instrumento",
        content: "Guía para ecualizar voces, guitarras, bajo y batería.\n\nVideo de Estudio Durango en YouTube.",
        video: "https://www.youtube.com/watch?v=ubhobryffVc",
      },
      {
        title: "Cómo mejorar los monitores de tu iglesia",
        content: "Monitoreo del escenario, en 32 minutos.\n\nVideo de Jorge Pérez en YouTube.",
        video: "https://www.youtube.com/watch?v=QVqpYHTnOjI",
      },
      {
        title: "Retos y soluciones de monitoreo",
        content: "Conversación sobre problemas reales de monitoreo.\n\nVideo de TecnoIglesia · La Cabina en YouTube.",
        video: "https://www.youtube.com/watch?v=cdo__308GbE",
      },
    ],
  },
  {
    id: "v-liderazgo",
    title: "Dirigir la alabanza",
    description: "Cómo dirigir sin manipular, elegir el repertorio, comunicar y trabajar con excelencia en equipo.",
    category: "Ministerio",
    level: "Intermedio",
    audience: "Todo el equipo",
    kind: "video",
    lessons: [
      {
        title: "Cómo dirigir la alabanza: 4 consejos",
        content: "Cuatro consejos para líderes de alabanza.\n\nVideo de Martha Worthy en YouTube.",
        video: "https://www.youtube.com/watch?v=_ve8QGq-PTU",
      },
      {
        title: "Cómo dirigir la alabanza en mi iglesia",
        content: "Cuatro consejos prácticos para dirigir.\n\nVideo de Jorge Ortiz · Worship en YouTube.",
        video: "https://www.youtube.com/watch?v=uD5qqyL_sbo",
      },
      {
        title: "Dirigir la alabanza sin manipular",
        content: "Cómo guiar a la congregación sin manipulación emocional.\n\nVideo de Ingrid Rosario en YouTube.",
        video: "https://www.youtube.com/watch?v=1EKfyxdOvNw",
      },
      {
        title: "Cómo elegir el repertorio",
        content: "Criterios para escoger las canciones del servicio.\n\nVideo de Agustín Vielman · Worship Office en YouTube.",
        video: "https://www.youtube.com/watch?v=Rsp_ozPtx74",
      },
      {
        title: "Cómo debe comunicar un líder de alabanza",
        content: "Comunicación y transiciones durante el servicio.\n\nVideo de Agustín Vielman · Worship Office en YouTube.",
        video: "https://www.youtube.com/watch?v=TzL7cxv0LhY",
      },
      {
        title: "Excelencia en el ministerio de alabanza",
        content: "Excelencia y trabajo en equipo.\n\nVideo de Agustín Vielman · Worship Office en YouTube.",
        video: "https://www.youtube.com/watch?v=yCL2QZkxH20",
      },
    ],
  },
  {
    id: "v-corazon",
    title: "El corazón del adorador",
    description: "Carácter, humildad y vida devocional del que sirve en la alabanza. Lo musical al servicio de lo espiritual.",
    category: "Ministerio",
    level: "Todos",
    audience: "Todo el equipo",
    kind: "video",
    lessons: [
      {
        title: "7 características de un ministro de alabanza",
        content: "El carácter que debe tener quien sirve en la alabanza.\n\nVideo de Jorge Ortiz · Worship en YouTube.",
        video: "https://www.youtube.com/watch?v=vNJvWKXAnCc",
      },
      {
        title: "La humildad en el ministerio de alabanza",
        content: "La humildad en los miembros del equipo.\n\nVideo de Visión Discipulado en YouTube.",
        video: "https://www.youtube.com/watch?v=TJGJTHohMCw",
      },
      {
        title: "Adoración bíblica: Shachah y Proskuneo",
        content: "El significado de adorar en la Biblia.\n\nVideo de Teología Fácil + en YouTube.",
        video: "https://www.youtube.com/watch?v=TLup1C10NuU",
      },
      {
        title: "7 características de un adorador genuino",
        content: "Siete rasgos del que adora de verdad.\n\nVideo de Pablo Rosales en YouTube.",
        video: "https://www.youtube.com/watch?v=HH3N8doGImM",
      },
      {
        title: "¿Qué es la verdadera adoración?",
        content: "Conversación sobre la adoración verdadera.\n\nVideo de A Una Voz · Podcast en YouTube.",
        video: "https://www.youtube.com/watch?v=bHM8buoEJF0",
      },
      {
        title: "La verdadera adoración en la iglesia local",
        content: "Mensaje sobre la adoración en la iglesia local.\n\nVideo de Solo Sana Doctrina en YouTube.",
        video: "https://www.youtube.com/watch?v=Vdw0yjGj_RA",
      },
      {
        title: "La vida secreta del adorador",
        content: "Taller sobre la vida devocional del adorador (65 min).\n\nVideo de Instituto CanZion · Josué del Cid en YouTube.",
        video: "https://www.youtube.com/watch?v=gDpAiub0Dp0",
      },
    ],
  },
  {
    id: "v-biblioteca",
    title: "Biblioteca: libros y guías gratuitas",
    description: "Libros, devocionales y listas de YouTube gratuitos y legales para formarse en lo musical y en lo espiritual.",
    category: "Ministerio",
    level: "Todos",
    audience: "Todo el equipo",
    kind: "video",
    lessons: [
      {
        title: "La adoración (libro gratuito)",
        content: "Libro de descarga gratuita ofrecido por Coalición por el Evangelio. Una base bíblica para entender y vivir la adoración.\n\n[enlace:https://www.coalicionporelevangelio.org/ebook/la-adoracion/|Descargar el libro]",
      },
      {
        title: "Arraigado en Dios: 31 devocionales",
        content: "Devocionales para un mes, de descarga gratuita (Coalición por el Evangelio). Buenos para la vida espiritual del equipo.\n\n[enlace:https://www.coalicionporelevangelio.org/articulo/descarga-ebook-devocionales/|Descargar los devocionales]",
      },
      {
        title: "Teoría musical (Wikilibros)",
        content: "Libro abierto de teoría musical en español (licencia CC BY-SA). Consulta cualquier tema cuando lo necesites.\n\n[enlace:https://es.wikibooks.org/wiki/Teor%C3%ADa_musical|Abrir el libro]",
      },
      {
        title: "Lista: curso básico de teoría musical",
        content: "Lista de reproducción de YouTube con un curso básico completo.\n\n[enlace:https://www.youtube.com/playlist?list=PLPfH9HEWUqIcL6LAE-hx54UZDSTypEj3S|Abrir la lista]",
      },
      {
        title: "Lista: teoría musical de 0 a 100",
        content: "Cápsulas breves de teoría musical, de principiante a avanzado.\n\n[enlace:https://www.youtube.com/playlist?list=PLse3WTz9n4nUJWRfzBs6AtXUYJzRRkk59|Abrir la lista]",
      },
      {
        title: "Lista: entrenamiento auditivo",
        content: "Serie de ejercicios para entrenar el oído. Combínala con Más → Ejercicios.\n\n[enlace:https://www.youtube.com/playlist?list=PLMCZL3kIc38oDS4oY6TRGCiA6TKxpPcXS|Abrir la lista]",
      },
    ],
  },
  {
    id: "voz-calentamiento",
    title: "Calentamiento vocal en 15 minutos",
    description: "Rutina práctica para cantantes: respiración, resonancia y rango. Hazla antes de cada ensayo y servicio para cantar cómodo y proteger la voz.",
    category: "Música",
    level: "Principiante",
    audience: "Cantantes",
    kind: "text",
    lessons: [
      {
        title: "Respiración diafragmática",
        module: "Fundamentos",
        minutes: 5,
        content: "## Objetivo\nCantar con aire de apoyo, no de garganta.\n\n1. De pie, una mano en el abdomen. Inhala por la nariz en 4 tiempos: el abdomen se expande, los hombros no suben.\n2. Exhala con \"sss\" durante 8 tiempos, parejo, sin que se acabe el aire antes.\n3. Repite 5 veces. Luego sube a 12 y 16 tiempos de exhalación.\n4. Ahora con \"ff\" (más resistencia) y por último con \"vvv\" (sonido).\n\n> Si te mareas, descansa 30 segundos. Es normal al principio.\n\n**Meta de la semana:** exhalar 20 tiempos estables con \"sss\".\n[bpm:60]",
      },
      {
        title: "Sirenas y lip trills",
        module: "Fundamentos",
        minutes: 4,
        content: "## Objetivo\nDespertar la voz sin forzar, conectando registro grave y agudo.\n\n- **Lip trill** (vibrar los labios como motor): sube y baja por todo tu rango, 8 veces. Si los labios se cortan, presiona levemente las mejillas con los dedos.\n- **Sirena con \"u\"**: desde tu nota más grave cómoda hasta la más aguda y de vuelta, como una sirena. 6 veces, sin saltos ni quiebres.\n- **Sirena con \"ng\"** (como en \"canto\"): siente la vibración en la nariz y la frente.\n\n> Nunca empujes el agudo. Si duele o raspa, baja el volumen y vuelve a intentar.",
      },
      {
        title: "Vocales y resonancia",
        module: "Fundamentos",
        minutes: 4,
        content: "## Objetivo\nUn timbre uniforme en todas las vocales.\n\n1. En una sola nota cómoda canta **\"mi-me-ma-mo-mu\"** ligado, sin mover la mandíbula de más.\n2. Sube medio tono y repite. Haz 6 subidas y 6 bajadas.\n3. Ahora con la mano frente a la boca: busca que el sonido \"salga hacia adelante\" (máscara), no hacia atrás en la garganta.\n4. Graba 20 segundos con el celular y escucha: ¿alguna vocal suena más apagada? Trabájala sola.\n\n**Truco:** la \"a\" abierta suele ser la que más se va hacia atrás. Piensa en una sonrisa interna.",
      },
      {
        title: "Rango: escalas de 5 notas",
        module: "Técnica",
        minutes: 5,
        content: "## Objetivo\nExtender el rango de forma segura.\n\nCon el metrónomo a 80, canta **do-re-mi-fa-sol-fa-mi-re-do** con \"ma\", una nota por pulso.\n- Sube medio tono cada vez hasta donde llegues cómodo, luego baja hasta tu grave.\n- Anota la nota más aguda y la más grave que lograste **sin forzar**: ese es tu rango útil hoy.\n- Repite el ejercicio con \"nei\" (más brillante) y con \"u\" (más redondo).\n\n> Tu rango útil es el que puedes repetir 10 veces sin cansarte. Ese es el tono en el que deberías pedir las canciones.\n[bpm:80]",
      },
      {
        title: "Cuidado de la voz el día del servicio",
        module: "Salud vocal",
        minutes: 3,
        content: "## Checklist del domingo\n- **Hidratación:** agua desde que despiertas (la voz se hidrata por dentro, no con un sorbo antes de cantar).\n- Evita gritar, susurrar y carraspear. Para aclarar, traga saliva o toma agua.\n- Café y lácteos: con moderación, secan o producen mucosidad.\n- Duerme bien la noche anterior: la voz cansada desafina.\n- Calienta **siempre**, aunque solo tengas 5 minutos (lip trills + sirenas).\n- Después del servicio, \"enfría\" con 2 minutos de lip trills suaves descendentes.\n\n> Si estás ronco más de dos semanas, consulta a un especialista. No es normal.",
      },
      {
        title: "Rutina completa (15 min)",
        module: "Rutina",
        minutes: 15,
        content: "## Tu rutina antes del ensayo\n1. **3 min** · Respiración: 5 exhalaciones largas con \"sss\" y \"vvv\".\n2. **3 min** · Lip trills y sirenas por todo el rango.\n3. **4 min** · Vocales \"mi-me-ma-mo-mu\" subiendo por semitonos.\n4. **4 min** · Escalas de 5 notas con metrónomo a 80.\n5. **1 min** · Canta el coro de la primera canción del setlist en el tono del servicio.\n\nMarca esta lección como completada cada vez que hagas la rutina completa antes de un servicio. ¡Constancia!\n[bpm:80]",
      },
    ],
  },
  {
    id: "voz-armonias",
    title: "Armonías vocales para el equipo",
    description: "Encontrar la tercera, sostener tu voz al lado de otra y lograr un blend parejo. Ejercicios en pareja y con la secuencia de la canción.",
    category: "Música",
    level: "Intermedio",
    audience: "Cantantes",
    kind: "text",
    lessons: [
      {
        title: "Encontrar la tercera",
        module: "Terceras",
        minutes: 8,
        content: "## Objetivo\nCantar una tercera por encima de la melodía sin perderte.\n\n1. Canta la melodía de un coro conocido (por ejemplo, el de la primera canción del repertorio).\n2. Toca la tónica del acorde en el afinador/generador de tono y canta **la tercera** (do → mi).\n3. Ahora canta el coro entero **dos notas de la escala más arriba** que la melodía. Ve lento.\n4. Grábate con la melodía sonando de fondo y escucha si te \"jalaste\" hacia la melodía.\n\n> La tercera \"sigue\" a la melodía: cuando la melodía sube, tú subes; cuando baja, bajas. Rara vez se cruza.",
      },
      {
        title: "Tercera abajo y sexta",
        module: "Terceras",
        minutes: 8,
        content: "- Repite el ejercicio anterior pero **una tercera por debajo** de la melodía (para voces graves).\n- Cuando la tercera baja choca con el bajo, sube a la **sexta** (la misma nota una octava arriba).\n- Regla práctica: si suena \"sucio\", casi siempre es una nota que no pertenece al acorde. Prueba la nota vecina.\n\n**Ejercicio en pareja:** uno canta melodía, otro tercera; a la mitad del coro, cambian de rol sin parar.",
      },
      {
        title: "Blend: vocales unificadas",
        module: "Blend",
        minutes: 8,
        content: "## Objetivo\nQue dos voces suenen como una.\n\n1. Los dos cantan la misma nota con \"u\" y bajan el volumen hasta que **no se distinga quién canta**.\n2. Cambian a \"o\", \"a\", \"e\", \"i\" sin mover el volumen.\n3. Acuerden la vocal de las palabras clave del coro (\"santo\" ¿con \"a\" abierta o cerrada?). Escríbanla.\n4. Canten el coro **sin vibrato** primero; el vibrato se agrega después, y con moderación.\n\n> El que canta la armonía siempre va un poco más suave que la melodía.",
      },
      {
        title: "Práctica con la secuencia",
        module: "Aplicación",
        minutes: 10,
        content: "Abre una canción del repertorio que tenga **secuencia** (aparece \"Secuencia\" en la ficha) y usa el botón de reproducir.\n- Primera pasada: solo melodía.\n- Segunda: solo armonía, con la letra delante y los acordes visibles para saber qué nota \"vive\" en cada acorde.\n- Tercera: alternando por frases.\n\nAnota en la ficha de la canción (Notas del director) quién canta cada voz.",
      },
      {
        title: "Afinación en el coro grande",
        module: "Aplicación",
        minutes: 6,
        content: "## Cuando todo el equipo canta\n- El coro tiende a **bajar de tono** cuando se canta fuerte: piensa la nota \"un poco más arriba\" en las notas largas.\n- Escucha más de lo que cantas: si no oyes a los demás, estás muy fuerte.\n- En los finales largos, corta **todos a la vez** siguiendo al director (última sílaba en el pulso acordado).\n\n**Ejercicio:** sostener un acorde de 3 voces 10 segundos con metrónomo a 60 y revisar con el afinador que nadie se movió.\n[bpm:60]",
      },
    ],
  },
  {
    id: "ritmo-metronomo",
    title: "Ritmo sólido: metrónomo para músicos",
    description: "Siete ejercicios progresivos para tocar a tiempo con click y secuencias. Para batería, bajo, guitarra, piano y quien dirija.",
    category: "Música",
    level: "Principiante",
    audience: "Músicos",
    kind: "text",
    lessons: [
      {
        title: "El pulso",
        module: "Pulso",
        minutes: 6,
        content: "## Objetivo\nTocar exactamente con el click hasta que \"desaparezca\".\n\n1. Metrónomo a 60 en 4/4. Toca **una nota por pulso** (negras) con tu instrumento, 2 minutos.\n2. Cuando pegas exactamente con el click, deja de oírlo: esa es la meta.\n3. Ahora solo en los tiempos **1 y 3**; luego solo en **2 y 4**.\n\n> Si te adelantas constantemente, estás \"empujando\". Relaja hombros y respira con el pulso.\n[bpm:60]",
      },
      {
        title: "Subdivisión: corcheas y semicorcheas",
        module: "Pulso",
        minutes: 6,
        content: "1. Metrónomo a 70. Toca 2 notas por pulso (corcheas) parejas, 1 minuto.\n2. Luego 4 por pulso (semicorcheas), 1 minuto. Cuenta en voz alta: \"1-e-y-a, 2-e-y-a\".\n3. Alterna cada compás: negras / corcheas / semicorcheas / corcheas.\n\n**Sin instrumento:** hazlo con palmas en la rodilla. Sirve igual.\n[bpm:70]",
      },
      {
        title: "El feel: adelante y atrás",
        module: "Feel",
        minutes: 6,
        content: "Metrónomo a 80. Toca corcheas y prueba tres sensaciones:\n- **Encima** del click (exacto).\n- Un pelito **atrás** (relajado, gospel/balada).\n- Un pelito **adelante** (con energía, canciones rápidas).\n\nGrábate 30 segundos de cada una y escucha la diferencia. En el equipo, **todos** deben elegir el mismo feel para cada canción.\n[bpm:80]",
      },
      {
        title: "Silencios y entradas",
        module: "Feel",
        minutes: 6,
        content: "## Objetivo\nEntrar en el tiempo correcto después de un silencio.\n\n1. Metrónomo a 90. Toca un compás, **calla** un compás (cuenta en silencio), toca otro.\n2. Sube a 2 compases de silencio, luego 4.\n3. Ahora entra en el **\"y\" de 4** (la corchea antes del 1), como muchos coros.\n\n> Contar en silencio es la habilidad número uno para no \"pisar\" al que habla o al director.\n[bpm:90]",
      },
      {
        title: "Dinámica sin acelerar",
        module: "Control",
        minutes: 6,
        content: "Metrónomo a 100. Toca 8 compases **muy suave**, 8 **fuerte**, 8 suave.\n- Casi todos aceleran al subir el volumen y frenan al bajar. Grábate y compruébalo.\n- Repite hasta que el volumen cambie y el tempo no.\n\n**En el servicio:** el crescendo del puente es donde más se corre. Mira al baterista o al click.\n[bpm:100]",
      },
      {
        title: "Compás de 6/8",
        module: "Control",
        minutes: 6,
        content: "Pon el metrónomo en **6/8** a 60 (dos pulsos grandes por compás, tres corcheas cada uno).\n1. Toca solo los pulsos fuertes (1 y 4).\n2. Toca las 6 corcheas.\n3. Toca 1, 3, 4, 6 (patrón típico de balada 6/8).\n\nBusca en el repertorio una canción en 6/8 y tócala con el metrónomo antes de la secuencia.\n[bpm:60]",
      },
      {
        title: "Reto: click en 2 y 4",
        module: "Reto",
        minutes: 8,
        content: "## Nivel avanzado\nPon el metrónomo a la **mitad** del tempo de la canción y siente el click como los tiempos **2 y 4** (el backbeat).\n- Ejemplo: canción a 144 → metrónomo a 72, cada click es 2 y 4.\n- Toca el coro completo así. Si te \"volteas\" (el click se convierte en 1 y 3), para, vuelve a contar y entra de nuevo.\n\nCuando lo logres en 3 canciones distintas del repertorio, marca el curso como completado. Tu tiempo ya es sólido.\n[bpm:72]",
      },
    ],
  },
  {
    id: "armonia-nashville",
    title: "Armonía práctica: números y transporte",
    description: "El sistema de números (Nashville) para entender las progresiones de alabanza y cambiar de tono al instante. Con ejercicios sobre el repertorio real.",
    category: "Música",
    level: "Intermedio",
    audience: "Músicos",
    kind: "text",
    lessons: [
      {
        title: "Los grados de la escala",
        module: "Números",
        minutes: 8,
        content: "## La idea\nEn cualquier tono, los acordes se numeran del **1 al 7**. En Do: 1=Do, 2=Rem, 3=Mim, 4=Fa, 5=Sol, 6=Lam, 7=Si°.\n\n- Los grados **1, 4 y 5** son mayores. **2, 3 y 6** son menores. El 7 casi no se usa en alabanza.\n- Ejercicio: escribe los 6 acordes principales en Sol, Re, La y Mi. Comprueba con la tabla de la app (Herramientas).\n\n> Si piensas en números, una canción en Sol y la misma en La son **la misma canción**.",
      },
      {
        title: "Progresiones de alabanza",
        module: "Números",
        minutes: 10,
        content: "Las progresiones más comunes del repertorio moderno:\n1. **1 – 5 – 6 – 4** (la más usada).\n2. **6 – 4 – 1 – 5**.\n3. **1 – 4 – 6 – 5**.\n4. **4 – 1 – 5 – 6**.\n\n**Ejercicio:** toca cada una en Do, Sol y Re, dos compases por acorde, con metrónomo a 76. Luego abre 3 canciones del repertorio y escribe su coro en números.\n[bpm:76]",
      },
      {
        title: "Transportar mentalmente",
        module: "Transporte",
        minutes: 10,
        content: "## Objetivo\nCambiar de tono sin reescribir nada.\n\n1. Toma el coro de una canción del repertorio en su tono original y escríbelo en números.\n2. En la app, usa los **chips de tono** de la ficha para verla en otro tono y comprueba que coincida con lo que calculaste.\n3. Repite con 5 canciones; cronometra cuánto tardas en transportar cada una. La meta: **menos de 30 segundos**.\n\n> Cuando el vocalista pide \"un tono abajo\", sumas o restas al número de la tónica, no acorde por acorde.",
      },
      {
        title: "Acordes con bajo (slash)",
        module: "Transporte",
        minutes: 8,
        content: "Un acorde como **Sol/Si** es Sol con Si en el bajo. En números: **1/3**.\n- Los más comunes: 1/3, 4/6, 5/7 y 1/5. Suavizan el movimiento del bajo.\n- **Ejercicio:** toca 1 – 1/3 – 4 – 5 en Do (Do – Do/Mi – Fa – Sol). Escucha cómo el bajo camina Do-Mi-Fa-Sol.\n- Bajistas: en los slash **ustedes** mandan; el resto toca el acorde normal.",
      },
      {
        title: "Finales y cadencias",
        module: "Aplicación",
        minutes: 8,
        content: "## Cerrar bien una canción\n- **Final fuerte:** 4 – 5 – 1 (con calderón en el 1).\n- **Final suave:** 4 – 1 (plagal, \"amén\").\n- **Enlace a la siguiente canción:** termina en el **5 del tono nuevo** para \"pedir\" el siguiente tono.\n\n**Ejercicio:** toma dos canciones seguidas del próximo servicio y ensaya el enlace: último acorde → 5 del tono nuevo → intro. Anota el enlace en la nota del servicio.",
      },
      {
        title: "Práctica: transponer el setlist",
        module: "Aplicación",
        minutes: 15,
        content: "Abre el próximo servicio en la app y, para cada canción:\n1. Escribe la progresión del coro en números (sin mirar los acordes).\n2. Cámbiala al tono del servicio con los chips y verifica.\n3. Tócala con el metrónomo al BPM de la canción.\n\nCuando puedas hacerlo con todo el setlist sin errores, marca el curso como completado.",
      },
    ],
  },
  {
    id: "oido-musical",
    title: "Oído musical: intervalos y acordes",
    description: "Entrenar el oído para sacar canciones, reconocer progresiones y afinar mejor. Ejercicios cortos para hacer todos los días.",
    category: "Música",
    level: "Principiante",
    audience: "Todo el equipo",
    kind: "text",
    lessons: [
      {
        title: "Intervalos con canciones de referencia",
        module: "Intervalos",
        minutes: 6,
        content: "## Método\nAsocia cada intervalo con el inicio de una canción que ya sepas.\n- **2ª mayor:** \"Cumpleaños feliz\" (las dos primeras notas).\n- **3ª mayor:** \"Oh, when the saints\".\n- **4ª justa:** \"Aquí está mi Dios\" / marcha nupcial.\n- **5ª justa:** tema de \"Star Wars\".\n- **Octava:** \"Somewhere over the rainbow\".\n\n**Ejercicio:** con el generador de tono de Herramientas, toca una nota, canta el intervalo y comprueba tocando la segunda nota. 5 minutos diarios.",
      },
      {
        title: "Mayor vs. menor",
        module: "Intervalos",
        minutes: 5,
        content: "1. Alguien toca un acorde al azar (o usa una canción del repertorio y detente en un acorde).\n2. Di si es **mayor** (brillante, abierto) o **menor** (oscuro, melancólico).\n3. Lleva la cuenta: 20 intentos. Meta: 18 aciertos.\n\n> Truco: canta la tercera del acorde. Si \"sube\" al mayor con facilidad, es mayor.",
      },
      {
        title: "Encontrar la tónica",
        module: "Aplicación",
        minutes: 8,
        content: "## Objetivo\nSaber en qué tono está una canción con solo oírla.\n1. Pon la secuencia o el video de una canción del repertorio **sin mirar el tono**.\n2. Tararea la nota donde la canción \"descansa\" (normalmente la última del coro).\n3. Búscala en el afinador o el generador de tono. Compara con el tono en la ficha.\n\nRepite con 10 canciones. Anota tus aciertos.",
      },
      {
        title: "Reconocer 1 – 4 – 5 – 6",
        module: "Aplicación",
        minutes: 8,
        content: "Con una canción sonando, levanta un dedo por cada grado que oigas: 1, 4, 5 o 6.\n- El **1** se siente en casa. El **4** \"abre\". El **5** \"pide volver\". El **6** es el menor triste.\n- Empieza con canciones lentas del repertorio, luego rápidas.\n\nCuando aciertes el coro completo de 5 canciones, pasa a la siguiente lección.",
      },
      {
        title: "Dictado rítmico",
        module: "Ritmo",
        minutes: 8,
        content: "Metrónomo a 70. Un compañero toca (o graba) un ritmo de 1 compás con palmas; tú lo repites y luego lo **escribes** (negras, corcheas, silencios).\n- Empieza con solo negras y silencios; agrega corcheas; luego semicorcheas.\n- Solo: usa una canción y transcribe el ritmo del bajo del coro.\n[bpm:70]",
      },
    ],
  },
  {
    id: "equipo-alabanza",
    title: "Dinámica del equipo de alabanza",
    description: "Cómo suena un equipo que se escucha: arreglos, transiciones, señales del director y un ensayo de 45 minutos que rinde.",
    category: "Ministerio",
    level: "Principiante",
    audience: "Todo el equipo",
    kind: "text",
    lessons: [
      {
        title: "Menos es más: cada quien su espacio",
        module: "Arreglo",
        minutes: 8,
        content: "## La regla\nSi dos instrumentos tocan lo mismo, uno sobra.\n- **Piano:** acordes largos y registro medio en versos; ritmo en coros.\n- **Guitarra acústica:** rasgueo en coros; arpegios o silencio en versos.\n- **Guitarra eléctrica:** líneas y ambiente, no acordes completos.\n- **Bajo:** raíz en los versos, camina en puentes.\n- **Batería:** hi-hat cerrado en versos, abre en coros.\n\n**Ejercicio en ensayo:** toquen el coro con todos, luego quiten un instrumento a la vez. Noten qué falta (y qué no).",
      },
      {
        title: "Transiciones entre canciones",
        module: "Servicio",
        minutes: 8,
        content: "1. Antes del ensayo, revisa el **tono** de cada canción en el setlist de la app: si dos seguidas están en el mismo tono o a una 4ª/5ª, el enlace es fácil.\n2. Deja un pad o el piano sosteniendo el **5 del tono nuevo** mientras el director habla.\n3. Acuerden **quién** inicia cada canción (piano, guitarra o secuencia) y escríbanlo en el programa del servicio.\n\n> Una transición silenciosa de 10 segundos se siente como un minuto.",
      },
      {
        title: "Señales del director",
        module: "Servicio",
        minutes: 6,
        content: "Acuerden y practiquen 6 señales básicas:\n- Mano abierta hacia abajo: **bajar volumen**.\n- Puño: **corte / parar**.\n- Dedo en círculo: **repetir sección**.\n- Mano al pecho: **solo voz**.\n- Señal de 1, 2, 3 con dedos: ir a **verso/coro/puente**.\n- Mano arriba: **subir intensidad**.\n\n**Ejercicio:** toquen una canción y el director cambia el orden de secciones a su gusto, solo con señales. Sin hablar.",
      },
      {
        title: "Ensayo eficiente de 45 minutos",
        module: "Ensayo",
        minutes: 5,
        content: "## Plan\n- **0–5** · Oración y repaso del programa en la app (orden, tonos, quién inicia).\n- **5–15** · Canción más difícil primero, por secciones.\n- **15–35** · Las demás canciones **con transiciones**, en orden real.\n- **35–42** · Pasada completa sin parar.\n- **42–45** · Notas: escríbanlas en cada canción del servicio.\n\nRegla de oro: cada quien llega con su parte **aprendida**; el ensayo es para tocar juntos, no para aprender.",
      },
      {
        title: "Checklist del domingo",
        module: "Ensayo",
        minutes: 3,
        content: "- Confirmé mi participación en la app.\n- Revisé el setlist y los tonos la noche anterior.\n- Llegué a la hora de la prueba de sonido, no a la del servicio.\n- Instrumento afinado (afinador en Herramientas), cables y baterías listos.\n- Celular en silencio; la app en modo canción con pantalla siempre encendida.\n- Actitud: servimos a la congregación, no al escenario.\n\nMarca la lección como completada cada domingo que cumplas la lista completa.",
      },
    ],
  },
  {
    id: "guitarra-alabanza",
    title: "Guitarra en la alabanza",
    description: "Cambios de acorde limpios, ritmos que sostienen el canto y cómo usar la cejilla para cuidar la voz del equipo.",
    category: "Música",
    level: "Principiante",
    audience: "Guitarristas",
    kind: "text",
    lessons: [
      {
        title: "Cambios de acorde sin cortes",
        module: "Fundamentos",
        minutes: 8,
        content: "## Objetivo\nCambiar de acorde sin que el ritmo se detenga.\n\n1. Elige dos acordes (por ejemplo **G** y **C**). Rasguea negras a 60 BPM y cambia cada compás.\n2. Cuando salga limpio, cambia cada 2 tiempos; luego cada tiempo.\n3. Mira el siguiente acorde **antes** de cambiar: la mano ya va en camino mientras suena el anterior.\n4. Usa **dedos guía**: si un dedo se queda en la misma cuerda en ambos acordes, déjalo ahí.\n\n> El cambio se practica lento y parejo, no rápido y con cortes. La velocidad llega sola.\n[bpm:60]",
      },
      {
        title: "Ritmos que sostienen el canto",
        module: "Ritmo",
        minutes: 8,
        content: "## Objetivo\nAcompañar sin tapar la voz ni acelerar.\n\n- **Baladas:** golpes abajo en cada tiempo, suaves; deja respirar el último tiempo del compás.\n- **Medio tiempo:** abajo – abajo-arriba – arriba-abajo-arriba. Acentúa el 2 y el 4.\n- **Rápidas:** mano derecha siempre en movimiento (corcheas), el acento marca el ritmo.\n\n**Regla de oro:** si tocas más fuerte que la voz, tocas demasiado. En las estrofas baja; en el coro abre.\n[bpm:72]",
      },
      {
        title: "Cejilla (capo): cambiar de tono sin cambiar de formas",
        module: "Tonos",
        minutes: 6,
        content: "## Para qué sirve\nSi el vocalista pide subir un tono, no tienes que aprender otros acordes: la cejilla sube todo parejo.\n\n- Cada traste de cejilla sube **un semitono**.\n- Si la canción está en **A** y tocas formas de **G**, necesitas cejilla en el traste **2**.\n- Cuenta: forma + traste = tono real (G + 2 = A).\n\n**Práctica:** abre Más → Ejercicios → Cejilla (capo) y completa el nivel 1.",
      },
      {
        title: "Afinar y cuidar el sonido",
        module: "Preparación",
        minutes: 5,
        content: "1. Afina **siempre** con el afinador de Herramientas antes de llegar al escenario, no mientras el equipo espera.\n2. Cambia cuerdas cada 4–6 semanas si tocas seguido: las cuerdas viejas desafinan en el coro.\n3. Lleva cables de repuesto y una pila para la caja directa o el pedal.\n4. Prueba de sonido: toca **la parte más fuerte** de la canción para que sonido ajuste el volumen real.\n\n> Un instrumento afinado y limpio te hace sonar mejor que cualquier pedal.",
      },
    ],
  },
  {
    id: "bajo-groove",
    title: "Bajo: fundamento y groove",
    description: "El bajo une la batería con la armonía. Aprende a tocar la fundamental firme, a seguir al bombo y a llenar sin estorbar.",
    category: "Música",
    level: "Principiante",
    audience: "Bajistas",
    kind: "text",
    lessons: [
      {
        title: "La fundamental: tu trabajo número uno",
        module: "Fundamentos",
        minutes: 8,
        content: "## Objetivo\nTocar siempre la nota que da nombre al acorde, justo en el cambio.\n\n1. Escoge una progresión simple (**C – G – Am – F**) y toca solo la fundamental de cada acorde, una nota por compás.\n2. Después, una nota por tiempo, manteniendo la fundamental en el primer tiempo.\n3. Cierra cada cambio de acorde **exactamente** en el 1.\n\n> Si dudas, toca la fundamental. Casi nunca fallas.\n[bpm:70]",
      },
      {
        title: "Bombo y bajo: un solo ritmo",
        module: "Groove",
        minutes: 8,
        content: "## Objetivo\nQue bajo y bombo suenen como un solo instrumento.\n\n- Escucha dónde cae el bombo y toca la fundamental **junto** a él.\n- Entre golpes de bombo, deja silencios cortos: el silencio también es groove.\n- Si bateria y bajo se pelean, el bajo se acomoda al bombo, no al revés.\n\n**Ejercicio:** con una pista de click o batería, toca solo en los tiempos 1 y 3 por 2 minutos; luego añade el \"y\" del 2.\n[bpm:80]",
      },
      {
        title: "Notas de paso y octavas",
        module: "Groove",
        minutes: 8,
        content: "Cuando el ritmo ya es sólido, añade color con cuidado:\n\n- **Octava:** toca la fundamental y la misma nota una octava arriba (traste 2 cuerdas más abajo).\n- **Quinta:** toca la fundamental y luego la quinta del acorde.\n- **Nota de paso:** antes del siguiente acorde, una nota que lo \"anuncie\" (un semitono por debajo o por encima).\n\n**Reglas:** en estrofas, simple; en el coro, un poco más de movimiento; nunca llenar sobre la voz.\n[bpm:76]",
      },
      {
        title: "Afinación y sonido en vivo",
        module: "Preparación",
        minutes: 5,
        content: "1. Afina con el afinador de la app: Mi – La – Re – Sol (de la 4ª a la 1ª).\n2. Usa los **graves** con medida: demasiado oscurece al equipo entero. Si el sonido pide menos, sube la intención, no el volumen.\n3. Mantén las cuerdas limpias y la altura de las cuerdas cómoda; un bajo con trastes vivos suena peor que uno tocado suave.\n4. Practica con Más → Ejercicios → Cuerdas del bajo y Notas del mástil (bajo).",
      },
    ],
  },
  {
    id: "bateria-alabanza",
    title: "Batería en la alabanza",
    description: "Tiempo estable, dinámica que acompaña al culto y señales para entrar y cerrar canciones con el equipo.",
    category: "Música",
    level: "Principiante",
    audience: "Bateristas",
    kind: "text",
    lessons: [
      {
        title: "El tiempo manda",
        module: "Fundamentos",
        minutes: 8,
        content: "## Objetivo\nMantener el tempo parejo canción tras canción.\n\n1. Click a 70 BPM. Toca solo hi-hat en corcheas durante 2 minutos, sin cambiar la velocidad.\n2. Añade bombo en 1 y 3, caja en 2 y 4 (el patrón básico). Sin rellenos.\n3. Aumenta de 5 en 5 BPM solo si estás perfectamente estable.\n\n> Si dudas entre tocar un relleno o mantener el tiempo, mantén el tiempo.\n[bpm:70]",
      },
      {
        title: "Dinámica: construir y soltar",
        module: "Dinámica",
        minutes: 8,
        content: "## Objetivo\nAcompañar la emoción de la canción en lugar de empujarla.\n\n- **Estrofa:** hi-hat cerrado o aro de la caja, volumen bajo. Cuida el brazo: menos altura de baqueta.\n- **Pre-coro:** abre un poco (hi-hat semi abierto, toms suaves) para señalar que algo viene.\n- **Coro:** plato o hi-hat abierto, más cuerpo, sin gritar.\n- **Puente / adoración:** menos es más. Aros, escobillas o baquetas suaves.\n\n**Ejercicio:** toca el mismo patrón a 4 volúmenes distintos sin cambiar el tempo.\n[bpm:72]",
      },
      {
        title: "Entradas, rellenos y finales",
        module: "Equipo",
        minutes: 8,
        content: "1. **Cuenta de entrada:** da el click o cuenta 4 tiempos claros con la baqueta; todos deben oírte.\n2. **Rellenos:** cortos, que terminen **en el 1** del siguiente compás y no cambien el tempo.\n3. **Finales:** pacta con el equipo si es corte seco, ritardando o fade (bajando poco a poco). Ensáyalo, no lo improvises.\n4. Mira al director: la señal visual manda sobre cualquier cosa.\n\n**Práctica:** abre Más → Ejercicios → Compás y Subdivisión.\n[bpm:84]",
      },
      {
        title: "Afinación y cuidado del kit",
        module: "Preparación",
        minutes: 5,
        content: "- Afina los toms y la caja antes de cada servicio importante; cambia los parches cuando suenen apagados.\n- Un parche flojo \"baila\" y suena grave y sin ataque; muy tenso suena a lata. Busca una nota clara que no choque con la tonalidad.\n- Revisa los pedales, los tornillos de los platos y que las baquetas de repuesto estén a mano.\n- Pide en la prueba de sonido un monitor con **bajo y guía** para escucharte en tiempo.",
      },
    ],
  },
  {
    id: "teclado-pads",
    title: "Teclado y pads para la adoración",
    description: "Cómo sostener el ambiente con pads, tocar acordes que acompañan y no tapar al resto del equipo.",
    category: "Música",
    level: "Principiante",
    audience: "Tecladistas",
    kind: "text",
    lessons: [
      {
        title: "Pad de fondo: la base del ambiente",
        module: "Fundamentos",
        minutes: 8,
        content: "## Objetivo\nSostener la tonalidad sin llamar la atención.\n\n1. Toca solo la **fundamental** del acorde, dos octavas abajo, con un sonido de pad suave.\n2. Cámbiala exactamente cuando cambie el acorde; el pad debe fluir, no cortarse.\n3. Si hay quinta, añádela como segunda nota; evita la tercera si hay guitarras tocando (lo llenan ya).\n\n> El pad sirve a la canción: si el equipo lo nota, probablemente está muy fuerte.\nPuedes practicar con Cabina → Pads.",
      },
      {
        title: "Acordes e inversiones cómodas",
        module: "Armonía",
        minutes: 10,
        content: "## Objetivo\nCambiar de acorde moviendo lo mínimo posible.\n\n1. Toca **C – G – Am – F** con la mano derecha en estado fundamental. Fíjate cuánto salta la mano.\n2. Ahora usa **inversiones** para que las notas cambien poco: C (fundamental), G (1ª inversión), Am (fundamental), F (2ª inversión).\n3. Izquierda: solo la fundamental.\n\n**Práctica:** abre Más → Ejercicios → Inversiones y Nota fundamental.\n[bpm:66]",
      },
      {
        title: "Espacio y dinámica",
        module: "Arreglos",
        minutes: 8,
        content: "- **Estrofas:** pocas notas, registro medio/agudo, sonido suave.\n- **Coros:** acordes completos, más cuerpo, una octava más grave en la izquierda.\n- **Adoración:** pad largo, notas sueltas, silencio entre frases.\n- Deja registros libres: si la guitarra toca arpegios altos, tú sube poco.\n\n**Regla:** cuando todos tocan, tú simplifica; cuando todos se callan, llena.\n[bpm:60]",
      },
      {
        title: "Transponer sin perderte",
        module: "Tonos",
        minutes: 8,
        content: "Ejercicios cortos para cuando el tono cambia en el último minuto:\n\n1. Aprende los **grados** (I, IV, V, vi): si sabes los números, cambiar de tono es solo cambiar la tónica.\n2. Practica una canción en 3 tonos diferentes: C, D y G.\n3. Usa la herramienta Transponer de la app antes del servicio para ver los acordes nuevos.\n\n**Práctica:** Más → Ejercicios → Transposición.",
      },
    ],
  },
  {
    id: "sonido-mezcla-basica",
    title: "Sonido: mezcla básica para el equipo",
    description: "Ganancia, ecualización y niveles para una mezcla clara en el culto. Para quien opera la consola o los monitores.",
    category: "Audio",
    level: "Principiante",
    audience: "Sonido y monitores",
    kind: "text",
    lessons: [
      {
        title: "Ganancia y niveles: empieza bien",
        module: "Fundamentos",
        minutes: 8,
        content: "## Objetivo\nQue cada canal entre limpio, sin distorsión ni ruido.\n\n1. Con el fader abajo, pide a cada músico tocar lo más fuerte que lo hará.\n2. Ajusta la **ganancia** hasta que el medidor marque justo por debajo del tope (picos sin llegar al rojo).\n3. Ahora sí, sube el fader hasta el nivel que necesite la mezcla.\n\n> Ganancia = qué tanto entra. Fader = qué tanto sale. No los uses para lo mismo.",
      },
      {
        title: "Ecualización con intención",
        module: "EQ",
        minutes: 10,
        content: "## Regla útil\nCorta antes de subir: casi siempre sobra algo antes de que falte.\n\n- **Graves (60–250 Hz):** cuerpo. Un exceso embarra a toda la banda.\n- **Medios bajos (250–800 Hz):** calidez; demasiado suena \"nasal\" o encerrado.\n- **Medios altos (1–4 kHz):** presencia e inteligibilidad de voces.\n- **Agudos (5–12 kHz):** brillo y aire; en exceso, cansa.\n\n**Filtro pasa-altos** en todo lo que no sea bombo ni bajo: limpia graves innecesarios.\n\n**Práctica:** Más → Ejercicios → Frecuencias.",
      },
      {
        title: "La mezcla: voces primero",
        module: "Mezcla",
        minutes: 10,
        content: "Orden de trabajo para una mezcla clara:\n\n1. Solo **batería**: bombo y caja con cuerpo.\n2. Añade el **bajo**; deben sentirse como una sola cosa.\n3. Entran **guitarras y teclados** en su espacio; si tapan, baja su nivel antes de tocar el EQ.\n4. Por último las **voces**: la voz principal clara por encima de todo, coros por debajo.\n\n**Pregunta de control:** ¿se entiende la letra desde el fondo del salón?",
      },
      {
        title: "Monitores: que el equipo se oiga",
        module: "Monitores",
        minutes: 8,
        content: "- Pregunta qué necesita cada músico: más de sí mismo, o más del bajo/batería. No supongas.\n- **Menos es más:** monitores muy fuertes causan acople y empeoran el sonido de la sala.\n- Si hay retorno (feedback), baja primero la ganancia del canal; luego busca la frecuencia con el EQ.\n- Para el vocalista: voz propia + guía + un poco de piano o guitarra.\n\nEjercicios de oído: Más → Ejercicios → Más agudo o más grave y Frecuencias.",
      },
    ],
  },
];

// Material añadido en LivePads: vídeos nuevos al final de cada curso, cursos en vídeo nuevos (antes de
// la Biblioteca) y cursos de práctica (al final, con sus extras dentro de cada lección).
for (const c of BASE_COURSES) if (VIDEO_ADDS[c.id]) c.lessons.push(...VIDEO_ADDS[c.id]);
const LIB_AT = BASE_COURSES.findIndex((c) => c.id === 'v-biblioteca');
export const COURSES = [...BASE_COURSES.slice(0, LIB_AT), ...NEW_VIDEO_COURSES, ...BASE_COURSES.slice(LIB_AT), ...MORE_COURSES];

const BASE_EXTRAS = {
  "3tE78JZ_6Lg": {
    practice: [
      { label: "Entrenar intervalos", route: "ex:intervalos", icon: "arrowUpDown" },
      { label: "Tocar escalas", route: "ex:escalas", icon: "footprints" },
      { label: "Ver escalas", route: "tool:scales", icon: "keyboardMusic" },
    ],
    quiz: [
      {
        q: "¿Cuántos semitonos tiene una 5ª justa?",
        options: ["7", "5", "6", "8"],
        answer: 0,
        why: "Do → Sol son 7 semitonos.",
      },
      {
        q: "La distancia de Do a Mi es una…",
        options: ["3ª mayor", "3ª menor", "4ª justa", "2ª mayor"],
        answer: 0,
        why: "Do → Mi son 4 semitonos: 3ª mayor.",
      },
    ],
    reflect: [],
  },
  uLJ7TDJPQUY: {
    practice: [
      { label: "Tocar escalas", route: "ex:escalas", icon: "footprints" },
      { label: "Ver escalas", route: "tool:scales", icon: "keyboardMusic" },
    ],
    quiz: [
      {
        q: "¿Qué patrón de tonos (T) y semitonos (S) sigue la escala mayor?",
        options: ["T–T–S–T–T–T–S", "T–S–T–T–S–T–T", "S–T–T–T–S–T–T", "T–T–T–S–T–T–S"],
        answer: 0,
        why: "Do–Re–Mi (T–T), Mi–Fa (S), Fa–Sol–La–Si (T–T–T), Si–Do (S).",
      },
      {
        q: "¿Cuántas notas distintas tiene la escala mayor antes de repetir la octava?",
        options: ["7", "5", "6", "8"],
        answer: 0,
        why: "Siete notas; la octava repite la primera.",
      },
    ],
    reflect: [],
  },
  dMwVB3BWcjI: {
    practice: [
      { label: "Formar acordes en el teclado", route: "ex:construir-acorde", icon: "blocks" },
      { label: "Campo armónico con sonido", route: "guide:campo", icon: "workflow" },
      { label: "Ver acordes", route: "tool:chords", icon: "guitar" },
    ],
    quiz: [
      {
        q: "En Do mayor, ¿qué acorde se forma sobre el 2º grado (Re)?",
        options: ["Re menor", "Re mayor", "Re disminuido", "Re séptima"],
        answer: 0,
        why: "Re–Fa–La: tercera menor, es Dm.",
      },
      {
        q: "En una tonalidad mayor, ¿qué grados forman acordes mayores?",
        options: ["I, IV y V", "ii, iii y vi", "I, ii y V", "IV, vi y vii"],
        answer: 0,
        why: "I, IV y V son mayores; ii, iii y vi son menores.",
      },
    ],
    reflect: [],
  },
  RuIGPyCI1mg: {
    practice: [
      { label: "Progresiones por grados", route: "ex:progresiones", icon: "workflow" },
      { label: "Campo armónico con sonido", route: "guide:campo", icon: "workflow" },
    ],
    quiz: [
      {
        q: "¿Qué función cumple el acorde V (dominante)?",
        options: ["Crea tensión que pide resolver al I", "Da reposo total", "Siempre es menor", "Cambia la tonalidad"],
        answer: 0,
        why: "El V pide volver al I.",
      },
      {
        q: "En Sol mayor, ¿cuál es el acorde IV?",
        options: ["C", "D", "Em", "Am"],
        answer: 0,
        why: "Sol–La–Si–Do: el cuarto grado es Do.",
      },
    ],
    reflect: [],
  },
  s3xW6MVclnA: {
    practice: [
      { label: "Formar acordes en el teclado", route: "ex:construir-acorde", icon: "blocks" },
      { label: "Campo armónico con sonido", route: "guide:campo", icon: "workflow" },
    ],
    quiz: [
      {
        q: "Para armonizar una escala, sobre cada nota se apilan…",
        options: ["Terceras (3ª y 5ª)", "Segundas", "Solo octavas", "Cuartas"],
        answer: 0,
        why: "Cada acorde: nota + 3ª + 5ª dentro de la escala.",
      },
      {
        q: "El acorde vi de Do mayor es…",
        options: ["La menor", "Mi menor", "Re menor", "Fa mayor"],
        answer: 0,
        why: "El sexto grado de Do es La: Am.",
      },
    ],
    reflect: [],
  },
  H4ExA_lJbv0: {
    practice: [
      { label: "Entrenar intervalos", route: "ex:intervalos", icon: "arrowUpDown" },
      { label: "Reconocer acordes", route: "ex:acordes", icon: "layers" },
      { label: "Abrir el metrónomo", route: "tool:metro", icon: "timer" },
    ],
    quiz: [
      {
        q: "¿Cuántos tiempos tiene un compás de 3/4?",
        options: ["3", "2", "4", "6"],
        answer: 0,
        why: "El numerador indica los tiempos por compás.",
      },
      {
        q: "Una armadura con un sostenido (#) corresponde a…",
        options: ["Sol mayor (o Mi menor)", "Fa mayor", "Re mayor", "Do mayor"],
        answer: 0,
        why: "Un sostenido (Fa#) = Sol mayor / Mi menor.",
      },
    ],
    reflect: [],
  },
  k_T6m_3EeXk: {
    practice: [
      { label: "Entrenar intervalos", route: "ex:intervalos", icon: "arrowUpDown" },
      { label: "Reconocer notas en el piano", route: "ex:notas-piano", icon: "piano" },
    ],
    quiz: [
      {
        q: "¿Qué intervalo es más amplio?",
        options: ["5ª justa", "3ª mayor", "2ª mayor", "4ª justa"],
        answer: 0,
        why: "5ª justa = 7 semitonos.",
      },
      {
        q: "En un intervalo armónico, las dos notas suenan…",
        options: ["A la vez", "Una después de otra", "En silencio", "Solo en octavas"],
        answer: 0,
        why: "Melódico = seguidas; armónico = juntas.",
      },
    ],
    reflect: [],
  },
  xpzVinOtYZk: {
    practice: [
      { label: "Entrenar intervalos", route: "ex:intervalos", icon: "arrowUpDown" },
      { label: "Dictado melódico", route: "ex:dictado", icon: "music4" },
    ],
    quiz: [
      {
        q: "Una buena forma de memorizar los intervalos es asociarlos con…",
        options: ["Melodías que ya conoces", "La letra de la canción", "El volumen", "El tempo"],
        answer: 0,
        why: "Asociar cada intervalo a una melodía familiar acelera el reconocimiento.",
      },
      {
        q: "¿Cuántos semitonos hay en una octava?",
        options: ["12", "8", "10", "14"],
        answer: 0,
        why: "Doce semitonos.",
      },
    ],
    reflect: [],
  },
  "5aPSm_EGO_Q": {
    practice: [
      { label: "Reconocer acordes", route: "ex:acordes", icon: "layers" },
      { label: "Formar acordes en el teclado", route: "ex:construir-acorde", icon: "blocks" },
    ],
    quiz: [
      {
        q: "El acorde mayor suele sonar…",
        options: ["Brillante y estable", "Oscuro y triste", "Tenso e inestable", "Sin color"],
        answer: 0,
        why: "Mayor = brillante; menor = más oscuro.",
      },
      {
        q: "¿Qué cambia entre un acorde mayor y uno menor?",
        options: ["La tercera", "La quinta", "La octava", "El bajo"],
        answer: 0,
        why: "La tercera es mayor o menor.",
      },
    ],
    reflect: [],
  },
  GHhJ3TkbRtY: {
    practice: [
      { label: "Reconocer acordes", route: "ex:acordes", icon: "layers" },
      { label: "Progresiones por grados", route: "ex:progresiones", icon: "workflow" },
    ],
    quiz: [
      {
        q: "Para identificar un acorde de oído conviene fijarse en su…",
        options: ["Color o calidad (mayor, menor…)", "Marca de guitarra", "Volumen", "Duración"],
        answer: 0,
        why: "Escucha el color del acorde.",
      },
      {
        q: "¿Qué acorde tiene tercera menor y quinta justa?",
        options: ["Menor", "Mayor", "Aumentado", "Sus4"],
        answer: 0,
        why: "Tercera menor + quinta justa = acorde menor.",
      },
    ],
    reflect: [],
  },
  Jxd_eyT71Sc: {
    practice: [
      { label: "Progresiones por grados", route: "ex:progresiones", icon: "workflow" },
      { label: "Campo armónico con sonido", route: "guide:campo", icon: "workflow" },
    ],
    quiz: [
      {
        q: "En la progresión I–V–vi–IV en Do, ¿qué acordes suenan?",
        options: ["C – G – Am – F", "C – F – Am – G", "C – Dm – G – F", "C – Em – F – G"],
        answer: 0,
        why: "I=C, V=G, vi=Am, IV=F.",
      },
      {
        q: "El acorde vi es…",
        options: ["Menor", "Mayor", "Disminuido", "Dominante"],
        answer: 0,
        why: "El sexto grado de una tonalidad mayor forma un acorde menor.",
      },
    ],
    reflect: [],
  },
  bOIgFXLVauY: {
    practice: [
      { label: "Entrenar intervalos", route: "ex:intervalos", icon: "arrowUpDown" },
      { label: "Dictado melódico", route: "ex:dictado", icon: "music4" },
      { label: "Reconocer notas en el piano", route: "ex:notas-piano", icon: "piano" },
    ],
    quiz: [
      {
        q: "Para entrenar el oído conviene practicar…",
        options: ["Poco cada día", "Todo en una sola noche al mes", "Solo con partituras", "Sin escuchar"],
        answer: 0,
        why: "La constancia diaria vence a las sesiones largas esporádicas.",
      },
      {
        q: "Cantar lo que oyes ayuda a…",
        options: ["Interiorizar la altura de las notas", "Subir el volumen", "Cambiar de tono", "Nada"],
        answer: 0,
        why: "Cantar conecta el oído con la voz.",
      },
    ],
    reflect: [],
  },
  npNIq5VUw2I: {
    practice: [
      { label: "Cantar la nota", route: "ex:canta-nota", icon: "micVocal" },
      { label: "Abrir el afinador", route: "tool:tuner", icon: "audioLines" },
    ],
    quiz: [
      {
        q: "La base del canto sano es el apoyo de…",
        options: ["El aire (diafragma)", "La garganta", "Los hombros", "La mandíbula tensa"],
        answer: 0,
        why: "El aire sostiene la voz; la garganta no debe forzarse.",
      },
      {
        q: "Si sientes dolor o raspadura al cantar, deberías…",
        options: ["Parar y descansar la voz", "Seguir con más fuerza", "Gritar más", "Tomar algo helado"],
        answer: 0,
        why: "El dolor es una señal de alarma.",
      },
    ],
    reflect: [],
  },
  pKGEsHO8ZdE: {
    practice: [
      { label: "Cantar la nota", route: "ex:canta-nota", icon: "micVocal" },
      { label: "Entrenar la afinación", route: "ex:afinacion", icon: "target" },
    ],
    quiz: [
      {
        q: "Una buena postura para cantar es…",
        options: ["Espalda erguida y hombros relajados", "Encorvado", "Cabeza muy atrás", "Hombros arriba y rodillas bloqueadas"],
        answer: 0,
        why: "Una postura abierta deja respirar mejor.",
      },
      {
        q: "Calentar la voz antes de cantar sirve para…",
        options: ["Preparar y proteger las cuerdas vocales", "Cantar más fuerte", "Evitar ensayar", "Nada"],
        answer: 0,
        why: "El calentamiento previene fatiga y lesiones.",
      },
    ],
    reflect: [],
  },
  JlpqNqWOTj8: {
    practice: [
      { label: "Cantar la nota", route: "ex:canta-nota", icon: "micVocal" },
      { label: "Abrir el afinador", route: "tool:tuner", icon: "audioLines" },
    ],
    quiz: [
      {
        q: "¿Cuándo conviene calentar la voz?",
        options: ["Antes de ensayar o servir", "Solo después", "Nunca", "Solo si hay frío"],
        answer: 0,
        why: "Siempre antes de usar la voz intensamente.",
      },
      {
        q: "Los ejercicios con los labios vibrando (lip trill) ayudan a…",
        options: ["Soltar tensión y conectar aire y voz", "Elevar el volumen", "Aprender letras", "Afinar la guitarra"],
        answer: 0,
        why: "Sueltan la tensión y coordinan aire y sonido.",
      },
    ],
    reflect: [],
  },
  WKhhnfz0W0o: {
    practice: [
      { label: "Cantar la nota", route: "ex:canta-nota", icon: "micVocal" },
      { label: "Abrir el metrónomo", route: "tool:metro", icon: "timer" },
    ],
    quiz: [
      {
        q: "Al inhalar para cantar, ¿qué debería expandirse?",
        options: ["El abdomen y las costillas", "Solo el pecho y los hombros", "Solo el cuello", "Nada"],
        answer: 0,
        why: "Respiración baja y costal: los hombros no suben.",
      },
      {
        q: "Una exhalación larga y pareja ayuda a…",
        options: ["Sostener las frases", "Cantar más rápido", "Gritar", "Cambiar de tono"],
        answer: 0,
        why: "Controlar el aire te permite sostener frases largas.",
      },
    ],
    reflect: [],
  },
  ZGpKcvKTZ2U: {
    practice: [
      { label: "Entrenar la afinación", route: "ex:afinacion", icon: "target" },
      { label: "Cantar la nota", route: "ex:canta-nota", icon: "micVocal" },
      { label: "Abrir el afinador", route: "tool:tuner", icon: "audioLines" },
    ],
    quiz: [
      {
        q: "Si cantas por debajo de la nota estás…",
        options: ["Bajo (desafinado hacia abajo)", "Alto", "Afinado", "En otro tono"],
        answer: 0,
        why: "Por debajo de la altura correcta = bajo.",
      },
      {
        q: "Para afinar mejor es clave…",
        options: ["Escuchar con atención y comparar con una referencia", "Cantar más fuerte", "Taparse los oídos", "Cantar sin música"],
        answer: 0,
        why: "El oído guía la voz.",
      },
    ],
    reflect: [],
  },
  kmWBDf0RKD4: {
    practice: [
      { label: "Armonías a dos voces", route: "ex:armonias", icon: "users" },
      { label: "Entrenar intervalos", route: "ex:intervalos", icon: "arrowUpDown" },
    ],
    quiz: [
      {
        q: "Una armonía típica de segunda voz se canta a distancia de…",
        options: ["Una tercera", "Una novena", "Un tritono", "Un semitono"],
        answer: 0,
        why: "La tercera (o la sexta) suena natural y consonante.",
      },
      {
        q: "En el coro es importante…",
        options: ["Escucharse y mezclar las voces", "Cantar siempre lo más fuerte", "Cada quien en su tono", "Ir adelantados"],
        answer: 0,
        why: "Un coro suena bien cuando se escucha.",
      },
    ],
    reflect: [],
  },
  E3hbhEgvx6U: {
    practice: [
      { label: "Abrir el metrónomo", route: "tool:metro", icon: "timer" },
      { label: "Tocar ritmos con el clic", route: "ex:ritmo-tap", icon: "drumstick" },
    ],
    quiz: [
      {
        q: "En un compás de 4/4, el rasgueo básico marca…",
        options: ["4 tiempos por compás", "3 tiempos", "6 tiempos", "2 tiempos"],
        answer: 0,
        why: "4/4 = cuatro tiempos.",
      },
      {
        q: "Para acompañar un coro lento conviene…",
        options: ["Rasguear suave y dejar respirar", "Rasguear fortísimo", "Tocar sin parar rápido", "Apagar el instrumento"],
        answer: 0,
        why: "La dinámica suave sostiene la adoración.",
      },
    ],
    reflect: [],
  },
  "4V8VAXuahVY": {
    practice: [
      { label: "Abrir el afinador", route: "tool:tuner", icon: "audioLines" },
      { label: "Listas de verificación", route: "guide:checklists", icon: "listChecks" },
    ],
    quiz: [
      {
        q: "El guitarrista en la alabanza sirve principalmente…",
        options: ["Apoyando a la congregación y al equipo", "Luciéndose en solos", "Compitiendo con la voz", "Tocando lo más fuerte"],
        answer: 0,
        why: "La música sirve a la adoración.",
      },
      {
        q: "Antes del servicio es buena práctica…",
        options: ["Afinar y revisar cables y baterías", "Llegar justo a la hora", "Cambiar todos los arreglos", "Probar pedales nuevos sin ensayo"],
        answer: 0,
        why: "Un instrumento listo evita problemas en vivo.",
      },
    ],
    reflect: [],
    verse: { ref: "Colosenses 3:23", text: "Y todo lo que hagáis, hacedlo de corazón, como para el Señor y no para los hombres." },
  },
  "-lydTLMzHIM": {
    practice: [
      { label: "Encontrar notas en el mástil", route: "ex:encuentra-traste", icon: "pointer" },
      { label: "Abrir el metrónomo", route: "tool:metro", icon: "timer" },
    ],
    quiz: [
      {
        q: "En adoración, los sonidos ambientales de guitarra eléctrica suelen usar…",
        options: ["Delay y reverb suaves", "Distorsión extrema siempre", "Ningún efecto", "Solo graves"],
        answer: 0,
        why: "Delay y reverb crean espacio y atmósfera.",
      },
      {
        q: "Un buen arreglo de guitarra en adoración deja espacio a…",
        options: ["La voz y los demás instrumentos", "Solo la batería", "Nadie", "Solos largos"],
        answer: 0,
        why: "Menos es más cuando el equipo suena junto.",
      },
    ],
    reflect: [],
  },
  wCQmzLB1L4o: {
    practice: [
      { label: "Calcular con cejilla", route: "ex:capo", icon: "pin" },
      { label: "Abrir el metrónomo", route: "tool:metro", icon: "timer" },
    ],
    quiz: [
      {
        q: "Para no tapar la voz, el volumen de la guitarra debe…",
        options: ["Quedar por debajo de la voz principal", "Estar por encima", "Ser el doble", "Ser igual al bajo"],
        answer: 0,
        why: "La voz lleva el mensaje.",
      },
      {
        q: "Una forma de crear dinámica es…",
        options: [
          "Tocar más suave en las estrofas y abrir en el coro",
          "Tocar igual todo el tiempo",
          "Subir el tono cada compás",
          "Parar a mitad de canción",
        ],
        answer: 0,
        why: "La dinámica acompaña el momento de la canción.",
      },
    ],
    reflect: [],
  },
  XCamjSaiD08: {
    practice: [
      { label: "Encontrar notas en el mástil", route: "ex:encuentra-traste", icon: "pointer" },
      { label: "Ver acordes", route: "tool:chords", icon: "guitar" },
    ],
    quiz: [
      {
        q: "Durante la oración o la predicación, la guitarra debe…",
        options: ["Sostener suavemente sin distraer", "Tocar canciones fuertes", "Hacer solos", "Hacer ruido"],
        answer: 0,
        why: "El fondo musical sirve a la palabra.",
      },
      {
        q: "Un colchón de acordes con pocas notas ayuda a…",
        options: ["Crear ambiente sin invadir la palabra", "Competir con el predicador", "Subir el volumen", "Cambiar de tono"],
        answer: 0,
        why: "Pocas notas, sonido limpio y suave.",
      },
    ],
    reflect: [],
  },
  ISenOfwQddU: {
    practice: [
      { label: "Calcular con cejilla", route: "ex:capo", icon: "pin" },
      { label: "Transportar canciones", route: "tool:transpose", icon: "arrowLeftRight" },
    ],
    quiz: [
      {
        q: "Cada traste donde pones la cejilla (capo) sube…",
        options: ["Un semitono", "Un tono completo", "Una octava", "Nada"],
        answer: 0,
        why: "Un traste = un semitono.",
      },
      {
        q: "Si tocas la forma de Sol (G) con cejilla en el traste 2, suena…",
        options: ["La (A)", "Sol (G)", "Fa (F)", "Si (B)"],
        answer: 0,
        why: "Sol + 2 semitonos = La.",
      },
    ],
    reflect: [],
  },
  "4Bgy7vroIgk": {
    practice: [
      { label: "Transposición", route: "ex:transposicion", icon: "arrowLeftRight" },
      { label: "Transportar canciones", route: "tool:transpose", icon: "arrowLeftRight" },
      { label: "Calcular con cejilla", route: "ex:capo", icon: "pin" },
    ],
    quiz: [
      {
        q: "Subir un tono completo equivale a subir…",
        options: ["2 semitonos", "1 semitono", "3 semitonos", "4 semitonos"],
        answer: 0,
        why: "Un tono = dos semitonos.",
      },
      {
        q: "Una canción en Do que subes un tono queda en…",
        options: ["Re (D)", "Si (B)", "Mi (E)", "Fa (F)"],
        answer: 0,
        why: "Do + 2 semitonos = Re.",
      },
    ],
    reflect: [],
  },
  fED0zDgT0W8: {
    practice: [
      { label: "Encontrar notas en el bajo", route: "ex:encuentra-traste-bajo", icon: "pointer" },
      { label: "Reconocer las cuerdas del bajo", route: "ex:cuerdas-bajo", icon: "audioWaveform" },
      { label: "Abrir el metrónomo", route: "tool:metro", icon: "timer" },
    ],
    quiz: [
      {
        q: "La nota más importante para el bajo suele ser…",
        options: ["La fundamental del acorde", "La más aguda", "La séptima", "Cualquiera"],
        answer: 0,
        why: "La fundamental define la base armónica.",
      },
      {
        q: "¿Cuáles son las cuerdas de un bajo de 4 cuerdas (de grave a aguda)?",
        options: ["Mi – La – Re – Sol", "Sol – Re – La – Mi", "Do – Re – Mi – Fa", "Mi – Si – Sol – Re"],
        answer: 0,
        why: "Afinación estándar: E A D G.",
      },
    ],
    reflect: [],
  },
  fy_SGsUMBi0: {
    practice: [
      { label: "Progresiones por grados", route: "ex:progresiones", icon: "workflow" },
      { label: "Campo armónico con sonido", route: "guide:campo", icon: "workflow" },
    ],
    quiz: [
      {
        q: "Para aprender un coro nuevo primero identifica…",
        options: ["La tonalidad y los acordes", "El color de la funda", "La marca del bajo", "Cuántos cantan"],
        answer: 0,
        why: "Con tonalidad y acordes ya sabes qué tocar.",
      },
      {
        q: "En la numeración Nashville, el acorde IV en Do es…",
        options: ["Fa (F)", "Sol (G)", "Re (D)", "La (A)"],
        answer: 0,
        why: "Do–Re–Mi–Fa: el cuarto grado es Fa.",
      },
    ],
    reflect: [],
  },
  jgMuSdBLfr4: {
    practice: [
      { label: "Tocar ritmos con el clic", route: "ex:ritmo-tap", icon: "drumstick" },
      { label: "Abrir el metrónomo", route: "tool:metro", icon: "timer" },
    ],
    quiz: [
      {
        q: "El bajo une…",
        options: ["La batería y la armonía", "Solo las voces", "La luz y el audio", "La cámara"],
        answer: 0,
        why: "Es el puente entre ritmo y armonía.",
      },
      {
        q: "Tocar a tiempo con el bombo ayuda a…",
        options: ["Que el ritmo suene sólido", "Que suene más fuerte", "Cambiar de tono", "Hacer solos"],
        answer: 0,
        why: "Bombo y bajo deben sentirse como uno.",
      },
    ],
    reflect: [],
  },
  h5F96VJAaUY: {
    practice: [
      { label: "Encontrar notas en el bajo", route: "ex:encuentra-traste-bajo", icon: "pointer" },
      { label: "Abrir el afinador", route: "tool:tuner", icon: "audioLines" },
    ],
    quiz: [
      {
        q: "Un buen tono de bajo se logra cuidando…",
        options: ["La técnica y una ecualización moderada", "Solo el volumen máximo", "Cuerdas flojas", "Nada"],
        answer: 0,
        why: "Técnica primero; el equipo después.",
      },
      {
        q: "Los silencios en el bajo…",
        options: ["También son parte del groove", "Son errores", "Se evitan siempre", "Suben el volumen"],
        answer: 0,
        why: "El silencio da espacio al ritmo.",
      },
    ],
    reflect: [],
  },
  lvxOiIeGbmA: {
    practice: [
      { label: "Tocar ritmos con el clic", route: "ex:ritmo-tap", icon: "drumstick" },
      { label: "Reconocer subdivisiones", route: "ex:subdivision", icon: "drum" },
      { label: "Abrir el metrónomo", route: "tool:metro", icon: "timer" },
    ],
    quiz: [
      {
        q: "Un groove básico suele apoyarse en…",
        options: ["Los tiempos fuertes junto al bombo", "Notas al azar", "Solo notas agudas", "Cambios de tono"],
        answer: 0,
        why: "Bajo y bombo juntos en los tiempos fuertes.",
      },
      {
        q: "Para un groove firme es esencial…",
        options: ["Mantener el pulso estable", "Acelerar", "Subir el volumen", "Tocar muchas notas"],
        answer: 0,
        why: "La estabilidad rítmica es lo primero.",
      },
    ],
    reflect: [],
  },
  EEPcECXZ1Wg: {
    practice: [
      { label: "Tocar ritmos con el clic", route: "ex:ritmo-tap", icon: "drumstick" },
      { label: "Abrir el metrónomo", route: "tool:metro", icon: "timer" },
    ],
    quiz: [
      {
        q: "En la alabanza, el baterista debe cuidar sobre todo…",
        options: ["Tiempo estable y volumen adecuado", "Rellenos constantes", "Solos", "Golpear fuerte siempre"],
        answer: 0,
        why: "La batería sostiene al equipo sin taparlo.",
      },
      {
        q: "Un buen apoyo para mantener el tempo es…",
        options: ["Tocar con clic", "Tocar sin escuchar", "Acelerar en los coros", "Seguir al público"],
        answer: 0,
        why: "El clic mantiene a todo el equipo juntos.",
      },
    ],
    reflect: [],
  },
  LzpjCEd5wq4: {
    practice: [
      { label: "Reconocer subdivisiones", route: "ex:subdivision", icon: "drum" },
      { label: "Tocar ritmos con el clic", route: "ex:ritmo-tap", icon: "drumstick" },
    ],
    quiz: [
      {
        q: "Una forma de bajar la intensidad es…",
        options: ["Tocar con menos altura de baqueta o usar aros", "Golpear más fuerte", "Parar siempre", "Cambiar de tempo"],
        answer: 0,
        why: "Menos altura = menos volumen.",
      },
      {
        q: "En un coro suave de adoración conviene…",
        options: ["Hi-hat cerrado o aros y menos volumen", "Platos al máximo", "Solos de toms", "Rellenos largos"],
        answer: 0,
        why: "La intensidad acompaña el momento.",
      },
    ],
    reflect: [],
  },
  zNdP7zhCAos: {
    practice: [
      { label: "Probar un pad de fondo", route: "tool:pad", icon: "waves" },
      { label: "Formar acordes en el teclado", route: "ex:construir-acorde", icon: "blocks" },
    ],
    quiz: [
      {
        q: "Un pad sostenido sirve para…",
        options: ["Dar ambiente y sostener la tonalidad", "Marcar el ritmo", "Hacer solos", "Cambiar el tempo"],
        answer: 0,
        why: "Un pad es un colchón armónico continuo.",
      },
      {
        q: "Para un pad discreto se suele tocar…",
        options: ["Fundamental y quinta, en registro grave o medio", "Todas las notas fuertes y agudas", "Solo notas muy agudas", "Escalas rápidas"],
        answer: 0,
        why: "Pocas notas y registro cómodo no invaden a los demás.",
      },
    ],
    reflect: [],
  },
  CprQ5kSoRwE: {
    practice: [
      { label: "Probar un pad de fondo", route: "tool:pad", icon: "waves" },
      { label: "Formar acordes en el teclado", route: "ex:construir-acorde", icon: "blocks" },
    ],
    quiz: [
      {
        q: "Un colchón de strings en la alabanza debe…",
        options: ["Acompañar sin tapar la voz", "Ser el instrumento más fuerte", "Tocar solo", "Sonar distorsionado"],
        answer: 0,
        why: "Un colchón sostiene, no protagoniza.",
      },
      {
        q: "Un acorde mayor está formado por…",
        options: ["Tercera mayor y quinta justa", "Tercera menor y quinta justa", "Dos terceras menores", "Cuarta justa"],
        answer: 0,
        why: "Raíz + 3ª mayor + 5ª justa.",
      },
    ],
    reflect: [],
  },
  KogzuFXvd4Y: {
    practice: [
      { label: "Formar acordes en el teclado", route: "ex:construir-acorde", icon: "blocks" },
      { label: "Reconocer notas en el piano", route: "ex:notas-piano", icon: "piano" },
    ],
    quiz: [
      {
        q: "Una técnica común para adoración es…",
        options: [
          "Izquierda con fundamentales y derecha con acordes",
          "Tocar todo agudo con las dos manos",
          "Tocar la melodía fuerte",
          "Nunca usar el pedal",
        ],
        answer: 0,
        why: "Reparte las funciones de las manos.",
      },
      {
        q: "¿Qué notas forman el acorde de Do mayor?",
        options: ["Do – Mi – Sol", "Do – Re – Mi", "Do – Fa – La", "Re – Fa – La"],
        answer: 0,
        why: "Raíz, tercera mayor y quinta.",
      },
    ],
    reflect: [],
  },
  AfHhngkcCWU: {
    practice: [
      { label: "Probar un pad de fondo", route: "tool:pad", icon: "waves" },
      { label: "Formar acordes en el teclado", route: "ex:construir-acorde", icon: "blocks" },
    ],
    quiz: [
      {
        q: "Para crear atmósfera conviene…",
        options: ["Dejar silencios y notas largas", "Tocar siempre rápido", "Evitar el pedal", "Tocar lo más fuerte"],
        answer: 0,
        why: "El espacio también es música.",
      },
      {
        q: "Un acorde sus4 cambia la tercera por…",
        options: ["La cuarta", "La segunda mayor", "La sexta", "La séptima"],
        answer: 0,
        why: "Sus4 = raíz, 4ª, 5ª.",
      },
    ],
    reflect: [],
  },
  x6OclxURQWQ: {
    practice: [
      { label: "Formar acordes en el teclado", route: "ex:construir-acorde", icon: "blocks" },
      { label: "Campo armónico con sonido", route: "guide:campo", icon: "workflow" },
    ],
    quiz: [
      {
        q: "Al improvisar durante una oración se recomienda…",
        options: ["Usar pocos acordes de la tonalidad", "Cambiar de tono constantemente", "Tocar muy fuerte", "Usar escalas rápidas"],
        answer: 0,
        why: "Simple y dentro del tono.",
      },
      {
        q: "Los acordes más usados en una tonalidad mayor son…",
        options: ["I, IV, V y vi", "vii, iii y II", "Solo el I", "Ninguno"],
        answer: 0,
        why: "Cuatro acordes cubren casi todo.",
      },
    ],
    reflect: [],
  },
  "-XDPuHfWxlc": {
    practice: [
      { label: "Formar acordes en el teclado", route: "ex:construir-acorde", icon: "blocks" },
      { label: "Ver acordes", route: "tool:chords", icon: "guitar" },
    ],
    quiz: [
      {
        q: "Las inversiones sirven para…",
        options: ["Cambiar de acorde moviendo poco la mano", "Subir el tono", "Tocar más rápido", "Evitar la fundamental"],
        answer: 0,
        why: "Voz conductora suave entre acordes.",
      },
      {
        q: "Un acorde en 1ª inversión tiene en el bajo…",
        options: ["La tercera", "La fundamental", "La quinta", "La séptima"],
        answer: 0,
        why: "En 1ª inversión la nota más grave es la tercera.",
      },
    ],
    reflect: [],
  },
  n6wA5dKJAVI: {
    practice: [
      { label: "Entrenar frecuencias", route: "ex:frecuencias", icon: "slidersVertical" },
      { label: "Listas de verificación", route: "guide:checklists", icon: "listChecks" },
    ],
    quiz: [
      {
        q: "Una causa común de acople (feedback) es…",
        options: ["Ganancia o volumen demasiado alto entre micrófono y monitor", "Cables de colores", "Poca luz", "Demasiados cables"],
        answer: 0,
        why: "El micrófono vuelve a captar su propio sonido.",
      },
      {
        q: "Antes del servicio conviene hacer…",
        options: ["Una prueba de sonido con todos los instrumentos", "Nada", "Subir todo al máximo", "Cambiar el equipo"],
        answer: 0,
        why: "Probar evita sorpresas.",
      },
    ],
    reflect: [],
  },
  npgmRuTcU5Y: {
    practice: [
      { label: "Entrenar frecuencias", route: "ex:frecuencias", icon: "slidersVertical" },
      { label: "Listas de verificación", route: "guide:checklists", icon: "listChecks" },
    ],
    quiz: [
      {
        q: "La ganancia (gain) sirve para…",
        options: ["Ajustar el nivel de entrada de cada canal", "Cambiar el tono", "Silenciar el canal", "Dar reverb"],
        answer: 0,
        why: "Ganancia = cuánta señal entra.",
      },
      {
        q: "Si la señal distorsiona en la entrada, hay que…",
        options: ["Bajar la ganancia", "Subirla", "Subir el fader maestro", "Cambiar el cable"],
        answer: 0,
        why: "Evita que el canal sature.",
      },
    ],
    reflect: [],
  },
  ubhobryffVc: {
    practice: [
      { label: "Entrenar frecuencias", route: "ex:frecuencias", icon: "slidersVertical" },
    ],
    quiz: [
      {
        q: "Los graves están aproximadamente por debajo de…",
        options: ["250 Hz", "5 kHz", "10 kHz", "20 kHz"],
        answer: 0,
        why: "Graves y cuerpo: hasta unos 250 Hz.",
      },
      {
        q: "¿Dónde está sobre todo la inteligibilidad de la voz?",
        options: ["Medios altos (1–4 kHz)", "Subgraves", "Solo agudos extremos", "20 Hz"],
        answer: 0,
        why: "Presencia e inteligibilidad entre 1 y 4 kHz.",
      },
    ],
    reflect: [],
  },
  QVqpYHTnOjI: {
    practice: [
      { label: "Entrenar frecuencias", route: "ex:frecuencias", icon: "slidersVertical" },
      { label: "Listas de verificación", route: "guide:checklists", icon: "listChecks" },
    ],
    quiz: [
      {
        q: "El monitor ideal permite que el músico…",
        options: ["Se escuche lo necesario sin tapar la sala", "Oiga todo al máximo", "No oiga nada", "Escuche solo el bombo"],
        answer: 0,
        why: "Lo suficiente, sin exagerar.",
      },
      {
        q: "Si hay retorno (feedback), primero conviene…",
        options: ["Bajar la ganancia o el volumen del canal", "Subir todo", "Apagar la luz", "Cambiar la canción"],
        answer: 0,
        why: "Reducir la señal que realimenta.",
      },
    ],
    reflect: [],
  },
  cdo__308GbE: {
    practice: [
      { label: "Listas de verificación", route: "guide:checklists", icon: "listChecks" },
    ],
    quiz: [
      {
        q: "Preguntar a cada músico qué necesita en su monitor…",
        options: ["Evita suposiciones y mejora la mezcla", "Es perder tiempo", "Se hace al final", "Solo vale para el baterista"],
        answer: 0,
        why: "Cada músico necesita algo distinto.",
      },
      {
        q: "Un monitor demasiado fuerte puede…",
        options: ["Producir acople y ensuciar la sala", "Mejorar siempre el sonido", "No afectar", "Bajar el tempo"],
        answer: 0,
        why: "Más volumen en el escenario ensucia todo.",
      },
    ],
    reflect: [],
  },
  "_ve8QGq-PTU": {
    practice: [
      { label: "Listas de verificación", route: "guide:checklists", icon: "listChecks" },
      { label: "Versículos de adoración", route: "guide:versiculos", icon: "bookOpen" },
    ],
    quiz: [
      {
        q: "Un líder de alabanza dirige principalmente hacia…",
        options: ["Dios, guiando a la congregación a adorar", "Su propio lucimiento", "Solo a los músicos", "La técnica"],
        answer: 0,
        why: "El enfoque es Dios, no la plataforma.",
      },
      {
        q: "Un buen líder prepara…",
        options: ["La música, las transiciones y su corazón", "Solo los solos", "Nada: improvisa todo", "Solo la luz"],
        answer: 0,
        why: "Preparación espiritual y práctica.",
      },
    ],
    reflect: [
      "¿Qué parte de tu liderazgo busca que la gente mire a Dios y no a ti?",
      "¿Cómo preparas tu corazón antes de dirigir?",
      "¿Qué haces para que tu equipo se sienta guiado y no presionado?",
    ],
    verse: { ref: "Juan 4:24", text: "Dios es Espíritu; y los que le adoran, en espíritu y en verdad es necesario que adoren." },
  },
  uD5qqyL_sbo: {
    practice: [
      { label: "Listas de verificación", route: "guide:checklists", icon: "listChecks" },
      { label: "Progresiones por grados", route: "ex:progresiones", icon: "workflow" },
    ],
    quiz: [
      {
        q: "Al elegir el repertorio, el criterio central debería ser…",
        options: ["Que edifique y la congregación pueda cantarlo", "Que sea la más difícil", "Que sea la más larga", "Que guste solo al líder"],
        answer: 0,
        why: "Canciones cantables y fieles a la Biblia.",
      },
      {
        q: "Una buena práctica con el repertorio es…",
        options: ["Ensayarlo con tiempo y conocer su letra", "Llegar a leerlo en el servicio", "Cambiarlo al último momento", "Ignorar los tonos"],
        answer: 0,
        why: "La preparación da libertad.",
      },
    ],
    reflect: [
      "¿Qué criterios usas para elegir las canciones?",
      "¿La congregación puede cantar cómodamente los tonos que eliges?",
      "¿Cómo conectas el repertorio con el mensaje del día?",
    ],
    verse: {
      ref: "Colosenses 3:16",
      text: "La palabra de Cristo more en abundancia en vosotros, enseñándoos y exhortándoos unos a otros en toda sabiduría, cantando con gracia en vuestros corazones al Señor con salmos e himnos y cánticos espirituales.",
    },
  },
  "1EKfyxdOvNw": {
    practice: [
      { label: "Versículos de adoración", route: "guide:versiculos", icon: "bookOpen" },
    ],
    quiz: [
      {
        q: "Dirigir sin manipular implica…",
        options: ["Invitar con honestidad sin forzar emociones", "Repetir hasta emocionar", "Presionar a la gente", "Usar música para controlar"],
        answer: 0,
        why: "La adoración es una respuesta libre, no una emoción fabricada.",
      },
      {
        q: "El fruto de una adoración genuina es…",
        options: ["Un corazón que responde a Dios", "Solo la emoción del momento", "Un volumen alto", "Un aplauso"],
        answer: 0,
        why: "La respuesta es a Dios, no al estilo.",
      },
    ],
    reflect: [
      "¿Hay momentos en que buscas una reacción emocional en lugar de invitar a adorar?",
      "¿Cómo puedes guiar a la congregación sin presionarla?",
      "¿Qué papel tiene la Palabra en tus transiciones?",
    ],
    verse: { ref: "Juan 4:24", text: "Dios es Espíritu; y los que le adoran, en espíritu y en verdad es necesario que adoren." },
  },
  Rsp_ozPtx74: {
    practice: [
      { label: "Progresiones por grados", route: "ex:progresiones", icon: "workflow" },
      { label: "Transportar canciones", route: "tool:transpose", icon: "arrowLeftRight" },
    ],
    quiz: [
      {
        q: "Un repertorio de servicio conviene que sea…",
        options: ["Cantable, bíblico y adecuado al momento", "Solo canciones nuevas", "Solo canciones largas", "Al azar"],
        answer: 0,
        why: "Que la congregación pueda participar.",
      },
      {
        q: "Al transponer una canción conviene pensar en…",
        options: ["El rango vocal de la congregación", "El color del instrumento", "La luz del escenario", "Nada"],
        answer: 0,
        why: "Un tono cómodo permite que todos canten.",
      },
    ],
    reflect: [
      "¿Qué balance tienes entre canciones conocidas y nuevas?",
      "¿Cuántas canciones por servicio funcionan bien para tu iglesia?",
      "¿Revisas el rango vocal antes de elegir el tono?",
    ],
    verse: { ref: "Salmo 33:3", text: "Cantadle cántico nuevo; hacedlo bien, tañendo con júbilo." },
  },
  TzL7cxv0LhY: {
    practice: [
      { label: "Listas de verificación", route: "guide:checklists", icon: "listChecks" },
    ],
    quiz: [
      {
        q: "Una buena comunicación del líder en el escenario es…",
        options: ["Clara, breve y con propósito", "Muy larga e improvisada", "Inexistente", "Solo con señas"],
        answer: 0,
        why: "Menos palabras, más claridad.",
      },
      {
        q: "Antes del servicio el equipo debería saber…",
        options: ["El orden, los tonos y las transiciones", "Solo el nombre de la primera canción", "Nada", "El menú del almuerzo"],
        answer: 0,
        why: "La claridad evita confusión en vivo.",
      },
    ],
    reflect: [
      "¿Qué comunicas en las transiciones entre canciones?",
      "¿Tu equipo entiende tus señales sin dudar?",
      "¿Cómo puedes ser más claro y más breve?",
    ],
    verse: { ref: "1 Corintios 14:40", text: "Pero hágase todo decentemente y con orden." },
  },
  yCL2QZkxH20: {
    practice: [
      { label: "Listas de verificación", route: "guide:checklists", icon: "listChecks" },
      { label: "Versículos de adoración", route: "guide:versiculos", icon: "bookOpen" },
    ],
    quiz: [
      {
        q: "La excelencia en el ministerio se expresa en…",
        options: ["Preparación, humildad y servicio", "Perfección que impide servir", "Competir con otros", "Solo técnica"],
        answer: 0,
        why: "Excelencia para honrar a Dios, no para impresionar.",
      },
      {
        q: "Un equipo sano se construye con…",
        options: ["Comunicación, ensayo y carácter", "Talento únicamente", "Silencio", "Competencia interna"],
        answer: 0,
        why: "La unidad importa más que el talento aislado.",
      },
    ],
    reflect: [
      "¿Qué significa para ti hacer las cosas con excelencia para el Señor?",
      "¿Qué hábito de preparación puede mejorar tu equipo?",
      "¿Cómo cuidas la unidad cuando hay desacuerdos?",
    ],
    verse: { ref: "Colosenses 3:23", text: "Y todo lo que hagáis, hacedlo de corazón, como para el Señor y no para los hombres." },
  },
  vNJvWKXAnCc: {
    practice: [
      { label: "Versículos de adoración", route: "guide:versiculos", icon: "bookOpen" },
      { label: "Listas de verificación", route: "guide:checklists", icon: "listChecks" },
    ],
    quiz: [
      {
        q: "Una característica del carácter de un adorador es…",
        options: ["Humildad y fidelidad", "Orgullo", "Impuntualidad", "Competitividad"],
        answer: 0,
        why: "El carácter respalda lo que cantamos.",
      },
      {
        q: "¿Qué dijo Jesús de los verdaderos adoradores (Juan 4:23-24)?",
        options: ["Adorarán al Padre en espíritu y en verdad", "Adorarán solo en el templo", "Adorarán solo con instrumentos", "No dijo nada"],
        answer: 0,
        why: "Adoración sincera y fiel a la verdad.",
      },
    ],
    reflect: [
      "¿Qué rasgo de tu carácter necesita crecer para servir mejor?",
      "¿Hay algo en tu vida que contradiga lo que cantas?",
      "¿Quién en tu equipo puede ayudarte a crecer en esto?",
    ],
    verse: { ref: "Juan 4:24", text: "Dios es Espíritu; y los que le adoran, en espíritu y en verdad es necesario que adoren." },
  },
  TJGJTHohMCw: {
    practice: [
      { label: "Versículos de adoración", route: "guide:versiculos", icon: "bookOpen" },
    ],
    quiz: [
      {
        q: "La humildad en el equipo se nota cuando…",
        options: ["Servimos sin buscar protagonismo", "Exigimos ser vistos", "Nos comparamos", "Criticamos a otros"],
        answer: 0,
        why: "Servir sin buscar aplausos.",
      },
      {
        q: "Según Filipenses 2:3, hacemos las cosas…",
        options: ["Con humildad, estimando a los demás", "Por vanagloria", "Por contienda", "Solo por obligación"],
        answer: 0,
        why: "Estimando a los demás como superiores.",
      },
    ],
    reflect: [
      "¿Cómo reaccionas cuando alguien más dirige o toca «tu» parte?",
      "¿Qué haces cuando te corrigen?",
      "¿Cómo puedes servir hoy a alguien de tu equipo?",
    ],
    verse: {
      ref: "Filipenses 2:3",
      text: "Nada hagáis por contienda o por vanagloria; antes bien con humildad, estimando cada uno a los demás como superiores a sí mismo.",
    },
  },
  TLup1C10NuU: {
    practice: [
      { label: "Versículos de adoración", route: "guide:versiculos", icon: "bookOpen" },
    ],
    quiz: [
      {
        q: "Las palabras «shachah» (hebreo) y «proskuneo» (griego) se relacionan con…",
        options: ["Postrarse o inclinarse en adoración", "Cantar fuerte", "Tocar un instrumento", "Predicar"],
        answer: 0,
        why: "Ambas hablan de postrarse y reverenciar.",
      },
      {
        q: "Adorar abarca…",
        options: ["Toda la vida, no solo el canto (Romanos 12:1)", "Solo cantar", "Solo el domingo", "Solo la música lenta"],
        answer: 0,
        why: "La adoración es un estilo de vida.",
      },
    ],
    reflect: [
      "¿Qué significa para ti postrarte ante Dios más allá de lo físico?",
      "¿Cómo adoras fuera del servicio?",
      "¿Qué cambia si ves cada tarea como adoración?",
    ],
    verse: { ref: "Salmo 95:6", text: "Venid, adoremos y postrémonos; arrodillémonos delante de Jehová nuestro Hacedor." },
  },
  HH3N8doGImM: {
    practice: [
      { label: "Versículos de adoración", route: "guide:versiculos", icon: "bookOpen" },
      { label: "Listas de verificación", route: "guide:checklists", icon: "listChecks" },
    ],
    quiz: [
      {
        q: "Un adorador genuino…",
        options: ["Busca agradar a Dios más que a la gente", "Busca fama", "Solo canta", "Evita la comunidad"],
        answer: 0,
        why: "Su motivación es Dios.",
      },
      {
        q: "Hebreos 13:15 habla del sacrificio de…",
        options: ["Alabanza", "Oro", "Incienso", "Animales"],
        answer: 0,
        why: "Sacrificio de alabanza, fruto de labios.",
      },
    ],
    reflect: [
      "¿Qué rasgos de un adorador genuino ya ves en ti?",
      "¿Qué te cuesta más: la constancia, la humildad o la oración?",
      "¿Cómo ofrecerás hoy «sacrificio de alabanza»?",
    ],
    verse: {
      ref: "Hebreos 13:15",
      text: "Así que, ofrezcamos siempre a Dios, por medio de él, sacrificio de alabanza, es decir, fruto de labios que confiesan su nombre.",
    },
  },
  bHM8buoEJF0: {
    practice: [
      { label: "Versículos de adoración", route: "guide:versiculos", icon: "bookOpen" },
    ],
    quiz: [
      {
        q: "Juan 4:24 dice que los que adoran deben hacerlo…",
        options: ["En espíritu y en verdad", "En un monte", "Solo en Jerusalén", "Con instrumentos"],
        answer: 0,
        why: "No importa el lugar sino el corazón y la verdad.",
      },
      {
        q: "La verdadera adoración se centra en…",
        options: ["Dios, no en nuestras emociones ni en la música", "Nosotros", "El volumen", "La técnica"],
        answer: 0,
        why: "Dios es el centro y el objeto.",
      },
    ],
    reflect: [
      "¿Cómo distingues entre emoción y adoración?",
      "¿Qué canciones te ayudan a enfocarte en Dios y por qué?",
      "¿Qué estorba tu adoración personal?",
    ],
    verse: { ref: "Juan 4:24", text: "Dios es Espíritu; y los que le adoran, en espíritu y en verdad es necesario que adoren." },
  },
  Vdw0yjGj_RA: {
    practice: [
      { label: "Versículos de adoración", route: "guide:versiculos", icon: "bookOpen" },
    ],
    quiz: [
      {
        q: "La adoración comunitaria se vive…",
        options: ["Juntos como iglesia", "Solo en casa", "Solo individualmente", "Solo en conciertos"],
        answer: 0,
        why: "La iglesia local es el contexto de la adoración.",
      },
      {
        q: "Hebreos 10:25 nos recuerda no dejar…",
        options: ["De congregarnos", "De cantar", "De viajar", "De leer"],
        answer: 0,
        why: "Congregarse es parte del crecimiento.",
      },
    ],
    reflect: [
      "¿Qué lugar tiene la iglesia local en tu vida de adoración?",
      "¿Cómo sirves a la congregación con tu don?",
      "¿Qué puedes hacer para que otros adoren junto a ti?",
    ],
    verse: {
      ref: "Hebreos 10:25",
      text: "No dejando de congregarnos, como algunos tienen por costumbre, sino exhortándonos; y tanto más, cuanto veis que aquel día se acerca.",
    },
  },
  gDpAiub0Dp0: {
    practice: [
      { label: "Versículos de adoración", route: "guide:versiculos", icon: "bookOpen" },
      { label: "Listas de verificación", route: "guide:checklists", icon: "listChecks" },
    ],
    quiz: [
      {
        q: "La vida devocional del adorador incluye…",
        options: ["Oración y lectura bíblica a solas", "Solo ensayar", "Solo cantar", "Evitar la Biblia"],
        answer: 0,
        why: "Lo secreto sostiene lo público.",
      },
      {
        q: "Mateo 6:6 invita a orar…",
        options: ["En lo secreto, a tu Padre", "En público para ser visto", "Solo en el templo", "Solo con música"],
        answer: 0,
        why: "Intimidad con Dios.",
      },
    ],
    reflect: [
      "¿Cuánto tiempo dedicas a solas con Dios cada semana?",
      "¿Qué hábito pequeño puedes empezar esta semana?",
      "¿Cómo cuidas tu vida privada para sostener tu servicio público?",
    ],
    verse: {
      ref: "Mateo 6:6",
      text: "Mas tú, cuando ores, entra en tu aposento, y cerrada la puerta, ora a tu Padre que está en secreto; y tu Padre que ve en lo secreto te recompensará en público.",
    },
  },
};
export const LESSON_EXTRAS = { ...BASE_EXTRAS, ...MORE_EXTRAS };

export const EMPTY_EXTRA = Object.freeze({ practice: [], quiz: [], reflect: [] });

// Mismo patrón que extractYoutubeId() en lib/data/models.dart.
const YT_RE = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|shorts\/|watch\?v=|&v=)([^#&?]*).*/;

/** ID de 11 caracteres de un enlace de YouTube, o null. */
export function youtubeId(url) {
  if (url == null || url === '') return null;
  const m = YT_RE.exec(url);
  const id = m ? m[2] : null;
  return id != null && id.length === 11 ? id : null;
}

/** Extras de una lección (o EMPTY_EXTRA si no tiene). */
export function extrasFor(lesson) {
  const id = youtubeId(lesson && lesson.video);
  return (id && LESSON_EXTRAS[id]) || (lesson && lesson.extras) || EMPTY_EXTRA;
}
