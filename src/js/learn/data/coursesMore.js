// Cursos de práctica escritos para LivePads (no vienen de GI App). Mismo formato que los cursos 'text'
// de courses.js, más `extras` dentro de cada lección: { practice, quiz, reflect, verse? } (como
// LESSON_EXTRAS de las lecciones en vídeo; en quiz la opción correcta va SIEMPRE primero, answer: 0).
// Versículos: Reina-Valera 1960.

const q = (question, options, why) => ({ q: question, options, answer: 0, why });
const ex = (id, label) => ({ label, route: `ex:${id}`, icon: 'dumbbell' });
const tool = (id, label) => ({ label, route: `tool:${id}`, icon: 'wrench' });
const guide = (id, label) => ({ label, route: `guide:${id}`, icon: 'bookOpen' });

export const MORE_COURSES = [
  // ── Voz ──────────────────────────────────────────────────────────────────
  {
    id: 'salud-vocal',
    title: 'Salud vocal del cantor',
    description: 'Cuida tu instrumento: respiración, hidratación, descanso y señales de alarma para cantar cada semana sin lastimarte.',
    category: 'Música',
    level: 'Principiante',
    audience: 'Cantantes',
    kind: 'text',
    lessons: [
      {
        title: 'Cómo funciona tu voz',
        module: 'Conoce tu instrumento',
        minutes: 6,
        content: "## La voz en tres partes\n- **El aire (motor):** los pulmones y el diafragma dan la presión.\n- **Las cuerdas vocales (vibrador):** dos pliegues en la laringe que vibran cientos de veces por segundo.\n- **Los resonadores (altavoz):** garganta, boca y nariz dan color y volumen.\n\nCuando cantas con tensión en el cuello, aprietas el vibrador para compensar la falta de aire. Ahí empieza la fatiga.\n\n> Tu voz es el único instrumento que no se puede guardar en un estuche: viaja contigo y se cuida todos los días.\n\n**Prueba:** di «mmm» suave, como quien asiente. Siente la vibración en labios y nariz: esa es la resonancia trabajando sin esfuerzo.",
        extras: {
          practice: [ex('canta-nota', 'Canta la nota'), tool('tone', 'Tono de referencia')],
          quiz: [
            q('¿Qué parte de la voz da la presión de aire?', ['Los pulmones y el diafragma', 'Las cuerdas vocales', 'La boca', 'La nariz'], 'El aire es el motor: sin buen apoyo, las cuerdas vocales trabajan de más.'),
            q('¿Qué suele causar fatiga al cantar?', ['Apretar el cuello para compensar la falta de aire', 'Cantar con la boca abierta', 'Respirar por la nariz', 'Hacer «mmm» suave'], 'La tensión en la laringe reemplaza al apoyo de aire y cansa las cuerdas vocales.'),
          ],
          reflect: ['¿En qué momentos del culto sientes tensión en el cuello o la mandíbula?'],
          verse: { ref: 'Salmo 150:6', text: 'Todo lo que respira alabe a JAH. Aleluya.' },
        },
      },
      {
        title: 'Respiración y apoyo',
        module: 'Conoce tu instrumento',
        minutes: 8,
        content: "## Objetivo\nRespirar bajo y soltar el aire de forma pareja.\n\n1. De pie, una mano en el abdomen y otra en el pecho. Inhala por la nariz 4 tiempos: debe moverse la mano de abajo, no los hombros.\n2. Suelta el aire con una «s» larga durante 8 tiempos, parejo, sin que se acabe de golpe.\n3. Repite subiendo a 12 y 16 tiempos.\n4. Cambia la «s» por una «v» y luego por una «u» cantada en una nota cómoda.\n\n> Apoyo no es empujar: es controlar la salida del aire para que la voz no dependa del cuello.\n\n**Con metrónomo:** cada clic es un tiempo.\n[bpm:60]",
        extras: {
          practice: [tool('metro', 'Metrónomo'), ex('canta-nota', 'Canta la nota')],
          quiz: [
            q('Al inhalar para cantar, ¿qué debería moverse más?', ['El abdomen y las costillas bajas', 'Los hombros', 'El pecho alto', 'El cuello'], 'Una respiración baja da más aire y menos tensión que subir los hombros.'),
            q('El ejercicio de la «s» larga entrena…', ['Soltar el aire de forma pareja y controlada', 'Gritar más fuerte', 'Afinar mejor los agudos', 'Cantar sin respirar'], 'El apoyo es controlar la salida del aire; la «s» deja oír si sale parejo.'),
          ],
          reflect: ['Cuenta cuántos tiempos sostienes hoy la «s». Anótalo y vuelve a medir en un mes.'],
        },
      },
      {
        title: 'Hidratación y hábitos',
        module: 'Día a día',
        minutes: 6,
        content: "## Lo que ayuda\n- **Agua durante el día**, no solo antes de cantar: las cuerdas vocales se hidratan desde dentro y tarda horas.\n- **Dormir bien** la noche antes del servicio: la voz cansada se nota en la afinación.\n- **Vapor** (una ducha caliente o un recipiente con agua caliente) para refrescar la garganta.\n\n## Lo que perjudica\n- Carraspear o toser para «limpiar»: golpea las cuerdas. Mejor traga saliva o bebe un sorbo.\n- Gritar en partidos, hablar mucho por encima del ruido, susurrar forzado.\n- Exceso de café, alcohol o comidas muy pesadas antes de cantar; el reflujo irrita la laringe.\n- Fumar o estar en ambientes con humo.\n\n> Lo que haces el sábado también se canta el domingo.",
        extras: {
          practice: [guide('checklists', 'Lista antes del domingo')],
          quiz: [
            q('¿Cuándo conviene beber agua para la voz?', ['Durante todo el día, de forma constante', 'Solo justo antes de cantar', 'Solo después de cantar', 'No importa'], 'Las cuerdas vocales se hidratan desde dentro: el agua de hoy ayuda a la voz de mañana.'),
            q('Si sientes flema, ¿qué es mejor?', ['Tragar saliva o beber un sorbo de agua', 'Carraspear fuerte', 'Toser varias veces', 'Cantar más fuerte'], 'Carraspear golpea las cuerdas vocales y las irrita más.'),
          ],
          reflect: ['¿Qué hábito de tu semana le está pasando factura a tu voz?'],
        },
      },
      {
        title: 'Ronquera: cuándo parar',
        module: 'Día a día',
        minutes: 5,
        content: "## Señales de alarma\n- Voz ronca o «aireada» que dura **más de dos semanas**.\n- Dolor al cantar o al tragar.\n- Pérdida repentina de notas agudas que antes te salían.\n- Necesidad de carraspear todo el tiempo.\n\nSi aparece alguna, **descansa la voz** y consulta a un otorrinolaringólogo o a un foniatra. No es falta de fe ni de compromiso: es mayordomía de lo que Dios te dio.\n\n## Si estás ronco el día del servicio\n1. Habla poco y en tono natural; no susurres.\n2. Pide cantar en coro o bajar el tono un par de semitonos.\n3. Si duele, no cantes: el equipo puede cubrirte.\n\n> Un domingo de descanso es mejor que meses sin voz.",
        extras: {
          practice: [],
          quiz: [
            q('Una ronquera que dura más de dos semanas…', ['Debe revisarla un especialista', 'Se cura cantando más', 'Es normal en cantantes', 'Se arregla con caramelos'], 'Una disfonía persistente puede ser una lesión; lo indicado es ir al otorrino o al foniatra.'),
            q('Si estás ronco, ¿es buena idea susurrar?', ['No: el susurro forzado también tensa las cuerdas vocales', 'Sí, siempre', 'Solo por la mañana', 'Solo si cantas después'], 'Hablar poco y en tono natural cansa menos que el susurro forzado.'),
          ],
          reflect: ['¿Te cuesta decir «hoy no puedo cantar»? ¿Por qué?'],
          verse: { ref: '1 Pedro 4:10', text: 'Cada uno según el don que ha recibido, minístrelo a los otros, como buenos administradores de la multiforme gracia de Dios.' },
        },
      },
      {
        title: 'Enfriamiento después de cantar',
        module: 'Rutina',
        minutes: 5,
        content: "Después de un servicio largo, la voz necesita volver a su tono de habla.\n\n1. **Bostezo-suspiro:** bosteza y deja salir un suspiro que baja de agudo a grave. 5 veces.\n2. **Labios (trino):** «brrr» suave bajando escalas. 1 minuto.\n3. **Humming** en tu nota de habla, con la boca cerrada. 1 minuto.\n4. Habla poco durante la siguiente hora y bebe agua.\n\n> Los deportistas estiran al terminar. El cantante también.",
        extras: {
          practice: [ex('canta-nota', 'Canta la nota')],
          quiz: [
            q('¿Para qué sirve el enfriamiento vocal?', ['Para volver la voz a su tono de habla sin tensión', 'Para cantar más agudo', 'Para calentar antes del culto', 'No sirve de nada'], 'Igual que estirar después del deporte, relaja la musculatura que trabajó.'),
          ],
          reflect: [],
        },
      },
    ],
  },
  {
    id: 'tecnica-vocal',
    title: 'Técnica vocal: afinación, registro y dicción',
    description: 'Afina con referencia, pasa de pecho a cabeza sin quiebres, canta vocales claras y usa bien el micrófono.',
    category: 'Música',
    level: 'Intermedio',
    audience: 'Cantantes',
    kind: 'text',
    lessons: [
      {
        title: 'Afinar es escuchar',
        module: 'Afinación',
        minutes: 8,
        content: "## Objetivo\nCantar sobre una referencia y corregir antes de que se note.\n\n1. Pide una nota al piano (Pads → Piano). Escúchala, **imagínala** y solo entonces cántala.\n2. Canta «u» sostenida sobre la nota. Si oyes un «batido» (la nota vibra), estás cerca pero no igual: muévete despacio hasta que desaparezca.\n3. Canta la escala mayor subiendo y bajando, lento, comprobando cada nota.\n\n> La mayoría de las desafinaciones no son de la voz sino del oído: canta menos fuerte para oír más.\n\nEn los monitores, pide oír **un instrumento de referencia** (piano o guitarra), no solo tu voz.",
        extras: {
          practice: [ex('canta-nota', 'Canta la nota'), ex('afinacion', 'Afinación (oído)'), ex('canta-intervalo', 'Canta el intervalo')],
          quiz: [
            q('Si al cantar sobre una nota oyes que «late» o vibra, ¿qué pasa?', ['Estás cerca pero no exactamente afinado', 'Estás perfectamente afinado', 'El micrófono está mal', 'Tienes que cantar más fuerte'], 'El batido aparece cuando dos frecuencias casi iguales se mezclan. Al afinar, desaparece.'),
            q('Para afinar mejor en el escenario conviene…', ['Pedir una referencia clara (piano o guitarra) en el monitor', 'Solo oírte a ti', 'Cantar más fuerte que todos', 'Tapar un oído siempre'], 'Necesitas oír contra qué afinas, no solo tu voz.'),
          ],
          reflect: [],
        },
      },
      {
        title: 'Registros: pecho, cabeza y voz mixta',
        module: 'Registro',
        minutes: 10,
        content: "## Qué son\n- **Pecho:** la voz de hablar; se siente vibrar en el pecho. Fuerte en graves y medios.\n- **Cabeza:** más ligera, vibra en la cabeza. Para agudos suaves.\n- **Mixta:** la mezcla que permite subir sin gritar y sin quiebres.\n\n## Ejercicio del «quiebre»\n1. Con «u» o «ñ», haz una sirena de grave a agudo, muy suave. Donde la voz se rompe, está tu paso.\n2. Repite **más suave** y con menos aire justo en ese paso; no empujes.\n3. Canta una escala de 5 notas (Do-Re-Mi-Fa-Sol) con «nei» subiendo de medio tono en medio tono hasta pasar el quiebre.\n\n> Si para subir tienes que levantar la barbilla o apretar, baja el volumen, no la nota.\n[bpm:72]",
        extras: {
          practice: [ex('canta-intervalo', 'Canta el intervalo'), tool('tone', 'Tono de referencia')],
          quiz: [
            q('¿Cómo se pasa mejor el «quiebre» de la voz?', ['Cantando más suave y con menos presión en esa zona', 'Empujando más aire', 'Levantando la barbilla', 'Evitando esas notas para siempre'], 'Menos presión deja que los registros se mezclen; empujar marca más el quiebre.'),
            q('La voz de pecho se parece a…', ['Tu voz al hablar', 'Un falsete', 'Un susurro', 'Un silbido'], 'El registro de pecho es el que usas en el habla cotidiana.'),
          ],
          reflect: ['¿En qué nota se quiebra tu voz? Escríbela y practica la sirena allí una semana.'],
        },
      },
      {
        title: 'Vocales y dicción',
        module: 'Dicción',
        minutes: 8,
        content: "## Que se entienda la letra\nLa congregación canta lo que entiende. Las vocales llevan el sonido y las consonantes llevan el mensaje.\n\n1. **Vocales puras:** canta una frase solo con sus vocales (por ejemplo «Santo, santo, santo» → «a-o, a-o, a-o»). Mantén la boca abierta y la forma estable en cada nota larga.\n2. **Consonantes al final:** en notas largas, la consonante va **al final** del tiempo («Sa----nto», no «San----to»).\n3. **Cortes juntos:** el equipo decide dónde respira y dónde corta («amor» corta la «r» en el tiempo 1, todos a la vez).\n\n> Cantar claro es amar a la congregación: les das la letra para que adoren con ella.",
        extras: {
          practice: [],
          quiz: [
            q('En una nota larga, ¿dónde va la consonante final?', ['Al final del tiempo de la nota', 'Al principio, enseguida', 'En medio', 'No se pronuncia'], 'Así la vocal sostiene el sonido y la palabra se entiende al cerrar.'),
            q('¿Por qué conviene que el equipo pacte dónde cortar las palabras?', ['Para que los cortes suenen juntos y limpios', 'Para cantar más fuerte', 'Para cambiar el tono', 'Para que el líder descanse'], 'Los finales desordenados se oyen como ruido; juntos suenan a un solo grupo.'),
          ],
          reflect: [],
          verse: { ref: 'Salmo 19:14', text: 'Sean gratos los dichos de mi boca y la meditación de mi corazón delante de ti, oh Jehová, roca mía, y redentor mío.' },
        },
      },
      {
        title: 'Dinámica y expresión',
        module: 'Interpretación',
        minutes: 6,
        content: "## No todo a la misma intensidad\n- **Estrofas:** voz cercana, casi hablada; cuenta la historia.\n- **Pre-coro:** crece un poco, prepara.\n- **Coro:** voz plena, pero sin gritar.\n- **Puente / adoración:** a veces es más fuerte, a veces es un susurro. Escucha al líder.\n\n**Ejercicio:** canta el coro de una canción que conozcas en 3 niveles (suave, medio, fuerte) sin cambiar la afinación ni el tempo.\n\n> La emoción se transmite con contraste, no con volumen constante.",
        extras: {
          practice: [ex('volumen', 'Oído para el volumen')],
          quiz: [
            q('¿Qué hace que una canción transmita emoción?', ['El contraste entre partes suaves y fuertes', 'Cantar todo al máximo', 'Cantar todo muy suave', 'Añadir muchos adornos'], 'La dinámica crea un camino; sin contraste, todo suena igual.'),
          ],
          reflect: ['Elige una canción del próximo domingo y marca en la letra dónde crece y dónde baja.'],
        },
      },
      {
        title: 'El micrófono también se toca',
        module: 'Escenario',
        minutes: 6,
        content: "1. **Distancia:** a unos 2–5 cm para notas suaves; aléjalo un poco en las notas fuertes para no saturar.\n2. **Ángulo:** canta de frente a la cápsula. Si giras la cabeza, gira el micrófono contigo.\n3. **No tapes la rejilla** con la mano: cambia el sonido y provoca acoples.\n4. **No apuntes al monitor:** el micrófono lo captaría y pitará.\n5. En la prueba de sonido, **canta como cantarás** en el culto (igual de fuerte), no más bajito.\n\n> El técnico de sonido no puede corregir lo que no llega al micrófono.",
        extras: {
          practice: [ex('mezcla-casos', 'Casos de mezcla')],
          quiz: [
            q('En la prueba de sonido, ¿cómo debes cantar?', ['Igual de fuerte que en el culto', 'Más bajito para no molestar', 'Gritando para probar', 'Solo hablando'], 'El técnico ajusta la ganancia con lo que oye: si cantas distinto en el culto, se desajusta.'),
            q('¿Qué pasa si tapas la rejilla del micrófono con la mano?', ['Cambia el sonido y aumentan los acoples', 'Suena más claro', 'No pasa nada', 'Se oye más fuerte sin acoples'], 'Tapar la cápsula altera el patrón polar del micrófono.'),
          ],
          reflect: [],
        },
      },
    ],
  },

  // ── Música ───────────────────────────────────────────────────────────────
  {
    id: 'practica-personal',
    title: 'Cómo practicar y crecer cada semana',
    description: 'Un método sencillo para mejorar en tu instrumento con 20 minutos al día: metas, metrónomo, repetición lenta y registro.',
    category: 'Música',
    level: 'Todos',
    audience: 'Todo el equipo',
    kind: 'text',
    lessons: [
      {
        title: 'Practicar no es tocar lo que ya sabes',
        module: 'Método',
        minutes: 5,
        content: "Tocar canciones que te salen bien es agradable, pero no te hace crecer. **Practicar** es trabajar justo en lo que todavía no sale.\n\n## La regla 20/20\n- **20 minutos al día** valen más que 3 horas el sábado.\n- Divide: 5 de calentamiento, 10 de lo difícil, 5 de tocar por gusto.\n\n## Una sola meta por sesión\nEjemplos: «el cambio de G a Cadd9 sin parar», «el relleno del puente a 80 BPM», «la armonía del coro sin desafinar».\n\n> Lo que practicas lento hoy, te sale tranquilo el domingo.",
        extras: {
          practice: [tool('metro', 'Metrónomo')],
          quiz: [
            q('¿Qué rinde más para mejorar?', ['20 minutos diarios enfocados en lo difícil', '3 horas el sábado tocando lo que sabes', 'Solo tocar en el culto', 'Ver vídeos sin tocar'], 'La práctica corta y diaria, enfocada en lo que no sale, es la que crea hábito y progreso.'),
          ],
          reflect: ['¿Qué parte de tu instrumento evitas porque te cuesta? Esa es tu meta de esta semana.'],
          verse: { ref: 'Salmo 33:3', text: 'Cantadle cántico nuevo; hacedlo bien, tañendo con júbilo.' },
        },
      },
      {
        title: 'Lento, limpio y luego rápido',
        module: 'Método',
        minutes: 8,
        content: "## La escalera del metrónomo\n1. Busca el tempo en el que el pasaje te sale **perfecto 3 veces seguidas**. Empieza ahí, aunque sea muy lento.\n2. Sube **4 BPM**. Si sale limpio 3 veces, sube otra vez.\n3. Si fallas, baja 8 BPM y vuelve a subir.\n4. Detente cuando llegues al tempo de la canción + 5 BPM: así el domingo tendrás margen.\n\n> Repetir un error 10 veces es practicar el error. Mejor 10 veces lento y bien.\n[bpm:60]",
        extras: {
          practice: [tool('metro', 'Metrónomo'), ex('tempo', 'Tempo (BPM)'), ex('ritmo-tap', 'Toca el ritmo')],
          quiz: [
            q('Si fallas al subir el tempo, ¿qué haces?', ['Bajar unos BPM y volver a subir poco a poco', 'Seguir subiendo', 'Dejarlo para otro día', 'Quitar el metrónomo'], 'Volver a un tempo seguro consolida el movimiento correcto.'),
            q('¿Hasta qué tempo conviene practicar un pasaje?', ['Un poco por encima del tempo real de la canción', 'Exactamente el tempo real', 'Siempre la mitad', 'El más rápido posible'], 'Practicar algo por encima deja margen para los nervios del directo.'),
          ],
          reflect: [],
        },
      },
      {
        title: 'Grábate y escúchate',
        module: 'Evaluar',
        minutes: 6,
        content: "Lo que oyes mientras tocas no es lo que oye la congregación.\n\n1. Grábate con el móvil tocando una canción del repertorio con la pista o el metrónomo.\n2. Escucha al día siguiente, con oídos frescos, y anota **una cosa buena y una a mejorar**.\n3. Compara con la grabación original: ¿estás en el mismo tempo? ¿los cambios caen en el 1?\n\n**Truco:** en LivePads puedes poner la pista original y tocar encima; ralentiza la canción para sacar los pasajes difíciles.",
        extras: {
          practice: [tool('chords', 'Detectar acordes')],
          quiz: [
            q('¿Por qué conviene escuchar tu grabación al día siguiente?', ['Con oídos frescos notas mejor lo que hay que mejorar', 'Porque suena mejor', 'Para borrar los errores', 'No hace falta escucharla'], 'Al rato de tocar el oído está acostumbrado; al día siguiente escuchas como público.'),
          ],
          reflect: [],
        },
      },
      {
        title: 'Tu plan de 4 semanas',
        module: 'Evaluar',
        minutes: 6,
        content: "## Semana a semana\n- **Semana 1 · Oído:** 5 minutos diarios de ejercicios de intervalos y acordes en Aprender.\n- **Semana 2 · Ritmo:** metrónomo en el 2 y el 4; ejercicios de Subdivisión y Toca el ritmo.\n- **Semana 3 · Armonía:** campo armónico y grados en 3 tonos que use tu iglesia.\n- **Semana 4 · Repertorio:** las canciones del mes, con la escalera del metrónomo en los pasajes difíciles.\n\nAl final, **grábate** otra vez con la misma canción que la semana 1. La diferencia te animará.\n\n> La constancia vence al talento que no practica.",
        extras: {
          practice: [ex('intervalos', 'Intervalos'), ex('subdivision', 'Subdivisión'), ex('campo-armonico', 'Campo armónico'), guide('campo', 'Guía del campo armónico')],
          quiz: [
            q('Para medir tu progreso al final del mes, ¿qué haces?', ['Grabarte con la misma canción que la semana 1 y comparar', 'Preguntar si mejoraste', 'Tocar más rápido', 'Nada'], 'Comparar dos grabaciones iguales muestra el avance de forma objetiva.'),
          ],
          reflect: ['Escribe tu meta del mes en Mis notas y vuelve a leerla cada domingo.'],
          verse: { ref: 'Colosenses 3:23', text: 'Y todo lo que hagáis, hacedlo de corazón, como para el Señor y no para los hombres;' },
        },
      },
    ],
  },
  {
    id: 'guitarra-ambiental',
    title: 'Guitarra eléctrica ambiental',
    description: 'Swells, delay, reverb y notas largas: cómo crear atmósfera con la eléctrica sin tapar a la voz ni al teclado.',
    category: 'Música',
    level: 'Intermedio',
    audience: 'Guitarristas',
    kind: 'text',
    lessons: [
      {
        title: 'El papel de la eléctrica',
        module: 'Concepto',
        minutes: 5,
        content: "En un equipo con acústica y teclado, la eléctrica rara vez rasguea acordes completos. Su trabajo es **pintar el fondo** y añadir melodías cortas.\n\n- **Registro:** arriba del teclado y de la acústica (trastes 7 a 15, cuerdas 1 a 3).\n- **Menos notas:** dos o tres notas del acorde bastan; muchas veces una sola.\n- **Espacio:** si la voz canta, tú sostienes; cuando la voz respira, tú respondes.\n\n> La mejor parte de guitarra a veces es la que casi no se nota, pero se extraña si falta.",
        extras: {
          practice: [ex('mastil-guitarra', 'Notas del mástil'), tool('guitar', 'Guitarra y bajo')],
          quiz: [
            q('¿Dónde suele tocar la eléctrica ambiental?', ['En registro alto, por encima de la acústica y el teclado', 'En los graves, con el bajo', 'En el mismo registro que la voz', 'Siempre en cuerdas al aire'], 'Así no compite con la base armónica ni con la voz.'),
          ],
          reflect: [],
        },
      },
      {
        title: 'Swells: notas que aparecen',
        module: 'Técnica',
        minutes: 8,
        content: "## Qué es\nUn *swell* es una nota o acorde que **entra sin ataque**, subiendo el volumen después de pulsar. Suena como un pad.\n\n1. Baja el volumen de la guitarra (o el pedal de volumen) a cero.\n2. Toca la nota o el acorde.\n3. Sube el volumen suavemente en 1 o 2 tiempos.\n4. Con reverb larga, cada swell se funde con el siguiente.\n\n**Ejercicio:** en el acorde de cada compás, haz un swell con la fundamental y la 5ª. Cambia exactamente cuando cambie el acorde.\n[bpm:66]",
        extras: {
          practice: [ex('nota-del-acorde', 'Tu nota en el acorde'), tool('metro', 'Metrónomo')],
          quiz: [
            q('Un swell es…', ['Una nota que entra sin ataque subiendo el volumen', 'Un rasgueo muy rápido', 'Un solo con distorsión', 'Una nota apagada'], 'Se toca con el volumen abajo y se sube después, como un pad.'),
          ],
          reflect: [],
        },
      },
      {
        title: 'Delay con puntillo y reverb',
        module: 'Efectos',
        minutes: 10,
        content: "## Delay a tempo\n- El clásico del worship es el **delay de corchea con puntillo** (3/4 de tiempo). Si la canción va a 72 BPM, el tiempo es: 60000 ÷ 72 × 0,75 ≈ **625 ms**.\n- Repeticiones: 2 o 3 (feedback bajo). Mezcla: 25–35 %.\n- Usa el *tap tempo* al ritmo de la canción o sincronízalo por MIDI.\n\n## Reverb\n- **Hall** o **plate** para canciones lentas; menos reverb en las rápidas.\n- La reverb «shimmer» (con octava) es para momentos concretos, no para toda la canción.\n\n> Si al terminar la canción todavía suenan repeticiones, el delay está demasiado alto.\n[bpm:72]",
        extras: {
          practice: [tool('metro', 'Metrónomo'), ex('tempo', 'Tempo (BPM)')],
          quiz: [
            q('A 60 BPM, ¿cuánto dura un delay de corchea con puntillo?', ['750 ms', '1000 ms', '500 ms', '250 ms'], 'Un tiempo dura 1000 ms y la corchea con puntillo es 3/4 de tiempo: 750 ms.'),
            q('¿Cuántas repeticiones de delay se suelen usar en worship rítmico?', ['Pocas: 2 o 3', 'Infinitas', 'Ninguna', 'Más de 10'], 'Con muchas repeticiones el sonido se embarra y tapa a la voz.'),
          ],
          reflect: [],
        },
      },
      {
        title: 'Melodías cortas y notas guía',
        module: 'Arreglos',
        minutes: 8,
        content: "## Hooks (motivos)\nMuchas canciones tienen una melodía instrumental breve que se repite en la intro y entre coros. Apréndela de la grabación: suele usar 3 o 4 notas.\n\n## Notas guía\nCuando no hay motivo, toca la **3ª de cada acorde** en registro alto: une los acordes y da dirección sin estorbar.\n\n1. Progresión I–V–vi–IV en G: G – D – Em – C.\n2. Las 3ªs son: Si – Fa# – Sol – Mi. Tócalas con swells.\n3. Busca digitaciones cercanas en las cuerdas 2 y 3.\n\n**Práctica:** saca el motivo de una canción del repertorio con la pista original a menor velocidad.",
        extras: {
          practice: [ex('nota-del-acorde', 'Tu nota en el acorde'), ex('encuentra-traste', 'Encuentra la nota'), guide('campo', 'Campo armónico')],
          quiz: [
            q('¿Cuál es la 3ª del acorde de D (Re mayor)?', ['Fa# (F#)', 'La (A)', 'Re (D)', 'Sol (G)'], 'D – F# – A: la 3ª mayor de Re es Fa#.'),
            q('¿Para qué sirve tocar las 3ªs de cada acorde?', ['Para unir los acordes con una línea que da dirección', 'Para cambiar el tono', 'Para tapar a la voz', 'Para afinar la guitarra'], 'Las 3ªs definen cada acorde y se mueven poco entre ellos: forman una línea suave.'),
          ],
          reflect: [],
        },
      },
    ],
  },

  // ── Ministerio ───────────────────────────────────────────────────────────
  {
    id: 'adoracion-biblica',
    title: 'Fundamentos bíblicos de la adoración',
    description: 'Qué dice la Biblia sobre adorar: del tabernáculo a Jesús, la adoración como estilo de vida y la iglesia que canta junta.',
    category: 'Ministerio',
    level: 'Todos',
    audience: 'Todo el equipo',
    kind: 'text',
    lessons: [
      {
        title: '¿Qué es adorar?',
        module: 'Fundamentos',
        minutes: 8,
        content: "Adorar es **reconocer y responder** a quién es Dios. La palabra hebrea *shachah* y la griega *proskuneo* hablan de inclinarse: el adorador reconoce que Dios es más grande.\n\n## Tres ideas clave\n- **Dios es el centro:** la adoración empieza en Él, no en nuestra emoción ni en la música.\n- **Es respuesta:** adoramos porque Él se reveló y actuó primero (creación, redención).\n- **Es de todo el ser:** mente, corazón, cuerpo y voluntad.\n\n> La música es una forma de adorar, pero no es la adoración entera.\n\n[enlace:https://www.gotquestions.org/Espanol/teologia-de-adoracion.html|Leer: ¿Qué es una teología bíblica de adoración?]",
        extras: {
          practice: [guide('versiculos', 'Adoración en la Biblia')],
          quiz: [
            q('Según la Biblia, la adoración empieza en…', ['Quién es Dios y lo que ha hecho', 'Nuestra emoción', 'La calidad de la música', 'El estilo de las canciones'], 'Adorar es responder a la revelación de Dios; Él es el centro.'),
            q('Las palabras bíblicas para adorar hablan de…', ['Inclinarse ante alguien más grande', 'Cantar fuerte', 'Tocar instrumentos', 'Reunirse los domingos'], 'Shachah y proskuneo describen postrarse o inclinarse en reverencia.'),
          ],
          reflect: ['Si mañana no hubiera música en tu iglesia, ¿cómo seguirías adorando?'],
          verse: { ref: 'Salmo 95:6', text: 'Venid, adoremos y postrémonos; arrodillémonos delante de Jehová nuestro Hacedor.' },
        },
      },
      {
        title: 'La música en el Antiguo Testamento',
        module: 'Historia',
        minutes: 8,
        content: "- **Moisés y María** cantan tras cruzar el mar (Éxodo 15): la primera canción de la Biblia celebra la salvación.\n- **David** organiza a los levitas en turnos de músicos y cantores (1 Crónicas 15–16 y 25). Había formación, preparación y dirección.\n- **Los Salmos** son el himnario de Israel: alabanza, lamento, confesión, acción de gracias. Todo cabe delante de Dios.\n\n## Lecciones para el equipo\n1. La música en el culto era un **servicio organizado**, no improvisado.\n2. Los músicos eran **entendidos** en su oficio: la excelencia era parte del servicio.\n3. Cantaban la **verdad** de lo que Dios había hecho.",
        extras: {
          practice: [],
          quiz: [
            q('¿Quién organizó a los levitas como músicos y cantores?', ['David', 'Moisés', 'Salomón', 'Elías'], '1 Crónicas 15–16 y 25 describen esa organización.'),
            q('¿Qué nos enseñan los Salmos sobre la adoración?', ['Que alabanza, lamento y confesión caben delante de Dios', 'Que solo se canta cuando estamos alegres', 'Que la música debe ser lenta', 'Que solo los sacerdotes adoran'], 'Los Salmos incluyen toda la gama de emociones dirigidas a Dios.'),
          ],
          reflect: ['¿Tu repertorio deja espacio para el lamento y la confesión, o solo para la celebración?'],
          verse: { ref: '1 Crónicas 15:22', text: 'Y Quenanías, principal de los levitas en la música, fue puesto para dirigir el canto, porque era entendido en ello.' },
        },
      },
      {
        title: 'En espíritu y en verdad',
        module: 'Jesús y la adoración',
        minutes: 8,
        content: "En Juan 4, una mujer samaritana pregunta **dónde** se debe adorar. Jesús cambia la pregunta a **cómo**.\n\n- **En espíritu:** desde dentro, con un corazón vivo por el Espíritu Santo; no depende del lugar ni del ritual.\n- **En verdad:** conforme a quién es Dios revelado en Jesús y en Su Palabra; no a nuestra imaginación.\n\n## Aplicación\n- Una canción con mucha emoción pero con letra falsa no es adoración en verdad.\n- Una letra correcta cantada sin corazón tampoco es adoración en espíritu.\n- Revisa las letras: ¿dicen la verdad sobre Dios?\n\n[enlace:https://www.gotquestions.org/Espanol/adoracion-espiritu-verdad.html|Leer: Adorar en espíritu y en verdad]",
        extras: {
          practice: [],
          quiz: [
            q('En Juan 4, Jesús enseña que lo importante de la adoración es…', ['Cómo se adora (en espíritu y en verdad)', 'El lugar donde se adora', 'El tipo de instrumentos', 'La hora del día'], 'Jesús lleva la conversación del dónde al cómo.'),
            q('Adorar «en verdad» significa…', ['Conforme a quién es Dios revelado en Su Palabra', 'Con mucha sinceridad emocional solamente', 'Sin instrumentos', 'Con canciones antiguas'], 'La verdad es la revelación de Dios, no nuestras ideas sobre Él.'),
          ],
          reflect: ['Elige una canción de tu repertorio y comprueba cada frase con la Biblia.'],
          verse: { ref: 'Juan 4:23', text: 'Mas la hora viene, y ahora es, cuando los verdaderos adoradores adorarán al Padre en espíritu y en verdad; porque también el Padre tales adoradores busca que le adoren.' },
        },
      },
      {
        title: 'Adoración como estilo de vida',
        module: 'Jesús y la adoración',
        minutes: 6,
        content: "Pablo llama a toda la vida **culto racional** (Romanos 12:1): el cuerpo entero, cada día, ofrecido a Dios.\n\n- El lunes en el trabajo también es adoración.\n- Cómo tratas al equipo en el ensayo también es adoración.\n- La integridad fuera del escenario da credibilidad a lo que cantas en él.\n\n> Lo que cantamos el domingo debería ser el resumen de cómo vivimos la semana.",
        extras: {
          practice: [],
          quiz: [
            q('Según Romanos 12:1, el culto racional es…', ['Presentar toda la vida como sacrificio vivo a Dios', 'Solo el tiempo de alabanza', 'Una reunión especial', 'Saber teología'], 'Pablo describe la entrega de todo el ser como el culto verdadero.'),
          ],
          reflect: ['¿Hay alguna área de tu semana que no estás ofreciendo a Dios como adoración?'],
          verse: { ref: 'Romanos 12:1', text: 'Así que, hermanos, os ruego por las misericordias de Dios, que presentéis vuestros cuerpos en sacrificio vivo, santo, agradable a Dios, que es vuestro culto racional.' },
        },
      },
      {
        title: 'La iglesia que canta junta',
        module: 'La congregación',
        minutes: 8,
        content: "Cantar juntos no es solo expresión personal: es **enseñarnos y animarnos** unos a otros (Colosenses 3:16).\n\n## Lo que significa para el equipo\n1. **El protagonista es la congregación cantando**, no la banda tocando.\n2. Elige **tonos cantables** para la mayoría (muchas melodías van bien entre La grave y Re agudo).\n3. Canciones con **letras ricas** en verdad bíblica: la gente se lleva a casa lo que canta.\n4. Si la congregación deja de cantar, algo hay que ajustar: el tono, el volumen o la canción.\n\n> El mejor sonido del domingo es el de la iglesia cantando.",
        extras: {
          practice: [ex('transposicion', 'Transposición')],
          quiz: [
            q('Según Colosenses 3:16, al cantar juntos nos…', ['Enseñamos y exhortamos unos a otros', 'Lucimos ante los demás', 'Entretenemos', 'Preparamos para el sermón solamente'], 'El canto congregacional tiene una función de enseñanza mutua.'),
            q('Si la congregación deja de cantar, ¿qué conviene revisar?', ['El tono, el volumen o la elección de la canción', 'Nada: es su problema', 'Subir más la banda', 'Añadir más canciones nuevas'], 'El objetivo es que la iglesia cante; si no lo hace, el equipo ajusta.'),
          ],
          reflect: ['¿Escuchas a la congregación cuando diriges o tocas? ¿Qué oyes?'],
          verse: { ref: 'Colosenses 3:16', text: 'La palabra de Cristo more en abundancia en vosotros, enseñándoos y exhortándoos unos a otros en toda sabiduría, cantando con gracia en vuestros corazones al Señor con salmos e himnos y cánticos espirituales.' },
        },
      },
    ],
  },
  {
    id: 'caracter-adorador',
    title: 'El carácter del adorador',
    description: 'Devocional de 5 días para el equipo: humildad, servicio, santidad, unidad y fidelidad en lo poco.',
    category: 'Ministerio',
    level: 'Todos',
    audience: 'Todo el equipo',
    kind: 'text',
    lessons: [
      {
        title: 'Día 1 · Humildad: que Él crezca',
        module: 'Devocional',
        minutes: 5,
        content: "Juan el Bautista tenía seguidores, fama y un ministerio con fruto. Cuando llegó Jesús dijo: «Es necesario que él crezca, pero que yo mengüe».\n\nEn el escenario hay luces, micrófonos y miradas. Es fácil confundir el lugar visible con un lugar importante.\n\n## Para hoy\n- Antes de tocar, ora: «Señor, que te vean a ti».\n- Celebra cuando otro del equipo hace bien su parte.\n- Recibe una corrección sin defenderte.",
        extras: {
          practice: [],
          quiz: [],
          reflect: ['¿Qué te cuesta más: no ser visto o ser corregido?', '¿A quién del equipo puedes animar esta semana?'],
          verse: { ref: 'Juan 3:30', text: 'Es necesario que él crezca, pero que yo mengüe.' },
        },
      },
      {
        title: 'Día 2 · Servicio: el don es para otros',
        module: 'Devocional',
        minutes: 5,
        content: "Tu talento no es tuyo para exhibirlo: es un encargo para servir a la iglesia.\n\nServir es llegar puntual, tener las canciones preparadas, cargar cables, tocar menos si la canción lo pide y estar disponible cuando falta alguien.\n\n## Para hoy\n- Pregunta al líder o al técnico: «¿En qué puedo ayudar?».\n- Toca pensando en la congregación, no en lucirte.",
        extras: {
          practice: [guide('checklists', 'Listas de verificación')],
          quiz: [],
          reflect: ['¿Tu forma de tocar sirve a la congregación o llama la atención sobre ti?'],
          verse: { ref: '1 Pedro 4:10', text: 'Cada uno según el don que ha recibido, minístrelo a los otros, como buenos administradores de la multiforme gracia de Dios.' },
        },
      },
      {
        title: 'Día 3 · Santidad: un corazón íntegro',
        module: 'Devocional',
        minutes: 5,
        content: "Dios no busca primero buenos músicos, sino corazones rendidos. David, el gran músico de Israel, escribió el Salmo 51 después de su pecado: lo que Dios valora es un corazón quebrantado.\n\n## Para hoy\n- Dedica tiempo a solas con Dios antes de dedicarlo al instrumento.\n- Si hay algo que confesar o reconciliar, hazlo antes del domingo.\n\n> La unción no sustituye a la integridad.",
        extras: {
          practice: [],
          quiz: [],
          reflect: ['¿Hay algo que deberías arreglar con Dios o con alguien antes de subir al escenario?'],
          verse: { ref: 'Salmo 51:17', text: 'Los sacrificios de Dios son el espíritu quebrantado; al corazón contrito y humillado no despreciarás tú, oh Dios.' },
        },
      },
      {
        title: 'Día 4 · Unidad: un solo sonido',
        module: 'Devocional',
        minutes: 5,
        content: "Un equipo de alabanza es una pequeña iglesia dentro de la iglesia. Los celos, las críticas y los grupos cerrados se oyen, aunque nadie lo diga.\n\n## Para hoy\n- Habla bien de tus compañeros cuando no están.\n- Si tienes una queja, díla en privado y con amor, a la persona indicada.\n- Oren juntos antes de ensayar, no solo antes del culto.\n\n> La armonía musical empieza por la armonía entre hermanos.",
        extras: {
          practice: [],
          quiz: [],
          reflect: ['¿Hay alguna relación en el equipo que necesita reconciliación?'],
          verse: { ref: 'Salmo 133:1', text: '¡Mirad cuán bueno y cuán delicioso es habitar los hermanos juntos en armonía!' },
        },
      },
      {
        title: 'Día 5 · Fidelidad en lo poco',
        module: 'Devocional',
        minutes: 5,
        content: "Los ensayos de entre semana, las canciones que nadie aplaude, los domingos con poca gente: ahí se forma el carácter.\n\nDios mira la fidelidad más que la plataforma. El que es fiel con una pandereta en un culto pequeño es fiel con un escenario grande.\n\n## Para hoy\n- Prepárate igual para un culto pequeño que para uno grande.\n- Cumple lo que prometiste al equipo, aunque nadie lo note.",
        extras: {
          practice: [],
          quiz: [],
          reflect: ['¿Te preparas igual cuando el culto es pequeño?', '¿Qué compromiso con el equipo has descuidado?'],
          verse: { ref: 'Lucas 16:10', text: 'El que es fiel en lo muy poco, también en lo más es fiel; y el que en lo muy poco es injusto, también en lo más es injusto.' },
        },
      },
    ],
  },
  {
    id: 'dirigir-congregacion',
    title: 'Dirigir a la congregación',
    description: 'Elegir canciones y tonos, unir una canción con otra, hablar lo justo, dar señales al equipo y reaccionar cuando algo falla.',
    category: 'Ministerio',
    level: 'Intermedio',
    audience: 'Líderes de alabanza',
    kind: 'text',
    lessons: [
      {
        title: 'Elegir el repertorio',
        module: 'Preparación',
        minutes: 8,
        content: "## Preguntas para cada canción\n1. **¿Es verdad?** ¿La letra dice algo fiel a la Biblia?\n2. **¿Es cantable?** ¿La congregación la conoce o puede aprenderla rápido?\n3. **¿Encaja?** ¿Con el sermón, la época del año o el momento del culto?\n\n## Un recorrido\nUna forma común: **llamado** (alegre, de invitación) → **proclamación** (quién es Dios) → **respuesta** (entrega, oración).\n\n- No más de **una canción nueva** por domingo; repítela varias semanas.\n- Revisa los **tempos y tonos** juntos para que el recorrido fluya.\n\nEn LivePads, el repertorio del domingo se arma en la biblioteca y se comparte con el equipo al instante.",
        extras: {
          practice: [ex('transposicion', 'Transposición'), guide('checklists', 'Listas de verificación')],
          quiz: [
            q('¿Cuántas canciones nuevas conviene introducir por domingo?', ['Una como máximo, repitiéndola varias semanas', 'Todas las que se pueda', 'Tres', 'Ninguna, nunca'], 'La congregación necesita repetir para aprender y poder cantar con libertad.'),
            q('La primera pregunta para elegir una canción es…', ['¿Su letra es fiel a la Biblia?', '¿Está de moda?', '¿Es difícil de tocar?', '¿Es larga?'], 'Lo que cantamos enseña; la verdad va primero.'),
          ],
          reflect: ['Mira tu último repertorio: ¿tenía un recorrido o eran canciones sueltas?'],
        },
      },
      {
        title: 'Tonos que la iglesia puede cantar',
        module: 'Preparación',
        minutes: 8,
        content: "El tono de la grabación es el tono del cantante profesional, no el de tu congregación.\n\n## Regla práctica\n- La mayoría canta cómoda entre **La (A) grave y Re (D) agudo**; las notas más altas, como Mi (E), solo de paso.\n- Busca la **nota más alta** de la melodía y transporta para que quede cerca de Re.\n- Si diriges con voz grave o aguda, piensa primero en la congregación y luego en ti; puedes cantar una octava distinta.\n\n**En la app:** cambia el tono de la canción y la pista se transporta; los acordes se reescriben solos.",
        extras: {
          practice: [ex('transposicion', 'Transposición'), ex('armaduras', 'Armaduras y relativas'), tool('transpose', 'Transponer')],
          quiz: [
            q('¿Qué referencia ayuda a elegir un tono congregacional?', ['La nota más alta de la melodía, cerca de Re (D)', 'El tono de la grabación siempre', 'El tono más agudo posible', 'El que le guste al baterista'], 'Si la nota más alta queda en un rango cómodo, la mayoría podrá cantar.'),
            q('Una canción tiene su nota más alta en Fa# y la congregación no llega. Si bajas 2 semitonos, la nota más alta será…', ['Mi (E)', 'Re (D)', 'Sol (G)', 'Fa (F)'], 'Fa# − 2 semitonos = Mi.'),
          ],
          reflect: [],
        },
      },
      {
        title: 'Transiciones entre canciones',
        module: 'Durante el culto',
        minutes: 10,
        content: "Los silencios largos y los cambios bruscos sacan a la gente del momento. Una buena transición se **ensaya**.\n\n## Tres formas\n1. **Mismo tono:** termina una y el pad o el piano sostiene el acorde; la siguiente entra sin parar.\n2. **Tono vecino:** si la siguiente está en el **IV o el V** del tono actual, toca el acorde nuevo como puente (por ejemplo de G a C).\n3. **Corte con propósito:** final claro, una frase breve o un versículo, y cuenta de entrada.\n\n## Tempo\nSi la siguiente es más rápida, que la batería marque el nuevo tempo con el hi-hat **antes** de entrar.\n\n> Pon el orden, los tonos y cómo se une cada canción en el setlist, para que todo el equipo lo vea.",
        extras: {
          practice: [ex('cadencias', 'Cadencias'), ex('grado-acorde', 'Grado del acorde'), tool('pad', 'Pads')],
          quiz: [
            q('De una canción en G a otra en C, ¿por qué es fácil enlazar?', ['Porque C es el IV de G: es un acorde vecino', 'Porque son el mismo tono', 'Porque C es más agudo', 'No es fácil'], 'Los grados IV y V están muy cerca del tono: el cambio se oye natural.'),
            q('Si la siguiente canción es más rápida, ¿qué ayuda?', ['Que la batería marque el nuevo tempo antes de entrar', 'Empezar sin cuenta', 'Que cada uno elija el tempo', 'Parar el culto'], 'Con el pulso nuevo a la vista, todos entran juntos.'),
          ],
          reflect: [],
        },
      },
      {
        title: 'Hablar lo justo',
        module: 'Durante el culto',
        minutes: 6,
        content: "Las palabras del líder pueden **abrir** el corazón o **interrumpir** el momento.\n\n- Prepara lo que dirás; no improvises sermones.\n- Usa frases cortas: un versículo, una invitación concreta («Cantemos esto como oración»).\n- Habla **sobre la música** (el pad o el piano sostiene) para no dejar silencios incómodos.\n- No expliques lo evidente ni presiones emociones («¡No los oigo!»).\n\n> Una frase bien elegida vale más que cinco minutos de improvisación.",
        extras: {
          practice: [guide('versiculos', 'Versículos para leer')],
          quiz: [
            q('¿Qué es mejor entre canción y canción?', ['Una frase breve preparada, sobre un pad', 'Un sermón improvisado', 'Silencio largo mientras se afina', 'Pedir que griten más'], 'Lo breve y preparado guía sin interrumpir.'),
          ],
          reflect: ['Escribe una frase de transición para cada canción del próximo domingo.'],
        },
      },
      {
        title: 'Señales al equipo y cuando algo falla',
        module: 'Equipo',
        minutes: 8,
        content: "## Señales claras\n- **Números con los dedos:** el grado del acorde al que se va (4 = IV).\n- **Puño cerrado:** final o corte. **Mano plana bajando:** menos volumen.\n- **Dedo índice girando:** repetir la sección. **Palma arriba subiendo:** crecer.\n- Pacten las señales en el ensayo y úsenlas siempre igual.\n\n## Si algo falla\n1. **No te detengas** salvo que sea imposible seguir; la congregación casi nunca nota el error.\n2. Vuelve a un lugar seguro: el coro o el acorde I.\n3. Si el tono se perdió, el teclado o la guitarra da el acorde y todos se suman.\n4. Después del culto, habla del error con calma y con solución.",
        extras: {
          practice: [ex('senas-numeros', 'Señas de números'), ex('grado-acorde', 'Grado del acorde')],
          quiz: [
            q('Con señas de números, en el tono de G el líder muestra 4 dedos. ¿A qué acorde van?', ['C', 'D', 'Em', 'G'], 'El IV de G es C.'),
            q('Si alguien se equivoca en medio de una canción, lo mejor suele ser…', ['Seguir y volver a un lugar seguro, como el coro', 'Parar y empezar de nuevo', 'Señalar al que se equivocó', 'Cambiar de canción'], 'La congregación rara vez nota el error si el equipo sigue con calma.'),
          ],
          reflect: [],
          verse: { ref: '1 Corintios 14:40', text: 'pero hágase todo decentemente y con orden.' },
        },
      },
    ],
  },
  {
    id: 'ensayos-eficaces',
    title: 'Ensayos que rinden',
    description: 'Llega preparado, aprovecha cada minuto del ensayo con un mapa de la canción y termina con todo claro para el domingo.',
    category: 'Ministerio',
    level: 'Todos',
    audience: 'Todo el equipo',
    kind: 'text',
    lessons: [
      {
        title: 'El ensayo empieza en casa',
        module: 'Antes',
        minutes: 5,
        content: "El ensayo no es para **aprender** las canciones, sino para **unirlas** como equipo.\n\n## Antes de llegar\n1. Escucha las canciones con su estructura en la mano.\n2. Toca tu parte con la pista original o el metrónomo, en el tono del domingo.\n3. Anota tus dudas concretas («¿el puente se repite 2 o 4 veces?»).\n\n> Si cada uno trae su parte, el ensayo se dedica a lo que solo se puede hacer juntos.",
        extras: {
          practice: [tool('metro', 'Metrónomo'), guide('checklists', 'Lista antes del ensayo')],
          quiz: [
            q('¿Para qué sirve el ensayo?', ['Para unir las partes como equipo', 'Para aprender las canciones desde cero', 'Para elegir el repertorio', 'Para afinar los instrumentos'], 'Las partes se aprenden en casa; el ensayo es para sonar juntos.'),
          ],
          reflect: [],
        },
      },
      {
        title: 'El mapa de la canción',
        module: 'Durante',
        minutes: 8,
        content: "Antes de tocar, que todos tengan el **mismo mapa**: el orden de las secciones y cómo se toca cada una.\n\n## Ejemplo\nIntro (4 compases, solo piano) → Estrofa 1 (baja) → Pre-coro → Coro → Estrofa 2 (entra batería) → Coro x2 → Puente x4 (crece) → Coro → Final (corte).\n\n- Nombren las secciones igual (estrofa, pre-coro, coro, puente, tag, final).\n- Marquen las **dinámicas** de cada parte.\n- En LivePads, las secciones de la canción se ven en la línea de tiempo y en el Companion.",
        extras: {
          practice: [ex('compas', 'Compás'), ex('dictado-ritmico', 'Dictado rítmico')],
          quiz: [
            q('¿Qué es el mapa de la canción?', ['El orden de las secciones y cómo se toca cada una', 'La partitura completa', 'La letra', 'El tono'], 'Con un mismo mapa, todos saben qué viene y cómo suena.'),
          ],
          reflect: [],
        },
      },
      {
        title: 'Un ensayo de 90 minutos',
        module: 'Durante',
        minutes: 8,
        content: "## Propuesta\n- **0–10:** llegar, conectar, afinar y prueba rápida de monitores.\n- **10–15:** oración y el propósito del domingo.\n- **15–65:** canciones. Primero la **nueva** o la más difícil, mientras todos están frescos. Trabajen **las partes que fallan**, no la canción entera una y otra vez.\n- **65–80:** el repertorio completo de corrido, con transiciones, como el domingo.\n- **80–90:** anotar cambios, confirmar horarios y orar.\n\n> Parar para corregir está bien; parar para conversar se come el ensayo.",
        extras: {
          practice: [guide('checklists', 'Listas de verificación')],
          quiz: [
            q('¿Qué canción conviene ensayar primero?', ['La nueva o la más difícil', 'La que todos conocen', 'La última del repertorio', 'Da igual'], 'Al principio el equipo está más fresco y concentrado.'),
            q('¿Para qué sirve tocar el repertorio completo de corrido?', ['Para practicar las transiciones como el domingo', 'Para terminar antes', 'Para cansar a la banda', 'No sirve'], 'Las transiciones solo se ensayan tocando seguido.'),
          ],
          reflect: [],
        },
      },
      {
        title: 'Cerrar bien y aprender del domingo',
        module: 'Después',
        minutes: 5,
        content: "## Al terminar el ensayo\n- Repasa en voz alta los cambios acordados.\n- Confirma la hora de llegada y la prueba de sonido.\n\n## Después del domingo\nUna conversación breve (10 minutos) con tres preguntas:\n1. ¿Qué salió bien?\n2. ¿Qué podemos mejorar?\n3. ¿Qué haremos distinto la próxima vez?\n\nSin culpables: se habla de **la música**, no de las personas.\n\n> Los equipos que evalúan con amor crecen más rápido.",
        extras: {
          practice: [],
          quiz: [
            q('En la evaluación después del domingo se habla de…', ['La música y cómo mejorarla, sin buscar culpables', 'Los errores de cada persona', 'Solo lo que salió mal', 'Nada: no hace falta evaluar'], 'Hablar de la música con soluciones mantiene al equipo unido y creciendo.'),
          ],
          reflect: ['¿Qué pregunta añadirías a la evaluación de tu equipo?'],
          verse: { ref: 'Filipenses 2:3', text: 'Nada hagáis por contienda o por vanidad; antes bien con humildad, estimando cada uno a los demás como superiores a él mismo;' },
        },
      },
    ],
  },

  // ── Audio ────────────────────────────────────────────────────────────────
  {
    id: 'monitoreo-inears',
    title: 'In-ears y monitoreo personal',
    description: 'Pasar de monitores de piso a in-ears: mezcla personal, click y guía, cuidado del oído y solución de problemas comunes.',
    category: 'Audio',
    level: 'Principiante',
    audience: 'Músicos y sonido',
    kind: 'text',
    lessons: [
      {
        title: '¿Por qué in-ears?',
        module: 'Fundamentos',
        minutes: 6,
        content: "## Ventajas\n- **Menos volumen en el escenario:** la mezcla de la sala queda más limpia.\n- **Menos acoples:** no hay altavoces apuntando a los micrófonos.\n- **Cada músico con su mezcla:** oye lo que necesita.\n- **Protección auditiva:** bien usados, a volumen moderado, cuidan el oído.\n- **Click y guía** solo para el equipo, sin que lo oiga la congregación.\n\n## Lo que cambia\nAl aislarte, dejas de oír la sala. Se compensa con un poco de micrófono **ambiente** en la mezcla.",
        extras: {
          practice: [ex('mezcla-casos', 'Casos de mezcla')],
          quiz: [
            q('¿Qué ventaja tienen los in-ears para la mezcla de la sala?', ['Hay menos volumen en el escenario y la sala suena más limpia', 'La sala suena más fuerte', 'No hace falta consola', 'Los músicos no necesitan mezcla'], 'Sin monitores de piso a todo volumen, el técnico controla mejor el sonido de la sala.'),
            q('Si con in-ears te sientes aislado de la congregación, ¿qué ayuda?', ['Añadir micrófonos ambiente a tu mezcla', 'Quitarte un auricular', 'Subir todo al máximo', 'Usar solo el click'], 'Los micrófonos ambiente devuelven la sensación de sala sin perder control.'),
          ],
          reflect: [],
        },
      },
      {
        title: 'Tu mezcla personal',
        module: 'Mezcla',
        minutes: 8,
        content: "## Empieza vacío\n1. Pon todo a cero.\n2. Sube **lo que te da el tiempo** (click o batería y bajo).\n3. Sube **tu instrumento o tu voz**, un poco por encima.\n4. Añade **la voz principal**, para saber dónde va la canción.\n5. Lo demás, solo si lo necesitas.\n\n## Por instrumento\n- **Voz:** su voz, la voz principal, el piano o la guitarra de referencia.\n- **Batería:** click, bajo, voz guía.\n- **Bajo:** bombo, su bajo, guía.\n- **Teclado y guitarra:** su instrumento, la voz y la base rítmica.\n\n> Si no lo necesitas para tocar bien, no lo pongas.",
        extras: {
          practice: [ex('volumen', 'Oído para el volumen'), ex('frecuencias', 'Frecuencias')],
          quiz: [
            q('Al armar tu mezcla de in-ears, ¿por dónde empiezas?', ['Por lo que te da el tiempo: click o batería y bajo', 'Por todo a la vez', 'Por la reverb', 'Por los coros'], 'Primero el pulso, después tu parte y luego la guía.'),
            q('¿Qué suele necesitar el bajista en su mezcla?', ['Bombo, su bajo y la guía', 'Solo los coros', 'Todo al máximo', 'Solo la guitarra eléctrica'], 'El bajo se une con el bombo para formar la base rítmica.'),
          ],
          reflect: [],
        },
      },
      {
        title: 'Click y guía',
        module: 'Mezcla',
        minutes: 6,
        content: "- **Click:** el metrónomo, solo para el equipo. Mantiene el tempo y permite usar pistas.\n- **Guía:** una voz grabada que anuncia la sección («Coro», «Puente», «Final») un compás antes.\n\n## Buenas prácticas\n1. Volumen del click **justo para oírlo**, no más.\n2. Ensaya **siempre** con click si lo usarás el domingo.\n3. El líder puede mandar el click solo al baterista si el resto aún no está acostumbrado.\n\nLivePads reproduce pistas, click y secciones; en el Companion cada músico ve la letra y la sección actual.\n[bpm:76]",
        extras: {
          practice: [tool('metro', 'Metrónomo'), ex('subdivision', 'Subdivisión'), ex('ritmo-tap', 'Toca el ritmo')],
          quiz: [
            q('¿Qué hace la guía en una pista?', ['Anuncia la siguiente sección un compás antes', 'Marca el tempo', 'Afina a los cantantes', 'Sustituye al líder'], 'La guía dice «Coro», «Puente», etc., para que nadie se pierda.'),
          ],
          reflect: [],
        },
      },
      {
        title: 'Cuida tus oídos',
        module: 'Salud',
        minutes: 6,
        content: "El oído dañado **no se recupera**. Un músico de iglesia toca muchas horas al año.\n\n- **Volumen moderado:** si después del culto oyes un pitido o todo suena «apagado», estuvo demasiado alto.\n- **Buen sellado:** con las almohadillas adecuadas, los in-ears aíslan del ruido y no necesitas subirlos tanto.\n- **Subir poco a poco:** empieza bajo y sube hasta oír claro, no al revés.\n- **Descansos:** quítatelos entre ensayo y culto.\n- **Higiene:** limpia las almohadillas y no los compartas sin limpiarlos.\n\n> Si tienes que subirlos cada semana un poco más, haz una pausa y revisa tu audición.",
        extras: {
          practice: [],
          quiz: [
            q('Si después del culto oyes un pitido en los oídos, significa que…', ['El volumen estuvo demasiado alto', 'Los in-ears son buenos', 'Es normal y no importa', 'Hay que subir más el click'], 'El zumbido temporal es una señal de sobreexposición al ruido.'),
            q('¿Por qué es importante un buen sellado de los in-ears?', ['Aísla el ruido y no necesitas tanto volumen', 'Suena más agudo', 'Para que no se caigan solamente', 'No importa'], 'Con mal sellado, compensas subiendo volumen y castigas al oído.'),
          ],
          reflect: [],
        },
      },
    ],
  },
];
