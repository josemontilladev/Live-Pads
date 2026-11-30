// Cursos interactivos (lectura de partituras, lectura rítmica, tablaturas, cifrado/CAGED), portados tal
// cual desde lib/screens/learn/icourse_data.dart + icourse_model.dart (GI Setlist, Flutter).
// Solo datos: no renderiza nada. Generado a partir del código Dart; no editar el texto a mano.
//
// Estructura: curso → unidades → lecciones → pasos (un paso por pantalla).
//
//   ICOURSES = [{
//     id: string,            // 'lectura' | …
//     title: string,
//     subtitle: string,
//     icon: string,          // nombre del icono Lucide (camelCase de Flutter, p. ej. 'fileMusic')
//     color: string,         // '#RRGGBB' (Color(0xFFRRGGBB) en Dart, alfa siempre FF)
//     template: number,      // plantilla de portada (por defecto 1 en Dart)
//     units: [{
//       title: string,
//       desc: string,
//       lessons: [{
//         id: string,        // id estable para guardar el progreso (en Dart: 'icourse.done' = lista de ids)
//         title: string,
//         steps: Step[],
//       }],
//     }],
//   }]
//
// Step (etiquetado por `t`):
//   { t: 'teach', title, body, visual? }
//       body: texto con '\n' como saltos de línea (sin markdown).
//   { t: 'quiz', question, options: string[], answer: number, explain, visual? }
//       answer: índice (base 0) de la opción correcta en `options` (se muestran en este orden).
//       explain: explicación que se muestra tras responder.
//   { t: 'practice', exercise: string, label: string, level: number }
//       exercise: id del ejercicio de la app (p. ej. 'lectura-notas'); level: nivel inicial (por defecto 1).
//
// Visual (etiquetado por `v`); todos son "escuchables" salvo 'pairs':
//   { v: 'staff', midis: number[], chord: boolean, play: boolean }
//       Notas MIDI (60 = Do central) dibujadas en un pentagrama. chord=true → se dibujan apiladas y suenan
//       juntas (piano, ~2.2 s); si no, en secuencia (0.6 s por nota). play=false → solo se dibuja, sin sonido
//       (se usa en los quiz para no "soplar" la respuesta). La clave (sol/fa) la decidía el widget según
//       la altura de las notas.
//   { v: 'keys', pcs: number[], root: number|null, play: number[] }
//       Teclado de piano con las clases de altura `pcs` (0 = Do … 11 = Si) resaltadas; `root` (clase de
//       altura) se marca como raíz; `play` = notas MIDI que suenan en secuencia (0.5 s), puede estar vacío.
//   { v: 'rhythm', events: [{ dur: number, rest: boolean }], bpm: number }
//       Figuras rítmicas. dur en SEMICORCHEAS: 1 = semicorchea, 2 = corchea, 3 = corchea con puntillo,
//       4 = negra, 6 = negra con puntillo, 8 = blanca, 16 = redonda. rest=true = silencio de esa duración.
//       Al sonar: 4 clics de cuenta (el primero acentuado), luego caja en cada figura no silenciada y
//       hi-hat suave en cada pulso. bpm por defecto 80.
//   { v: 'tab', notes: [{ row: number, fret: number }], bass: boolean, chord: boolean }
//       Tablatura. row = línea desde ARRIBA (0 = 1ª cuerda, la más aguda). Guitarra (bass=false): 6 líneas,
//       cuerdas al aire MIDI [64, 59, 55, 50, 45, 40]; bajo (bass=true): 4 líneas, [43, 38, 33, 28].
//       Nota MIDI = aire[row] + fret. chord=true → todas en la misma columna y suenan rasgueadas juntas;
//       si no, una tras otra de izquierda a derecha (0.55 s).
//   { v: 'pairs', rows: [[string, string]] }
//       Tabla de equivalencias de dos columnas (p. ej. ['C', 'Do']). Sin sonido.

