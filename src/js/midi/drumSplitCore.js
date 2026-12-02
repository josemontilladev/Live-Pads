// Tocar el piano y la batería a la vez con un teclado MIDI (lógica pura).
//
// Con el piano de Pads abierto, cada nota que llega del controlador va al piano
// o a la batería según el modo elegido:
//   · 'pads'      Pads del controlador: las notas del canal 10 (el canal GM de
//                 batería, el que usan los pads de casi todos los teclados) y las
//                 notas asignadas a un drum pad con «Aprender MIDI».
//   · 'split-c3'  Lo anterior + las teclas por debajo de C3 (mano izquierda).
//   · 'split-c2'  Lo anterior + las teclas por debajo de C2.
//   · 'off'       Todo al piano (como antes).

export const DRUM_ROUTES = [
  { id: 'pads', name: 'Pads del controlador', hint: 'Los pads del teclado (canal 10) y las notas asignadas a un drum pad tocan la batería; el resto, el piano.' },
  { id: 'split-c3', name: 'Mano izquierda hasta B2', hint: 'Además, las teclas por debajo de C3 tocan la batería (C2 = bombo, D2 = caja, F#2 = hi-hat…).', split: 48 },
  { id: 'split-c2', name: 'Mano izquierda hasta B1', hint: 'Además, las teclas por debajo de C2 tocan la batería (C1 = bombo, D1 = caja, F#1 = hi-hat…).', split: 36 },
  { id: 'off', name: 'Todo al piano', hint: 'Las notas del controlador solo tocan el piano.' },
];

export function routeById(id) { return DRUM_ROUTES.find(r => r.id === id) || DRUM_ROUTES[0]; }

/**
 * ¿A dónde va una nota con el piano abierto?
 * @param {{route:string, channel:number, note:number, mapping?:{action:string, ch?:number}}} a
 *   channel 0..15 (el canal 10 es 9).
 * @returns {'drum'|'piano'}
 */
export function routeNote({ route, channel, note, mapping }) {
  const r = routeById(route);
  if (r.id === 'off') return 'piano';
  if (channel === 9) return 'drum';
  if (mapping && mapping.action === 'drum' && (mapping.ch == null || mapping.ch === channel)) return 'drum';
  if (r.split && note < r.split) return 'drum';
  return 'piano';
}

/**
 * Nota de la zona de batería (por debajo del split) → nota GM de batería.
 * La octava pegada al split es el kit básico (bombo, caja, hi-hat, toms: GM 36–47);
 * la de más abajo, platos y percusión (GM 48–59). Más abajo no suena nada.
 */
export function splitToGm(note, split) {
  const core = split - 12;
  if (note >= core && note < split) return 36 + (note - core);
  if (note >= core - 12 && note < core) return 48 + (note - (core - 12));
  return null;
}

// Nota GM → tipos de pad de LivePads en orden de preferencia. Si el kit no tiene
// el sonido, se usa el más parecido que tenga (p. ej. Gospel Live no trae hi-hat
// y usa el shaker); si no hay nada parecido, la tecla no suena.
const KICK = ['kick', 'subkick', 'congaL', 'tomL'];
const SNARE = ['snare', 'clap', 'congaH'];
const HAT_C = ['hihatC', 'shaker', 'tamb', 'ride'];
const HAT_O = ['hihatO', 'hihatC', 'tamb', 'shaker', 'crash'];
const TOM_LO = ['tomL', 'tomM', 'tomH', 'congaL'];
const TOM_MID = ['tomM', 'tomL', 'tomH', 'congaL'];
const TOM_HI = ['tomH', 'tomM', 'tomL', 'congaH'];
const CRASH = ['crash', 'ride', 'tamb'];
const RIDE = ['ride', 'crash', 'hihatC', 'cowbell'];
const GM_TYPES = {
  35: KICK, 36: KICK,
  37: SNARE, 38: SNARE, 39: ['clap', 'snare'], 40: SNARE,
  41: TOM_LO, 43: TOM_LO, 45: TOM_MID, 47: TOM_MID, 48: TOM_HI, 50: TOM_HI,
  42: HAT_C, 44: HAT_C, 46: HAT_O,
  49: CRASH, 52: CRASH, 55: CRASH, 57: CRASH,
  51: RIDE, 53: RIDE, 59: RIDE,
  54: ['tamb', 'shaker', 'hihatC'], 56: ['cowbell', 'tamb', 'tomH'], 58: ['shaker', 'tamb', 'hihatC'],
  60: ['congaH', 'tomH'], 61: ['congaL', 'tomL', 'tomM'], 62: ['congaH', 'tomH'], 63: ['congaH', 'tomH'], 64: ['congaL', 'tomL', 'tomM'],
  69: ['shaker', 'tamb', 'hihatC'], 70: ['shaker', 'tamb', 'hihatC'], 82: ['shaker', 'tamb', 'hihatC'],
};

export function gmTypes(gm) { return GM_TYPES[gm] || null; }

/** Pad del kit que corresponde a una nota GM (o null si el kit no tiene nada parecido). */
export function gmDrumPad(kit, gm) {
  const types = GM_TYPES[gm];
  if (!kit || !kit.pads || !types) return null;
  for (const t of types) {
    const p = kit.pads.find(x => x.type === t);
    if (p) return p;
  }
  return null;
}

/** Etiqueta corta para rotular una tecla de la zona de batería. */
const SHORT = { kick: 'Bombo', subkick: 'Bombo', snare: 'Caja', clap: 'Clap', hihatC: 'HH', hihatO: 'HH ab', tomL: 'Tom', tomM: 'Tom', tomH: 'Tom', crash: 'Crash', ride: 'Ride', tamb: 'Pand', shaker: 'Shaker', cowbell: 'Cenc', congaH: 'Conga', congaL: 'Conga' };
export function drumKeyLabel(kit, gm) {
  const p = gmDrumPad(kit, gm);
  return p ? (SHORT[p.type] || p.label || '') : '';
}
