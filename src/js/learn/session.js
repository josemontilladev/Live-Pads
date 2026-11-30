// Sesión de ejercicio de «Entrena tu oído» (lógica pura). Port de exercise_screen.dart (_next, _sig, _ans y la
// pantalla de resultado).

export const SESSION_LENGTH = 10;
export const UNLOCK_SCORE = 8; // aciertos de 10 para abrir el siguiente nivel
const MAX_ATTEMPTS = 40;
const RECENT = 5;

/** Historial vacío para evitar repeticiones dentro de una sesión. */
export const createHistory = () => ({ recentSigs: [], recentAns: [] });

const dartStr = (v) => (v === null || v === undefined ? 'null' : String(v));

/** Huella de una pregunta (para no repetirla): lo que se pregunta, la respuesta y lo que suena o se dibuja. */
export function questionSignature(q) {
  return [
    q.prompt,
    q.tag,
    answerText(q),
    q.root,
    q.staff ? q.staff.join(',') : null,
    q.pcs ? [...q.pcs].sort((a, b) => a - b).join(',') : null,
    q.hz,
    q.beats ? q.beats.join(',') : null,
  ].map(dartStr).join('|');
}

/** Texto de la opción correcta ('' si la pregunta no es de opciones). */
export function answerText(q) {
  return q.choices.length && q.answer >= 0 && q.answer < q.choices.length ? q.choices[q.answer] : '';
}

/**
 * Siguiente pregunta con las reglas de variedad de Dart (hasta 40 intentos):
 *  · nunca la misma pregunta dos veces seguidas;
 *  · se evitan las 5 últimas mientras haya alternativas (intentos < 20);
 *  · con 4 o más opciones no se repite la respuesta seguida; con 2–3, como mucho 2 iguales seguidas;
 *  · si el generador falla, se reintenta (se abandona tras 5 fallos sin ninguna pregunta válida).
 * Devuelve { question, history, error } (history es nuevo: no se modifica el recibido). question = null si no se pudo.
 */
export function nextQuestion(exercise, level, history, rng) {
  const h = history ?? createHistory();
  let q = null;
  let fallback = null;
  let err = null;
  for (let attempt = 0; attempt < MAX_ATTEMPTS && q === null; attempt++) {
    let c;
    try {
      c = exercise.gen(rng, level);
    } catch (e) {
      err = e;
      if (attempt >= 4 && fallback === null) break;
      continue;
    }
    if (fallback === null) fallback = c;
    const sig = questionSignature(c);
    const ans = answerText(c);
    const manyAnswers = c.choices.length >= 4;
    const { recentSigs: rs, recentAns: ra } = h;
    const sameQuestion = rs.length > 0 && sig === rs[rs.length - 1];
    const sameAnswer = ans !== '' && (manyAnswers
      ? ra.length > 0 && ans === ra[ra.length - 1]
      : ra.length >= 2 && ans === ra[ra.length - 1] && ans === ra[ra.length - 2]);
    if (sameQuestion || sameAnswer) continue;
    fallback = c; // al menos no se repite seguida
    if (rs.includes(sig) && attempt < 20) continue;
    q = c;
  }
  if (q === null) q = fallback;
  if (q === null) {
    return { question: null, history: h, error: `No se pudo preparar este ejercicio. Vuelve atrás e inténtalo de nuevo.\n(${err})` };
  }
  return {
    question: q,
    history: {
      recentSigs: [...h.recentSigs, questionSignature(q)].slice(-RECENT),
      recentAns: [...h.recentAns, answerText(q)].slice(-RECENT),
    },
    error: null,
  };
}

/** Estrellas al terminar: 10 → 3 · 8+ → 2 · 5+ → 1 · menos → 0. */
export const starsFor = (correct) => (correct >= SESSION_LENGTH ? 3 : correct >= UNLOCK_SCORE ? 2 : correct >= 5 ? 1 : 0);

/** Resumen de la pantalla de resultado (textos de Dart). */
export function sessionSummary(exercise, level, correct) {
  const passed = correct >= UNLOCK_SCORE;
  const message = correct === SESSION_LENGTH ? '¡Perfecto!' : passed ? '¡Muy bien!' : correct >= 5 ? 'Vas bien, repite para mejorar' : 'Sigue practicando';
  let note;
  if (passed && level < exercise.levels) note = `Desbloqueaste: ${exercise.levelNames[level]}`;
  else if (passed) note = '¡Completaste todos los niveles!';
  else note = `Acierta ${UNLOCK_SCORE} para pasar al siguiente nivel`;
  return { stars: starsFor(correct), passed, message, note, score: `${correct} / ${SESSION_LENGTH}` };
}
