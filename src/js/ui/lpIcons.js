// ─────────────────────────────────────────────────────────────────────────
// Iconos de LivePads: una sola librería con un solo estilo.
//   · rejilla de 24 × 24, trazo de 1,75 en el color del texto (currentColor)
//   · extremos y uniones redondeados, esquinas de radio 2,5–3
//   · sin rellenos salvo puntos pequeños (clase «f»: se rellenan)
// Cada pantalla, modal y ventana lleva el suyo (titleIcons.js) y los botones
// de la cabecera, Ajustes y Herramientas usan estos mismos dibujos.
// ─────────────────────────────────────────────────────────────────────────

const P = {
  // Música y herramientas
  metronome: '<path d="M9.6 3.6A1.5 1.5 0 0 1 11 2.5h2a1.5 1.5 0 0 1 1.4 1.1l4 15.6a1.5 1.5 0 0 1-1.4 1.8H7a1.5 1.5 0 0 1-1.4-1.8z"/><path d="M8.2 16.5h7.6"/><path d="M12 16.5 17 7"/><circle class="f" cx="15.3" cy="10.2" r="1.3"/>',
  tuner: '<path d="M8 3v7a4 4 0 0 0 8 0V3"/><path d="M12 14v7"/><path d="M9.5 21h5"/>',
  piano: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M8.5 4v8.5M15.5 4v8.5M12 12.5V20M7.5 12.5h2M14.5 12.5h2"/>',
  pianoroll: '<rect x="3" y="3.5" width="18" height="17" rx="3"/><path d="M7.5 3.5v17"/><path d="M10.5 8h5M12.5 12h5.5M10.5 16h3.5"/>',
  drum: '<ellipse cx="12" cy="9" rx="8" ry="3"/><path d="M4 9v6c0 1.7 3.6 3 8 3s8-1.3 8-3V9"/><path d="M7 3.5l3 3.6M17 3.5l-3 3.6"/>',
  pads: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
  guitar: '<path d="m13.5 10.5 6-6"/><path d="m18 3 3 3"/><path d="M8.6 10c.6-1.2 1.8-2 3.2-2a3.7 3.7 0 0 1 3.7 3.7c0 1.4-.8 2.6-2 3.2l-.6.3a2 2 0 0 0-1.1 1.7 4.3 4.3 0 0 1-4.3 4.3A4.4 4.4 0 0 1 3 16.7a4.3 4.3 0 0 1 4.3-4.3A2 2 0 0 0 9 11.3z"/><circle class="f" cx="10.5" cy="13.5" r="1.2"/>',
  chordpad: '<rect x="2.5" y="5" width="19" height="14" rx="3"/><rect x="5.5" y="8" width="3.5" height="3.5" rx="1"/><rect x="10.25" y="8" width="3.5" height="3.5" rx="1"/><rect x="15" y="8" width="3.5" height="3.5" rx="1"/><path d="M6 15.5h12"/>',
  chords: '<path d="M2.5 13a2 2 0 0 0 2-2V7.5a2 2 0 0 1 4 0V19a2 2 0 0 0 4 0V5a2 2 0 0 1 4 0v11.5a2 2 0 0 0 4 0V13a2 2 0 0 1 1-1.7"/>',
  voice: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c.7-3.6 3-5.8 6-5.8s5.3 2.2 6 5.8"/><path d="M16.8 6a4.3 4.3 0 0 1 0 5M19.5 3.8a8 8 0 0 1 0 9.4"/>',
  mic: '<rect x="9" y="2.5" width="6" height="11.5" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0"/><path d="M12 17.5V21"/><path d="M9 21h6"/>',
  note: '<path d="M9 18V5.5l11-2.2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  wave: '<path d="M3 12h1.5M7 8v8M10.5 5v14M14 9v6M17.5 6.5v11M21 12h-.5"/>',
  tracks: '<rect x="3" y="4" width="18" height="4.5" rx="1.8"/><rect x="3" y="10" width="13" height="4.5" rx="1.8"/><rect x="3" y="16" width="9" height="4" rx="1.8"/>',
  mixer: '<path d="M6 3.5v4M6 12.5v8M12 3.5v10M12 18v2.5M18 3.5v2M18 10.5v10"/><circle cx="6" cy="10" r="2.3"/><circle cx="12" cy="15.7" r="2.3"/><circle cx="18" cy="8" r="2.3"/>',
  loop: '<path d="M17 3.5 20 6.5l-3 3"/><path d="M4 11.5v-1a4 4 0 0 1 4-4h12"/><path d="m7 20.5-3-3 3-3"/><path d="M20 12.5v1a4 4 0 0 1-4 4H4"/>',
  transpose: '<path d="M7 20V5"/><path d="m3.5 8.5 3.5-3.5 3.5 3.5"/><path d="M17 4v15"/><path d="m13.5 15.5 3.5 3.5 3.5-3.5"/>',
  click: '<circle cx="12" cy="12" r="8.5"/><circle class="f" cx="12" cy="12" r="2.2"/><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2"/>',
  midi: '<circle cx="12" cy="12" r="9"/><circle class="f" cx="7.6" cy="12" r="1.1"/><circle class="f" cx="9" cy="8.2" r="1.1"/><circle class="f" cx="12" cy="6.8" r="1.1"/><circle class="f" cx="15" cy="8.2" r="1.1"/><circle class="f" cx="16.4" cy="12" r="1.1"/><path d="M10.5 17h3"/>',
  keyboard: '<rect x="2.5" y="5.5" width="19" height="13" rx="3"/><path d="M6.5 9.5h.01M10 9.5h.01M14 9.5h.01M17.5 9.5h.01M6.5 12.5h.01M10 12.5h.01M14 12.5h.01M17.5 12.5h.01M8 15.5h8"/>',
  headphones: '<path d="M3.5 17v-4.5a8.5 8.5 0 0 1 17 0V17"/><rect x="3.5" y="14" width="4.5" height="6.5" rx="2"/><rect x="16" y="14" width="4.5" height="6.5" rx="2"/>',
  speaker: '<path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.3 6.3a8 8 0 0 1 0 11.4"/>',
  // Letra, canciones y servicio
  lyrics: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  song: '<rect x="3.5" y="3" width="17" height="18" rx="3"/><path d="M10.5 16.5V9l5-1v6.5"/><circle cx="9" cy="16.5" r="1.6"/><circle cx="14" cy="14.5" r="1.6"/>',
  setlist: '<path d="M9 6h11M9 12h11M9 18h11"/><circle class="f" cx="4.8" cy="6" r="1.3"/><circle class="f" cx="4.8" cy="12" r="1.3"/><circle class="f" cx="4.8" cy="18" r="1.3"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M8 14h3M8 17h6"/>',
  map: '<path d="M9 4.5 3.5 6.8v13l5.5-2.3 6 2.3 5.5-2.3v-13L15 6.8z"/><path d="M9 4.5v13M15 6.8v13"/>',
  layers: '<path d="m12 3 9 4.5-9 4.5-9-4.5z"/><path d="m3 12 9 4.5 9-4.5"/><path d="m3 16.5 9 4.5 9-4.5"/>',
  sections: '<rect x="3" y="5" width="5" height="14" rx="2"/><rect x="9.5" y="5" width="5" height="14" rx="2"/><rect x="16" y="5" width="5" height="14" rx="2"/>',
  checklist: '<path d="m3.5 6.5 1.8 1.8 3-3.3M3.5 13l1.8 1.8 3-3.3"/><path d="M11.5 7h9M11.5 13.5h9M11.5 19.5h9"/>',
  message: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v9a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4h0A1.5 1.5 0 0 1 4 15.5z"/><path d="M8 8.5h8M8 12h5"/>',
  send: '<path d="M21 3 3.5 10.6l7 2.9 2.9 7z"/><path d="m21 3-10.5 10.5"/>',
  live: '<circle cx="12" cy="12" r="2.3"/><path d="M7.8 16.2a6 6 0 0 1 0-8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.9 19.1a10 10 0 0 1 0-14.2M19.1 4.9a10 10 0 0 1 0 14.2"/>',
  touch: '<rect x="3" y="4" width="18" height="16" rx="3"/><rect x="6.5" y="7.5" width="4.5" height="3.5" rx="1"/><rect x="13" y="7.5" width="4.5" height="3.5" rx="1"/><rect x="6.5" y="13" width="4.5" height="3.5" rx="1"/><rect x="13" y="13" width="4.5" height="3.5" rx="1"/>',
  display: '<rect x="2.5" y="4" width="19" height="12.5" rx="3"/><path d="M8.5 20.5h7M12 16.5v4"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="9.5" r="1.8"/><path d="m21 15.5-4.5-4.5L7 20"/>',
  timer: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2"/><path d="M9.5 2.5h5M12 2.5V6"/>',
  phone: '<rect x="6.5" y="2.5" width="11" height="19" rx="3"/><path d="M10.5 18.5h3M9.5 7h5M9.5 10.5h5M9.5 14h3"/>',
  // Archivos, nube y biblioteca
  library: '<path d="M4 19.5V5a2 2 0 0 1 2-2h2v18H6a2 2 0 0 1-2-1.5z"/><path d="M8 3h3.5v18H8"/><path d="m14 4.3 3.2-.8 3.6 15.7-3.2.8z"/>',
  folder: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.7l2 2.2h7.3A2.5 2.5 0 0 1 21 9.7v7.8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/>',
  pack: '<path d="m12 2.8 8.5 4.6v9.2L12 21.2l-8.5-4.6V7.4z"/><path d="m3.7 7.5 8.3 4.5 8.3-4.5M12 12v9"/>',
  import: '<path d="M12 3.5v11"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M4 15.5v2A2.5 2.5 0 0 0 6.5 20h11a2.5 2.5 0 0 0 2.5-2.5v-2"/>',
  upload: '<path d="M12 15V4"/><path d="m7.5 8.5 4.5-4.5 4.5 4.5"/><path d="M4 15.5v2A2.5 2.5 0 0 0 6.5 20h11a2.5 2.5 0 0 0 2.5-2.5v-2"/>',
  cloud: '<path d="M7 18.5a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.6 1.6 3.7 3.7 0 0 1-.5 7.4z"/>',
  sync: '<path d="M20 11a8 8 0 0 0-14.3-4.6L4 8.5"/><path d="M4 3.5v5h5"/><path d="M4 13a8 8 0 0 0 14.3 4.6l1.7-2.1"/><path d="M20 20.5v-5h-5"/>',
  merge: '<circle cx="6.5" cy="5.5" r="2.3"/><circle cx="6.5" cy="18.5" r="2.3"/><circle cx="17.5" cy="12" r="2.3"/><path d="M6.5 7.8v8.4M8.6 6.6c4 .8 6.4 2.6 7 4.2"/>',
  save: '<path d="M5.5 3.5h10l4 4v11a2 2 0 0 1-2 2h-12a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z"/><path d="M8 3.5v4.5h7V3.5M7.5 20.5v-6h9v6"/>',
  share: '<circle cx="17.5" cy="5.5" r="2.5"/><circle cx="6.5" cy="12" r="2.5"/><circle cx="17.5" cy="18.5" r="2.5"/><path d="m8.7 10.7 6.6-3.9M8.7 13.3l6.6 3.9"/>',
  link: '<path d="M10 14a4.2 4.2 0 0 0 6 0l3-3a4.2 4.2 0 0 0-6-6l-1 1"/><path d="M14 10a4.2 4.2 0 0 0-6 0l-3 3a4.2 4.2 0 0 0 6 6l1-1"/>',
  // Sistema y cuenta
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 14.6a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5v.2a2 2 0 0 1-4 0v-.1a1.6 1.6 0 0 0-1.1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1h-.2a2 2 0 0 1 0-4h.1a1.6 1.6 0 0 0 1.5-1.1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5v-.2a2 2 0 0 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1h.2a2 2 0 0 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>',
  sliders: '<path d="M4 6.5h9M17 6.5h3M4 12h3M11 12h9M4 17.5h11M19 17.5h1"/><circle cx="15" cy="6.5" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="17.5" r="2"/>',
  palette: '<path d="M12 3a9 9 0 0 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.2-.3-.4-.5-.8-.5-1.3a1.8 1.8 0 0 1 1.8-1.8h2.1A4.3 4.3 0 0 0 21 10.7C21 6.4 17 3 12 3z"/><circle class="f" cx="7.5" cy="11.5" r="1.2"/><circle class="f" cx="10" cy="7.5" r="1.2"/><circle class="f" cx="14.5" cy="7.5" r="1.2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.8-3.8 3.8-6 7.5-6s6.7 2.2 7.5 6"/>',
  team: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.7-3.4 3.3-5.5 6.5-5.5s5.8 2.1 6.5 5.5"/><path d="M15.5 4.8a3.5 3.5 0 0 1 0 6.4M18 14.8c1.8.8 3 2.6 3.5 5.2"/>',
  crown: '<path d="m3.5 8 4.3 3.5L12 5l4.2 6.5L20.5 8 19 17.5H5z"/><path d="M5.5 20.5h13"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="10.5" rx="3"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle class="f" cx="12" cy="7.8" r="1.1"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.3a2.6 2.6 0 0 1 5 .9c0 1.7-2.5 2.2-2.5 3.8"/><circle class="f" cx="12" cy="17.2" r="1.1"/>',
  warning: '<path d="M10.3 4.2a2 2 0 0 1 3.4 0l7.6 13.2a2 2 0 0 1-1.7 3H4.4a2 2 0 0 1-1.7-3z"/><path d="M12 9.5v4"/><circle class="f" cx="12" cy="16.8" r="1.1"/>',
  gift: '<rect x="3.5" y="8" width="17" height="4.5" rx="1.5"/><path d="M5 12.5v6.5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6.5M12 8v13"/><path d="M12 8C10.5 4.5 7 4 7 6.2 7 8 10 8 12 8zM12 8c1.5-3.5 5-4 5-1.8C17 8 14 8 12 8z"/>',
  sparkles: '<path d="M10 3.5 11.6 8a2.5 2.5 0 0 0 1.5 1.5l4.4 1.5-4.4 1.6a2.5 2.5 0 0 0-1.5 1.5L10 18.5 8.4 14a2.5 2.5 0 0 0-1.5-1.5L2.5 11l4.4-1.5A2.5 2.5 0 0 0 8.4 8z"/><path d="M18.5 3v4M16.5 5h4M18 16.5v3.5M16.2 18.2h3.6"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
  scan: '<path d="M3.5 8V6a2.5 2.5 0 0 1 2.5-2.5h2M16 3.5h2A2.5 2.5 0 0 1 20.5 6v2M20.5 16v2a2.5 2.5 0 0 1-2.5 2.5h-2M8 20.5H6A2.5 2.5 0 0 1 3.5 18v-2"/><path d="M7 12h10"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4.5h11.5l-2.5 4 2.5 4H5"/>',
  pencil: '<path d="M16.5 3.8a2.3 2.3 0 0 1 3.3 3.3L8 19l-4.5 1.2L4.7 15.8z"/><path d="m14.5 6 3.3 3.3"/>',
  trash: '<path d="M4 6.5h16M9.5 6.5V4.5a1.5 1.5 0 0 1 1.5-1.5h2a1.5 1.5 0 0 1 1.5 1.5v2"/><path d="M6 6.5 7 19a2 2 0 0 0 2 1.8h6a2 2 0 0 0 2-1.8l1-12.5"/><path d="M10 11v5.5M14 11v5.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2H4.5z"/><path d="M10 20.5a2.3 2.3 0 0 0 4 0"/>',
  bolt: '<path d="M13.5 2.5 4.5 13.5h7l-1 8 9-11h-7z"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5"/><path d="M8.5 7.5h7"/>',
  graduation: '<path d="m12 4 10 5-10 5L2 9z"/><path d="M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5"/><path d="M22 9v5"/>',
  window: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18"/><circle class="f" cx="6.5" cy="6.5" r=".9"/><circle class="f" cx="9.3" cy="6.5" r=".9"/>',
  tools: '<rect x="3" y="3" width="7.5" height="7.5" rx="2.2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2.2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2.2"/><path d="M17.25 13.5v7.5M13.5 17.25H21"/>',
  download: '<path d="M12 4v11"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M5 19.5h14"/>',
  stems: '<path d="M4 7h2M8 4.5v5M11 6v2M4 17h3M9 14v6M12 15.5v3M14.5 7h1.5M18 5v4M20 6.3v1.4M15 17h1.5M18.5 13.5v7"/>',
};

