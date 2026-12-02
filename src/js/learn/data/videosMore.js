// Vídeos añadidos en LivePads (no vienen de GI App): lecciones nuevas para los cursos en vídeo,
// un curso nuevo de lectura musical y sus extras (mismo formato que LESSON_EXTRAS de courses.js).
// Todos comprobados con oEmbed (existen y se pueden incrustar) en diciembre de 2026.

const yt = (id) => `https://www.youtube.com/watch?v=${id}`;
const L = (id, title, desc, channel) => ({ title, content: `${desc}\n\nVideo de ${channel} en YouTube.`, video: yt(id) });
const q = (question, options, why) => ({ q: question, options, answer: 0, why });
const P = (route, label, icon = 'dumbbell') => ({ label, route, icon });

/** Lecciones nuevas al final de cada curso en vídeo existente. */
export const VIDEO_ADDS = {
  'v-bateria': [
    L('h5-YHo4XwoM', '3 ritmos indispensables para la iglesia', 'Los tres grooves que más se usan para acompañar en el culto.', 'GMUSIC'),
    L('REqulOlNhRg', '5 redobles fáciles para adoración', 'Rellenos sencillos que terminan en el 1 sin romper el tiempo.', 'Batería Cristiana'),
    L('1Xj5NpDbNVA', 'Remates de batería para principiantes', 'Cómo cerrar una frase y anunciar la siguiente sección.', 'Ale Sifuentes'),
    L('J5bYYIpPIsg', 'Controla tu tempo con el click', 'Ejercicios para tocar con metrónomo y no correr.', 'Drumteacher'),
    L('KlSxcRMHlek', 'Cómo subir la intensidad en la adoración', 'Dinámica: construir la canción desde la batería.', 'GMUSIC'),
    L('xZlilAGaLc0', 'Cajón desde cero', 'Golpes y ritmos básicos del cajón, ideal para cultos acústicos.', 'Ale Sifuentes'),
  ],
  'v-voz': [
    L('Bu1xgyCO0Ps', 'Respirar con el diafragma para cantar', 'Cómo funciona y cómo practicar la respiración para cantar.', 'Dra. Voz'),
    L('lGQllOqsCDs', 'Cuidados de la voz: consejos médicos', 'Higiene vocal explicada por un médico especialista.', 'Doc de la Voz'),
    L('aKVjn6C1o_E', 'Cómo cantar afinado', 'Tres ejercicios y consejos para afinar la voz.', 'Sergio Vargott'),
    L('-URtAQxpU6U', 'Segunda y tercera voz en la alabanza', 'Cómo construir las voces del coro en un equipo de alabanza.', 'Daniela Bruno'),
    L('tw4tdXDx6Vw', 'Segunda voz paso a paso', 'Un método para sacar y cantar una segunda voz.', 'Clarysa Fernández'),
  ],
  'v-bajo': [
    L('lVCuOfvU_Kc', 'Bajo y bombo: tocar en bloque', 'La importancia del bombo y cómo encajar con el baterista.', 'ChordHouse'),
    L('qUbPpK_PCc4', 'Ritmo y adornos para la adoración', 'Patrones y adornos de bajo para canciones lentas.', 'Jon Monterroso'),
    L('n61ooQF9DZI', 'Coritos rápidos en tono mayor', 'Líneas de bajo para los coros alegres de la iglesia.', 'Caleb Franco Bass'),
  ],
  'v-guitarra': [
    L('xZGCugTLzpY', '5 rasgueos para alabanzas lentas', 'Los rasgueos más usados en canciones de adoración.', 'Maranatha Music TV'),
    L('mgK3IND5HLM', 'Swells en la guitarra eléctrica', 'Notas que aparecen sin ataque, para crear ambiente.', 'Sebas Mora'),
    L('lE4OibTVr2c', 'El secreto de los delays worship', 'Cómo ajustar el delay a tempo para la guitarra worship.', 'Sebas Mora'),
    L('MTsIx0yPed0', 'Crear ambientes de adoración', 'Pads y ambientes con la eléctrica, delay y reverb.', 'RGRGUITAR'),
  ],
  'v-sonido': [
    L('qHtwVcimHpk', '5 consejos para evitar el acople', 'Lo esencial para que no piten los micrófonos.', 'LSC Luces y Sonido Colombia'),
    L('QK6ROMUYH2w', 'Eliminar acoples de un monitor', 'Cómo encontrar y recortar la frecuencia que acopla.', 'Koke Wiedmaier'),
    L('gN8cbSz6P_Q', 'Cómo mezclar voces en la iglesia', 'Consejos básicos para que las voces se entiendan.', 'Hilde Mora'),
    L('uRjndHQibhQ', 'Ecualización y compresión de voces en vivo', 'Ajustes habituales de EQ y compresor para voces.', 'José Martí Faus - El LINE ARRAY'),
    L('vwTCci9Cjns', 'In-ears económicos para tu iglesia', 'Cómo montar un sistema de monitoreo in-ear con poco presupuesto.', 'Alex Villasmil'),
    L('R10xqroNQic', 'In-ears para bateristas', 'Uso práctico de los in-ears y de la mezcla personal.', 'Javier Honorio'),
  ],
  'v-liderazgo': [
    L('Mb3INOol72c', 'Cómo crear una lista de canciones', 'Marco Barrientos y Gabriel Gallego sobre armar el repertorio.', 'Aliento Music School'),
    L('e4MTopRBMTw', 'Transiciones y cómo fluir', 'Unir canciones sin cortes, con ejemplos.', 'Zaidy Music'),
    L('5vi9HhNK5tM', 'Señas para el director de alabanza', 'Las señales de mano para dirigir al equipo en vivo.', 'Daniel Urbina'),
    L('wOBnTur3n1w', 'Cómo preparar un ensayo', 'Planificar el ensayo para aprovechar el tiempo.', 'NEFO TUT'),
    L('upPx4Mx29MU', '¿Y si la congregación no canta?', 'Consejos pastorales para que la iglesia participe en el canto.', 'Coalición por el Evangelio'),
  ],
  'v-corazon': [
    L('Stqr4nPdU1M', '¿Cuál es la adoración bíblica?', 'Qué es adorar según las Escrituras.', 'Coalición por el Evangelio'),
    L('Mewjkpa9Yxs', 'El verdadero ritmo de la adoración', 'Dios se revela y su pueblo responde.', 'Coalición por el Evangelio'),
    L('-x8w8AbjF-s', 'En espíritu y en verdad', 'Más allá de las emociones y de la buena doctrina.', 'Coalición por el Evangelio'),
    L('suf85-0i8Po', 'Juan 4: adorar en espíritu y en verdad', 'Exposición del pasaje de la mujer samaritana.', 'Unidos en Cristo'),
    L('9g56K1cpeBU', 'El carácter de un adorador', 'Una charla sobre la vida detrás del escenario.', 'Ingrid Rosario'),
  ],
};

