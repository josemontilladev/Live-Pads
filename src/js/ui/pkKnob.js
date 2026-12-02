// Perilla giratoria del piano (Reverb, Delay, Filtro, EQ…).
// Arrastrar arriba/abajo (o a los lados) · rueda del ratón · flechas del
// teclado · doble clic: vuelve al valor por defecto. Mayús = ajuste fino.
// Las bipolares (EQ) dibujan el arco desde el centro.

const SWEEP = 135;            // grados a cada lado del centro
const DRAG_PX = 170;          // arrastre para recorrer todo el rango
const R = 15, C = 20;         // radio del arco y centro del SVG (40×40)

function polar(deg) {
  const a = (deg - 90) * Math.PI / 180;
  return [C + R * Math.cos(a), C + R * Math.sin(a)];
}
function arc(d0, d1) {
  if (Math.abs(d1 - d0) < 0.5) return '';
  const [x0, y0] = polar(Math.min(d0, d1)), [x1, y1] = polar(Math.max(d0, d1));
  const large = Math.abs(d1 - d0) > 180 ? 1 : 0;
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${R} ${R} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

/**
 * @param {object} o
 *   label, min, max, step, value, def (doble clic), format(v) → texto,
 *   onInput(v) mientras gira, onChange(v) al soltar, title (ayuda).
 * @returns {{ el: HTMLElement, set(v): void, get(): number }}
 */
export function createKnob(o) {
  const min = o.min, max = o.max, step = o.step || (max - min) / 100;
  const bipolar = min < 0 && max > 0;
  let value = o.value;
  const el = document.createElement('div');
  el.className = 'pk-knob';
  el.innerHTML = `
    <div class="pk-knob-dial" tabindex="0" role="slider" aria-label="${o.label}" aria-valuemin="${min}" aria-valuemax="${max}">
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <path class="pk-knob-track" d="${arc(-SWEEP, SWEEP)}"/>
        <path class="pk-knob-arc" d=""/>
      </svg>
      <span class="pk-knob-cap"><i></i></span>
    </div>
    <span class="pk-knob-label">${o.label}</span>
    <span class="pk-knob-val"></span>`;
  if (o.title) el.title = o.title;
  const dial = el.querySelector('.pk-knob-dial');
  const arcEl = el.querySelector('.pk-knob-arc');
  const cap = el.querySelector('.pk-knob-cap');
  const valEl = el.querySelector('.pk-knob-val');

  const frac = (v) => (v - min) / (max - min);
  const deg = (v) => (frac(v) * 2 - 1) * SWEEP;
  const paint = () => {
    const d = deg(value);
    arcEl.setAttribute('d', bipolar ? arc(0, d) : arc(-SWEEP, d));
    cap.style.transform = `rotate(${d.toFixed(1)}deg)`;
    const txt = o.format ? o.format(value) : String(value);
    valEl.textContent = txt;
    dial.setAttribute('aria-valuenow', String(value));
    dial.setAttribute('aria-valuetext', txt);
  };
  const snap = (v) => {
    let n = Math.round((v - min) / step) * step + min;
    n = Math.max(min, Math.min(max, +n.toFixed(4)));
    if (bipolar && Math.abs(n) < step * 0.5) n = 0;
    return n;
  };
  const setFromUser = (v, final) => {
    const n = snap(v);
    if (n !== value) { value = n; paint(); o.onInput?.(value); }
    if (final) o.onChange?.(value);
  };

  let sx = 0, sy = 0, sv = 0, dragging = false;
  dial.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    dragging = true; sx = e.clientX; sy = e.clientY; sv = value;
    el.classList.add('is-dragging');
    try { dial.setPointerCapture(e.pointerId); } catch (_) {}
    dial.focus({ preventScroll: true });
    e.preventDefault();
  });
  dial.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const px = (sy - e.clientY) + (e.clientX - sx);
    const k = e.shiftKey ? 0.2 : 1;
    setFromUser(sv + px / DRAG_PX * (max - min) * k, false);
  });
  const end = (e) => {
    if (!dragging) return;
    dragging = false; el.classList.remove('is-dragging');
    try { dial.releasePointerCapture(e.pointerId); } catch (_) {}
    o.onChange?.(value);
  };
  dial.addEventListener('pointerup', end);
  dial.addEventListener('pointercancel', end);
  dial.addEventListener('dblclick', () => setFromUser(o.def ?? (bipolar ? 0 : min), true));
  dial.addEventListener('wheel', (e) => {
    e.preventDefault();
    setFromUser(value + (e.deltaY < 0 ? 1 : -1) * step * (e.shiftKey ? 1 : 2), true);
  }, { passive: false });
  dial.addEventListener('keydown', (e) => {
    const big = (max - min) / 10;
    const map = { ArrowUp: step, ArrowRight: step, ArrowDown: -step, ArrowLeft: -step, PageUp: big, PageDown: -big };
    if (e.key in map) { e.preventDefault(); e.stopPropagation(); setFromUser(value + map[e.key], true); }
    else if (e.key === 'Home') { e.preventDefault(); setFromUser(min, true); }
    else if (e.key === 'End') { e.preventDefault(); setFromUser(max, true); }
  });

  paint();
  return {
    el,
    set(v) { value = snap(v); paint(); },
    get() { return value; },
  };
}
