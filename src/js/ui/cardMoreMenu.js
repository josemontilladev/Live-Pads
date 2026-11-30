// Popover de "..." para las tarjetas de canción.
// Muestra acciones secundarias (editar, eliminar) sin saturar la fila visible.
//
// API:
//   openCardMoreMenu(anchorBtn, items)
//   items: [{ label, icon?, danger?, onSelect }]
//
// Solo un menú abierto a la vez. Se cierra con Escape, click fuera, scroll
// del contenedor o resize. Posicionado debajo del botón ancla; si no cabe,
// se voltea arriba.

const escTxt = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let currentMenu = null;
let currentAnchor = null;
let anchorRect = null;   // dónde estaba el botón al abrir (para no cerrar por scrolls ajenos)
// Último clic (para colocar el menú si su botón está escondido).
const lastPointer = { x: 16, y: 56 };
try { window.addEventListener('pointerdown', (e) => { lastPointer.x = e.clientX; lastPointer.y = e.clientY; }, true); } catch (_) {}

function close() {
  if (currentMenu) {
    currentMenu.remove();
    currentMenu = null;
  }
  if (currentAnchor) {
    currentAnchor.setAttribute('aria-expanded', 'false');
    currentAnchor = null;
  }
  anchorRect = null;
  window.removeEventListener('keydown', onKey, true);
  window.removeEventListener('mousedown', onDocDown, true);
  window.removeEventListener('resize', close, true);
  window.removeEventListener('scroll', onScroll, true);
}

function onKey(e) {
  if (e.key === 'Escape') { e.stopPropagation(); close(); }
}

function onDocDown(e) {
  if (!currentMenu) return;
  if (currentMenu.contains(e.target)) return;
  if (currentAnchor && currentAnchor.contains(e.target)) return;
  close();
}

function onScroll(e) {
  if (!currentMenu) return;
  if (currentMenu.contains(e.target)) return;
  // Cerrar solo si el contenedor que scrollea CONTIENE al ancla (el menú se
  // despega de su botón). Un scroll de otro panel —p. ej. el timeline de Stems
  // auto-siguiendo el playhead en reproducción— no debe cerrar un menú anclado
  // en la consola. Sin esto, el menú se cerraba al instante durante el play.
  const t = e.target;
  const scrolledHoldsAnchor = !!(currentAnchor && t && typeof t.contains === 'function' && t !== document && t.contains(currentAnchor));
  const isDocScroll = !t || typeof t.contains !== 'function' || t === document;
  if (!(scrolledHoldsAnchor || isDocScroll)) return;
  // Solo si el botón se MOVIÓ de verdad. Un scroll que no lo desplaza (el editor
  // de letra al recibir el clic, la letra que se va siguiendo al sonar…) cerraba
  // el menú en el mismo instante en que se abría: «Herramientas no abre».
  if (currentAnchor && anchorRect) {
    const r = currentAnchor.getBoundingClientRect();
    if (Math.abs(r.top - anchorRect.top) < 3 && Math.abs(r.left - anchorRect.left) < 3) return;
  }
  close();
}

