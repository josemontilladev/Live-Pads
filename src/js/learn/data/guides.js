// Guías del ministerio de alabanza, portadas tal cual desde lib/screens/learn/guides.dart
// (campo armónico y listas de verificación) y lib/data/course_extras.dart (kVerseGuide) de GI Setlist.
// Solo datos y funciones puras: no renderiza nada.
//
// HARMONIC_FIELD = {
//   intro: string,           // texto bajo el título de la pantalla
//   names: string[12],       // nombres de nota en cifrado americano, índice = clase de altura (0 = 'C')
//   offsets: number[7],      // semitonos de cada grado sobre la tónica (escala mayor)
//   minorDegrees: number[],  // grados (base 0) que forman acorde menor: ii, iii, vi
//   roman: string[7],        // 'I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'
//   roles: string[7],        // función de cada grado ('Tónica · reposo', …)
//   progressions: [{ name: string, degrees: number[], desc: string }],
//       // name: en números romanos ('I – V – vi – IV'); degrees: índices base 0 en roman/chordsInKey().
//       // En pantalla, los acordes de una progresión se unían con '  –  ' (dos espacios, raya, dos espacios).
// }
// chordsInKey(keyIndex) → [{ degree, roman, role, chord, midis }] × 7 (keyIndex 0..11 = C..B, mayor).
//
// CHECKLISTS = [{ title: string, icon: string (Lucide), items: string[] }]
//   (en Dart el estado de cada casilla se guardaba como 'check.<lista>.<item>' en preferencias)
//
// VERSE_GUIDE = [{ ref: string, text: string, apply: string }]
//   apply = idea para aplicar el versículo. verseOfWeek(date) elige el "versículo de la semana".

export const HARMONIC_FIELD = {
  intro: 'Elige un tono y toca cada acorde para escucharlo. Con estos 7 acordes se tocan casi todas las canciones de ese tono.',
  names: ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"],
  offsets: [0, 2, 4, 5, 7, 9, 11],
  minorDegrees: [1, 2, 5],
  roman: ["I", "ii", "iii", "IV", "V", "vi", "vii°"],
  roles: ["Tónica · reposo", "Supertónica", "Mediante", "Subdominante", "Dominante · tensión", "Relativa menor", "Sensible"],
  progressions: [
    {
      name: "I – V – vi – IV",
      degrees: [0, 4, 5, 3],
      desc: "La más usada en la alabanza moderna",
    },
    {
      name: "vi – IV – I – V",
      degrees: [5, 3, 0, 4],
      desc: "Empieza en tono menor y abre en el coro",
    },
    {
      name: "I – IV – V – I",
      degrees: [0, 3, 4, 0],
      desc: "La clásica de los himnos",
    },
    {
      name: "I – vi – IV – V",
      degrees: [0, 5, 3, 4],
      desc: "Estilo balada",
    },
    {
      name: "I – iii – IV – V",
      degrees: [0, 2, 3, 4],
      desc: "Va creciendo hacia el coro",
    },
    {
      name: "ii – V – I",
      degrees: [1, 4, 0],
      desc: "Una resolución suave",
    },
  ],
};

/** Nombre del acorde del grado `deg` (0..6) en el tono mayor `keyIndex` (como _chord() en Dart). */
export function chordName(keyIndex, deg) {
  const { names, offsets, minorDegrees } = HARMONIC_FIELD;
  const n = names[(keyIndex + offsets[deg]) % 12];
  return deg === 6 ? `${n}dim` : (minorDegrees.includes(deg) || deg === 5 ? `${n}m` : n);
}

/** Notas MIDI (raíz en la octava 48..59, tercera, quinta) del grado `deg` (como _freqs() en Dart, sin pasar a Hz). */
export function chordMidis(keyIndex, deg) {
  const { offsets, minorDegrees } = HARMONIC_FIELD;
  const root = 48 + (keyIndex + offsets[deg]) % 12;
  const third = minorDegrees.includes(deg) || deg === 5 ? 3 : (deg === 6 ? 3 : 4);
  const fifth = deg === 6 ? 6 : 7;
  return [root, root + third, root + fifth];
}

