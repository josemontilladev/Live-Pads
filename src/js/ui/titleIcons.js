// ─────────────────────────────────────────────────────────────────────────
// Iconos en toda la app con la librería de LivePads (lpIcons.js):
//  · Cada modal, ventana y panel que se abre lleva en su título un distintivo
//    con su icono (elegido por el título o por data-lpi en el contenedor).
//  · Cabecera, pestañas de pantalla (Pads, Stems, Aprender) y Ajustes usan los
//    mismos dibujos, así todo comparte trazo, esquinas y tamaño.
// ─────────────────────────────────────────────────────────────────────────

import { lpIcon, iconForTitle } from './lpIcons.js';

// Contenedores que cuentan como «ventana».
const CONTAINERS = '[role="dialog"], [aria-modal="true"], .dialog-box, .tl-pop, [class$="-modal"], [class*="-modal "]';
// Títulos de ventanas que no se marcan como diálogo: se decoran directamente.
const LOOSE_TITLES = [['.lyrics-modal-title', 'lyrics'], ['.svc-chooser-head > h4', 'calendar'], ['.svc-create-head > h4', 'setlist']];
// Dentro, lo que puede ser su título (el primero de arriba gana).
const TITLE_SEL = 'h1, h2, h3, [id$="-title"], [class$="-title"], [class*="-title "], .title, '
  + ':is([class$="-head"], [class*="-head "], [class$="-header"], [class$="-hd"]) > :is(b, strong):first-child';
// Títulos que no se tocan: piezas sueltas dentro de listas, tarjetas o menús.
const NOT_IN = 'button, li, label, select, table, .card-more-menu, .ln-book, .ln-lrow, .tl-item';
// Ventanas que ya traen su propio icono grande en la cabecera (se respetan).
const OWN_ICON = '.ln-topbar-ic, .ln-dhero-ic, .tl-ic, .newsong-head-icon, .ssl-title-icon, .lp-ti';

const STATIC = [
  // Cabecera
  ['#btn-cues', 'send'], ['#btn-live-mode', 'live'], ['#btn-live-touch', 'touch'], ['#btn-companion', 'phone'],
  ['#btn-piano-pads', 'piano'], ['#btn-metro-pads', 'metronome'], ['#btn-tuner-pads', 'tuner'], ['#btn-vocal', 'voice'],
  ['#btn-grooves', 'drum'], ['#btn-guitar', 'guitar'], ['#btn-chords-pads', 'chords'], ['#btn-chordpad', 'chordpad'], ['#btn-tools', 'tools'],
  // Ajustes
  ['.stab[data-tab="audio"]', 'speaker'], ['.stab[data-tab="midi"]', 'midi'], ['.stab[data-tab="themes"]', 'palette'],
  ['.stab[data-tab="library"]', 'folder'], ['.stab[data-tab="account"]', 'user'], ['.stab[data-tab="preflight"]', 'checklist'],
  ['.stab[data-tab="shortcuts"]', 'keyboard'], ['.stab[data-tab="about"]', 'info'],
];
// Ajustes: cada sección con su título y el mismo icono que su pestaña.
const SETTINGS = [['audio', 'Audio', 'speaker'], ['midi', 'MIDI y teclado', 'midi'], ['themes', 'Temas', 'palette'],
  ['library', 'Biblioteca', 'folder'], ['account', 'Cuenta', 'user'], ['preflight', 'Pre-vuelo', 'checklist'],
  ['companion', 'Companion', 'phone'], ['shortcuts', 'Atajos', 'keyboard'], ['about', 'Acerca de LivePads', 'info']];
// Pantallas: Pads, Stems y Aprender con su icono en la pestaña.
const SCREENS = [['pads', 'pads'], ['stems', 'tracks'], ['learn', 'graduation']];

function swapSvg(el, name) {
  if (!el) return;
  const old = el.querySelector(':scope > svg');
  const size = old ? (parseFloat(old.getAttribute('width')) || Math.round(old.getBoundingClientRect().width) || 20) : 20;
  const tmp = document.createElement('span');
  tmp.innerHTML = lpIcon(name, size);
  const svg = tmp.firstElementChild;
  // Conserva las clases del dibujo anterior (estados como .upd-ico).
  if (old) { old.classList.forEach((c) => svg.classList.add(c)); old.replaceWith(svg); } else el.prepend(svg);
}