/** Cursos en vídeo nuevos (se colocan antes de la Biblioteca). */
export const NEW_VIDEO_COURSES = [
  {
    id: 'v-lectura',
    title: 'Leer música y solfeo',
    description: 'Pentagrama, claves, figuras y solfeo desde cero. Complétalo con los cursos interactivos y los ejercicios de Lectura.',
    category: 'Música',
    level: 'Principiante',
    audience: 'Todo el equipo',
    kind: 'video',
    lessons: [
      L('JLpELpY1r0s', 'El pentagrama y las claves', 'Por qué el pentagrama es como es, explicado de forma sencilla.', 'Jaime Altozano'),
      L('9_NnmGVzDw8', 'Leer las notas de forma fácil', 'Un método para reconocer las notas en el pentagrama.', 'David Palau'),
      L('CkT_5AuaZTA', 'Leer una partitura en 14 minutos', 'Introducción rápida para quien no es músico.', 'Pierre St. John'),
      L('eqkIA9DDWH8', 'Curso de solfeo · clase 1', 'Primera clase de un curso de solfeo desde cero.', 'Francesca Italici'),
      L('8GTLCsLCrDg', 'Clase de solfeo: leer con fluidez', 'Práctica para leer música más rápido.', 'Marcela González'),
    ],
  },
];

