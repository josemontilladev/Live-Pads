// Biblioteca de recursos gratuitos y legales (libros, PDF y artículos en español) y "Canales para seguir",
// portados tal cual desde lib/data/resources.dart y lib/screens/learn/learn_screen.dart (GI Setlist).
// Solo datos y funciones puras: no renderiza nada.
//
// LIBRARY = [{
//   category: string,  // una de RES_CATEGORIES
//   title: string,
//   author: string,
//   url: string,
//   kind: 'web' | 'pdf' | 'playlist',   // ver RES_KINDS ('playlist' = lista de YouTube)
//   desc: string,
// }]
// RES_CATEGORIES: categorías en el orden en que se muestran en los filtros.
// playlistId(url): parámetro `list` de la URL (solo tiene sentido en kind 'playlist').
// channelsFrom(COURSES) → [{ name: string, count: number }]: autores de los videos ("Video de X en YouTube")
//   de los cursos en video, ordenados por número de videos (desc.), máximo 14. En la app se mostraban como
//   chips "X · N" (o solo "X" si N = 1) que abrían https://www.youtube.com/results?search_query=<X>.

export const RES_KINDS = ['web', 'pdf', 'playlist'];

export const RES_CATEGORIES = ["Adoración", "Teoría", "Instrumentos", "Sonido", "Liderazgo", "Devocionales"];