/** Los 7 acordes del campo armónico del tono mayor `keyIndex` (0 = C … 11 = B). */
export function chordsInKey(keyIndex) {
  const k = ((keyIndex % 12) + 12) % 12;
  return HARMONIC_FIELD.roman.map((roman, degree) => ({
    degree,
    roman,
    role: HARMONIC_FIELD.roles[degree],
    chord: chordName(k, degree),
    midis: chordMidis(k, degree),
  }));
}

/** Relativo menor del tono mayor `keyIndex` (p. ej. 0 → 'Am'). */
export function relativeMinor(keyIndex) {
  return `${HARMONIC_FIELD.names[(keyIndex + 9) % 12]}m`;
}

export const CHECKLISTS = [
  {
    title: "Antes del servicio",
    icon: "music",
    items: [
      "Confirmé mi participación y revisé el orden del servicio",
      "Escuché las canciones y repasé los tonos",
      "Mi instrumento está afinado y en buen estado",
      "Cables, baterías y pedales listos",
      "Llegaré a la hora de la prueba de sonido",
      "Celular en silencio (la app en modo canción)",
      "Oré por mi servicio y por el equipo",
    ],
  },
  {
    title: "Ensayo",
    icon: "users",
    items: [
      "Letras y acordes a la mano (en la app o impresos)",
      "Metrónomo o clic listo",
      "Repasamos las transiciones entre canciones",
      "Acordamos los tonos con las voces",
      "Evaluamos con humildad qué mejorar",
      "Cerramos en oración",
    ],
  },
  {
    title: "Sonido y monitores",
    icon: "slidersVertical",
    items: [
      "Probé cada canal con su instrumento",
      "Ajusté la ganancia sin saturar",
      "Acordé los monitores con cada músico",
      "Revisé que no haya retorno (feedback)",
      "La letra proyectada se ve bien",
      "La transmisión o grabación funciona",
      "Al terminar, dejé el equipo ordenado",
    ],
  },
  {
    title: "Líder de alabanza",
    icon: "badgeCheck",
    items: [
      "Elegí el repertorio con propósito para el mensaje",
      "Los tonos son cómodos para la congregación",
      "Definí transiciones y lecturas",
      "El equipo conoce el orden y los tonos",
      "Dediqué un tiempo de oración antes de subir",
      "Evalué el servicio con el equipo después",
    ],
  },
];

/** Mensaje que la app mostraba al completar una lista. */
export const CHECKLIST_DONE_MESSAGE = '¡Todo listo! Dios te bendiga al servir.';