const metro = P('tool:metro', 'Metrónomo', 'timer');
export const MORE_EXTRAS = {
  // Batería
  'h5-YHo4XwoM': { practice: [P('ex:ritmo-tap', 'Toca el ritmo'), P('tool:grooves', 'Caja de ritmos', 'drum')], quiz: [q('En el groove básico de 4/4, ¿en qué tiempos suena la caja?', ['2 y 4', '1 y 3', 'Solo en el 1', 'En los cuatro'], 'Bombo en 1 y 3, caja en 2 y 4: el patrón que sostiene la mayoría de canciones.')], reflect: [] },
  'REqulOlNhRg': { practice: [P('ex:subdivision', 'Subdivisión'), metro], quiz: [q('¿Dónde debe terminar un relleno?', ['En el 1 del compás siguiente', 'En cualquier tiempo', 'En el 3', 'Nunca debe terminar'], 'El relleno anuncia la sección nueva, que empieza en el 1.')], reflect: [] },
  '1Xj5NpDbNVA': { practice: [P('ex:dictado-ritmico', 'Dictado rítmico'), metro], quiz: [q('¿Para qué sirve un remate?', ['Para cerrar una frase y anunciar la siguiente', 'Para cambiar el tempo', 'Para tocar más fuerte todo el rato', 'Para afinar los toms'], 'El remate marca el final de una frase y prepara al equipo para lo que viene.')], reflect: [] },
  'J5bYYIpPIsg': { practice: [metro, P('ex:tempo', 'Tempo (BPM)')], quiz: [q('Si con el click sientes que corres, ¿qué ayuda?', ['Practicar más lento y sentir la subdivisión', 'Quitar el click', 'Subir el tempo', 'Tocar más rellenos'], 'Sentir las corcheas o semicorcheas entre clics estabiliza el pulso.')], reflect: [] },
  'KlSxcRMHlek': { practice: [P('ex:volumen', 'Oído para el volumen')], quiz: [q('¿Cómo se construye la intensidad en una canción?', ['Sumando elementos y volumen poco a poco por secciones', 'Tocando todo fuerte desde el principio', 'Acelerando el tempo', 'Con más rellenos en la estrofa'], 'La dinámica es un camino: estrofa suave, pre-coro que crece, coro pleno.')], reflect: ['¿Tu batería deja espacio en las estrofas?'] },
  'xZlilAGaLc0': { practice: [P('ex:ritmo-tap', 'Toca el ritmo'), metro], quiz: [q('En el cajón, el golpe grave (como un bombo) se toca…', ['En el centro de la tapa', 'En la esquina superior', 'En el lateral', 'Con la uña'], 'El centro da el sonido grave; las esquinas de arriba, el agudo como una caja.')], reflect: [] },
  // Voz
  'Bu1xgyCO0Ps': { practice: [P('course:salud-vocal', 'Curso: Salud vocal', 'book'), metro], quiz: [q('Al respirar para cantar, los hombros deberían…', ['Quedarse quietos y relajados', 'Subir mucho', 'Ir hacia delante', 'Tensarse'], 'La respiración baja expande abdomen y costillas, no los hombros.')], reflect: [] },
  'lGQllOqsCDs': { practice: [P('course:salud-vocal', 'Curso: Salud vocal', 'book')], quiz: [q('¿Qué hábito ayuda más a la salud de la voz?', ['Beber agua durante todo el día', 'Carraspear a menudo', 'Hablar fuerte en sitios ruidosos', 'Susurrar mucho'], 'La hidratación constante mantiene las cuerdas vocales flexibles.')], reflect: [] },
  'aKVjn6C1o_E': { practice: [P('ex:canta-nota', 'Canta la nota'), P('ex:afinacion', 'Afinación')], quiz: [q('Para cantar afinado, lo primero es…', ['Escuchar e imaginar la nota antes de cantarla', 'Cantar más fuerte', 'Cerrar los ojos siempre', 'Cantar más rápido'], 'La afinación empieza en el oído: si oyes bien la nota en tu mente, la voz la busca.')], reflect: [] },
  '-URtAQxpU6U': { practice: [P('ex:nota-del-acorde', 'Tu nota en el acorde'), P('ex:armonias', 'Armonías a dos voces')], quiz: [q('Una segunda voz muy común va…', ['Una 3ª por encima o por debajo de la melodía', 'Siempre al unísono', 'Una 2ª por encima', 'Una octava exacta siempre'], 'Las terceras paralelas son la base de muchas armonías vocales.')], reflect: [] },
  'tw4tdXDx6Vw': { practice: [P('ex:canta-acorde', 'Canta dentro del acorde'), P('ex:canta-intervalo', 'Canta el intervalo')], quiz: [q('Para sacar una segunda voz ayuda conocer…', ['Las notas del acorde que suena en cada momento', 'Solo la letra', 'El tempo exacto', 'El nombre del compositor'], 'Si sabes qué notas tiene el acorde, eliges la tuya dentro de él.')], reflect: [] },
  // Bajo
  'lVCuOfvU_Kc': { practice: [P('ex:ritmo-tap', 'Toca el ritmo'), P('tool:grooves', 'Caja de ritmos', 'drum')], quiz: [q('¿Con qué parte de la batería se une más el bajo?', ['Con el bombo', 'Con los platillos', 'Con el hi-hat', 'Con los toms'], 'Bombo y bajo juntos forman la base rítmica y de graves.')], reflect: [] },
  'qUbPpK_PCc4': { practice: [P('ex:mastil-bajo', 'Notas del mástil (bajo)')], quiz: [q('En una canción de adoración lenta, el bajo suele…', ['Sostener notas largas y adornar poco', 'Tocar muchas notas rápidas', 'Hacer solos', 'Callarse siempre'], 'En lo lento, notas largas y bien colocadas sostienen la armonía.')], reflect: [] },
  'n61ooQF9DZI': { practice: [P('ex:encuentra-traste-bajo', 'Encuentra la nota (bajo)'), metro], quiz: [q('En tono mayor, el bajo de un coro rápido se apoya sobre todo en…', ['La fundamental y la 5ª de cada acorde', 'Solo la 7ª', 'Notas al azar', 'Solo cuerdas al aire'], 'Fundamental y 5ª dan una base firme; los pasos entre acordes adornan.')], reflect: [] },
  // Guitarra
  'xZGCugTLzpY': { practice: [metro, P('tool:guitar', 'Guitarra y bajo', 'guitar')], quiz: [q('En alabanzas lentas, el rasgueo conviene que sea…', ['Suave y con espacio', 'Muy rápido y fuerte', 'Solo hacia abajo y con fuerza', 'Igual que en un rock'], 'En canciones lentas, la guitarra acompaña sin llenar todo.')], reflect: [] },
  'mgK3IND5HLM': { practice: [P('course:guitarra-ambiental', 'Curso: Guitarra ambiental', 'book')], quiz: [q('Para hacer un swell se usa…', ['El control o pedal de volumen', 'La distorsión', 'El afinador', 'La cejilla'], 'Se toca con el volumen abajo y se sube después.')], reflect: [] },
  'lE4OibTVr2c': { practice: [P('ex:tempo', 'Tempo (BPM)'), metro], quiz: [q('¿Qué figura de delay es la más típica del worship?', ['Corchea con puntillo', 'Redonda', 'Semicorchea', 'Tresillo de blanca'], 'La corchea con puntillo (3/4 de tiempo) crea el efecto rítmico característico.')], reflect: [] },
  'MTsIx0yPed0': { practice: [P('ex:nota-del-acorde', 'Tu nota en el acorde'), P('tool:pad', 'Pads', 'layers')], quiz: [q('Un ambiente de guitarra funciona mejor cuando…', ['Usa pocas notas largas en registro alto', 'Rasguea acordes completos', 'Toca en los graves', 'Tiene mucha distorsión'], 'Pocas notas, largas y arriba, dejan espacio al resto del equipo.')], reflect: [] },
  // Sonido
  'qHtwVcimHpk': { practice: [P('ex:mezcla-casos', 'Casos de mezcla'), P('ex:frecuencias', 'Frecuencias')], quiz: [q('¿Qué provoca un acople (feedback)?', ['Que el micrófono capte su propio sonido amplificado', 'Un cable roto', 'Cantar desafinado', 'Poco volumen'], 'Es un bucle: el sonido sale del altavoz, entra al micrófono y se amplifica otra vez.')], reflect: [] },
  'QK6ROMUYH2w': { practice: [P('ex:frecuencias', 'Frecuencias'), P('ex:mezcla-casos', 'Casos de mezcla')], quiz: [q('Para quitar un acople de un monitor se recorta…', ['La frecuencia concreta que acopla, en la EQ de ese monitor', 'Todo el volumen de la sala', 'Los graves del bombo', 'La reverb'], 'Un recorte estrecho en esa frecuencia elimina el pitido sin cambiar todo el sonido.')], reflect: [] },
  'gN8cbSz6P_Q': { practice: [P('ex:mezcla-casos', 'Casos de mezcla'), P('ex:volumen', 'Oído para el volumen')], quiz: [q('En la mezcla, la voz principal debe ir…', ['Clara y por encima de los instrumentos', 'Por debajo de la banda', 'Al mismo nivel que los coros', 'Con mucha reverb'], 'La congregación necesita entender la letra para cantarla.')], reflect: [] },
  'uRjndHQibhQ': { practice: [P('ex:frecuencias', 'Frecuencias')], quiz: [q('¿Para qué se usa un compresor en la voz?', ['Para igualar las partes fuertes y suaves', 'Para afinarla', 'Para añadir eco', 'Para quitar los graves'], 'El compresor reduce la diferencia de nivel y deja la voz más estable en la mezcla.')], reflect: [] },
  'vwTCci9Cjns': { practice: [P('course:monitoreo-inears', 'Curso: In-ears', 'book')], quiz: [q('Una ventaja de los in-ears en la iglesia es…', ['Menos volumen en el escenario', 'Más acoples', 'No necesitan mezcla', 'Que la sala suena más fuerte'], 'Sin monitores de piso, el escenario es más silencioso y la mezcla de la sala mejora.')], reflect: [] },
  'R10xqroNQic': { practice: [P('course:monitoreo-inears', 'Curso: In-ears', 'book'), metro], quiz: [q('¿Qué suele necesitar el baterista en sus in-ears?', ['Click, bajo y guía', 'Solo los coros', 'Toda la mezcla al máximo', 'Nada'], 'El tiempo (click), el bajo y saber qué sección viene.')], reflect: [] },
  // Liderazgo
  'Mb3INOol72c': { practice: [P('course:dirigir-congregacion', 'Curso: Dirigir a la congregación', 'book'), P('ex:transposicion', 'Transposición')], quiz: [q('Al armar un repertorio conviene pensar en…', ['El recorrido del culto y los tonos que se enlazan', 'Solo las canciones de moda', 'Solo las más rápidas', 'El orden alfabético'], 'Un buen repertorio tiene dirección y transiciones naturales.')], reflect: [] },
  'e4MTopRBMTw': { practice: [P('ex:cadencias', 'Cadencias'), P('tool:pad', 'Pads', 'layers')], quiz: [q('¿Qué ayuda a que una transición fluya?', ['Un pad o acorde sostenido que une las dos canciones', 'Un silencio largo', 'Cambiar de tono sin avisar', 'Que cada músico improvise'], 'Un sonido que se sostiene evita el vacío entre canciones.')], reflect: [] },
  '5vi9HhNK5tM': { practice: [P('ex:senas-numeros', 'Señas de números')], quiz: [q('¿Qué hace que las señas funcionen?', ['Pactarlas en el ensayo y usarlas siempre igual', 'Improvisarlas en el culto', 'Hacerlas muy pequeñas', 'Usarlas solo con el baterista'], 'Si todo el equipo conoce las mismas señas, se entienden al instante.')], reflect: [] },
  'wOBnTur3n1w': { practice: [P('course:ensayos-eficaces', 'Curso: Ensayos que rinden', 'book'), P('guide:checklists', 'Lista antes del ensayo', 'bookOpen')], quiz: [q('Un ensayo rinde más cuando…', ['Cada uno llega con su parte preparada', 'Se aprenden las canciones allí', 'No hay horario', 'Se toca todo una vez sin parar'], 'El ensayo es para unir partes, no para aprenderlas.')], reflect: [] },
  'upPx4Mx29MU': { practice: [P('course:adoracion-biblica', 'Curso: Fundamentos de la adoración', 'book')], quiz: [q('Si la congregación no canta, ¿qué revisa el equipo primero?', ['Tonos, volumen y canciones conocidas', 'Nada: es problema de ellos', 'Subir más la banda', 'Cambiar todas las canciones cada semana'], 'El objetivo es que la iglesia cante: el equipo ajusta lo que está en su mano.')], reflect: ['¿Escuchas a la congregación mientras diriges?'] },
  // Corazón
  'Stqr4nPdU1M': { practice: [P('course:adoracion-biblica', 'Curso: Fundamentos de la adoración', 'book')], quiz: [q('La adoración bíblica tiene su centro en…', ['Dios y lo que Él ha revelado', 'La música', 'Nuestra emoción', 'El escenario'], 'Adoramos porque Dios se ha revelado y ha actuado.')], reflect: [], verse: { ref: 'Apocalipsis 4:11', text: 'Señor, digno eres de recibir la gloria y la honra y el poder; porque tú creaste todas las cosas, y por tu voluntad existen y fueron creadas.' } },
  'Mewjkpa9Yxs': { practice: [P('guide:versiculos', 'Adoración en la Biblia', 'bookOpen')], quiz: [q('El «ritmo» bíblico de la adoración es…', ['Dios se revela y su pueblo responde', 'Canción rápida y luego lenta', 'Primero emoción, luego verdad', 'Música y luego silencio'], 'La iniciativa siempre es de Dios; la adoración es respuesta.')], reflect: [] },
  '-x8w8AbjF-s': { practice: [P('course:adoracion-biblica', 'Curso: Fundamentos de la adoración', 'book')], quiz: [q('Adorar en espíritu y en verdad significa…', ['Con el corazón vivo y conforme a la verdad de Dios', 'Solo con emoción', 'Solo con buena doctrina', 'En un lugar especial'], 'Jesús une las dos cosas: corazón y verdad.')], reflect: [] },
  'suf85-0i8Po': { practice: [P('guide:versiculos', 'Adoración en la Biblia', 'bookOpen')], quiz: [q('¿Con quién habla Jesús en Juan 4 sobre la adoración?', ['Con una mujer samaritana', 'Con Nicodemo', 'Con Pedro', 'Con los fariseos en el templo'], 'Junto al pozo de Jacob, Jesús le habla de adorar en espíritu y en verdad.')], reflect: [], verse: { ref: 'Juan 4:24', text: 'Dios es Espíritu; y los que le adoran, en espíritu y en verdad es necesario que adoren.' } },
  '9g56K1cpeBU': { practice: [P('course:caracter-adorador', 'Devocional: El carácter del adorador', 'book')], quiz: [q('¿Qué valora Dios primero en un adorador?', ['Un corazón íntegro y rendido', 'Una voz perfecta', 'Mucha experiencia', 'Un buen instrumento'], 'El talento sirve, pero el corazón va primero.')], reflect: ['¿Cómo es tu vida de adoración cuando nadie te ve?'] },
  // Lectura
  'JLpELpY1r0s': { practice: [P('icourse:lectura', 'Curso interactivo de lectura', 'book'), P('ex:lectura-notas', 'Lectura de notas')], quiz: [q('¿Cuántas líneas tiene el pentagrama?', ['5', '4', '6', '7'], 'Penta = cinco: cinco líneas y cuatro espacios.')], reflect: [] },
  '9_NnmGVzDw8': { practice: [P('ex:lectura-notas', 'Lectura de notas')], quiz: [q('En clave de sol, la nota de la segunda línea (contando desde abajo) es…', ['Sol', 'Mi', 'Si', 'Do'], 'La clave de sol se enrosca en la 2ª línea y le da su nombre.')], reflect: [] },
  'CkT_5AuaZTA': { practice: [P('ex:lectura-ritmica', 'Lectura rítmica'), P('ex:lectura-notas', 'Lectura de notas')], quiz: [q('¿Cuántos tiempos dura una blanca en 4/4?', ['2', '1', '4', '½'], 'Redonda 4, blanca 2, negra 1, corchea ½.')], reflect: [] },
  'eqkIA9DDWH8': { practice: [P('ex:lectura-notas', 'Lectura de notas'), P('ex:lectura-ritmica', 'Lectura rítmica')], quiz: [q('Solfear es…', ['Leer las notas diciendo su nombre con el ritmo', 'Tocar el piano sin partitura', 'Afinar un instrumento', 'Cantar sin letra'], 'El solfeo entrena a leer altura y ritmo a la vez.')], reflect: [] },
  '8GTLCsLCrDg': { practice: [P('ex:lectura-intervalos', 'Lectura de intervalos'), P('ex:lectura-ritmica', 'Lectura rítmica')], quiz: [q('Para leer más rápido conviene…', ['Practicar un poco cada día y leer por grupos de notas', 'Memorizar cada partitura', 'Leer nota por nota muy despacio siempre', 'Escribir el nombre de cada nota'], 'La lectura fluida viene de la práctica diaria y de reconocer patrones.')], reflect: [] },
};
