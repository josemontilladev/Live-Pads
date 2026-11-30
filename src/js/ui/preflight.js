// Pre-service ready check. Modal that surfaces common "is this set up to
// go live?" pitfalls in one glance: audio context, banks loaded, MIDI
// status, service list completeness. Each row is either a green ✓ or
// an amber ⚠ with sub-text explaining what's missing.
//
// The checks read state from the engine + the central store + service.js
// — no mutation. Trigger from the hamburger menu ("Pre-vuelo").

import { KIT_BANKS, PAD_BANKS } from '../data/banks.js';
import { getServiceSongs } from '../data/service.js';
import { pushModal } from './modalStack.js';

let popModal = null;
import { getPadBankIdx, getKitBankIdx } from '../state/store.js';
import { getMidiMap } from '../midi/midiMap.js';
import { dropoutStats, stableAudioOn } from '../audio/dropoutMonitor.js';
import { powerState } from '../live/powerWatch.js';

let mounted = null;

const SVG_OK = `<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="3" fill="none" width="14" height="14"><polyline points="20 6 9 17 4 12"/></svg>`;
// Filas informativas (MIDI sin mapear, Companion): ni ✓ verde ni aviso, un indicador neutro.
const SVG_INFO = `<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" fill="none" width="14" height="14"><circle cx="12" cy="12" r="9"/><line x1="12" y1="11" x2="12" y2="16"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`;
const SVG_WARN = `<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" fill="none" width="14" height="14"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;

/**
 * @param {Object} ctx
 *   - getEngine () => SynthEngine
 *   Used to verify the AudioContext is running.
 */
// ctx.mount: contenedor donde pintar el panel como sección (sin velo, sin
// Esc, sin botón de cerrar). Sin mount → modal centrado clásico.
export function openPreflight(ctx = {}) {
  if (mounted) return;
  const mount = ctx.mount || null;

  const checks = runChecks(ctx);
  const warnings = checks.filter(c => !c.ok).length;
  const overallLabel = warnings === 0
    ? 'Todo listo para empezar.'
    : `${warnings} ${warnings === 1 ? 'cosa' : 'cosas'} por revisar antes de comenzar.`;

  const overlay = document.createElement('div');
  overlay.id = 'preflight-overlay';
  overlay.innerHTML = `
    <div class="pf-panel" role="dialog" aria-modal="true" aria-labelledby="pf-title">
      <div class="pf-header">
        <h3 id="pf-title">Pre-vuelo</h3>
        <button class="pf-close ui-close" type="button" aria-label="Cerrar">
          <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" fill="none" width="14" height="14"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <p class="pf-subtitle">Antes de empezar el servicio:</p>
      <ul class="pf-list">
        ${checks.map(c => `
          <li class="pf-row ${c.info ? 'pf-row--info' : (c.ok ? 'pf-row--ok' : 'pf-row--warn')}">
            <span class="pf-icon" aria-hidden="true">${c.info ? SVG_INFO : (c.ok ? SVG_OK : SVG_WARN)}</span>
            <div class="pf-text">
              <span class="pf-label">${c.label}</span>
              ${c.detail ? `<span class="pf-detail">${c.detail}</span>` : ''}
            </div>
          </li>
        `).join('')}
      </ul>
      <p class="pf-summary ${warnings === 0 ? 'is-ok' : 'is-warn'}">${overallLabel}</p>
    </div>
  `;
  if (mount) {
    overlay.classList.add('is-embedded');
    mount.innerHTML = '';
    mount.appendChild(overlay);
  } else {
    document.body.appendChild(overlay);
    popModal = pushModal(() => closePreflight());
    overlay.onclick = (e) => { if (e.target === overlay) closePreflight(); };
  }
  mounted = overlay;
  overlay.querySelector('.pf-close').onclick = closePreflight;

  requestAnimationFrame(() => overlay.classList.add('open'));
}

export function closePreflight() {
  if (!mounted) return;
  if (popModal) { popModal(); popModal = null; }
  mounted.classList.remove('open');
  const node = mounted;
  mounted = null;
  if (node.classList.contains('is-embedded')) node.remove();
  else setTimeout(() => node.remove(), 200);
}

export function isPreflightOpen() { return mounted !== null; }

// ── Checks ────────────────────────────────────────────────────────────

function runChecks(ctx) {
  const out = [];
  const engine = ctx.getEngine ? ctx.getEngine() : null;

  // 1. Audio context running
  const ctxState = engine && engine.ctx ? engine.ctx.state : 'unknown';
  out.push({
    label: 'Salida de audio',
    // En palabras de músico (antes: «AudioContext en estado "unknown"»).
    detail: ctxState === 'running' ? 'Lista: el audio está activo'
      : ctxState === 'closed' ? 'Cerrada: reinicia LivePads para volver a tener sonido'
      : ctxState === 'suspended' ? 'En pausa: toca cualquier pad para activarla'
      : 'Todavía sin iniciar: toca cualquier pad para activarla',
    ok: ctxState === 'running'
  });

  // 1b. Latencia de la salida de audio (lo que tarda un pad o un golpe en oírse).
  if (engine && engine.ctx && ctxState === 'running') {
    const ms = Math.round(((engine.ctx.baseLatency || 0) + (engine.ctx.outputLatency || 0)) * 1000);
    if (ms > 0) {
      const sr = Math.round(engine.ctx.sampleRate / 100) / 10;
      out.push({
        label: `Latencia de audio: ${ms} ms`,
        detail: ms <= 30 ? `Excelente: la respuesta es inmediata · ${sr} kHz`
          : ms <= 60 ? `Buena para tocar en vivo · ${sr} kHz`
          : `Alta: se nota un retraso al tocar. Suele deberse a auriculares o altavoces Bluetooth; usa salida por cable o una interfaz de audio · ${sr} kHz`,
        ok: ms <= 60
      });
    }
  }

  // 1c. Cortes de audio en esta sesión (audio/dropoutMonitor.js).
  {
    const d = dropoutStats();
    if (d.supported) out.push({
      label: d.total ? `Cortes de audio: ${d.total}` : 'Sin cortes de audio',
      detail: d.total
        ? (stableAudioOn() ? 'Cierra otras apps, conecta el cargador y usa el modo de energía de máximo rendimiento.' : 'Cierra otras apps y conecta el cargador; si siguen, activa «Audio estable» en Ajustes → Audio.')
        : 'El equipo entrega el audio a tiempo en esta sesión.',
      ok: d.total === 0,
    });
  }

  // 1d. Corriente del portátil (live/powerWatch.js). Un sobremesa no informa (siempre «cargando»).
  {
    const p = powerState();
    if (p && !(p.charging && p.level >= 100)) out.push({
      label: p.charging ? 'Cargador conectado' : `Con batería (${p.level} %)`,
      detail: p.charging ? `Batería al ${p.level} % y cargando.` : 'Conecta el cargador: con batería Windows puede bajar el rendimiento y cortar el audio.',
      ok: !!p.charging,
    });
  }

  // 2. Pad bank loaded
  const padBank = PAD_BANKS[getPadBankIdx()];
  out.push({
    label: 'Banco de pads cargado',
    detail: padBank ? `Actual: ${padBank.name}` : 'No hay banco de pads seleccionado',
    ok: !!padBank
  });

  // 3. Drum kit loaded
  const kit = KIT_BANKS[getKitBankIdx()];
  const kitOk = !!(kit && kit.pads && kit.pads.length > 0);
  out.push({
    label: 'Kit de batería cargado',
    detail: kit ? `Actual: ${kit.name} (${kit.pads ? kit.pads.length : 0} pads)` : 'No hay kit seleccionado',
    ok: kitOk
  });

  // 4. MIDI mappings (informational — not a fail)
  const mappings = getMidiMap() || {};
  const mappingCount = Object.keys(mappings).length;
  out.push({
    label: 'MIDI mapeado',
    detail: mappingCount > 0 ? `${mappingCount} controles asignados` : 'Sin mapeo MIDI (puedes usar teclado o el ratón)',
    ok: true, // informativa: no cuenta como aviso
    info: mappingCount === 0,
  });

  // 5. Service list populated
  const svc = getServiceSongs();
  out.push({
    label: 'Lista de servicio',
    detail: svc.length === 0 ? 'Vacía — añade canciones desde la Librería' : `${svc.length} ${svc.length === 1 ? 'canción' : 'canciones'} cargadas`,
    ok: svc.length > 0
  });

  // 6. Service songs have BPM + key
  const missing = svc.filter(s => !s.bpm || !s.key);
  if (svc.length > 0) {
    out.push({
      label: 'Metadata completa (BPM + tono)',
      detail: missing.length === 0
        ? 'Todas las canciones tienen BPM y tono'
        : `Faltan datos en ${missing.length}: ${missing.slice(0, 3).map(s => s.title).join(', ')}${missing.length > 3 ? '…' : ''}`,
      ok: missing.length === 0
    });
  }

  // 7. Companion server (informational — surfaces status synchronously via
  //    a placeholder row, then fills in the actual value when the async
  //    IPC resolves).
  const companionRow = {
    label: 'Companion (móvil)',
    detail: 'Comprobando…',
    ok: true,
    info: true
  };
  out.push(companionRow);

  if (window.electronAPI && window.electronAPI.companionStatus) {
    window.electronAPI.companionStatus().then(status => {
      const row = document.querySelector('#preflight-overlay .pf-row:last-child');
      if (!row) return;
      const detail = status.running
        ? `Activo en ${status.url} — ${status.clients} conectado(s)`
        : 'Apagado: actívalo con el botón «Companion» de arriba si la banda quiere las letras en el móvil';
      const detailEl = row.querySelector('.pf-detail');
      if (detailEl) detailEl.textContent = detail;
      // Activo: ✓ verde; apagado: se queda con el indicador neutro.
      if (status.running) {
        row.classList.remove('pf-row--info'); row.classList.add('pf-row--ok');
        const ic = row.querySelector('.pf-icon'); if (ic) ic.innerHTML = SVG_OK;
      }
    }).catch(() => {});
  }

  return out;
}
