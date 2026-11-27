// fork: tests del puente de almacenamiento de widgets HTML (datos sintéticos)
import { describe, it, expect, beforeEach } from 'vitest'
import { useBoardStore, selectBoard } from '@/store/boardStore'
import { makeBoard, defaultWidget } from '@/lib/defaults'
import { executeAiTool } from '@/lib/ai/tools'
import {
  MAX_STORE_BYTES, parseStorageRequest, isFromFrame, handleStorageRequest,
  serializeStoreValue, storeJson, changedEvent, preserveHtmlStores,
  type StorageResponse,
} from '@/lib/htmlStorageBridge'
import type { Widget } from '@/types'

function reset() {
  const fresh = makeBoard('Testboard')
  fresh.layoutMode = 'grid'
  useBoardStore.setState({
    boards: { [fresh.id]: fresh },
    currentBoardId: fresh.id,
    trash: [],
    _history: [],
    _future: [],
  })
}
beforeEach(() => { reset() })

const HTML = '<p>widget sintético</p>'
function addHtmlWidget(): Widget {
  const w = defaultWidget('html')
  w.data = { ...w.data, html: HTML }
  useBoardStore.getState().addWidget(w)
  return w
}
function widgetNow(id: string): Widget {
  return selectBoard(useBoardStore.getState())!.widgets[id]
}

// Réplica mínima del manejador de HtmlWidget.tsx sobre el store real:
// mismo orden (validar origen → parsear → leer estado actual → guardar → responder).
function deliver(source: object, frame: object | null, data: unknown, widgetId: string): StorageResponse | null {
  if (!frame || !isFromFrame(source, frame)) return null
  const req = parseStorageRequest(data)
  if (!req) return null
  const w = widgetNow(widgetId)
  const { response, write } = handleStorageRequest(req, w.data.store)
  if (write) useBoardStore.getState().updateWidgetQuiet(widgetId, { data: { ...w.data, store: write.value } })
  return response
}
const msg = (op: 'get' | 'set', reqId: string | number, value?: unknown) =>
  ({ mosaic: 'storage', v: 1, op, reqId, value })

describe('parseStorageRequest', () => {
  it('acepta get y set válidos', () => {
    expect(parseStorageRequest(msg('get', 'a'))?.op).toBe('get')
    expect(parseStorageRequest(msg('set', 7, { x: 1 }))?.value).toEqual({ x: 1 })
  })
  it('ignora mensajes que no son del contrato', () => {
    for (const bad of [
      null, 'texto', 42, {},
      { mosaic: 'otro', v: 1, op: 'get', reqId: 'a' },
      { mosaic: 'storage', v: 2, op: 'get', reqId: 'a' },
      { mosaic: 'storage', v: 1, op: 'delete', reqId: 'a' },
      { mosaic: 'storage', v: 1, op: 'get' },
      { mosaic: 'storage', v: 1, op: 'get', reqId: '' },
      { mosaic: 'storage', v: 1, op: 'get', reqId: { id: 1 } },
      { mosaic: 'storage', v: 1, op: 'get', reqId: Number.NaN },
      { mosaic: 'storage', v: 1, op: 'get', reqId: 'x'.repeat(201) },
    ]) expect(parseStorageRequest(bad)).toBeNull()
  })
})

describe('mensaje de otra ventana', () => {
  it('se ignora y no guarda nada', () => {
    const w = addHtmlWidget()
    const frame = {}, popup = {}
    expect(deliver(popup, frame, msg('set', 1, { secreto: true }), w.id)).toBeNull()
    expect(widgetNow(w.id).data.store).toBeUndefined()
  })
  it('se ignora si el iframe no está montado (vista de código)', () => {
    const w = addHtmlWidget()
    expect(deliver({}, null, msg('get', 1), w.id)).toBeNull()
  })
  it('isFromFrame exige identidad exacta', () => {
    const frame = {}
    expect(isFromFrame(frame, frame)).toBe(true)
    expect(isFromFrame({}, frame)).toBe(false)
    expect(isFromFrame(null, null)).toBe(false)
  })
})

