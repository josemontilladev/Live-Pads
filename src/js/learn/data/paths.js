// Rutas de aprendizaje de LivePads: recorridos ordenados por rol que mezclan cursos, cursos
// interactivos, ejercicios y guías. Cada paso es una ruta de Aprender:
//   'course:<id>' · 'icourse:<id>' · 'ex:<id>' · 'guide:<campo|checklists|versiculos>'
// También: temas de los cursos para el filtro de la pestaña Cursos.

export const PATHS = [
  {
    id: 'nuevo',
    title: 'Nuevo en el equipo',
    sub: 'Lo primero que todo músico, cantante o técnico necesita para servir en la alabanza.',
    color: '#0d9488', icon: 'users',
    stages: [
      { title: 'El porqué', desc: 'Qué es adorar y qué clase de servidor busca Dios.', steps: ['course:adoracion-biblica', 'course:caracter-adorador'] },
      { title: 'El equipo', desc: 'Cómo funciona un equipo sano y cómo se ensaya.', steps: ['course:equipo-alabanza', 'course:ensayos-eficaces', 'guide:checklists'] },
      { title: 'La música', desc: 'Las bases que comparte todo el equipo.', steps: ['course:practica-personal', 'course:v-teoria', 'ex:intervalos', 'ex:senas-numeros'] },
    ],
  },
  {
    id: 'cantante',
    title: 'Cantante y coros',
    sub: 'Cuida tu voz, afina, canta segundas voces y entiende tu lugar en la mezcla.',
    color: '#db2777', icon: 'voz',
    stages: [
      { title: 'Tu instrumento', desc: 'Salud vocal y rutina antes de cantar.', steps: ['course:salud-vocal', 'course:voz-calentamiento', 'ex:canta-nota'] },
      { title: 'Afinación y técnica', desc: 'Afinar con referencia, registros y dicción.', steps: ['course:tecnica-vocal', 'course:v-voz', 'ex:afinacion', 'ex:canta-intervalo'] },
      { title: 'Coros y armonías', desc: 'Encuentra tu nota en el acorde y cántala.', steps: ['course:voz-armonias', 'ex:nota-del-acorde', 'ex:canta-acorde', 'ex:armonias', 'course:monitoreo-inears'] },
    ],
  },
  {
    id: 'guitarrista',
    title: 'Guitarrista',
    sub: 'Del cifrado a la guitarra eléctrica ambiental, pasando por el mástil y la armonía.',
    color: '#ea580c', icon: 'instrumentos',
    stages: [
      { title: 'Lo básico', desc: 'Leer cifrado, conocer el mástil y usar cejilla.', steps: ['icourse:cifrado', 'course:guitarra-alabanza', 'ex:mastil-guitarra', 'ex:capo'] },
      { title: 'Acompañar', desc: 'Rasgueos, dinámica y armonía práctica.', steps: ['course:v-guitarra', 'course:armonia-nashville', 'ex:progresiones', 'guide:campo'] },
      { title: 'Eléctrica y ambientes', desc: 'Swells, delay y notas guía.', steps: ['course:guitarra-ambiental', 'icourse:tab', 'ex:nota-del-acorde', 'ex:encuentra-traste'] },
    ],
  },
  {
    id: 'bajista',
    title: 'Bajista',
    sub: 'El fundamento del equipo: notas del mástil, groove con el bombo y armonía.',
    color: '#4f46e5', icon: 'instrumentos',
    stages: [
      { title: 'El mástil', desc: 'Cuerdas, notas y tablatura.', steps: ['course:bajo-groove', 'ex:cuerdas-bajo', 'ex:mastil-bajo', 'icourse:tab'] },
      { title: 'El groove', desc: 'Tiempo sólido y unión con la batería.', steps: ['course:ritmo-metronomo', 'course:v-bajo', 'ex:subdivision', 'ex:encuentra-traste-bajo'] },
      { title: 'La armonía', desc: 'Grados, fundamentales y transposición.', steps: ['course:armonia-nashville', 'ex:fundamental', 'ex:grado-acorde', 'ex:senas-numeros'] },
    ],
  },
  {
    id: 'baterista',
    title: 'Baterista',
    sub: 'Tiempo que no se mueve, dinámica que acompaña y entradas y finales con el equipo.',
    color: '#ca8a04', icon: 'ritmo',
    stages: [
      { title: 'El pulso', desc: 'Leer ritmo y tocar con click.', steps: ['icourse:ritmo', 'course:ritmo-metronomo', 'ex:subdivision', 'ex:ritmo-tap'] },
      { title: 'Tocar en la iglesia', desc: 'Grooves, rellenos y dinámica.', steps: ['course:bateria-alabanza', 'course:v-bateria', 'ex:compas', 'ex:dictado-ritmico'] },
      { title: 'Con el equipo', desc: 'Monitoreo, ensayos y señales.', steps: ['course:monitoreo-inears', 'course:ensayos-eficaces', 'ex:tempo', 'ex:senas-numeros'] },
    ],
  },
  {
    id: 'tecladista',
    title: 'Tecladista y pads',
    sub: 'Acordes, inversiones, pads y transposición para sostener el ambiente.',
    color: '#7c3aed', icon: 'acordes',
    stages: [
      { title: 'Armonía', desc: 'Escalas, acordes y campo armónico.', steps: ['course:v-teoria', 'ex:acordes', 'ex:campo-armonico', 'guide:campo'] },
      { title: 'Tocar', desc: 'Pads, inversiones y espacio.', steps: ['course:teclado-pads', 'course:v-teclado', 'ex:inversiones', 'ex:progresiones'] },
      { title: 'Dirigir desde el teclado', desc: 'Grados, cadencias y cambios de tono.', steps: ['course:armonia-nashville', 'ex:cadencias', 'ex:transposicion', 'course:dirigir-congregacion'] },
    ],
  },
  {
    id: 'lider',
    title: 'Líder de alabanza',
    sub: 'Elegir canciones y tonos, dirigir al equipo y a la congregación, y cuidar el corazón.',
    color: '#dc2626', icon: 'flag',
    stages: [
      { title: 'El fundamento', desc: 'Adoración bíblica y carácter.', steps: ['course:adoracion-biblica', 'course:caracter-adorador', 'course:v-corazon'] },
      { title: 'Preparar', desc: 'Repertorio, tonos y ensayos.', steps: ['course:dirigir-congregacion', 'ex:transposicion', 'course:ensayos-eficaces', 'guide:checklists'] },
      { title: 'Dirigir', desc: 'Señales, transiciones y equipo.', steps: ['ex:senas-numeros', 'ex:cadencias', 'course:v-liderazgo', 'course:equipo-alabanza'] },
    ],
  },
  {
    id: 'sonido',
    title: 'Sonido y monitores',
    sub: 'Ganancia, ecualización, monitores y una mezcla donde se entienda la letra.',
    color: '#2563eb', icon: 'sonido',
    stages: [
      { title: 'Lo esencial', desc: 'Ganancia, niveles y frecuencias.', steps: ['course:sonido-mezcla-basica', 'ex:frecuencias', 'ex:volumen'] },
      { title: 'La práctica', desc: 'Casos reales y vídeos de mezcla.', steps: ['ex:mezcla-casos', 'course:v-sonido', 'guide:checklists'] },
      { title: 'Monitoreo', desc: 'In-ears, click y mezcla personal.', steps: ['course:monitoreo-inears', 'ex:agudo-grave', 'ex:afinacion'] },
    ],
  },
  {
    id: 'lectura',
    title: 'Leer música desde cero',
    sub: 'Pentagrama, ritmo y cifrado, con ejercicios para leer cada día un poco mejor.',
    color: '#0891b2', icon: 'lectura',
    stages: [
      { title: 'Notas', desc: 'El pentagrama y las claves.', steps: ['icourse:lectura', 'course:v-lectura', 'ex:lectura-notas'] },
      { title: 'Ritmo', desc: 'Figuras, silencios y compases.', steps: ['icourse:ritmo', 'ex:lectura-ritmica', 'ex:imitacion-ritmica'] },
      { title: 'Acordes y oído', desc: 'Cifrado, armaduras y oído.', steps: ['icourse:cifrado', 'ex:armaduras', 'course:oido-musical', 'ex:lectura-acordes'] },
    ],
  },
];