export const ICOURSES = [
  {
    id: "lectura",
    title: "Lectura de partituras",
    subtitle: "Pentagrama, claves y notas paso a paso",
    icon: "fileMusic",
    color: "#F97316",
    template: 0,
    units: [
      {
        title: "El pentagrama",
        desc: "Dónde se escriben las notas y cómo se leen",
        lessons: [
          {
            id: "lec-1-1",
            title: "Líneas y espacios",
            steps: [
              {
                t: "teach",
                title: "El pentagrama",
                body: "La música se escribe sobre 5 líneas horizontales: el pentagrama. Las líneas se cuentan de abajo hacia arriba: 1ª, 2ª, 3ª, 4ª y 5ª.\n\nEntre ellas quedan 4 espacios. Cada nota va sobre una línea o en un espacio, y cuanto más arriba esté, más aguda suena.",
                visual: {
                  v: "staff",
                  midis: [64, 67, 71, 74, 77],
                  chord: false,
                  play: true,
                },
              },
              {
                t: "teach",
                title: "Más arriba, más agudo",
                body: "Escucha estas notas: van subiendo por el pentagrama, una en línea y la siguiente en espacio. Cada paso es la nota siguiente de la escala.",
                visual: {
                  v: "staff",
                  midis: [60, 62, 64, 65, 67, 69, 71, 72],
                  chord: false,
                  play: true,
                },
              },
              {
                t: "quiz",
                question: "Si una nota está más arriba en el pentagrama, suena…",
                options: ["Más aguda", "Más grave", "Igual"],
                answer: 0,
                explain: "Arriba = agudo, abajo = grave. Así de simple.",
              },
              {
                t: "quiz",
                question: "¿Cuántas líneas tiene el pentagrama?",
                options: ["4", "5", "6"],
                answer: 1,
                explain: "Cinco líneas y cuatro espacios.",
              },
            ],
          },
          {
            id: "lec-1-2",
            title: "La clave de sol",
            steps: [
              {
                t: "teach",
                title: "La clave dice el nombre de las notas",
                body: "Al inicio del pentagrama siempre hay una clave. La más común es la clave de sol: se usa para voz, guitarra y la mano derecha del piano.\n\nSu espiral se enrosca en la 2ª línea y le da nombre: la nota en esa línea es Sol.",
                visual: {
                  v: "staff",
                  midis: [67],
                  chord: false,
                  play: true,
                },
              },
              {
                t: "teach",
                title: "Do central",
                body: "Debajo del pentagrama, con una rayita propia (línea adicional), está el Do central: el Do que queda en medio del piano. Es un punto de referencia muy útil.",
                visual: {
                  v: "staff",
                  midis: [60],
                  chord: false,
                  play: true,
                },
              },
              {
                t: "quiz",
                question: "En clave de sol, ¿qué nota está en la 2ª línea?",
                options: ["Mi", "Sol", "Si", "Do"],
                answer: 1,
                explain: "La clave de sol marca a Sol en la 2ª línea.",
                visual: {
                  v: "staff",
                  midis: [67],
                  chord: false,
                  play: false,
                },
              },
              { t: "practice", exercise: "lectura-notas", label: "Practica: lee notas de Do a Sol", level: 1 },
            ],
          },
        ],
      },
      {
        title: "Notas en clave de sol",
        desc: "Truquitos para leer rápido",
        lessons: [
          {
            id: "lec-2-1",
            title: "Las notas de las líneas",
            steps: [
              {
                t: "teach",
                title: "Mi – Sol – Si – Re – Fa",
                body: "De abajo hacia arriba, las líneas de la clave de sol son Mi, Sol, Si, Re y Fa.\n\nUna frase para recordarlo: «Mi Sol Siempre Re-Fa» (Mi, Sol, Si, Re, Fa).",
                visual: {
                  v: "staff",
                  midis: [64, 67, 71, 74, 77],
                  chord: false,
                  play: true,
                },
              },
              {
                t: "quiz",
                question: "¿Qué nota está en la 1ª línea (la de abajo)?",
                options: ["Do", "Mi", "Fa", "Sol"],
                answer: 1,
                explain: "Las líneas son Mi, Sol, Si, Re, Fa.",
                visual: {
                  v: "staff",
                  midis: [64],
                  chord: false,
                  play: false,
                },
              },
              {
                t: "quiz",
                question: "¿Y en la 3ª línea (la del medio)?",
                options: ["Si", "La", "Do", "Re"],
                answer: 0,
                explain: "Mi, Sol, Si, Re, Fa.",
                visual: {
                  v: "staff",
                  midis: [71],
                  chord: false,
                  play: false,
                },
              },
            ],
          },
          {
            id: "lec-2-2",
            title: "Las notas de los espacios",
            steps: [
              {
                t: "teach",
                title: "Fa – La – Do – Mi",
                body: "Los espacios, de abajo hacia arriba, son Fa, La, Do y Mi.\n\nCon las líneas forman la escala completa: Mi (línea), Fa (espacio), Sol (línea), La (espacio)… siempre alternando.",
                visual: {
                  v: "staff",
                  midis: [65, 69, 72, 76],
                  chord: false,
                  play: true,
                },
              },
              {
                t: "quiz",
                question: "¿Qué nota está en el 2º espacio?",
                options: ["Sol", "La", "Si", "Do"],
                answer: 1,
                explain: "Espacios: Fa, La, Do, Mi.",
                visual: {
                  v: "staff",
                  midis: [69],
                  chord: false,
                  play: false,
                },
              },
              { t: "practice", exercise: "lectura-notas", label: "Practica: lee una octava completa", level: 2 },
            ],
          },
          {
            id: "lec-2-3",
            title: "Líneas adicionales",
            steps: [
              {
                t: "teach",
                title: "Fuera del pentagrama",
                body: "Cuando una nota es más aguda o más grave que el pentagrama, se le agregan líneas cortas: líneas adicionales.\n\nSe leen igual: se sigue contando línea, espacio, línea… desde la última nota conocida.",
                visual: {
                  v: "staff",
                  midis: [57, 60, 79, 81],
                  chord: false,
                  play: true,
                },
              },
              {
                t: "quiz",
                question: "¿Qué nota está justo debajo del pentagrama, con una línea adicional?",
                options: ["Re", "Si", "Do", "La"],
                answer: 2,
                explain: "Es el Do central.",
                visual: {
                  v: "staff",
                  midis: [60],
                  chord: false,
                  play: false,
                },
              },
              { t: "practice", exercise: "lectura-notas", label: "Practica: notas con líneas adicionales", level: 3 },
            ],
          },
        ],
      },
      {
        title: "Clave de fa",
        desc: "Para bajo, piano (mano izquierda) y voces graves",
        lessons: [
          {
            id: "lec-3-1",
            title: "La clave de fa",
            steps: [
              {
                t: "teach",
                title: "Los dos puntos",
                body: "La clave de fa se usa para notas graves: bajo, mano izquierda del piano y voces masculinas.\n\nSus dos puntos rodean la 4ª línea: esa nota es Fa.",
                visual: {
                  v: "staff",
                  midis: [53],
                  chord: false,
                  play: true,
                },
              },
              {
                t: "teach",
                title: "Líneas y espacios en clave de fa",
                body: "Líneas, de abajo hacia arriba: Sol, Si, Re, Fa, La.\nEspacios: La, Do, Mi, Sol.\n\nEl Do central queda arriba del pentagrama, con una línea adicional.",
                visual: {
                  v: "staff",
                  midis: [43, 47, 50, 53, 57],
                  chord: false,
                  play: true,
                },
              },
              {
                t: "quiz",
                question: "En clave de fa, ¿qué nota marca la 4ª línea?",
                options: ["Re", "Fa", "La", "Sol"],
                answer: 1,
                explain: "Los puntos de la clave rodean a Fa.",
                visual: {
                  v: "staff",
                  midis: [53],
                  chord: false,
                  play: false,
                },
              },
              { t: "practice", exercise: "lectura-notas", label: "Practica: notas en clave de fa", level: 4 },
            ],
          },
        ],
      },
      {
        title: "Alteraciones",
        desc: "Sostenidos y bemoles",
        lessons: [
          {
            id: "lec-4-1",
            title: "Sostenido y bemol",
            steps: [
              {
                t: "teach",
                title: "♯ y ♭",
                body: "El sostenido (♯) sube la nota medio tono: la tecla de al lado hacia la derecha.\nEl bemol (♭) la baja medio tono: la tecla de al lado hacia la izquierda.\n\nPor eso Do♯ y Re♭ son la misma tecla negra.",
                visual: {
                  v: "keys",
                  pcs: [1],
                  root: 1,
                  play: [60, 61, 62],
                },
              },
              {
                t: "teach",
                title: "En el pentagrama",
                body: "La alteración se escribe antes de la nota, en la misma línea o espacio. Escucha: Fa y luego Fa♯.",
                visual: {
                  v: "staff",
                  midis: [65, 66],
                  chord: false,
                  play: true,
                },
              },
              {
                t: "quiz",
                question: "¿Qué hace el sostenido (♯)?",
                options: ["Baja medio tono", "Sube medio tono", "Sube un tono"],
                answer: 1,
                explain: "El sostenido sube la nota medio tono (un semitono).",
              },
              { t: "practice", exercise: "lectura-notas", label: "Practica: ambas claves con sostenidos", level: 6 },
            ],
          },
        ],
      },
      {
        title: "Intervalos y acordes escritos",
        desc: "Leer distancias y acordes de un vistazo",
        lessons: [
          {
            id: "lec-5-1",
            title: "Terceras y quintas",
            steps: [
              {
                t: "teach",
                title: "Contar en el papel",
                body: "De una línea a la siguiente línea (o de espacio a espacio) hay una 3ª. Si saltas una línea más, es una 5ª.\n\nUn acorde básico son tres notas apiladas así: todas en líneas o todas en espacios, como un muñeco de nieve.",
                visual: {
                  v: "staff",
                  midis: [60, 64, 67],
                  chord: true,
                  play: true,
                },
              },
              {
                t: "quiz",
                question: "Tres notas apiladas en líneas seguidas forman…",
                options: ["Una escala", "Un acorde", "Un compás"],
                answer: 1,
                explain: "Notas apiladas de 3ª en 3ª = acorde (tríada).",
                visual: {
                  v: "staff",
                  midis: [67, 71, 74],
                  chord: true,
                  play: false,
                },
              },
              { t: "practice", exercise: "lectura-acordes", label: "Practica: lee acordes en el pentagrama", level: 1 },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "ritmo",
    title: "Lectura rítmica",
    subtitle: "Figuras, silencios y compases",
    icon: "drum",
    color: "#EAB308",
    template: 1,
    units: [
      {
        title: "Pulso y compás",
        desc: "La base de todo ritmo",
        lessons: [
          {
            id: "rit-1-1",
            title: "El pulso",
            steps: [
              {
                t: "teach",
                title: "Lo que marcas con el pie",
                body: "El pulso es el latido constante de la canción: lo que marcas con el pie o con las palmas. Todo el ritmo se mide contra ese pulso.\n\nEscucha: primero 4 golpes de cuenta y luego un compás de negras, una por pulso.",
                visual: {
                  v: "rhythm",
                  events: [{ dur: 4, rest: false }, { dur: 4, rest: false }, { dur: 4, rest: false }, { dur: 4, rest: false }],
                  bpm: 80,
                },
              },
              {
                t: "teach",
                title: "El compás 4/4",
                body: "Los pulsos se agrupan en compases. En 4/4 (el más común en alabanza) cada compás tiene 4 pulsos y el 1 es el más fuerte: «UNO dos tres cuatro».\n\nEl número de arriba dice cuántos pulsos hay; el de abajo, qué figura vale un pulso (4 = la negra).",
                visual: {
                  v: "rhythm",
                  events: [{ dur: 4, rest: false }, { dur: 4, rest: false }, { dur: 4, rest: false }, { dur: 4, rest: false }],
                  bpm: 80,
                },
              },
              {
                t: "quiz",
                question: "En un compás de 4/4, ¿cuántos pulsos hay?",
                options: ["2", "3", "4"],
                answer: 2,
                explain: "El número de arriba indica los pulsos: 4.",
              },
            ],
          },
        ],
      },
      {
        title: "Figuras",
        desc: "Cuánto dura cada nota",
        lessons: [
          {
            id: "rit-2-1",
            title: "Redonda, blanca y negra",
            steps: [
              {
                t: "teach",
                title: "La negra = 1 pulso",
                body: "La negra (cabeza rellena con plica) dura un pulso. La blanca (cabeza hueca con plica) dura dos. La redonda (cabeza hueca sin plica) dura cuatro: todo el compás.",
                visual: {
                  v: "rhythm",
                  events: [{ dur: 4, rest: false }, { dur: 4, rest: false }, { dur: 8, rest: false }],
                  bpm: 80,
                },
              },
              {
                t: "teach",
                title: "Escúchalas",
                body: "Blanca – negra – negra. Cuenta en voz alta «1 2 3 4» mientras escuchas.",
                visual: {
                  v: "rhythm",
                  events: [{ dur: 8, rest: false }, { dur: 4, rest: false }, { dur: 4, rest: false }],
                  bpm: 80,
                },
              },
              {
                t: "quiz",
                question: "¿Cuántos pulsos dura una blanca?",
                options: ["1", "2", "4"],
                answer: 1,
                explain: "Blanca = 2 pulsos; redonda = 4; negra = 1.",
                visual: {
                  v: "rhythm",
                  events: [{ dur: 8, rest: false }, { dur: 8, rest: false }],
                  bpm: 80,
                },
              },
              { t: "practice", exercise: "lectura-ritmica", label: "Practica: lee negras y blancas", level: 1 },
            ],
          },
          {
            id: "rit-2-2",
            title: "La corchea",
            steps: [
              {
                t: "teach",
                title: "Medio pulso",
                body: "La corchea dura medio pulso: caben dos en cada pulso. Cuando van juntas se unen con una barra.\n\nSe cuentan «1 y 2 y 3 y 4 y».",
                visual: {
                  v: "rhythm",
                  events: [{ dur: 2, rest: false }, { dur: 2, rest: false }, { dur: 2, rest: false }, { dur: 2, rest: false }, { dur: 4, rest: false }, { dur: 4, rest: false }],
                  bpm: 80,
                },
              },
              {
                t: "quiz",
                question: "¿Cuántas corcheas caben en un pulso?",
                options: ["1", "2", "4"],
                answer: 1,
                explain: "Dos corcheas = una negra.",
                visual: {
                  v: "rhythm",
                  events: [{ dur: 2, rest: false }, { dur: 2, rest: false }, { dur: 4, rest: false }, { dur: 2, rest: false }, { dur: 2, rest: false }, { dur: 4, rest: false }],
                  bpm: 80,
                },
              },
              { t: "practice", exercise: "lectura-ritmica", label: "Practica: corcheas", level: 2 },
            ],
          },
          {
            id: "rit-2-3",
            title: "La semicorchea",
            steps: [
              {
                t: "teach",
                title: "Un cuarto de pulso",
                body: "La semicorchea dura un cuarto de pulso: caben cuatro por pulso, unidas con doble barra.\n\nSe cuentan «1 e y a, 2 e y a…».",
                visual: {
                  v: "rhythm",
                  events: [{ dur: 1, rest: false }, { dur: 1, rest: false }, { dur: 1, rest: false }, { dur: 1, rest: false }, { dur: 4, rest: false }, { dur: 2, rest: false }, { dur: 2, rest: false }, { dur: 4, rest: false }],
                  bpm: 80,
                },
              },
              {
                t: "quiz",
                question: "Cuatro semicorcheas duran lo mismo que…",
                options: ["Una corchea", "Una negra", "Una blanca"],
                answer: 1,
                explain: "4 semicorcheas = 2 corcheas = 1 negra.",
              },
              { t: "practice", exercise: "lectura-ritmica", label: "Practica: semicorcheas", level: 4 },
            ],
          },
        ],
      },
      {
        title: "Silencios",
        desc: "También se cuenta cuando no suena nada",
        lessons: [
          {
            id: "rit-3-1",
            title: "Silencios",
            steps: [
              {
                t: "teach",
                title: "Cada figura tiene su silencio",
                body: "El silencio dura lo mismo que su figura, pero no se toca. Hay silencio de negra (como un rayo), de corchea (como un 7) y de blanca (un rectángulo sobre la línea).\n\nEscucha: el 3 queda en silencio.",
                visual: {
                  v: "rhythm",
                  events: [{ dur: 4, rest: false }, { dur: 4, rest: false }, { dur: 4, rest: true }, { dur: 4, rest: false }],
                  bpm: 80,
                },
              },
              {
                t: "quiz",
                question: "Durante un silencio de negra…",
                options: ["Tocas una nota corta", "No tocas y cuentas 1 pulso", "Esperas 2 pulsos"],
                answer: 1,
                explain: "El silencio de negra dura un pulso sin tocar.",
                visual: {
                  v: "rhythm",
                  events: [{ dur: 4, rest: false }, { dur: 4, rest: true }, { dur: 4, rest: false }, { dur: 4, rest: true }],
                  bpm: 80,
                },
              },
              {
                t: "teach",
                title: "Contratiempo",
                body: "Un silencio de corchea seguido de una corchea hace que el golpe caiga en el «y». Es muy común en el bajo y la batería.",
                visual: {
                  v: "rhythm",
                  events: [{ dur: 4, rest: false }, { dur: 2, rest: true }, { dur: 2, rest: false }, { dur: 4, rest: false }, { dur: 2, rest: true }, { dur: 2, rest: false }],
                  bpm: 80,
                },
              },
              { t: "practice", exercise: "lectura-ritmica", label: "Practica: ritmos con silencios", level: 3 },
            ],
          },
        ],
      },
      {
        title: "Puntillos y síncopas",
        desc: "Ritmos con más movimiento",
        lessons: [
          {
            id: "rit-4-1",
            title: "El puntillo",
            steps: [
              {
                t: "teach",
                title: "Suma la mitad",
                body: "El puntillo junto a una nota le suma la mitad de su valor. Una negra con puntillo dura 1 + ½ = 1½ pulsos, y casi siempre va seguida de una corchea.\n\nEs el ritmo de muchísimas canciones.",
                visual: {
                  v: "rhythm",
                  events: [{ dur: 6, rest: false }, { dur: 2, rest: false }, { dur: 6, rest: false }, { dur: 2, rest: false }],
                  bpm: 80,
                },
              },
              {
                t: "quiz",
                question: "¿Cuánto dura una negra con puntillo?",
                options: ["1 pulso", "1½ pulsos", "2 pulsos"],
                answer: 1,
                explain: "Negra (1) + la mitad (½) = 1½.",
              },
              {
                t: "teach",
                title: "Corchea con puntillo",
                body: "La corchea con puntillo seguida de una semicorchea suena «largo-corto» dentro de un pulso.",
                visual: {
                  v: "rhythm",
                  events: [{ dur: 3, rest: false }, { dur: 1, rest: false }, { dur: 3, rest: false }, { dur: 1, rest: false }, { dur: 4, rest: false }, { dur: 4, rest: false }],
                  bpm: 80,
                },
              },
              { t: "practice", exercise: "lectura-ritmica", label: "Practica: puntillos", level: 5 },
            ],
          },
        ],
      },
      {
        title: "Otros compases",
        desc: "3/4 y 6/8",
        lessons: [
          {
            id: "rit-5-1",
            title: "3/4 y 6/8",
            steps: [
              {
                t: "teach",
                title: "3/4: el vals",
                body: "En 3/4 hay tres pulsos por compás: «UNO dos tres». Muchos himnos clásicos están en 3/4.",
                visual: {
                  v: "rhythm",
                  events: [{ dur: 8, rest: false }, { dur: 4, rest: false }],
                  bpm: 80,
                },
              },
              {
                t: "teach",
                title: "6/8: dos grupos de tres",
                body: "En 6/8 hay seis corcheas agrupadas de 3 en 3. Se siente en «dos»: UNO-dos-tres CUATRO-cinco-seis. Suena balanceado, como una canción de cuna.",
                visual: {
                  v: "rhythm",
                  events: [{ dur: 2, rest: false }, { dur: 2, rest: false }, { dur: 2, rest: false }, { dur: 2, rest: false }, { dur: 2, rest: false }, { dur: 2, rest: false }, { dur: 4, rest: false }],
                  bpm: 80,
                },
              },
              {
                t: "quiz",
                question: "6/8 se siente como…",
                options: ["Dos grupos de tres", "Tres grupos de dos", "Seis pulsos iguales"],
                answer: 0,
                explain: "Seis corcheas en dos grupos de tres.",
              },
              { t: "practice", exercise: "compas", label: "Practica: reconoce el compás", level: 3 },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "tab",
    title: "Tablaturas",
    subtitle: "Leer y tocar tabs de guitarra y bajo",
    icon: "guitar",
    color: "#EF4444",
    template: 2,
    units: [
      {
        title: "¿Qué es una tablatura?",
        desc: "Un mapa del mástil",
        lessons: [
          {
            id: "tab-1-1",
            title: "Cuerdas y trastes",
            steps: [
              {
                t: "teach",
                title: "Las líneas son cuerdas",
                body: "La tablatura (tab) no usa notas sino posiciones. Cada línea es una cuerda de la guitarra: la de ARRIBA es la 1ª cuerda (Mi aguda, la más delgada) y la de ABAJO la 6ª (Mi grave).\n\nOjo: es al revés de como ves la guitarra al mirar hacia abajo.",
                visual: {
                  v: "tab",
                  notes: [{ row: 0, fret: 0 }, { row: 5, fret: 0 }],
                  bass: false,
                  chord: false,
                },
              },
              {
                t: "teach",
                title: "Los números son trastes",
                body: "El número dice en qué traste pisar. 0 = cuerda al aire (sin pisar). Un 3 en la 2ª línea = 2ª cuerda, traste 3.",
                visual: {
                  v: "tab",
                  notes: [{ row: 1, fret: 3 }, { row: 1, fret: 1 }, { row: 1, fret: 0 }],
                  bass: false,
                  chord: false,
                },
              },
              {
                t: "quiz",
                question: "En una tab de guitarra, la línea de arriba es…",
                options: ["La 6ª cuerda (Mi grave)", "La 1ª cuerda (Mi aguda)", "El traste 1"],
                answer: 1,
                explain: "Arriba = 1ª cuerda, la más aguda.",
              },
              {
                t: "quiz",
                question: "¿Qué significa un 0?",
                options: ["Silencio", "Cuerda al aire", "Traste 10"],
                answer: 1,
                explain: "0 = tocar la cuerda sin pisar.",
              },
              { t: "practice", exercise: "lectura-tab", label: "Practica: lee la tab y tócala en el mástil", level: 1 },
            ],
          },
          {
            id: "tab-1-2",
            title: "Melodías en tab",
            steps: [
              {
                t: "teach",
                title: "Se lee de izquierda a derecha",
                body: "Las notas se tocan en el orden en que aparecen, de izquierda a derecha. Escucha esta pequeña melodía.",
                visual: {
                  v: "tab",
                  notes: [{ row: 2, fret: 0 }, { row: 2, fret: 2 }, { row: 1, fret: 0 }, { row: 1, fret: 1 }, { row: 1, fret: 3 }],
                  bass: false,
                  chord: false,
                },
              },
              { t: "practice", exercise: "lectura-tab", label: "Practica: todas las cuerdas, trastes 0–5", level: 2 },
            ],
          },
        ],
      },
      {
        title: "Acordes en tab",
        desc: "Números apilados",
        lessons: [
          {
            id: "tab-2-1",
            title: "Acordes",
            steps: [
              {
                t: "teach",
                title: "Números en la misma columna",
                body: "Cuando varios números están uno encima del otro se tocan juntos: es un acorde.\n\nEste es Sol mayor (G) en tab: 3-2-0-0-0-3 de la 6ª a la 1ª cuerda.",
                visual: {
                  v: "tab",
                  notes: [{ row: 5, fret: 3 }, { row: 4, fret: 2 }, { row: 3, fret: 0 }, { row: 2, fret: 0 }, { row: 1, fret: 0 }, { row: 0, fret: 3 }],
                  bass: false,
                  chord: true,
                },
              },
              {
                t: "teach",
                title: "Símbolos comunes",
                body: "h = hammer-on (golpe de dedo hacia un traste más alto)\np = pull-off (soltar hacia uno más bajo)\n/ y \\ = deslizar (slide)\nb = bend (estirar la cuerda)\nx = nota apagada",
              },
              {
                t: "quiz",
                question: "Si ves 3h5 en una cuerda…",
                options: ["Tocas el 3 y golpeas el 5 sin volver a pulsar", "Tocas el 3 y el 5 a la vez", "Deslizas del 3 al 5"],
                answer: 0,
                explain: "h = hammer-on: el segundo sonido sale del golpe del dedo.",
              },
            ],
          },
        ],
      },
      {
        title: "Tablatura de bajo",
        desc: "Cuatro líneas",
        lessons: [
          {
            id: "tab-3-1",
            title: "Tab de bajo",
            steps: [
              {
                t: "teach",
                title: "Cuatro cuerdas",
                body: "La tab de bajo tiene 4 líneas: de arriba hacia abajo Sol, Re, La y Mi (la más grave abajo). Se lee igual que la de guitarra.",
                visual: {
                  v: "tab",
                  notes: [{ row: 3, fret: 0 }, { row: 3, fret: 3 }, { row: 2, fret: 0 }, { row: 2, fret: 2 }],
                  bass: true,
                  chord: false,
                },
              },
              { t: "practice", exercise: "lectura-tab-bajo", label: "Practica: tab de bajo", level: 1 },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "cifrado",
    title: "Cifrado americano y CAGED",
    subtitle: "C = Do, acordes por letras y el sistema CAGED",
    icon: "languages",
    color: "#3B82F6",
    template: 3,
    units: [
      {
        title: "Las notas con letras",
        desc: "El cifrado americano",
        lessons: [
          {
            id: "cif-1-1",
            title: "De Do-Re-Mi a C-D-E",
            steps: [
              {
                t: "teach",
                title: "Siete letras",
                body: "En las hojas de acordes casi siempre se usan letras en vez de Do-Re-Mi. Es el cifrado americano. Empieza en La = A y sigue el abecedario:",
                visual: {
                  v: "pairs",
                  rows: [["A", "La"], ["B", "Si"], ["C", "Do"], ["D", "Re"], ["E", "Mi"], ["F", "Fa"], ["G", "Sol"]],
                },
              },
              {
                t: "teach",
                title: "Truco",
                body: "Aprende uno y deduce el resto: C = Do (la «C» de «Comienzo» de la escala). Desde ahí: C D E F G A B = Do Re Mi Fa Sol La Si.\n\nEn la pantalla de Ejercicios puedes elegir ver las notas como Do-Re-Mi o como C-D-E.",
                visual: {
                  v: "keys",
                  pcs: [0, 2, 4, 5, 7, 9, 11],
                  root: 0,
                  play: [60, 62, 64, 65, 67, 69, 71, 72],
                },
              },
              {
                t: "quiz",
                question: "¿Qué nota es G?",
                options: ["Re", "Sol", "La", "Mi"],
                answer: 1,
                explain: "G = Sol.",
              },
              {
                t: "quiz",
                question: "¿Cómo se escribe La?",
                options: ["L", "A", "G", "E"],
                answer: 1,
                explain: "La = A (la primera letra).",
              },
              { t: "practice", exercise: "cifrado", label: "Practica: letras y nombres", level: 1 },
            ],
          },
          {
            id: "cif-1-2",
            title: "Acordes por letras",
            steps: [
              {
                t: "teach",
                title: "Lo que acompaña a la letra",
                body: "Letra sola = acorde mayor: G = Sol mayor.\nm = menor: Am = La menor.\n7 = séptima: D7 = Re séptima.\nmaj7 = séptima mayor: Cmaj7.\nsus4 / sus2 = suspendido.\n# = sostenido, b = bemol: F#m = Fa sostenido menor.",
                visual: {
                  v: "keys",
                  pcs: [9, 0, 4],
                  root: 9,
                  play: [57, 60, 64],
                },
              },
              {
                t: "teach",
                title: "La barra: C/E",
                body: "Una barra indica el bajo: C/E es Do mayor con Mi en el bajo. El bajista toca la nota después de la barra.",
                visual: {
                  v: "keys",
                  pcs: [4, 0, 7],
                  root: 4,
                  play: [52, 60, 64, 67],
                },
              },
              {
                t: "quiz",
                question: "¿Qué acorde es Em?",
                options: ["Mi mayor", "Mi menor", "Mi séptima"],
                answer: 1,
                explain: "La «m» significa menor.",
              },
              {
                t: "quiz",
                question: "En G/B, ¿qué toca el bajo?",
                options: ["Sol", "Si", "Re"],
                answer: 1,
                explain: "Después de la barra va la nota del bajo: B = Si.",
              },
              { t: "practice", exercise: "cifrado", label: "Practica: acordes en cifrado", level: 3 },
            ],
          },
        ],
      },
      {
        title: "Sistema CAGED",
        desc: "Las 5 formas de la guitarra",
        lessons: [
          {
            id: "cif-2-1",
            title: "¿Qué es CAGED?",
            steps: [
              {
                t: "teach",
                title: "Cinco formas abiertas",
                body: "CAGED son las iniciales de cinco acordes abiertos: C (Do), A (La), G (Sol), E (Mi) y D (Re).\n\nCon cejilla (o con el dedo índice haciendo de cejilla) esas mismas cinco formas se mueven por el mástil para tocar CUALQUIER acorde en cinco posiciones distintas.",
                visual: {
                  v: "pairs",
                  rows: [["C", "Do"], ["A", "La"], ["G", "Sol"], ["E", "Mi"], ["D", "Re"]],
                },
              },
              {
                t: "teach",
                title: "Un ejemplo: forma de E",
                body: "La forma de Mi (E) con cejilla en el traste 3 da Sol (G); en el traste 5, La (A). Es el famoso «acorde con cejilla» de la 6ª cuerda.",
                visual: {
                  v: "tab",
                  notes: [{ row: 5, fret: 3 }, { row: 4, fret: 5 }, { row: 3, fret: 5 }, { row: 2, fret: 4 }, { row: 1, fret: 3 }, { row: 0, fret: 3 }],
                  bass: false,
                  chord: true,
                },
              },
              {
                t: "teach",
                title: "¿Para qué sirve?",
                body: "Te permite tocar el mismo acorde arriba o abajo del mástil, encontrar las notas de la escala alrededor de cada forma y no depender de una sola posición. Muy útil para guitarra eléctrica en alabanza (voicings agudos que no chocan con el teclado).",
              },
              {
                t: "quiz",
                question: "¿Qué significan las letras de CAGED?",
                options: ["Cinco formas de acorde abierto: C, A, G, E, D", "Los nombres de las cuerdas", "Cinco escalas"],
                answer: 0,
                explain: "C–A–G–E–D: las cinco formas que se mueven por el mástil.",
              },
              { t: "practice", exercise: "capo", label: "Practica: formas con cejilla", level: 1 },
            ],
          },
        ],
      },
    ],
  },
];

/** Todas las lecciones de un curso, en orden (equivale al getter `lessons` de ICourse). */
export function icourseLessons(course) {
  return course.units.flatMap((u) => u.lessons);
}