// Construye el menú (mismo markup/estilo para anclado y contextual) y suscribe
// los cierres. No lo posiciona — eso lo hace cada caller.
function buildMenu(items) {
  const menu = document.createElement('div');
  menu.className = 'card-more-menu';
  menu.setAttribute('role', 'menu');
  items.forEach(it => {
    // Separador: { sep: true } (opcionalmente con título: { sep: true, label }).
    if (it.sep) {
      const d = document.createElement('div');
      d.className = 'cmm-sep' + (it.label ? ' cmm-sep--label' : '');
      if (it.label) d.textContent = it.label;
      menu.appendChild(d);
      return;
    }
    // Fila de opciones rápidas: { chips: [{ label, on, onSelect }], label? }
    if (it.chips) {
      const row = document.createElement('div');
      row.className = 'cmm-chips';
      row.setAttribute('role', 'group');
      if (it.label) { const t = document.createElement('span'); t.className = 'cmm-chips-title'; t.textContent = it.label; row.appendChild(t); }
      for (const c of it.chips) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'cmm-chip' + (c.on ? ' is-on' : '');
        b.setAttribute('role', 'menuitemradio');
        b.setAttribute('aria-checked', c.on ? 'true' : 'false');
        b.textContent = c.label;
        b.onclick = (e) => { e.stopPropagation(); close(); try { c.onSelect(); } catch (_) {} };
        row.appendChild(b);
      }
      menu.appendChild(row);
      return;
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    // La explicación completa al pasar el ratón (en el menú va en una línea).
    if (it.hint) btn.title = String(it.hint).replace(/<[^>]+>/g, '');
    btn.className = 'card-more-item' + (it.danger ? ' danger' : '') + (it.hint ? ' has-hint' : '') + (it.checked ? ' is-checked' : '');
    btn.setAttribute('role', it.checked != null ? 'menuitemcheckbox' : 'menuitem');
    if (it.checked != null) btn.setAttribute('aria-checked', it.checked ? 'true' : 'false');
    // hint: explicación corta bajo la opción; checked: ✓ a la derecha (opción activa).
    // El texto se escapa (nombres de cantantes, notas… los escribe el usuario); solo `html: true`
    // lo deja como HTML (y quien lo pasa escapa sus datos).
    const lbl = it.html ? it.label : escTxt(it.label), hnt = it.hint ? (it.html ? it.hint : escTxt(it.hint)) : '';
    btn.innerHTML = `<span class="cmm-ico">${it.icon || ''}</span><span class="cmm-label">${lbl}${hnt ? `<small class="cmm-hint">${hnt}</small>` : ''}</span>${it.checked ? '<span class="cmm-check" aria-hidden="true">✓</span>' : ''}`;
    btn.onclick = (e) => {
      e.stopPropagation();
      close();
      try { it.onSelect(); } catch (_) {}
    };
    menu.appendChild(btn);
  });
  document.body.appendChild(menu);
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('mousedown', onDocDown, true);
  window.addEventListener('resize', close, true);
  window.addEventListener('scroll', onScroll, true);
  return menu;
}

export function openCardMoreMenu(anchorBtn, items) {
  // Toggle si se vuelve a clickear el mismo ancla.
  if (currentAnchor === anchorBtn) { close(); return; }
  close();

  const menu = buildMenu(items);
  let r = anchorBtn.getBoundingClientRect();
  // Botón escondido (p. ej. una herramienta que la cabecera metió en «⋯»): sin esto el
  // menú salía en la esquina de arriba a la izquierda. Se ancla a «⋯» o donde se hizo clic.
  if (!r.width && !r.height) {
    const more = anchorBtn.classList.contains('tb-over') ? document.querySelector('.tb-more') : null;
    const mr = more && more.getBoundingClientRect();
    r = mr && mr.width ? mr : { left: lastPointer.x, right: lastPointer.x, top: lastPointer.y, bottom: lastPointer.y };
  }
  const mw = menu.offsetWidth, mh = menu.offsetHeight;
  const vw = window.innerWidth, vh = window.innerHeight;
  let left = Math.min(Math.max(8, r.right - mw), vw - mw - 8);
  let top = r.bottom + 4;
  if (top + mh + 8 > vh) top = Math.max(8, r.top - mh - 4);
  menu.style.left = left + 'px';
  menu.style.top = top + 'px';

  currentMenu = menu;
  currentAnchor = anchorBtn;
  anchorRect = anchorBtn.getBoundingClientRect();
  anchorBtn.setAttribute('aria-expanded', 'true');
}

// Menú contextual (click derecho): mismo estilo, posicionado en el cursor.
export function openContextMenu(x, y, items) {
  close();
  if (!items || !items.length) return;
  const menu = buildMenu(items);
  const mw = menu.offsetWidth, mh = menu.offsetHeight;
  const vw = window.innerWidth, vh = window.innerHeight;
  const left = Math.min(Math.max(8, x), vw - mw - 8);
  const top = Math.min(Math.max(8, y), vh - mh - 8);
  menu.style.left = left + 'px';
  menu.style.top = top + 'px';
  currentMenu = menu;
  currentAnchor = null;
}

export function closeCardMoreMenu() { close(); }
