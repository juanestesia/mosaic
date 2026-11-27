// fork: tests de la capa de guardado de widgets (widgets/_lib/mosaic-store.js) con un Mosaic simulado
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'

const LIB_PATH = path.resolve(__dirname, '../../widgets/_lib/mosaic-store.js')
const LIB_SRC = readFileSync(LIB_PATH, 'utf8')

type Msg = Record<string, unknown>
type Opts = Record<string, unknown>
interface Store {
  load: () => Promise<unknown>
  save: (d: unknown) => boolean
  flush: () => Promise<boolean>
  canSave: () => boolean
  status: string
  detail: string | null
}
// El archivo es un script plano (se pega dentro de los widgets), no un módulo.
const createMosaicStore = new Function(`${LIB_SRC}\nreturn createMosaicStore`)() as (o: Opts) => Store

// Mosaic simulado: responde get/set como HtmlWidget.tsx y puede emitir 'changed'.
function fakeMosaic(opts: { respond?: boolean; setError?: string; getError?: string; initial?: unknown } = {}) {
  let listener: ((m: Msg) => void) | null = null
  const sent: Msg[] = []
  const state = { store: opts.initial as unknown }
  const reply = (m: Msg) => queueMicrotask(() => listener?.(m))
  return {
    sent, state,
    post(m: Msg) {
      sent.push(m)
      if (opts.respond === false) return
      const base = { mosaic: 'storage', v: 1, reqId: m.reqId }
      if (m.op === 'get') {
        reply(opts.getError ? { ...base, ok: false, error: opts.getError } : { ...base, ok: true, value: state.store ?? null })
      } else {
        if (opts.setError) { reply({ ...base, ok: false, error: opts.setError }); return }
        state.store = JSON.parse(JSON.stringify(m.value))
        reply({ ...base, ok: true })
      }
    },
    listen(fn: (m: Msg) => void) { listener = fn },
    emitChanged(value: unknown) { listener?.({ mosaic: 'storage', v: 1, event: 'changed', value }) },
    sets: () => sent.filter(m => m.op === 'set'),
  }
}
function make(m: ReturnType<typeof fakeMosaic>, extra: Opts = {}) {
  const statuses: string[] = []
  const changes: unknown[] = []
  const store = createMosaicStore({
    post: m.post, listen: m.listen,
    onStatus: (s: string, d: string | null) => statuses.push(d ? `${s}:${d}` : s),
    onChange: (d: unknown) => changes.push(d),
    ...extra,
  })
  return { store, statuses, changes }
}
const env = (data: unknown, schema = 1) => ({ fmt: 'mosaic-store', schema, savedAt: 1, data })

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

describe('load', () => {
  it('sin datos devuelve null y permite guardar', async () => {
    const m = fakeMosaic()
    const { store, statuses } = make(m)
    expect(await store.load()).toBeNull()
    expect(store.canSave()).toBe(true)
    expect(statuses).toEqual(['cargando', 'guardado'])
  })
  it('desempaqueta el formato guardado', async () => {
    const m = fakeMosaic({ initial: env({ a: 1 }) })
    expect(await make(m).store.load()).toEqual({ a: 1 })
  })
  it('sin puente: reintenta, marca sin-puente y bloquea los guardados', async () => {
    const m = fakeMosaic({ respond: false })
    const { store, statuses } = make(m, { timeoutMs: 100, retries: 3 })
    const p = store.load()
    await vi.advanceTimersByTimeAsync(350)
    expect(await p).toBeNull()
    expect(m.sent.filter(x => x.op === 'get')).toHaveLength(3)
    expect(statuses.at(-1)).toBe('sin-puente')
    expect(store.save({ x: 1 })).toBe(false)
    await vi.advanceTimersByTimeAsync(2000)
    expect(m.sets()).toHaveLength(0)
  })
  it('fuera de Mosaic (parent === window) no toma sus propias peticiones como respuestas', async () => {
    let listener: ((m: Msg) => void) | null = null
    const { store, statuses } = make(fakeMosaic(), {
      timeoutMs: 100, retries: 1,
      post: (m: Msg) => queueMicrotask(() => listener?.(m)), // eco: el mensaje vuelve al propio widget
      listen: (fn: (m: Msg) => void) => { listener = fn },
    })
    const p = store.load()
    await vi.advanceTimersByTimeAsync(150)
    expect(await p).toBeNull()
    expect(statuses.at(-1)).toBe('sin-puente')
  })
  it('widget no disponible: error y sin guardados', async () => {
    const m = fakeMosaic({ getError: 'unavailable' })
    const { store, statuses } = make(m)
    expect(await store.load()).toBeNull()
    expect(statuses.at(-1)).toBe('error:unavailable')
    expect(store.canSave()).toBe(false)
  })
})