export function applyStaticIcons(root = document) {
  for (const [sel, name] of STATIC) root.querySelectorAll(sel).forEach((el) => { if (el.querySelector(':scope > svg')?.dataset.lpi !== name) swapSvg(el, name); });
  for (const [tab, text, name] of SETTINGS) {
    const body = root.querySelector(`#tab-${tab}`);
    if (body && !body.querySelector(':scope > .sb-page-head')) {
      body.insertAdjacentHTML('afterbegin', `<h2 class="sb-page-head lp-tt"><span class="lp-ti" aria-hidden="true">${lpIcon(name, 18)}</span><span>${text}</span></h2>`);
      body.classList.add('has-head');
    }
  }
  for (const [ws, name] of SCREENS) {
    const tab = root.querySelector(`.ws-tab[data-workspace="${ws}"]`);
    if (tab && !tab.querySelector('.lpi')) { tab.insertAdjacentHTML('afterbegin', lpIcon(name, 15, 'ws-tab-ic')); tab.classList.add('has-lpi'); }
  }
}

const normT = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, '').trim();
function pickTitle(box) {
  const top = box.getBoundingClientRect().top;
  const label = normT(box.getAttribute('aria-label'));
  let best = null, bestTop = Infinity, match = null;
  for (const el of box.querySelectorAll(TITLE_SEL)) {
    if (el.matches('input, textarea, select, svg *') || el.closest(NOT_IN)) continue;
    // Debe ser de este contenedor (no de un diálogo anidado).
    if (el.closest(CONTAINERS) !== box) continue;
    const txt = (el.textContent || '').trim();
    if (txt.length < 2 || txt.length > 70) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || r.top - top > 150) continue;
    // El que dice lo mismo que la etiqueta de la ventana gana siempre.
    const nt = normT(txt);
    if (label && !match && nt.length >= 4 && (label.startsWith(nt.slice(0, 12)) || nt.startsWith(label.slice(0, 12)))) match = el;
    if (r.top < bestTop - 1) { best = el; bestTop = r.top; }
  }
  return match || best;
}

function decorate(box) {
  if (box.hasAttribute('data-lpi-skip') || box.dataset.lpiDone === 'own') return;
  // Ya decorado y el distintivo sigue ahí (si el título se reescribió, se pone de nuevo).
  if (box.dataset.lpiDone === '1' && box.querySelector('.lp-ti')) return;
  if (!box.getBoundingClientRect().width) return;            // aún oculto: se vuelve a mirar al mostrarse
  const title = pickTitle(box);
  if (!title) return;
  const head = title.parentElement;
  if (title.querySelector(OWN_ICON) || (head && head.querySelector(`:scope > :is(${OWN_ICON})`))) { box.dataset.lpiDone = 'own'; return; }
  box.dataset.lpiDone = '1';
  const label = box.getAttribute('aria-label') || title.textContent;
  const name = box.dataset.lpi || title.dataset.lpi || iconForTitle(label);
  title.classList.add('lp-tt');
  title.insertAdjacentHTML('afterbegin', `<span class="lp-ti" aria-hidden="true">${lpIcon(name, 18)}</span>`);
}

// Se mira como mucho cada 120 ms (los medidores y animaciones cambian clases a menudo).
let timer = 0;
function scan() {
  timer = 0;
  document.querySelectorAll(CONTAINERS).forEach((b) => { try { decorate(b); } catch (_) {} });
  for (const [sel, name] of LOOSE_TITLES) {
    document.querySelectorAll(sel).forEach((t) => {
      if (t.querySelector('.lp-ti') || !t.getBoundingClientRect().width) return;
      t.classList.add('lp-tt');
      t.insertAdjacentHTML('afterbegin', `<span class="lp-ti" aria-hidden="true">${lpIcon(name, 18)}</span>`);
    });
  }
}
const schedule = () => { if (!timer) timer = setTimeout(scan, 120); };

/** El título del diálogo genérico cambió: que vuelva a elegir icono. */
export function refreshTitleIcon(box) {
  if (!box) return;
  box.querySelectorAll('.lp-ti').forEach((e) => e.remove());
  delete box.dataset.lpiDone;
  schedule();
}

export function initTitleIcons() {
  applyStaticIcons();
  new MutationObserver((ms) => {
    for (const m of ms) {
      // Cambios dentro de nuestros propios distintivos no cuentan.
      if (m.target.closest && m.target.closest('.lp-ti')) continue;
      schedule(); return;
    }
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'open'] });
  schedule();
  // El botón «Herramientas» y algunas pestañas se crean un poco después.
  setTimeout(() => applyStaticIcons(), 1500);
}
