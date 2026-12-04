// ─────────────────────────────────────────────────────────────────────────
// «Herramientas»: un solo botón en la cabecera abre un panel con todas las
// herramientas (piano, metrónomo, caja de ritmos, guitarra, afinador, acordes,
// voces), cada una con su icono, su nombre y para qué sirve. Así la cabecera
// queda limpia. Los botones de siempre siguen en el DOM, ocultos: atajos, MIDI,
// Aprender y la búsqueda los «pulsan» igual que antes, y el panel también.
// ─────────────────────────────────────────────────────────────────────────

export const TOOLS = [
  { id: 'btn-piano-pads',  name: 'Piano',            desc: 'Toca y escucha notas, también con tu teclado MIDI', color: '#6366f1', group: 'Tocar' },
  { id: 'btn-metro-pads',  name: 'Metrónomo',        desc: 'Tempo, compás y subdivisiones',                     color: '#f59e0b', group: 'Tocar' },
  { id: 'btn-grooves',     name: 'Caja de ritmos',   desc: 'Ritmos de batería al tempo, por estilo o tuyos',    color: '#10b981', group: 'Tocar' },
  { id: 'btn-guitar',      name: 'Guitarra y bajo',  desc: 'Acordes, rasgueo y bajo de la canción que suena',   color: '#ef4444', group: 'Tocar' },
  { id: 'btn-tuner-pads',  name: 'Afinador',         desc: 'La nota y su afinación con el micrófono',           color: '#06b6d4', group: 'Escuchar y preparar' },
  { id: 'btn-chords-pads', name: 'Detectar acordes', desc: 'De la pista, de un archivo o en vivo',              color: '#a855f7', group: 'Escuchar y preparar' },
  { id: 'btn-vocal',       name: 'Voces',            desc: 'Calentamiento vocal y prueba de rango',             color: '#ec4899', group: 'Escuchar y preparar' },
];

const ICON = '<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><path d="M17.25 13.5v7.5M13.5 17.25H21"/></svg>';

let btn = null, pop = null, mo = null;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const target = (t) => document.getElementById(t.id);
const isOn = (b) => !!b && b.getAttribute('aria-pressed') === 'true';

function paintBtn() {
  if (!btn) return;
  const on = TOOLS.some((t) => isOn(target(t)));
  btn.classList.toggle('has-active', on);
}

function close() {
  if (!pop) return;
  pop.remove(); pop = null;
  btn?.setAttribute('aria-expanded', 'false');
  document.removeEventListener('pointerdown', onOutside, true);
  document.removeEventListener('keydown', onKey, true);
  window.removeEventListener('resize', close);
}
function onOutside(e) { if (pop && !pop.contains(e.target) && !btn.contains(e.target)) close(); }
function onKey(e) {
  if (!pop) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); btn.focus(); return; }
  const items = [...pop.querySelectorAll('.tl-item')];
  const i = items.indexOf(document.activeElement);
  const move = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
  if (move && items.length) { e.preventDefault(); items[(i + move + items.length) % items.length].focus(); }
}

function place() {
  const r = btn.getBoundingClientRect();
  const w = pop.offsetWidth, h = pop.offsetHeight;
  const left = Math.min(Math.max(8, r.right - w), window.innerWidth - w - 8);
  let top = r.bottom + 8;
  if (top + h + 8 > window.innerHeight) top = Math.max(8, window.innerHeight - h - 8);
  pop.style.left = left + 'px';
  pop.style.top = top + 'px';
}

function open() {
  close();
  const groups = [];
  for (const t of TOOLS) {
    const b = target(t);
    if (!b) continue;
    let g = groups.find((x) => x.name === t.group);
    if (!g) groups.push(g = { name: t.group, items: [] });
    g.items.push({ t, b });
  }
  pop = document.createElement('div');
  pop.className = 'tl-pop';
  pop.id = 'tools-pop';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', 'Herramientas');
  pop.innerHTML = `<div class="tl-head"><b>Herramientas</b><small>Se abren encima de lo que estés usando</small></div>
    ${groups.map((g) => `<section class="tl-group"><h3>${esc(g.name)}</h3><div class="tl-list">${g.items.map(({ t, b }) => {
      const on = isOn(b), locked = b.classList.contains('lp-locked');
      const svg = (b.querySelector('svg') || {}).outerHTML || '';
      return `<button type="button" class="tl-item${on ? ' is-on' : ''}" data-tool="${t.id}" style="--tc:${t.color}">
        <span class="tl-ic" aria-hidden="true">${svg}</span>
        <span class="tl-txt"><b>${esc(t.name)}${on ? '<em>Abierto</em>' : ''}${locked ? '<em class="tl-pro">Pro</em>' : ''}</b><small>${esc(t.desc)}</small></span>
      </button>`;
    }).join('')}</div></section>`).join('')}`;
  document.body.append(pop);
  place();
  btn.setAttribute('aria-expanded', 'true');
  pop.addEventListener('click', (e) => {
    const it = e.target.closest('.tl-item');
    if (!it) return;
    const b = document.getElementById(it.dataset.tool);
    close();
    b?.click();
  });
  document.addEventListener('pointerdown', onOutside, true);
  document.addEventListener('keydown', onKey, true);
  window.addEventListener('resize', close);
  pop.querySelector('.tl-item')?.focus({ preventScroll: true });
}

export function toggleToolsLauncher() { if (pop) close(); else open(); }

export function initToolsLauncher() {
  const actions = document.querySelector('#topbar .topbar-actions');
  if (!actions || btn) return;
  for (const t of TOOLS) target(t)?.classList.add('tb-tool');
  btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'icon-btn tl-btn';
  btn.id = 'btn-tools';
  btn.title = 'Herramientas: piano, metrónomo, caja de ritmos, guitarra, afinador, acordes y voces';
  btn.setAttribute('aria-label', 'Herramientas');
  btn.setAttribute('aria-haspopup', 'dialog');
  btn.setAttribute('aria-expanded', 'false');
  btn.innerHTML = `${ICON}<span class="tl-btn-label">Herramientas</span><span class="tl-dot" aria-hidden="true"></span>`;
  btn.addEventListener('click', (e) => { e.stopPropagation(); toggleToolsLauncher(); });
  // Donde estaba el primer botón de herramienta (tras «Directo táctil»).
  const first = document.getElementById('btn-piano-pads');
  if (first && first.parentElement === actions) first.before(btn); else actions.append(btn);
  // Punto en el botón mientras alguna herramienta está abierta (piano, ritmos, guitarra).
  mo = new MutationObserver(paintBtn);
  for (const t of TOOLS) { const b = target(t); if (b) mo.observe(b, { attributes: true, attributeFilter: ['aria-pressed', 'class'] }); }
  paintBtn();
}