export const LP_ICON_NAMES = Object.keys(P);

/** SVG de la librería. `size` en px; `cls` clases extra. Desconocido → «window». */
export function lpIcon(name, size = 20, cls = '') {
  const body = P[name] || P.window;
  return `<svg class="lpi${cls ? ' ' + cls : ''}" data-lpi="${P[name] ? name : 'window'}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
}

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// Título (o etiqueta) → icono. La primera regla que encaja gana: lo específico arriba.
const RULES = [
  [/piano roll|editor de notas/, 'pianoroll'],
  [/cambiar la letra|sacar la letra|letra sincron/, 'lyrics'],
  [/mapeo|asignar control/, 'midi'],
  [/pre-?vuelo|por revisar/, 'checklist'],
  [/respaldo/, 'sync'],
  [/selector de sonido|sonido del pad/, 'speaker'],
  [/vista de directo|directo tactil/, 'touch'],
  [/metronomo|compas|subdivision|tempo/, 'metronome'],
  [/afinador/, 'tuner'],
  [/sonido del teclado|teclado midi|atajos/, 'keyboard'],
  [/piano/, 'piano'],
  [/caja de ritmos|ritmo|groove|bateria|kit/, 'drum'],
  [/guitarra|bajo/, 'guitar'],
  [/^acordes$/, 'chordpad'],
  [/acorde/, 'chords'],
  [/calentamiento|rango vocal|estudio de voces|voces|vocal/, 'voice'],
  [/nota de voz|grabar|grabacion/, 'mic'],
  [/con ia|\bia\b|ayuda para armar|con ayuda|sugerencia/, 'sparkles'],
  [/proyeccion|en la tv|tv\b|pantalla externa/, 'display'],
  [/fondo/, 'image'],
  [/cuenta atras|temporizador|reloj midi/, 'timer'],
  [/mapa/, 'map'],
  [/medley/, 'layers'],
  [/secciones|por secciones|estructura/, 'sections'],
  [/click/, 'click'],
  [/mezcla|mezclador|consola/, 'mixer'],
  [/subir el tono|tono|transpo/, 'transpose'],
  [/letra/, 'lyrics'],
  [/pistas|multitrack|stems/, 'tracks'],
  [/carpeta/, 'folder'],
  [/pack|biblioteca|libreria/, 'library'],
  [/subir|lotes|compartir un pack/, 'upload'],
  [/importar/, 'import'],
  [/exportar|descargar/, 'download'],
  [/planning center|calendario|fecha/, 'calendar'],
  [/servicio|setlist|lista/, 'setlist'],
  [/planes|plan pro|suscrip/, 'crown'],
  [/que hay de nuevo|novedades/, 'gift'],
  [/respaldo|sincroniz|copia de seguridad/, 'sync'],
  [/conflicto/, 'merge'],
  [/revisar|verificacion|antes del servicio|comprobar/, 'checklist'],
  [/analizar/, 'scan'],
  [/reportar|reporte/, 'flag'],
  [/notas para la banda|indicaciones|mensaje/, 'message'],
  [/companion|movil/, 'phone'],
  [/midi/, 'midi'],
  [/tema|apariencia|colores/, 'palette'],
  [/cuenta|sesion|perfil|usuario/, 'user'],
  [/equipo|banda/, 'team'],
  [/ajustes|configuracion|opciones|preferencias/, 'sliders'],
  [/audio|salida|sonido/, 'speaker'],
  [/acerca|informacion/, 'info'],
  [/ayuda|como funciona/, 'help'],
  [/eliminar|borrar|quitar/, 'trash'],
  [/renombrar|nombre|editar/, 'pencil'],
  [/guardar/, 'save'],
  [/nuevo|nueva|crear|anadir|agregar/, 'plus'],
  [/cancion/, 'song'],
  [/aprender|curso|ejercicio/, 'graduation'],
  [/herramientas/, 'tools'],
  [/aviso|atencion|cuidado/, 'warning'],
];

/** Icono que corresponde a un título («Detectar acordes» → «chords»). */
export function iconForTitle(text) {
  const t = norm(text);
  for (const [re, name] of RULES) if (re.test(t)) return name;
  return 'window';
}
