// fork: tests del arrastre con botón derecho sobre widgets HTML
import { describe, it, expect, vi, afterEach } from 'vitest'
import { PAN_SCRIPT, parsePanMessage, injectPanScript } from '@/lib/htmlPanBridge'

type Handler = (e: Record<string, unknown>) => void

// window simulado del iframe: registra listeners y lo que se envía al padre
function fakeFrame() {
  const handlers: Record<string, Handler[]> = {}
  const sent: unknown[] = []
  const captured: number[] = []
  const w: Record<string, unknown> = {
    addEventListener: (type: string, fn: Handler) => { (handlers[type] ??= []).push(fn) },
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
    document: { documentElement: { setPointerCapture: (id: number) => captured.push(id) } },
    parent: { postMessage: (m: unknown) => sent.push(m) },
  }
  new Function('window', PAN_SCRIPT)(w)
  const fire = (type: string, e: Record<string, unknown>) => {
    const ev = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true }, stopPropagation() {}, ...e }
    for (const fn of handlers[type] ?? []) fn(ev)
    return ev
  }
  return { w, fire, sent, captured, handlers }
}

const R = { button: 2, buttons: 2, pointerType: 'mouse', pointerId: 7 }

afterEach(() => { vi.useRealTimers() })

describe('parsePanMessage', () => {
  it('acepta un aviso válido', () => {
    expect(parsePanMessage({ mosaic: 'pan', v: 1, phase: 'move', x: 10, y: -3 })).toEqual({ phase: 'move', x: 10, y: -3 })
  })
  it('rechaza mensajes de otro tipo o mal formados', () => {
    expect(parsePanMessage(null)).toBeNull()
    expect(parsePanMessage({ mosaic: 'storage', v: 1, op: 'get', reqId: 1 })).toBeNull()
    expect(parsePanMessage({ mosaic: 'pan', v: 2, phase: 'move', x: 1, y: 1 })).toBeNull()
    expect(parsePanMessage({ mosaic: 'pan', v: 1, phase: 'zoom', x: 1, y: 1 })).toBeNull()
    expect(parsePanMessage({ mosaic: 'pan', v: 1, phase: 'move', x: '1', y: 1 })).toBeNull()
    expect(parsePanMessage({ mosaic: 'pan', v: 1, phase: 'move', x: NaN, y: 1 })).toBeNull()
  })
})

describe('injectPanScript', () => {
  it('añade el script al final sin tocar el HTML original', () => {
    const html = '<!doctype html><html><body>hola</body></html>'
    const out = injectPanScript(html)
    expect(out.startsWith(html)).toBe(true)
    expect(out.endsWith('</script>')).toBe(true)
  })
})

describe('script dentro del iframe', () => {
  it('no hace nada fuera de un iframe', () => {
    const w: Record<string, unknown> = { addEventListener: vi.fn() }
    w.parent = w
    new Function('window', PAN_SCRIPT)(w)
    expect(w.addEventListener).not.toHaveBeenCalled()
  })

  it('arrastre con botón derecho: start, move y end con coordenadas de pantalla', () => {
    const f = fakeFrame()
    f.fire('pointerdown', { ...R, screenX: 100, screenY: 100 })
    f.fire('pointermove', { ...R, screenX: 102, screenY: 101 }) // bajo el umbral
    expect(f.sent).toEqual([])
    f.fire('pointermove', { ...R, screenX: 130, screenY: 90 })
    f.fire('pointerup', { ...R, buttons: 0, screenX: 140, screenY: 80 })
    expect(f.sent).toEqual([
      { mosaic: 'pan', v: 1, phase: 'start', x: 100, y: 100 },
      { mosaic: 'pan', v: 1, phase: 'move', x: 130, y: 90 },
      { mosaic: 'pan', v: 1, phase: 'end', x: 140, y: 80 },
    ])
    expect(f.captured).toEqual([7])
  })

  it('tras arrastrar descarta el menú contextual; un clic quieto no', () => {
    const f = fakeFrame()
    f.fire('pointerdown', { ...R, screenX: 0, screenY: 0 })
    f.fire('pointermove', { ...R, screenX: 50, screenY: 0 })
    f.fire('pointerup', { ...R, buttons: 0, screenX: 50, screenY: 0 })
    expect(f.fire('contextmenu', {}).defaultPrevented).toBe(true)

    f.fire('pointerdown', { ...R, screenX: 0, screenY: 0 })
    f.fire('pointerup', { ...R, buttons: 0, screenX: 0, screenY: 0 })
    expect(f.fire('contextmenu', {}).defaultPrevented).toBe(false)
    expect(f.sent.filter(m => (m as { phase: string }).phase === 'start')).toHaveLength(1)
  })

  it('ignora botón izquierdo, táctil y otros punteros', () => {
    const f = fakeFrame()
    f.fire('pointerdown', { ...R, button: 0, buttons: 1, screenX: 0, screenY: 0 })
    f.fire('pointermove', { ...R, buttons: 1, screenX: 80, screenY: 0 })
    f.fire('pointerdown', { ...R, pointerType: 'touch', screenX: 0, screenY: 0 })
    f.fire('pointermove', { ...R, pointerType: 'touch', screenX: 80, screenY: 0 })
    f.fire('pointerdown', { ...R, screenX: 0, screenY: 0 })
    f.fire('pointermove', { ...R, pointerId: 99, screenX: 80, screenY: 0 })
    expect(f.sent).toEqual([])
  })

  it('cierra el arrastre si el botón ya no está apretado', () => {
    const f = fakeFrame()
    f.fire('pointerdown', { ...R, screenX: 0, screenY: 0 })
    f.fire('pointermove', { ...R, screenX: 50, screenY: 0 })
    f.fire('pointermove', { ...R, buttons: 0, screenX: 60, screenY: 0 })
    f.fire('pointermove', { ...R, screenX: 90, screenY: 0 })
    expect(f.sent.map(m => (m as { phase: string }).phase)).toEqual(['start', 'move', 'end'])
  })

  it('no se instala dos veces', () => {
    const f = fakeFrame()
    new Function('window', PAN_SCRIPT)(f.w)
    expect(f.handlers.pointerdown).toHaveLength(1)
  })
})
