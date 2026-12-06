// ─────────────────────────────────────────────────────────────────────────
// Ruedas de pitch bend y modulación en pantalla (idea de BendLab), para
// teclados MIDI sin ruedas (o sin teclado): dos tiras verticales junto al piano.
//   · Bend: arrastra arriba o abajo (±2 semitonos); al soltar vuelve al centro.
//   · Mod: arrastra para dar vibrato; se queda donde la dejas (doble clic = 0).
// Teclado: flechas arriba/abajo; Inicio/Fin. Una rueda del controlador MIDI
// también las mueve (set()).
// ─────────────────────────────────────────────────────────────────────────

function wheel({ kind, label, title, onInput }) {
  const bipolar = kind === 'bend';
  const el = document.createElement('div');
  el.className = `pkw pkw--${kind}`;
  el.innerHTML = `<div class="pkw-track" role="slider" tabindex="0" aria-label="${label}" aria-valuemin="${bipolar ? -100 : 0}" aria-valuemax="100" aria-valuenow="0" title="${title}">
      ${bipolar ? '<span class="pkw-mid" aria-hidden="true"></span>' : ''}<span class="pkw-fill" aria-hidden="true"></span><span class="pkw-thumb" aria-hidden="true"></span>
    </div><small>${label}</small>`;
  const track = el.querySelector('.pkw-track');
  let value = 0;
  const paint = () => {
    // Posición del pulgar: 0 abajo … 1 arriba.
    const pos = bipolar ? (value + 1) / 2 : value;
    track.style.setProperty('--pos', pos.toFixed(4));
    track.style.setProperty('--from', bipolar ? '0.5' : '0');
    track.setAttribute('aria-valuenow', String(Math.round(value * 100)));
    el.classList.toggle('is-active', Math.abs(value) > 0.01);
  };
  const set = (v, emit = true) => {
    value = bipolar ? Math.max(-1, Math.min(1, v)) : Math.max(0, Math.min(1, v));
    paint();
    if (emit) onInput(value);
  };
  const fromY = (y) => { const r = track.getBoundingClientRect(); const p = 1 - (y - r.top) / r.height; return bipolar ? p * 2 - 1 : p; };
  track.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    track.setPointerCapture(e.pointerId);
    track.classList.add('is-drag');
    set(fromY(e.clientY));
    const move = (ev) => set(fromY(ev.clientY));
    const up = () => {
      track.removeEventListener('pointermove', move);
      track.removeEventListener('pointerup', up);
      track.removeEventListener('pointercancel', up);
      track.classList.remove('is-drag');
      if (bipolar) set(0);        // el bend vuelve al centro, como la rueda con muelle
    };
    track.addEventListener('pointermove', move);
    track.addEventListener('pointerup', up);
    track.addEventListener('pointercancel', up);
  });
  track.addEventListener('dblclick', () => set(0));
  track.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 0.02 : 0.1;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); set(value + step); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); set(value - step); }
    else if (e.key === 'Home') { e.preventDefault(); set(bipolar ? -1 : 0); }
    else if (e.key === 'End') { e.preventDefault(); set(1); }
    else if (e.key === '0' || e.key === 'Escape') { set(0); }
  });
  // Bend con el teclado del PC: al soltar la flecha vuelve al centro.
  if (bipolar) track.addEventListener('keyup', (e) => { if (/^Arrow(Up|Down|Left|Right)$/.test(e.key)) set(0); });
  paint();
  return { el, set, get: () => value };
}

/**
 * Crea las dos ruedas. opts = { onBend(-1..1), onMod(0..1) }.
 * Devuelve { el, setBend(v), setMod(v) } (set* sin volver a avisar: para reflejar el MIDI).
 */
export function createWheels({ onBend, onMod }) {
  const box = document.createElement('div');
  box.className = 'pk-wheels';
  const bend = wheel({ kind: 'bend', label: 'Bend', title: 'Pitch bend: arrastra arriba o abajo (±2 semitonos). Al soltar vuelve al centro.', onInput: onBend });
  const mod = wheel({ kind: 'mod', label: 'Mod', title: 'Modulación (vibrato): arrastra hacia arriba. Se queda donde la dejas; doble clic la vuelve a 0.', onInput: onMod });
  box.append(bend.el, mod.el);
  return { el: box, setBend: (v) => bend.set(v, false), setMod: (v) => mod.set(v, false) };
}
