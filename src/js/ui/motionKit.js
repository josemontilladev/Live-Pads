// ─────────────────────────────────────────────────────────────────────────
// Movimiento fino de la interfaz (bloque 1, inspirado en React Bits, hecho en
// vanilla con CSS y Web Animations, sin dependencias):
//  · Selectores segmentados: la pastilla (segKnob.js) se desliza con un rebote leve.
//  · Desplegables: el resalte viaja de una opción a otra.
//  · BPM y tono: arrastra el número para cambiarlo (como en un DAW).
//  · Números que ruedan: cada dígito que cambia entra rodando.
// Todo respeta «reducir movimiento» del sistema y no toca la lógica: los
// botones siguen siendo los mismos y el número se cambia «pulsando» + / −.
// ─────────────────────────────────────────────────────────────────────────

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// ── 1. Pastilla que se desliza ─────────────────────────────────────────────
// Ya la dibuja segKnob.js en todos los selectores; aquí solo se le da el rebote
// leve (en el CSS de «Movimiento fino»).

// ── 2. Resalte que viaja en los desplegables ───────────────────────────────
// El desplegable de la app es un select personalizable (base-select): se le
// añade una capa que se coloca bajo la opción señalada.
function glideFor(sel) {
  let g = sel.querySelector(':scope > .sel-glide');
  if (!g) {
    g = document.createElement('div');
    g.className = 'sel-glide';
    g.setAttribute('aria-hidden', 'true');
    sel.prepend(g);
  }
  return g;
}
function moveSelGlide(opt, instant) {
  const sel = opt.closest('select');
  if (!sel || !sel.matches(':open')) return;
  const g = glideFor(sel);
  const snap = instant || reduced() || g.style.opacity !== '1';
  // Posición por medidas reales: lo que falta hasta la opción se suma a lo que ya llevaba.
  g.classList.add('sel-glide--snap');
  const o = opt.getBoundingClientRect(), r = g.getBoundingClientRect();
  const tx = (parseFloat(g.dataset.tx) || 0) + (o.left - r.left);
  const ty = (parseFloat(g.dataset.ty) || 0) + (o.top - r.top);
  g.dataset.tx = tx; g.dataset.ty = ty;
  if (!snap) { void g.offsetWidth; g.classList.remove('sel-glide--snap'); }
  g.style.transform = `translate(${tx}px, ${ty}px)`;
  g.style.width = `${o.width}px`;
  g.style.height = `${o.height}px`;
  g.style.opacity = '1';
  sel.classList.add('has-sel-glide');
}
function initSelectGlide() {
  document.addEventListener('pointerover', (e) => {
    const opt = e.target.closest?.('select option');
    if (opt && !opt.disabled) moveSelGlide(opt);
  }, true);
  document.addEventListener('focusin', (e) => {
    const opt = e.target.closest?.('select option');
    if (opt) moveSelGlide(opt);
  }, true);
  // Al cerrar, la capa se esconde para que la próxima vez aparezca en su sitio.
  document.addEventListener('change', (e) => { const g = e.target.querySelector?.(':scope > .sel-glide'); if (g) g.style.opacity = '0'; }, true);
  document.addEventListener('pointerleave', (e) => {
    if (e.target.matches?.('select')) { const g = e.target.querySelector(':scope > .sel-glide'); if (g) g.style.opacity = '0'; }
  }, true);
}