describe('get sin datos', () => {
  it('responde ok con value null', () => {
    const w = addHtmlWidget()
    const frame = {}
    expect(deliver(frame, frame, msg('get', 'r1'), w.id))
      .toEqual({ mosaic: 'storage', v: 1, reqId: 'r1', ok: true, value: null })
  })
})

describe('tamaño excedido', () => {
  it('responde too_large y no guarda ni trunca', () => {
    const w = addHtmlWidget()
    const frame = {}
    deliver(frame, frame, msg('set', 1, { previo: 1 }), w.id)
    // JSON de un string = contenido + 2 comillas
    const r = deliver(frame, frame, msg('set', 2, 'x'.repeat(MAX_STORE_BYTES - 1)), w.id)
    expect(r).toMatchObject({ ok: false, error: 'too_large', reqId: 2 })
    expect(widgetNow(w.id).data.store).toEqual({ previo: 1 })
  })
  it('acepta exactamente el límite', () => {
    const r = handleStorageRequest(parseStorageRequest(msg('set', 1, 'x'.repeat(MAX_STORE_BYTES - 2)))!, undefined)
    expect(r.response.ok).toBe(true)
  })
  it('mide bytes UTF-8, no caracteres', () => {
    const half = Math.ceil(MAX_STORE_BYTES / 2)
    const r = handleStorageRequest(parseStorageRequest(msg('set', 1, 'ñ'.repeat(half)))!, undefined)
    expect(r.response).toMatchObject({ ok: false, error: 'too_large' })
  })
})

describe('valores no serializables', () => {
  it('rechaza función, BigInt, circular y undefined', () => {
    const circ: Record<string, unknown> = {}; circ.self = circ
    for (const v of [() => 1, BigInt(1), circ, undefined]) {
      expect(serializeStoreValue(v).ok).toBe(false)
      const r = handleStorageRequest({ mosaic: 'storage', v: 1, op: 'set', reqId: 1, value: v }, undefined)
      expect(r.response).toMatchObject({ ok: false, error: 'not_serializable' })
      expect(r.write).toBeUndefined()
    }
  })
  it('normaliza a JSON (Date pasa a string)', () => {
    const r = handleStorageRequest(parseStorageRequest(msg('set', 1, { d: new Date(0) }))!, undefined)
    expect(r.write?.value).toEqual({ d: '1970-01-01T00:00:00.000Z' })
  })
})

describe('set seguido de get', () => {
  it('devuelve el mismo valor, no toca html ni el historial', () => {
    const w = addHtmlWidget()
    const frame = {}
    const historyBefore = useBoardStore.getState()._history.length
    const datos = { noches: [{ fecha: '2026-01-01', dormir: '23:30', despertar: '07:10' }] }
    expect(deliver(frame, frame, msg('set', 's1', datos), w.id)).toEqual({ mosaic: 'storage', v: 1, reqId: 's1', ok: true })
    expect(deliver(frame, frame, msg('get', 'g1'), w.id)).toMatchObject({ ok: true, reqId: 'g1', value: datos })
    expect(widgetNow(w.id).data.html).toBe(HTML)
    expect(useBoardStore.getState()._history.length).toBe(historyBefore)
  })
  it('cada widget solo ve sus propios datos', () => {
    const a = addHtmlWidget(), b = addHtmlWidget()
    const fa = {}, fb = {}
    deliver(fa, fa, msg('set', 1, 'A'), a.id)
    expect(deliver(fb, fb, msg('get', 2), b.id)).toMatchObject({ value: null })
  })
})

