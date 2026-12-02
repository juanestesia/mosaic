// fork: desplazar el tablero con el botón derecho también encima de widgets
// HTML. El iframe (sandbox, origen opaco) no deja que Mosaic vea el mouse, así
// que Mosaic añade al HTML un script propio que, tras un arrastre con el botón
// derecho, avisa al padre:
//   { mosaic: 'pan', v: 1, phase: 'start' | 'move' | 'end', x: screenX, y: screenY }
// El padre solo acepta estos avisos de su propio iframe (isFromFrame) y solo
// mueven la vista. Contrato en CLAUDE.md. El HTML guardado (data.html) no cambia.

export const PAN_THRESHOLD_PX = 4
export const PAN_EVENT = 'mosaic:html-pan'

export type PanPhase = 'start' | 'move' | 'end'
export interface PanMessage { phase: PanPhase; x: number; y: number }

export function parsePanMessage(data: unknown): PanMessage | null {
  if (!data || typeof data !== 'object') return null
  const m = data as Record<string, unknown>
  if (m.mosaic !== 'pan' || m.v !== 1) return null
  if (m.phase !== 'start' && m.phase !== 'move' && m.phase !== 'end') return null
  if (typeof m.x !== 'number' || typeof m.y !== 'number') return null
  if (!Number.isFinite(m.x) || !Number.isFinite(m.y)) return null
  return { phase: m.phase, x: m.x, y: m.y }
}

// Se ejecuta DENTRO del iframe. Solo usa `window` (se puede probar con un
// window simulado). Un clic derecho sin moverse no cambia nada; tras un
// arrastre se descarta el contextmenu siguiente.
export const PAN_SCRIPT = `(function (w) {
  if (!w || w.__mosaicPan || w.parent === w) return;
  w.__mosaicPan = 1;
  var T = ${PAN_THRESHOLD_PX}, st = null, swallow = false;
  function send(phase, x, y) {
    try { w.parent.postMessage({ mosaic: 'pan', v: 1, phase: phase, x: x, y: y }, '*'); } catch (_) {}
  }
  function finish(e) {
    if (st && st.on) { send('end', e.screenX, e.screenY); w.setTimeout(function () { swallow = false; }, 300); }
    st = null;
  }
  w.addEventListener('pointerdown', function (e) {
    if (e.button !== 2 || e.pointerType !== 'mouse') return;
    st = { id: e.pointerId, x: e.screenX, y: e.screenY, on: false };
    swallow = false;
  }, true);
  w.addEventListener('pointermove', function (e) {
    if (!st || e.pointerId !== st.id) return;
    if (!(e.buttons & 2)) { finish(e); return; }
    if (!st.on) {
      if (Math.hypot(e.screenX - st.x, e.screenY - st.y) < T) return;
      st.on = true; swallow = true;
      try { w.document.documentElement.setPointerCapture(e.pointerId); } catch (_) {}
      send('start', st.x, st.y);
    }
    send('move', e.screenX, e.screenY);
  }, true);
  w.addEventListener('pointerup', function (e) { if (st && e.pointerId === st.id) finish(e); }, true);
  w.addEventListener('pointercancel', function (e) { if (st && e.pointerId === st.id) finish(e); }, true);
  w.addEventListener('contextmenu', function (e) {
    if (!swallow) return;
    swallow = false; e.preventDefault(); e.stopPropagation();
  }, true);
})(window);`

// Al final del documento: el parser HTML mete un <script> posterior a </html>
// en el <body>, sin alterar el modo del documento (al principio, antes del
// doctype, lo pasaría a quirks mode).
export function injectPanScript(html: string): string {
  return `${html}\n<script>${PAN_SCRIPT}</script>`
}
