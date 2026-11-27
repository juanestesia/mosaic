/* mosaic-store v1 inicio — fuente: widgets/_lib/mosaic-store.js (no editar copias; actualizar aquí y volver a copiar) */
// Capa de guardado para widgets HTML de Mosaic sobre el puente postMessage v1
// (contrato en el CLAUDE.md raíz). Sin dependencias; se copia dentro de cada widget.
//
// Uso:
//   const store = createMosaicStore({ schema: 1, onChange: d => {...}, onStatus: (s, detalle) => {...} })
//   const datos = await store.load()   // null si no hay datos o si no hay puente (ver store.status)
//   store.save(datos)                  // con retraso; agrupa cambios seguidos
//
// Estados (onStatus): 'cargando' | 'guardado' | 'guardando' | 'sin-puente' | 'error'
// Detalles de 'error': 'too_large' | 'not_serializable' | 'timeout' | 'unavailable' | 'schema_newer'
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- se usa desde el widget que la incluye
function createMosaicStore(opts) {
  opts = opts || {};
  var FMT = 'mosaic-store';
  var schema = opts.schema || 1;
  var debounceMs = opts.debounceMs == null ? 600 : opts.debounceMs;
  var timeoutMs = opts.timeoutMs || 2000;
  var retries = opts.retries || 3;
  var migrate = opts.migrate || null;
  var onChange = opts.onChange || function () {};
  var onStatus = opts.onStatus || function () {};
  var post = opts.post || function (m) { parent.postMessage(m, '*'); };
  var listen = opts.listen || function (fn) { window.addEventListener('message', function (e) { fn(e.data); }); };

  var seq = 0, waiting = {}, timer = null;
  var loaded = false, blocked = false, dirty = false, saving = false, pendingData = null;
  var api = { status: 'cargando', detail: null };

  function setStatus(s, detail) {
    api.status = s; api.detail = detail || null;
    try { onStatus(s, api.detail); } catch { /* el widget maneja sus errores */ }
  }

  function request(op, value) {
    return new Promise(function (resolve) {
      var reqId = 'ms' + (++seq);
      var t = setTimeout(function () { delete waiting[reqId]; resolve({ ok: false, error: 'timeout' }); }, timeoutMs);
      waiting[reqId] = function (m) { clearTimeout(t); resolve(m); };
      try {
        post({ mosaic: 'storage', v: 1, op: op, reqId: reqId, value: value });
      } catch {
        clearTimeout(t); delete waiting[reqId];
        resolve({ ok: false, error: 'not_serializable' });
      }
    });
  }

  // Desempaqueta { fmt, schema, savedAt, data } y migra formatos anteriores.
  function unwrap(v) {
    if (v == null) return null;
    var isEnvelope = typeof v === 'object' && !Array.isArray(v) && v.fmt === FMT;
    var from = isEnvelope ? v.schema : 0;
    var data = isEnvelope ? v.data : v;
    if (from > schema) { blocked = true; setStatus('error', 'schema_newer'); return data; }
    if (from < schema && migrate) data = migrate(data, from);
    return data;
  }

  listen(function (m) {
    // Las peticiones (llevan op) no son respuestas: si el widget se abre fuera de Mosaic, parent === window y recibiría las suyas.
    if (!m || m.mosaic !== 'storage' || m.v !== 1 || m.op) return;
    if (m.event === 'changed') {
      // Cambios propios sin guardar ganan: se guardarán y reemplazarán a estos.
      if (!loaded || dirty || saving) return;
      var d = unwrap(m.value);
      if (!blocked) setStatus('guardado');
      try { onChange(d); } catch { /* el widget maneja sus errores */ }
      return;
    }
    var w = waiting[m.reqId];
    if (w) { delete waiting[m.reqId]; w(m); }
  });

  api.load = function () {
    setStatus('cargando');
    var attempt = 0;
    function next() {
      attempt++;
      return request('get').then(function (r) {
        if (r.ok) {
          loaded = true;
          var data = unwrap(r.value);
          if (!blocked) setStatus('guardado');
          return data;
        }
        if (r.error === 'timeout' && attempt < retries) return next();
        // Sin puente o widget no disponible: nunca guardar, para no pisar datos.
        blocked = true;
        if (r.error === 'timeout') setStatus('sin-puente'); else setStatus('error', r.error);
        return null;
      });
    }
    return next();
  };

  api.save = function (data) {
    if (!loaded || blocked) return false;
    pendingData = data; dirty = true;
    setStatus('guardando');
    clearTimeout(timer);
    timer = setTimeout(api.flush, debounceMs);
    return true;
  };

  api.flush = function () {
    clearTimeout(timer); timer = null;
    if (!dirty || saving || blocked) return Promise.resolve(false);
    saving = true; dirty = false;
    var envelope = { fmt: FMT, schema: schema, savedAt: Date.now(), data: pendingData };
    return request('set', envelope).then(function (r) {
      saving = false;
      if (r.ok) {
        if (dirty) timer = setTimeout(api.flush, debounceMs);
        else setStatus('guardado');
        return true;
      }
      // too_large / not_serializable: el dato no cambiará solo; se reintenta con el próximo save().
      // timeout / unavailable: se marca pendiente para el próximo save().
      if (r.error !== 'too_large' && r.error !== 'not_serializable') dirty = true;
      setStatus('error', r.error);
      return false;
    });
  };

  api.canSave = function () { return loaded && !blocked; };

  // Intento de guardar al cerrar: el postMessage se envía de inmediato (no garantiza la respuesta).
  if (!opts.listen && typeof window !== 'undefined') {
    window.addEventListener('pagehide', function () { if (dirty) api.flush(); });
  }
  return api;
}
/* mosaic-store v1 fin */
