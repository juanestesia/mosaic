// fork: puente de almacenamiento para widgets HTML (contrato en CLAUDE.md).
// Lógica pura, sin React ni DOM, para poder probarla en vitest (entorno node).
// HtmlWidget.tsx conecta esto con el iframe; boardStore.ts usa
// preserveHtmlStores en undo/redo.
import type { Widget } from '@/types'

export const MAX_STORE_BYTES = 1_000_000

export type StorageOp = 'get' | 'set'
export type StorageErrorCode = 'too_large' | 'not_serializable' | 'unavailable'

export interface StorageRequest {
  mosaic: 'storage'
  v: 1
  op: StorageOp
  reqId: string | number
  value?: unknown
}

export interface StorageResponse {
  mosaic: 'storage'
  v: 1
  reqId: string | number
  ok: boolean
  value?: unknown
  error?: StorageErrorCode
}

export interface StorageChangedEvent {
  mosaic: 'storage'
  v: 1
  event: 'changed'
  value: unknown
}

const MAX_REQ_ID_LENGTH = 200

/** Devuelve la petición validada, o null si el mensaje no es del contrato (se ignora). */
export function parseStorageRequest(data: unknown): StorageRequest | null {
  if (!data || typeof data !== 'object') return null
  const m = data as Record<string, unknown>
  if (m.mosaic !== 'storage' || m.v !== 1) return null
  if (m.op !== 'get' && m.op !== 'set') return null
  const id = m.reqId
  const validId =
    (typeof id === 'string' && id.length > 0 && id.length <= MAX_REQ_ID_LENGTH) ||
    (typeof id === 'number' && Number.isFinite(id))
  if (!validId) return null
  return { mosaic: 'storage', v: 1, op: m.op, reqId: id as string | number, value: m.value }
}

/** Solo se aceptan mensajes del propio iframe; el origen es "null" y no sirve para validar. */
export function isFromFrame(source: unknown, frame: unknown): boolean {
  return frame != null && source === frame
}

type Serialized =
  | { ok: true; json: string; bytes: number }
  | { ok: false; error: StorageErrorCode }

/** Serializa a JSON y mide el tamaño en bytes UTF-8. */
export function serializeStoreValue(value: unknown): Serialized {
  let json: string | undefined
  try {
    json = JSON.stringify(value)
  } catch {
    return { ok: false, error: 'not_serializable' } // BigInt, referencias circulares
  }
  if (json === undefined) return { ok: false, error: 'not_serializable' } // undefined, funciones
  return { ok: true, json, bytes: new TextEncoder().encode(json).length }
}

/** JSON del valor guardado, para detectar cambios hechos por otra instancia. */
export function storeJson(store: unknown): string {
  const s = serializeStoreValue(store ?? null)
  return s.ok ? s.json : 'null'
}

export interface HandledRequest {
  response: StorageResponse
  /** Presente solo cuando hay que guardar: valor normalizado (JSON ida y vuelta) y su JSON. */
  write?: { value: unknown; json: string }
}

export function handleStorageRequest(req: StorageRequest, current: unknown): HandledRequest {
  const base = { mosaic: 'storage' as const, v: 1 as const, reqId: req.reqId }
  if (req.op === 'get') {
    return { response: { ...base, ok: true, value: current === undefined ? null : current } }
  }
  const s = serializeStoreValue(req.value)
  if (!s.ok) return { response: { ...base, ok: false, error: s.error } }
  if (s.bytes > MAX_STORE_BYTES) return { response: { ...base, ok: false, error: 'too_large' } }
  return {
    response: { ...base, ok: true },
    write: { value: JSON.parse(s.json), json: s.json },
  }
}

export function unavailableResponse(req: StorageRequest): StorageResponse {
  return { mosaic: 'storage', v: 1, reqId: req.reqId, ok: false, error: 'unavailable' }
}

export function changedEvent(store: unknown): StorageChangedEvent {
  return { mosaic: 'storage', v: 1, event: 'changed', value: store === undefined ? null : store }
}

/**
 * Undo/redo restauran instantáneas completas de los widgets. Sin esto, Ctrl+Z
 * revertiría también los datos que el widget HTML guardó después de la
 * instantánea. Conserva el data.store actual de cada widget HTML que sigue
 * existiendo; un widget restaurado tras borrarlo conserva el de su instantánea.
 */
export function preserveHtmlStores(
  restored: Record<string, Widget>,
  current: Record<string, Widget>,
): Record<string, Widget> {
  let out: Record<string, Widget> | null = null
  for (const [id, w] of Object.entries(restored)) {
    const now = current[id]
    if (w.type !== 'html' || !now || now.type !== 'html') continue
    if (w.data.store === now.data.store) continue
    out ??= { ...restored }
    const data = { ...w.data }
    if ('store' in now.data) data.store = now.data.store
    else delete data.store
    out[id] = { ...w, data }
  }
  return out ?? restored
}