export const LIBRARY = [
  {
    category: "Adoración",
    title: "La adoración",
    author: "Coalición por el Evangelio · Poiema",
    url: "https://media.thegospelcoalition.org/wp-content/uploads/sites/4/2021/02/19190259/La_adoraci%C3%B3n_eBookCoalici%C3%B3n.pdf",
    kind: "pdf",
    desc: "Libro de 110 páginas sobre la adoración bíblica, el canto congregacional y consejos para pastores y líderes de alabanza.",
  },
  {
    category: "Adoración",
    title: "¿Qué es una teología bíblica de adoración?",
    author: "Got Questions",
    url: "https://www.gotquestions.org/Espanol/teologia-de-adoracion.html",
    kind: "web",
    desc: "La adoración como un estilo de vida centrado en Dios según las Escrituras.",
  },
  {
    category: "Adoración",
    title: "¿Cuál es la adoración verdadera?",
    author: "Got Questions",
    url: "https://www.gotquestions.org/Espanol/adoracion-verdadera.html",
    kind: "web",
    desc: "Romanos 12:1-2: motivación, entrega y renovación como base de la adoración verdadera.",
  },
  {
    category: "Adoración",
    title: "Adorar en espíritu y en verdad",
    author: "Got Questions",
    url: "https://www.gotquestions.org/Espanol/adoracion-espiritu-verdad.html",
    kind: "web",
    desc: "Estudio de Juan 4: una adoración del corazón dirigida por la verdad.",
  },
  {
    category: "Adoración",
    title: "Para la adoración y la gloria de Dios",
    author: "David Hall · Ligonier",
    url: "https://es.ligonier.org/articulos/para-la-adoracion-y-la-gloria-de-dios/",
    kind: "web",
    desc: "La adoración trata de la gloria de Dios y no del espectáculo humano.",
  },
  {
    category: "Adoración",
    title: "Por qué cantamos",
    author: "9Marcas",
    url: "https://9marcas.org/articulo/por-que-cantamos/",
    kind: "web",
    desc: "Por qué Dios manda a la congregación responder cantando a Su revelación.",
  },
  {
    category: "Adoración",
    title: "Cantémonos los unos a los otros",
    author: "9Marcas",
    url: "https://9marcas.org/articulo/cantemonos-los-unos-a-los-otros/",
    kind: "web",
    desc: "El canto congregacional como adoración a Dios y edificación mutua.",
  },
  {
    category: "Adoración",
    title: "Más que música",
    author: "9Marcas",
    url: "https://9marcas.org/articulo/mas-que-musica-el-papel-de-la-congregacion-en-cada-elemento-de-la-adoracion/",
    kind: "web",
    desc: "La adoración corporativa abarca mucho más que la música y pide la participación de toda la iglesia.",
  },
  {
    category: "Teoría",
    title: "Teoría musical",
    author: "Wikilibros (CC BY-SA)",
    url: "https://es.wikibooks.org/wiki/Teor%C3%ADa_musical",
    kind: "web",
    desc: "Libro abierto: de la notación y el solfeo a la armonía e inversiones de acordes.",
  },
  {
    category: "Teoría",
    title: "Teoría musical · texto completo",
    author: "Wikilibros (CC BY-SA)",
    url: "https://es.wikibooks.org/wiki/Teor%C3%ADa_musical/Texto_completo",
    kind: "web",
    desc: "El libro completo en una sola página, cómodo para leer de corrido.",
  },
  {
    category: "Teoría",
    title: "Aprendizaje de teoría",
    author: "teoria.com",
    url: "https://www.teoria.com/es/aprendizaje/",
    kind: "web",
    desc: "Tutoriales de lectura, intervalos, escalas, acordes y armonía.",
  },
  {
    category: "Teoría",
    title: "¿Qué es un acorde?",
    author: "teoria.com",
    url: "https://www.teoria.com/es/aprendizaje/acordes/",
    kind: "web",
    desc: "Tutorial interactivo sobre la formación y los tipos de acordes.",
  },
  {
    category: "Teoría",
    title: "¿Qué es una escala?",
    author: "teoria.com",
    url: "https://www.teoria.com/es/aprendizaje/escalas/",
    kind: "web",
    desc: "Construcción de escalas mayores y menores.",
  },
  {
    category: "Teoría",
    title: "Ejercicios de teoría y oído",
    author: "teoria.com",
    url: "https://www.teoria.com/es/ejercicios/",
    kind: "web",
    desc: "Ejercicios interactivos sin anuncios de intervalos, acordes y escalas.",
  },
  {
    category: "Teoría",
    title: "Curso básico de teoría musical",
    author: "Lista de YouTube",
    url: "https://www.youtube.com/playlist?list=PLPfH9HEWUqIcL6LAE-hx54UZDSTypEj3S",
    kind: "playlist",
    desc: "Un curso básico completo en video.",
  },
  {
    category: "Teoría",
    title: "Teoría musical de 0 a 100",
    author: "Lista de YouTube",
    url: "https://www.youtube.com/playlist?list=PLse3WTz9n4nUJWRfzBs6AtXUYJzRRkk59",
    kind: "playlist",
    desc: "Cápsulas breves de teoría musical, de principiante a avanzado.",
  },
  {
    category: "Teoría",
    title: "Entrenamiento auditivo",
    author: "Lista de YouTube",
    url: "https://www.youtube.com/playlist?list=PLMCZL3kIc38oDS4oY6TRGCiA6TKxpPcXS",
    kind: "playlist",
    desc: "Serie de ejercicios para entrenar el oído. Combínala con los ejercicios de la app.",
  },
  {
    category: "Instrumentos",
    title: "El piano: conoce el instrumento",
    author: "Yamaha",
    url: "https://es.yamaha.com/es/musical-instruments/pianos/explore/musical-instrument-guide/piano/index.html",
    kind: "web",
    desc: "El teclado, su mecanismo, cómo empezar a tocar y su cuidado.",
  },
  {
    category: "Instrumentos",
    title: "Guía para elegir una guitarra acústica",
    author: "Yamaha",
    url: "https://www.yamaha.com/US/houseofworship/downloadables/How-to-Choose-Guides/Spanish/Guia_Yamaha_Para_La_Eleccion_De_Una_Guitarra_Acustica.pdf",
    kind: "pdf",
    desc: "Entender y elegir una guitarra acústica, pensada para equipos de alabanza.",
  },
  {
    category: "Instrumentos",
    title: "Guía para elegir una guitarra eléctrica",
    author: "Yamaha",
    url: "https://www.yamaha.com/US/houseofworship/downloadables/How-to-Choose-Guides/Spanish/Guia_Yamaha_Para_La_Eleccion_De_Una_Guitarra_Electrica.pdf",
    kind: "pdf",
    desc: "Pastillas, amplificación y tipos de guitarra para elegir con criterio.",
  },
  {
    category: "Instrumentos",
    title: "Guía para elegir un bajo",
    author: "Yamaha",
    url: "https://www.yamaha.com/US/houseofworship/downloadables/How-to-Choose-Guides/Spanish/Guia-Yamaha-Para-La-Eleccion-De-Un-Bajo.pdf",
    kind: "pdf",
    desc: "Conceptos básicos del bajo eléctrico y su papel junto a la batería.",
  },
  {
    category: "Instrumentos",
    title: "Cómo elegir una batería para la iglesia",
    author: "Yamaha",
    url: "https://www.yamaha.com/US/houseofworship/downloadables/How-to-Choose-Guides/Spanish/Guia_Yamaha_Para_La_Eleccion_De_Una_Bateria.pdf",
    kind: "pdf",
    desc: "Elementos, hardware y opciones de batería acústica y electrónica.",
  },
  {
    category: "Instrumentos",
    title: "Cómo cuidar de la voz",
    author: "NIDCD · Institutos Nacionales de la Salud",
    url: "https://www.nidcd.nih.gov/es/espanol/cuidando-su-voz",
    kind: "web",
    desc: "Cómo se produce la voz y hábitos sanos (hidratación, respiración, descanso) para cantantes.",
  },
  {
    category: "Sonido",
    title: "Guía para elegir el sistema de sonido",
    author: "Yamaha",
    url: "https://www.yamaha.com/US/houseofworship/downloadables/How-to-Choose-Guides/Spanish/Guia_Yamaha_Para_La_Eleccion_De_Un_Sistema_De_Sonido.pdf",
    kind: "pdf",
    desc: "Portátil o fijo, mezcladora, entradas y salidas: cómo definir el sonido de la iglesia.",
  },
  {
    category: "Sonido",
    title: "Micrófonos de mano para la iglesia",
    author: "Shure",
    url: "https://www.shure.com/es-LATAM/articulos/how-to-choose-the-best-handheld-mics-for-worship",
    kind: "web",
    desc: "Ruido de manipulación, rechazo a la realimentación y durabilidad.",
  },
  {
    category: "Sonido",
    title: "Micrófonos para la guitarra",
    author: "Shure",
    url: "https://www.shure.com/es-LATAM/articulos/how-to-choose-the-best-mics-for-the-guitar",
    kind: "web",
    desc: "Técnicas de microfoneo para guitarra acústica y eléctrica.",
  },
  {
    category: "Liderazgo",
    title: "El rol del líder de alabanza",
    author: "Coalición por el Evangelio",
    url: "https://www.coalicionporelevangelio.org/articulo/el-rol-del-lider-de-alabanza/",
    kind: "web",
    desc: "Liderazgo, enseñanza y música para cuidar a la congregación bajo la guía pastoral.",
  },
  {
    category: "Liderazgo",
    title: "Qué hace (y qué no) un líder de alabanza",
    author: "Coalición por el Evangelio",
    url: "https://www.coalicionporelevangelio.org/articulo/lider-de-alabanza/",
    kind: "web",
    desc: "Discipular y servir a la iglesia por medio de la música.",
  },
  {
    category: "Liderazgo",
    title: "Las personas son más importantes que la música",
    author: "Benjamín Sosa · Coalición",
    url: "https://www.coalicionporelevangelio.org/articulo/lider-alabanza-personas-musica/",
    kind: "web",
    desc: "Pastorear el corazón del equipo por encima de la excelencia musical.",
  },
  {
    category: "Liderazgo",
    title: "El líder de alabanza y el pastor",
    author: "Coalición por el Evangelio",
    url: "https://www.coalicionporelevangelio.org/articulo/relacion-lider-alabanza-pastor/",
    kind: "web",
    desc: "Cómo trabajar en armonía para edificar a la iglesia.",
  },
  {
    category: "Liderazgo",
    title: "Lo que todo líder de adoración debe saber",
    author: "Bob Kauflin · Coalición",
    url: "https://www.coalicionporelevangelio.org/articulo/lo-que-todo-lider-de-adoracion-debe-saber/",
    kind: "web",
    desc: "Principios esenciales para quien dirige la adoración congregacional.",
  },
  {
    category: "Liderazgo",
    title: "Mejorar la «calidad» del grupo de adoración",
    author: "Rogers Peralta · Coalición",
    url: "https://www.coalicionporelevangelio.org/articulo/como-puedo-mejorar-la-calidad-de-nuestro-grupo-de-adoracion/",
    kind: "web",
    desc: "Consejos prácticos y bíblicos para hacer crecer al equipo.",
  },
  {
    category: "Devocionales",
    title: "Arraigado en Dios: 31 devocionales",
    author: "Coalición por el Evangelio",
    url: "https://www.coalicionporelevangelio.org/articulo/descarga-ebook-devocionales/",
    kind: "web",
    desc: "Devocionales para un mes, buenos para la vida espiritual del equipo.",
  },
  {
    category: "Adoración",
    title: "¿Qué dice la Biblia sobre la música?",
    author: "Got Questions",
    url: "https://www.gotquestions.org/Espanol/Biblia-musica.html",
    kind: "web",
    desc: "El papel de la música en la Escritura y en la adoración del pueblo de Dios.",
  },
  {
    category: "Adoración",
    title: "¿Qué dice el Nuevo Testamento sobre la música?",
    author: "Got Questions",
    url: "https://www.gotquestions.org/Espanol/musica-Nuevo-Testamento.html",
    kind: "web",
    desc: "La música en la iglesia según Efesios 5:19 y Colosenses 3:16.",
  },
  {
    category: "Adoración",
    title: "¿Es antibíblico algún estilo de adoración?",
    author: "Got Questions",
    url: "https://www.gotquestions.org/Espanol/estilos-de-adoracion.html",
    kind: "web",
    desc: "Cómo pensar bíblicamente sobre los estilos musicales en el culto.",
  },
  {
    category: "Adoración",
    title: "¿Cuándo es «cristiana» una música?",
    author: "Got Questions",
    url: "https://www.gotquestions.org/Espanol/musica-cristiana.html",
    kind: "web",
    desc: "Criterios para discernir qué hace cristiana a una canción.",
  },
  {
    category: "Teoría",
    title: "Método completo de solfeo",
    author: "Hilarión Eslava · IMSLP",
    url: "https://imslp.org/wiki/M%C3%A9todo_completo_de_solfeo_(Eslava,_Hilari%C3%B3n)",
    kind: "web",
    desc: "El método clásico de solfeo en español, de dominio público y descargable en PDF.",
  },
  {
    category: "Instrumentos",
    title: "Pautas de higiene vocal",
    author: "Universidad de la República (Uruguay)",
    url: "https://www.fing.edu.uy/imfia/grupos/contaminacion-acustica/archivos/HV.pdf",
    kind: "pdf",
    desc: "Hidratación, descanso, carraspeo y otros hábitos para cuidar la voz al hablar y al cantar.",
  },
  {
    category: "Devocionales",
    title: "Las almas necesitan canciones",
    author: "Desiring God",
    url: "https://www.desiringgod.org/articles/souls-need-songs?lang=es",
    kind: "web",
    desc: "Cómo Dios nos forma por medio del canto (Colosenses 3:16).",
  },
  {
    category: "Devocionales",
    title: "Fuiste creado para cantar",
    author: "Desiring God",
    url: "https://www.desiringgod.org/articles/you-were-created-to-sing?lang=es",
    kind: "web",
    desc: "Por qué el creyente fue hecho para cantar a Dios.",
  },
  {
    category: "Devocionales",
    title: "Dios puso un canto en tu corazón",
    author: "Desiring God",
    url: "https://www.desiringgod.org/articles/god-put-a-song-in-your-heart?lang=es",
    kind: "web",
    desc: "El canto como respuesta a la obra de Dios en nosotros.",
  },
];

/** Id de lista de YouTube (parámetro `list`), o null. */
export function playlistId(url) {
  try {
    return new URL(url).searchParams.get('list');
  } catch {
    return null;
  }
}

/**
 * Canales a seguir a partir de las lecciones en video: cuenta "Video de X en YouTube" en el contenido
 * de las lecciones de los cursos en video (kind === 'video'), de más a menos videos, hasta `limit`.
 * Con empates se conserva el orden de aparición (sort estable).
 */
export function channelsFrom(courses, limit = 14) {
  const counts = new Map();
  for (const c of courses) {
    if (c.kind !== 'video') continue;
    for (const l of c.lessons) {
      const m = /Video de (.+?) en YouTube/.exec(l.content);
      if (m) counts.set(m[1], (counts.get(m[1]) || 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([name, count]) => ({ name, count }));
}