// ── 3. Arrastrar el número ─────────────────────────────────────────────────
// Número → sus botones − y +. Arrastrar a la derecha o hacia arriba sube.
const SCRUBS = [
  { el: '#bpm-display', minus: '#bpm-minus', plus: '#bpm-plus', px: 5, what: 'el BPM' },
  { el: '#tp-pitch-val', minus: '#tp-pitch-down', plus: '#tp-pitch-up', px: 18, what: 'el tono' },
];
function initScrub() {
  for (const s of SCRUBS) {
    const el = document.querySelector(s.el);
    if (!el || el.dataset.scrub) continue;
    el.dataset.scrub = '1';
    el.classList.add('is-scrub');
    const hint = `Arrastra para cambiar ${s.what} (Mayús: más fino)`;
    el.title = el.title ? `${el.title} · ${hint}` : hint;
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const minus = document.querySelector(s.minus), plus = document.querySelector(s.plus);
      if (!minus || !plus) return;
      const x0 = e.clientX, y0 = e.clientY;
      let done = 0, moved = false;
      el.setPointerCapture(e.pointerId);
      const onMove = (ev) => {
        const d = (ev.clientX - x0) - (ev.clientY - y0);     // derecha o arriba = más
        if (!moved && Math.abs(d) < 3) return;
        if (!moved) { moved = true; document.body.classList.add('is-scrubbing'); el.classList.add('is-scrubbing'); }
        const step = ev.shiftKey ? s.px * 3 : s.px;
        const want = Math.trunc(d / step);
        while (done < want) { plus.click(); done++; }
        while (done > want) { minus.click(); done--; }
      };
      const onUp = () => {
        // Tras arrastrar, el clic de soltar no abre la edición del número.
        // (Si ese clic no llega, el filtro caduca enseguida y no se come el siguiente.)
        if (moved) {
          const eat = (ce) => { ce.stopImmediatePropagation(); ce.preventDefault(); };
          el.addEventListener('click', eat, { capture: true, once: true });
          setTimeout(() => el.removeEventListener('click', eat, { capture: true }), 0);
        }
        el.removeEventListener('pointermove', onMove);
        el.removeEventListener('pointerup', onUp);
        el.removeEventListener('pointercancel', onUp);
        document.body.classList.remove('is-scrubbing');
        el.classList.remove('is-scrubbing');
      };
      el.addEventListener('pointermove', onMove);
      el.addEventListener('pointerup', onUp);
      el.addEventListener('pointercancel', onUp);
    });
  }
}

// ── 4. Números que ruedan ──────────────────────────────────────────────────
// Cuando cambia el texto, los dígitos que cambian entran rodando (arriba si
// sube, abajo si baja). El texto del elemento sigue siendo el mismo número.
const ROLLS = ['#bpm-display', '#tp-pitch-val', '.mtm-bpm-val', '.ln-xp-n'];
function rollOne(el) {
  if (el.dataset.roll) return;
  el.dataset.roll = '1';
  el.classList.add('roll-num');
  let last = el.textContent;
  let busy = false;
  const mo = new MutationObserver(() => {
    if (busy) return;
    // Mientras se edita a mano (hay un campo dentro), no se toca.
    if (el.querySelector(':scope > :not(.roll-d)')) { last = ''; return; }
    const now = el.textContent;
    if (now === last) return;
    const prev = last; last = now;
    if (reduced()) return;
    const up = (parseFloat(now.replace(/[^\d.+-]/g, '')) || 0) >= (parseFloat(prev.replace(/[^\d.+-]/g, '')) || 0);
    // Alinea por la derecha: compara dígito a dígito desde el final.
    const pad = Math.max(now.length, prev.length);
    const a = prev.padStart(pad, ' '), b = now.padStart(pad, ' ');
    busy = true;
    el.textContent = '';
    for (let i = 0; i < b.length; i++) {
      if (b[i] === ' ') continue;
      const span = document.createElement('span');
      span.className = 'roll-d';
      span.textContent = b[i];
      el.append(span);
      if (a[i] !== b[i]) {
        span.animate([
          { transform: `translateY(${up ? 45 : -45}%)`, opacity: 0, filter: 'blur(2px)' },
          { transform: 'translateY(0)', opacity: 1, filter: 'blur(0)' },
        ], { duration: 220, easing: 'cubic-bezier(.2,.9,.3,1.2)' });
      }
    }
    mo.takeRecords();
    busy = false;
  });
  mo.observe(el, { childList: true, characterData: true, subtree: true });
}
function initRolls(root = document) {
  for (const sel of ROLLS) root.querySelectorAll(sel).forEach(rollOne);
}

// ── Arranque ───────────────────────────────────────────────────────────────
export function initMotionKit() {
  initSelectGlide();
  initScrub();
  initRolls();
  // Lo que se crea más tarde (ventanas, Aprender, Stems) se monta al aparecer.
  let t = 0;
  new MutationObserver(() => {
    if (t) return;
    t = setTimeout(() => { t = 0; initRolls(); }, 200);
  }).observe(document.body, { childList: true, subtree: true });
}
