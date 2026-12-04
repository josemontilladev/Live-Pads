// ─────────────────────────────────────────────────────────────────────────
// Piezas visuales compartidas de Aprender: iconos de trazo, colores de portada,
// cabecera grande de las páginas de detalle (ejercicio, curso, guía) y barra
// superior de los ejercicios y lecciones en curso.
// ─────────────────────────────────────────────────────────────────────────

const escH = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export const ic = (p) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
export const DOC_ICON = ic('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>');
export const PLAY_ICON = ic('<path d="M8 5v14l11-7z"/>');
export const VIDEO_ICON = ic('<rect x="2" y="5" width="20" height="14" rx="3"/><path d="m10 9 5 3-5 3z" fill="currentColor"/>');
export const TEXT_ICON = ic('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>');
export const GROUP_ICON = {
  oido: ic('<path d="M6 8.5a6.5 6.5 0 1 1 13 0c0 6-6 6-6 10a3.5 3.5 0 1 1-7 0"/><path d="M15 8.5a2.5 2.5 0 0 0-5 0v1a2 2 0 1 1 0 4"/>'),
  acordes: ic('<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'),
  melodia: ic('<path d="M3 17c3-6 5-6 8-2s5 4 10-4"/>'),
  ritmo: ic('<ellipse cx="12" cy="9" rx="8" ry="3"/><path d="M4 9v6c0 1.7 3.6 3 8 3s8-1.3 8-3V9"/><path d="M7 3.5l3 3.8M17 3.5l-3 3.8"/>'),
  lectura: ic('<path d="M4 6h16M4 10h16M4 14h16M4 18h16"/><circle cx="9" cy="14" r="2" fill="currentColor"/><path d="M11 14V5"/>'),
  instrumentos: ic('<path d="M11.9 12.1l4.5-4.5"/><path d="M20.1 2.3a1 1 0 0 0-1.4 0l-1.1 1.1A2 2 0 0 0 17 4.8v1.4a2 2 0 0 1-.6 1.4 2 2 0 0 1 1.4-.6h1.4a2 2 0 0 0 1.4-.6l1.1-1.1a1 1 0 0 0 0-1.4z"/><path d="M6 16l2 2"/><path d="M8.2 9.9C8.7 8.8 9.8 8 11 8c2.8 0 5 2.2 5 5 0 1.2-.8 2.3-1.9 2.8l-.9.4A2 2 0 0 0 12 18a4 4 0 0 1-4 4c-3.3 0-6-2.7-6-6a4 4 0 0 1 4-4 2 2 0 0 0 1.8-1.2z"/>'),
  voz: ic('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
  sonido: ic('<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>'),
};
export const UI_ICON = {
  levels: ic('<path d="M4 20V14M10 20V9M16 20V4"/>'),
  clock: ic('<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/>'),
  book: ic('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/>'),
  trophy: ic('<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>'),
  headphones: ic('<path d="M3 14v-2a9 9 0 0 1 18 0v2"/><rect x="2" y="14" width="5" height="7" rx="2"/><rect x="17" y="14" width="5" height="7" rx="2"/>'),
  lock: ic('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
  check: ic('<polyline points="20 6 9 17 4 12"/>'),
  play: ic('<path d="M7 4.5v15l13-7.5z" fill="currentColor"/>'),
  layers: ic('<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>'),
  flag: ic('<path d="M4 22V4"/><path d="M4 4h13l-2.5 4.5L17 13H4"/>'),
  users: ic('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>'),
  speaker: ic('<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>'),
  mic: ic('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
  route: ic('<circle cx="6" cy="19" r="3"/><circle cx="18" cy="5" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/>'),
  youtube: ic('<rect x="2" y="5" width="20" height="14" rx="4"/><path d="m10 9 5 3-5 3z" fill="currentColor"/>'),
};

// Si se entra a un curso, ejercicio o guía desde una ruta, «volver» lleva a la ruta y lo dice.
let backOverride = null, colorOverride = null;
// Y toda la vista (cabecera, unidades, lección) toma el color de la ruta: una categoría, un color.
export const setBackOverride = (label, color) => { backOverride = label || null; colorOverride = (label && color) || null; };
export const tint = (c) => colorOverride || c;
const HOME_LABELS = new Set(['Cursos', 'Ejercicios', 'Recursos']);
const backLabel = (l) => (backOverride && HOME_LABELS.has(l) ? backOverride : l);

const PALETTE = ['#7c3aed', '#2563eb', '#db2777', '#ea580c', '#0891b2', '#16a34a', '#ca8a04', '#dc2626', '#4f46e5', '#0d9488'];
export const hueOf = (id) => PALETTE[[...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % PALETTE.length];
export const icourseIcon = (c) => (/rítm|ritm/i.test(c.title) ? GROUP_ICON.ritmo : /tablat/i.test(c.title) ? GROUP_ICON.instrumentos : /cifrad|caged/i.test(c.title) ? GROUP_ICON.acordes : GROUP_ICON.lectura);

/**
 * Cabecera grande de una página de detalle, con la estética de la portada.
 * o = { color, icon, badge, title, sub, chips:[{ icon, text }], back:{ label, attrs }, cta:{ label, attrs }, progress:{ n, t, label } }
 */
export function heroHtml(o) {
  const pct = o.progress && o.progress.t ? Math.round((o.progress.n / o.progress.t) * 100) : 0;
  return `<header class="ln-dhero" style="--c:${tint(o.color)}">
    ${o.back ? `<button type="button" class="ln-back ln-back--glass" ${o.back.attrs}>← ${escH(backLabel(o.back.label))}</button>` : ''}
    <div class="ln-dhero-main">
      <div class="ln-dhero-txt">
        <em>${escH(o.badge)}</em>
        <h1>${escH(o.title)}</h1>
        ${o.sub ? `<p>${escH(o.sub)}</p>` : ''}
        ${o.chips && o.chips.length ? `<div class="ln-dhero-chips">${o.chips.map((c) => `<span>${c.icon || ''}${escH(c.text)}</span>`).join('')}</div>` : ''}
        <div class="ln-dhero-foot">
          ${o.cta ? `<button type="button" class="ln-dhero-cta" ${o.cta.attrs}>${UI_ICON.play}${escH(o.cta.label)}</button>` : ''}
          ${o.progress ? `<div class="ln-dhero-prog"><span><i style="width:${pct}%"></i></span><small>${escH(o.progress.label)}</small></div>` : ''}
        </div>
      </div>
      <span class="ln-dhero-ic" aria-hidden="true">${o.icon}</span>
    </div>
  </header>`;
}

/** Barra superior de un ejercicio o lección en curso: volver, icono, título y lo que vaya a la derecha. */
export function topbarHtml({ color, icon, badge, title, back, right = '' }) {
  return `<div class="ln-player-top ln-topbar" style="--c:${tint(color)}">
    <button type="button" class="ln-back" ${back.attrs}>← ${escH(backLabel(back.label))}</button>
    <span class="ln-topbar-ic" aria-hidden="true">${icon}</span>
    <span class="ln-topbar-txt"><small>${escH(badge)}</small><h2>${title}</h2></span>
    <span class="ln-topbar-right">${right}</span>
  </div>`;
}