describe('recarga del iframe', () => {
  it('el iframe nuevo lee los datos; el anterior queda ignorado', () => {
    const w = addHtmlWidget()
    const oldFrame = {}
    deliver(oldFrame, oldFrame, msg('set', 1, { n: 1 }), w.id)
    const newFrame = {} // Reload / Apply crean un iframe nuevo (key distinta)
    expect(deliver(oldFrame, newFrame, msg('set', 2, { n: 999 }), w.id)).toBeNull()
    expect(deliver(newFrame, newFrame, msg('get', 3), w.id)).toMatchObject({ value: { n: 1 } })
  })
  it('aplicar HTML nuevo conserva data.store', () => {
    const w = addHtmlWidget()
    const frame = {}
    deliver(frame, frame, msg('set', 1, { n: 1 }), w.id)
    const d = widgetNow(w.id).data
    useBoardStore.getState().updateWidget(w.id, { data: { ...d, html: '<p>v2</p>', view: 'render' } })
    expect(widgetNow(w.id).data.store).toEqual({ n: 1 })
  })
})

describe('deshacer y rehacer', () => {
  it('Ctrl+Z revierte el movimiento pero no los datos guardados', () => {
    const w = addHtmlWidget()
    const frame = {}
    const pos0 = widgetNow(w.id).pos
    useBoardStore.getState().moveWidget(w.id, { ...pos0, col: pos0.col + 2 })
    deliver(frame, frame, msg('set', 1, { noche: 'nueva' }), w.id)
    useBoardStore.getState().undo()
    expect(widgetNow(w.id).pos.col).toBe(pos0.col)
    expect(widgetNow(w.id).data.store).toEqual({ noche: 'nueva' })
    useBoardStore.getState().redo()
    expect(widgetNow(w.id).pos.col).toBe(pos0.col + 2)
    expect(widgetNow(w.id).data.store).toEqual({ noche: 'nueva' })
  })
  it('restaurar un widget borrado recupera sus datos', () => {
    const w = addHtmlWidget()
    const frame = {}
    deliver(frame, frame, msg('set', 1, { n: 5 }), w.id)
    useBoardStore.getState().deleteWidget(w.id)
    useBoardStore.getState().undo()
    expect(widgetNow(w.id).data.store).toEqual({ n: 5 })
  })
  it('preserveHtmlStores no toca widgets de otro tipo y devuelve la misma referencia si no hay cambios', () => {
    const note = defaultWidget('note')
    const restored = { [note.id]: note }
    expect(preserveHtmlStores(restored, { [note.id]: { ...note, data: { ...note.data, store: 1 } } })).toBe(restored)
  })
})

describe('evento changed', () => {
  it('lleva el valor actual o null', () => {
    expect(changedEvent({ a: 1 })).toEqual({ mosaic: 'storage', v: 1, event: 'changed', value: { a: 1 } })
    expect(changedEvent(undefined).value).toBeNull()
  })
  it('storeJson detecta cambios de contenido, no de referencia', () => {
    expect(storeJson({ a: 1 })).toBe(storeJson({ a: 1 }))
    expect(storeJson({ a: 1 })).not.toBe(storeJson({ a: 2 }))
    expect(storeJson(undefined)).toBe('null')
  })
})

describe('asistente de IA', () => {
  it('get_board no expone data.store', async () => {
    const w = addHtmlWidget()
    const frame = {}
    deliver(frame, frame, msg('set', 1, { marcador: 'DATO-SINTETICO-123' }), w.id)
    const r = await executeAiTool('get_board', {})
    expect(r.result).not.toContain('DATO-SINTETICO-123')
    expect(r.result).toContain(w.id)
  })
  it('update_widget no puede sobrescribir data.store', async () => {
    const w = addHtmlWidget()
    const frame = {}
    deliver(frame, frame, msg('set', 1, { n: 1 }), w.id)
    await executeAiTool('update_widget', { id: w.id, data: { store: { n: 666 }, html: '<p>ia</p>' } })
    expect(widgetNow(w.id).data.store).toEqual({ n: 1 })
    expect(widgetNow(w.id).data.html).toBe('<p>ia</p>')
  })
})
