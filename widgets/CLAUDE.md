# Widgets HTML para Mosaic

Esta carpeta contiene widgets HTML autocontenidos que se pegan en el widget HTML de Mosaic (Code → pegar → Apply). Usuario en Windows 11. Trabajar un widget por vez y validar diseño y funcionamiento antes de cambios adicionales.

## Ubicación de los originales
- Instalados en `D:\Mosaic Widgets\<carpeta>` (Calendar habit tracker, Deadline Tracker, Eisenhower, Pomodoro, Sleep Tracker). Copiar a `widgets/<nombre>/` solo el `.html` base; nunca `_Conectado.html`, `.json`, `.mp3`, `.bat`, `.vbs` ni `.py` sin revisar que no contenga claves.

## Reglas de diseño aprobadas
- Módulos pequeños y minimalistas. `html, body` con fondo transparente; sin fondos opacos, tarjetas grandes ni scroll innecesario.
- Sin títulos redundantes, iconos de luna ni menús de ajustes decorativos. Ajustes solo si son funcionales (p. ej. Pomodoro).
- Información principal primero; detalles, gráficos y formularios en secciones plegables, cerradas al inicio.
- Tareas: puntos de color libre con selector y HEX. Sin paletas de círculos predefinidos.
- Texto legible sobre wallpaper, bordes finos, espaciado reducido.
- No alterar diseños aprobados sin petición explícita.

## Entorno de ejecución
- Iframe con `sandbox="allow-scripts allow-forms allow-popups"` cargado desde una blob URL: origen opaco. `localStorage`, `IndexedDB` y cookies no funcionan; no usarlos.
- No asumir portapapeles, popups ni acceso a archivos o a otros widgets. Manejar errores de forma explícita.
- Persistencia: puente `postMessage` del fork (contrato en el CLAUDE.md raíz) mediante la capa `widgets/_lib/mosaic-store.js`. Ver "Capa de guardado".
- Persistencia antigua (en retiro): conectores Python en localhost + JSON + BAT/VBS en `shell:startup`. No modificarlos ni detenerlos. Para migrar: leer el JSON una última vez a través del conector y guardarlo con el puente; conservar el JSON como respaldo.

## Capa de guardado (mosaic-store v1)
- Fuente única: `widgets/_lib/mosaic-store.js`. Cada widget lleva una copia exacta del bloque entre `/* mosaic-store v1 inicio` y `/* mosaic-store v1 fin */`, pegada dentro de su `<script>` (los widgets no pueden cargar archivos externos). No editar las copias: cambiar la fuente y volver a copiar. Un test (`src/__tests__/mosaicStoreLib.test.ts`) falla si alguna copia difiere.
- Uso:
  ```js
  const store = createMosaicStore({ schema: 1, onChange: datos => {...}, onStatus: (estado, detalle) => {...}, migrate: (datos, desde) => {...} })
  const datos = await store.load()   // null si no hay datos o no hay puente (ver store.status)
  store.save(datos)                  // guardado diferido (600 ms); guarda el último estado completo
  ```
- Garantías: `save()` no hace nada antes de un `load()` exitoso; sin puente (3 intentos de 2 s) el estado es `sin-puente` y no se guarda nunca; datos de una versión de formato más nueva se leen pero bloquean el guardado (`schema_newer`); con `too_large` se muestra el error y no se reintenta en bucle.
- Se guarda como `{ fmt: 'mosaic-store', schema, savedAt, data }`. Subir `schema` y añadir `migrate` al cambiar el formato de `data`.
- Aviso `changed` (otra instancia o ventana anclada): se aplica vía `onChange` solo si no hay cambios propios sin guardar.
- Estados para el indicador: `cargando`, `guardado`, `guardando`, `sin-puente`, `error` (+ detalle).
- Prueba: `widgets/_pruebas/mosaic-store-demo.html` (datos sintéticos) y `widgets/_pruebas/bridge-test-widget.html` (puente directo).

## Seguridad y datos
- Nunca credenciales ni claves en el HTML. No revelar las claves de los conectores existentes.
- No leer ni subir JSON personales, audio ni respaldos. Este repositorio es público: solo código.
- Pruebas con datos sintéticos. Distinguir lo probado en navegador de lo probado en Mosaic real.

## Inventario (según historial; verificar contra los archivos reales)
- Eisenhower V5: matriz Hacer / Programar / Delegar / Terminada; puntos arrastrables con nombre y HEX. JSON `puntos_eisenhower.json`, puerto 8768.
- Habit Calendar V4: grilla mensual; ciclo sin marca → cruz roja → ticket verde; contadores, % sobre días registrados, navegación mensual. JSON `habitos_registros.json`, puerto 8767.
- Sleep Rhythm V3: promedios de hora de dormir y despertar, noches registradas; gráficos e historial plegables; navegación semanal; promedio correcto cruzando medianoche. JSON `registros_sueno.json`. Primer candidato a migrar.
- Deadline Radar: tarea, inicio, entrega, punto HEX, barra de tiempo restante, completadas plegables. JSON `deadline_radar_datos.json`, puerto 8769.
- Pomodoro V4: tiempos configurables, MP3 hasta 12 MB con volumen y amplificación. `pomodoro_preferencias.json` y `pomodoro_alerta.mp3`. Sin feedback tras la última entrega.
- Time Budget: barra por actividades y tiempo libre, reinicio diario. Feedback pendiente.
- Bitcoin: precio BTC/USD y variación 24 h (Coinbase, cada 60 s). Sin persistencia.
- SUNIX: prototipo con puente MT5 de solo lectura; conexión no validada.

## Pendientes
Portfolio Tracker (prioridad Racional), Subscription Tracker (CLP), Vocabulary Trainer. Investigar antes de asumir APIs.
