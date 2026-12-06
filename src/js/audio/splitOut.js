// ─────────────────────────────────────────────────────────────────────────
// Salida dividida (izquierda / derecha) para un solo jack estéreo.
//
// Sin interfaz de 4 salidas: la salida de auriculares del portátil y un cable
// en Y (miniplug estéreo → 2 mono) a dos canales de una consola.
//   · Izquierda (mono): click del metrónomo, guía hablada, avisos al equipo y
//     el canal izquierdo de las secuencias (que ya trae click y guía) → in-ears.
//   · Derecha (mono): todo lo demás sumado a mono (pads, batería, piano, pista
//     original, Stems y el canal derecho de las secuencias) → sala.
// Con «Click y guía por 3-4» activo (interfaz de 4 salidas), esto no se usa.
//
// Cada parte de la app pide aquí su destino: splitLeft(ctx) / splitRight(ctx).
// Al cambiar el modo se avisa con el evento 'livepads:audio-routing'.
// ─────────────────────────────────────────────────────────────────────────

const LS = 'livepads-split-lr';
const routers = new WeakMap();

export function getSplitLR() { try { return localStorage.getItem(LS) === '1'; } catch (_) { return false; } }
export function saveSplitLR(on) { try { localStorage.setItem(LS, on ? '1' : '0'); } catch (_) {} }

// Un nodo con 1 canal «explícito» suma el estéreo que le llega a mono ((L+R)/2).
function monoTo(ctx, merger, ch) {
  const g = ctx.createGain();
  try { g.channelCount = 1; g.channelCountMode = 'explicit'; g.channelInterpretation = 'speakers'; } catch (_) {}
  g.connect(merger, 0, ch);
  return g;
}

function router(ctx) {
  let r = routers.get(ctx);
  if (!r) {
    const merger = ctx.createChannelMerger(2);
    merger.connect(ctx.destination);
    r = { left: monoTo(ctx, merger, 0), right: monoTo(ctx, merger, 1) };
    routers.set(ctx, r);
  }
  return r;
}

/** ¿Está activa la salida dividida en este contexto? (no si el click va por 3-4). */
export function splitActive(ctx) {
  if (!getSplitLR() || !ctx) return false;
  try { return ctx.destination.channelCount < 4; } catch (_) { return true; }
}
/** Destino del click y la guía: el canal izquierdo (mono) o la salida normal. */
export function splitLeft(ctx) { return splitActive(ctx) ? router(ctx).left : ctx.destination; }
/** Destino de la música: el canal derecho (mono) o la salida normal. */
export function splitRight(ctx) { return splitActive(ctx) ? router(ctx).right : ctx.destination; }

/** Cambia un nodo de un destino a otro sin dejar conexiones viejas colgando. */
export function reconnect(node, ctx, dest) {
  if (!node) return;
  for (const d of [ctx.destination, routers.get(ctx)?.left, routers.get(ctx)?.right]) {
    if (d) { try { node.disconnect(d); } catch (_) {} }
  }
  try { node.connect(dest); } catch (_) {}
}