/** Temas del filtro de la pestaña Cursos, en orden. */
export const TOPICS = ['Voz', 'Guitarra', 'Bajo', 'Batería', 'Teclado', 'Teoría y oído', 'Sonido', 'Liderazgo', 'Adoración'];

/** Temas de cada curso (id de COURSES o de ICOURSES). */
export const COURSE_TOPICS = {
  'v-teoria': ['Teoría y oído', 'Teclado'], 'v-oido': ['Teoría y oído'], 'v-voz': ['Voz'], 'v-guitarra': ['Guitarra'],
  'v-bajo': ['Bajo'], 'v-bateria': ['Batería'], 'v-teclado': ['Teclado'], 'v-sonido': ['Sonido'],
  'v-liderazgo': ['Liderazgo'], 'v-corazon': ['Adoración'], 'v-lectura': ['Teoría y oído'],
  'voz-calentamiento': ['Voz'], 'voz-armonias': ['Voz'], 'ritmo-metronomo': ['Batería', 'Bajo', 'Teoría y oído'],
  'armonia-nashville': ['Teoría y oído', 'Teclado', 'Guitarra', 'Bajo', 'Liderazgo'], 'oido-musical': ['Teoría y oído', 'Voz'],
  'equipo-alabanza': ['Liderazgo'], 'guitarra-alabanza': ['Guitarra'], 'bajo-groove': ['Bajo'], 'bateria-alabanza': ['Batería'],
  'teclado-pads': ['Teclado'], 'sonido-mezcla-basica': ['Sonido'], 'salud-vocal': ['Voz'], 'tecnica-vocal': ['Voz'],
  'practica-personal': ['Voz', 'Guitarra', 'Bajo', 'Batería', 'Teclado', 'Teoría y oído'], 'guitarra-ambiental': ['Guitarra'],
  'adoracion-biblica': ['Adoración', 'Liderazgo'], 'caracter-adorador': ['Adoración'], 'dirigir-congregacion': ['Liderazgo'],
  'ensayos-eficaces': ['Liderazgo'], 'monitoreo-inears': ['Sonido', 'Batería', 'Voz'],
  lectura: ['Teoría y oído'], ritmo: ['Teoría y oído', 'Batería'], tab: ['Guitarra', 'Bajo'], cifrado: ['Guitarra', 'Teoría y oído'],
};