export const VERSE_GUIDE = [
  {
    ref: "Juan 4:24",
    text: "Dios es Espíritu; y los que le adoran, en espíritu y en verdad es necesario que adoren.",
    apply: "Adorar no depende de un lugar ni de un estilo musical, sino de un corazón sincero y de la verdad de Dios.",
  },
  {
    ref: "Salmo 95:6",
    text: "Venid, adoremos y postrémonos; arrodillémonos delante de Jehová nuestro Hacedor.",
    apply: "La adoración es una postura del corazón: reconocer quién es Dios y quiénes somos nosotros.",
  },
  {
    ref: "Salmo 100:1-2",
    text: "Cantad alegres a Dios, habitantes de toda la tierra. Servid a Jehová con alegría; venid ante su presencia con regocijo.",
    apply: "Servir con alegría: que el ensayo y el servicio nazcan del gozo y no de la obligación.",
  },
  {
    ref: "Salmo 33:3",
    text: "Cantadle cántico nuevo; hacedlo bien, tañendo con júbilo.",
    apply: "Hacerlo bien también es adoración: prepararnos con excelencia es una forma de honrar a Dios.",
  },
  {
    ref: "Colosenses 3:16",
    text: "La palabra de Cristo more en abundancia en vosotros, enseñándoos y exhortándoos unos a otros en toda sabiduría, cantando con gracia en vuestros corazones al Señor con salmos e himnos y cánticos espirituales.",
    apply: "Cantamos para que la Palabra more en nosotros y nos edifiquemos unos a otros.",
  },
  {
    ref: "Efesios 5:19",
    text: "Hablando entre vosotros con salmos, con himnos y cánticos espirituales, cantando y alabando al Señor en vuestros corazones.",
    apply: "La alabanza es también comunitaria: cantamos unos a otros y al Señor, con el corazón.",
  },
  {
    ref: "Romanos 12:1",
    text: "Así que, hermanos, os ruego por las misericordias de Dios, que presentéis vuestros cuerpos en sacrificio vivo, santo, agradable a Dios, que es vuestro culto racional.",
    apply: "Toda la vida es culto: lo que hacemos de lunes a sábado respalda lo que cantamos el domingo.",
  },
  {
    ref: "Hebreos 13:15",
    text: "Así que, ofrezcamos siempre a Dios, por medio de él, sacrificio de alabanza, es decir, fruto de labios que confiesan su nombre.",
    apply: "La alabanza tiene un costo: es un sacrificio que ofrecemos aun cuando no nos sentimos con ganas.",
  },
  {
    ref: "Filipenses 2:3",
    text: "Nada hagáis por contienda o por vanagloria; antes bien con humildad, estimando cada uno a los demás como superiores a sí mismo.",
    apply: "La humildad protege al equipo: servir sin buscar protagonismo.",
  },
  {
    ref: "Colosenses 3:23",
    text: "Y todo lo que hagáis, hacedlo de corazón, como para el Señor y no para los hombres.",
    apply: "Cada tarea, hasta enrollar cables, es para el Señor y no para impresionar a la gente.",
  },
  {
    ref: "1 Corintios 14:40",
    text: "Pero hágase todo decentemente y con orden.",
    apply: "Orden y excelencia: que todo lo que hacemos en el servicio ayude a la congregación a enfocarse en Dios.",
  },
  {
    ref: "1 Pedro 4:10",
    text: "Cada uno según el don que ha recibido, minístrelo a los otros, como buenos administradores de la multiforme gracia de Dios.",
    apply: "Tu don musical es una administración de la gracia de Dios: úsalo para servir a otros.",
  },
  {
    ref: "Proverbios 27:17",
    text: "Hierro con hierro se aguza; y así el hombre aguza el rostro de su amigo.",
    apply: "Nos hacemos mejores unos a otros: recibe y da retroalimentación con humildad.",
  },
  {
    ref: "Mateo 6:6",
    text: "Mas tú, cuando ores, entra en tu aposento, y cerrada la puerta, ora a tu Padre que está en secreto; y tu Padre que ve en lo secreto te recompensará en público.",
    apply: "La vida secreta con Dios sostiene al adorador público.",
  },
  {
    ref: "Hebreos 10:25",
    text: "No dejando de congregarnos, como algunos tienen por costumbre, sino exhortándonos; y tanto más, cuanto veis que aquel día se acerca.",
    apply: "No adoramos solos: la comunidad es parte de nuestro crecimiento.",
  },
  { ref: "Salmo 150:6", text: "Todo lo que respira alabe a JAH. Aleluya.", apply: "Si respiras, tienes motivo para alabar. Esa es la base." },
];

/** Versículo de la semana: semanas completas desde el 1 de enero (hora local), como VersesScreen en Dart. */
export function verseOfWeek(date = new Date()) {
  const days = Math.floor((date.getTime() - new Date(date.getFullYear(), 0, 1).getTime()) / 86400000);
  const week = Math.floor(days / 7);
  return VERSE_GUIDE[week % VERSE_GUIDE.length];
}