describe('save', () => {
  it('no guarda antes de load (no pisa datos al arrancar)', async () => {
    const m = fakeMosaic({ initial: env({ previo: true }) })
    const { store } = make(m)
    expect(store.save({ vacio: true })).toBe(false)
    await vi.advanceTimersByTimeAsync(2000)
    expect(m.sets()).toHaveLength(0)
    expect(m.state.store).toEqual(env({ previo: true }))
  })
  it('agrupa cambios seguidos y guarda solo el último', async () => {
    const m = fakeMosaic()
    const { store, statuses } = make(m, { debounceMs: 600 })
    await store.load()
    store.save({ n: 1 }); store.save({ n: 2 }); store.save({ n: 3 })
    expect(statuses.at(-1)).toBe('guardando')
    await vi.advanceTimersByTimeAsync(599)
    expect(m.sets()).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(1)
    expect(m.sets()).toHaveLength(1)
    expect((m.state.store as { data: unknown }).data).toEqual({ n: 3 })
    expect(statuses.at(-1)).toBe('guardado')
  })
  it('guarda con sobre { fmt, schema, savedAt, data }', async () => {
    const m = fakeMosaic()
    const { store } = make(m, { schema: 2, debounceMs: 0 })
    await store.load()
    store.save([1, 2])
    await vi.advanceTimersByTimeAsync(0)
    expect(m.state.store).toMatchObject({ fmt: 'mosaic-store', schema: 2, data: [1, 2] })
  })
  it('flush guarda de inmediato', async () => {
    const m = fakeMosaic()
    const { store } = make(m)
    await store.load()
    store.save({ n: 1 })
    await store.flush()
    expect(m.sets()).toHaveLength(1)
  })
  it('too_large: muestra el error y no reintenta en bucle', async () => {
    const m = fakeMosaic({ setError: 'too_large' })
    const { store, statuses } = make(m, { debounceMs: 10 })
    await store.load()
    store.save({ grande: true })
    await vi.advanceTimersByTimeAsync(5000)
    expect(m.sets()).toHaveLength(1)
    expect(statuses.at(-1)).toBe('error:too_large')
  })
  it('un valor no clonable informa not_serializable', async () => {
    const m = fakeMosaic()
    const { store, statuses } = make(m, {
      debounceMs: 0,
      post: (msg: Msg) => { if (msg.op === 'set') throw new Error('DataCloneError'); m.post(msg) },
    })
    await store.load()
    store.save({ f: 1 })
    await vi.advanceTimersByTimeAsync(0)
    expect(statuses.at(-1)).toBe('error:not_serializable')
  })
})

describe('aviso changed', () => {
  it('sin cambios propios pendientes: aplica y avisa', async () => {
    const m = fakeMosaic()
    const { store, changes } = make(m)
    await store.load()
    m.emitChanged(env({ remoto: 1 }))
    expect(changes).toEqual([{ remoto: 1 }])
  })
  it('con cambios propios pendientes: se ignora y gana el guardado local', async () => {
    const m = fakeMosaic()
    const { store, changes } = make(m, { debounceMs: 600 })
    await store.load()
    store.save({ local: 1 })
    m.emitChanged(env({ remoto: 1 }))
    expect(changes).toEqual([])
    await vi.advanceTimersByTimeAsync(600)
    expect((m.state.store as { data: unknown }).data).toEqual({ local: 1 })
  })
  it('antes de load se ignora', () => {
    const m = fakeMosaic()
    const { changes } = make(m)
    m.emitChanged(env({ remoto: 1 }))
    expect(changes).toEqual([])
  })
})

describe('versiones de formato', () => {
  it('migra datos sin sobre (schema 0) y de versiones anteriores', async () => {
    const migrate = vi.fn((d: unknown, from: number) => ({ migrado: from, d }))
    const crudo = fakeMosaic({ initial: { viejo: 1 } })
    expect(await make(crudo, { schema: 2, migrate }).store.load()).toEqual({ migrado: 0, d: { viejo: 1 } })
    const v1 = fakeMosaic({ initial: env({ a: 1 }, 1) })
    expect(await make(v1, { schema: 2, migrate }).store.load()).toEqual({ migrado: 1, d: { a: 1 } })
  })
  it('datos de una versión más nueva: se leen pero se bloquea el guardado', async () => {
    const m = fakeMosaic({ initial: env({ futuro: 1 }, 3) })
    const { store, statuses } = make(m, { schema: 1 })
    expect(await store.load()).toEqual({ futuro: 1 })
    expect(statuses.at(-1)).toBe('error:schema_newer')
    expect(store.save({ x: 1 })).toBe(false)
  })
})

describe('copias en widgets', () => {
  // Cada widget lleva una copia de la capa; deben ser idénticas a la fuente.
  function htmlFiles(dir: string): string[] {
    return readdirSync(dir).flatMap(n => {
      const p = path.join(dir, n)
      return statSync(p).isDirectory() ? htmlFiles(p) : n.endsWith('.html') ? [p] : []
    })
  }
  const block = (s: string) => {
    const start = s.indexOf('/* mosaic-store v1 inicio')
    const end = s.indexOf('/* mosaic-store v1 fin */')
    return start < 0 || end < 0 ? null : s.slice(start, end).replace(/\r\n/g, '\n')
  }
  it('toda copia coincide con widgets/_lib/mosaic-store.js', () => {
    const source = block(LIB_SRC)
    const copies = htmlFiles(path.resolve(__dirname, '../../widgets'))
      .map(f => ({ f, b: block(readFileSync(f, 'utf8')) }))
      .filter(x => x.b !== null)
    expect(copies.length).toBeGreaterThan(0)
    for (const c of copies) expect(c.b, path.relative(process.cwd(), c.f)).toBe(source)
  })
})
