# Widgets HTML para Mosaic

Esta carpeta contiene widgets HTML autocontenidos que se pegan en el widget HTML de Mosaic (Code → pegar → Apply). Usuario en Windows 11. Trabajar un widget por vez y validar diseño y funcionamiento antes de cambios adicionales.

## Ubicación de los originales
- Instalados en `D:\Mosaic Widgets\<carpeta>` (Calendar habit tracker, Deadline Tracker, Eisenhower, Pomodoro, Sleep Tracker). Copiar a `widgets/<nombre>/` solo el `.html` base; nunca `_Conectado.html`, `.json`, `.mp3`, `.bat`, `.vbs` ni `.py` sin revisar que no contenga claves.

## Diseño
- Los widgets se están rediseñando desde cero al migrarlos al puente. Antes de rediseñar uno, avisar al usuario y proponer direcciones a alto nivel (prototipos navegables en `widgets/_prototipos/<widget>/`); no partir de código.
- Las reglas estéticas antiguas (minimalismo, fondo transparente, todo plegado) ya no aplican a los rediseños. Dirección visual actual: terminal retro-futurista (Alien Isolation), tele de tubo lavada, neones, títulos rayados estilo "84", gráficos tipo ecualizador VFD, información decorativa "inútil". Referencias en `D:\Mosaic Widgets\Refs`.
- Arranque animado por bloques (~5 s) solo al abrir; acciones frecuentes sin animación larga; respetar "reducir animaciones".
- Explicar cada dato con un subtítulo breve; los gráficos deben decir qué representa cada eje.
- Widgets todavía no rediseñados: no alterar su diseño sin petición explícita.

## Entorno de ejecución
- Iframe con `sandbox="allow-scripts allow-forms allow-popups"` cargado desde una blob URL: origen opaco. `localStorage`, `IndexedDB` y cookies no funcionan; no usarlos.
- No asumir portapapeles, popups ni acceso a archivos o a otros widgets. Manejar errores de forma explícita.
- Persistencia: puente `postMessage` del fork (contrato en el CLAUDE.md raíz) mediante la capa `widgets/_lib/mosaic-store.js`. Ver "Capa de guardado".
- Persistencia antigua (en retiro): conectores Python en localhost + JSON + BAT/VBS en `shell:startup`. No modificarlos ni detenerlos. Para migrar: el widget nuevo importa el JSON con un selector de archivos (`<input type="file">` funciona en el sandbox; probado en Mosaic real), con vista previa y sin pisar noches existentes; conservar el JSON como respaldo. No se embeben claves de conectores en los widgets.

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

## Probar y pegar widgets
- Host simulado: `widgets/_pruebas/host-simulado.html?w=<ruta desde widgets/>`, servido desde `widgets/` en localhost (p. ej. `python -m http.server 8788 -d widgets`). Carga el widget como Mosaic (blob + sandbox), responde al contrato v1, simula ventana anclada, puente apagado y `unavailable`. La opción "sin sandbox" solo sirve para automatizar clics; no equivale a Mosaic.
- Fuente Aeruno: licencia de uso personal. Nunca en el repo ni incrustada en archivos versionados. `node widgets/_tools/incrustar-fuente.mjs <widget.html> <fuente.otf>` genera la versión para pegar en `widgets/_local/` (excluida de git, con BOM).
- Copiar al portapapeles siempre con UTF-8 (Windows PowerShell 5.1 lee sin BOM como ANSI y rompe tildes y ñ):
  `Get-Content "<archivo>" -Raw -Encoding UTF8 | Set-Clipboard`
- `widgets/**/*.json` está en `.gitignore`: los JSON sintéticos de prueba quedan locales.

## Seguridad y datos
- Nunca credenciales ni claves en el HTML. No revelar las claves de los conectores existentes.
- No leer ni subir JSON personales, audio ni respaldos. Este repositorio es público: solo código.
- Pruebas con datos sintéticos. Distinguir lo probado en navegador de lo probado en Mosaic real.

## Inventario (según historial; verificar contra los archivos reales)
- Radar de Tareas V1 (`widgets/radar-tareas/Radar_Tareas_Mosaic.html`, diseño A · sonar azul; prototipos A/B/C en `widgets/_prototipos/tareas/`, servidor "widgets-tareas" puerto 8790): reemplaza a Eisenhower y Deadline Radar (no se migran datos). Radar circular: centro = tú; distancia = tiempo hasta la entrega (anillos HOY/3 D/1 SEM/2 SEM/1 MES, sin fecha en órbita exterior); ángulo = área (1–5 sectores editables); tamaño del punto = horas de trabajo; color = margen (trabajo pendiente vs horas libres hasta la entrega). Etiquetas con placa, sin solaparse, ×1 en el centro a ×0,5 en el borde. Captura en una línea (`Informe banco !! vie 1h`, `30 min al día`, `martes y jueves`, `#área`, `@tipo`). Tres modos: bloque (estimación), diario (min/día) y días fijos (ritmo % por sesión). AHORA sugerida, HOY máx. 3, capacidad del día, cronómetro real que sobrevive al cierre (pregunta si pasa de 8 h), calibración real/estimado por tipo (desde 2 registros) e informe 30/90 días, bitácora semanal, revisión de estancadas (> 14 días), edición, respaldo JSON, ajustes. Animaciones: alerta + fax cenital que imprime la ficha y la entrega al radar con pop; al enganchar, foco y duelo de cohetes; al terminar, implosión con partículas a la bitácora. Guarda `{ tasks, log, hoy, eng, seq, areas, prefs }` (log máx. 5000; k = fin/dosis/sesion). Probado en host simulado y en Mosaic real (2026-11-27). El Eisenhower antiguo sigue en `widgets/eisenhower/`.
- Eisenhower V5 (reemplazado por Radar de Tareas): matriz Hacer / Programar / Delegar / Terminada; puntos arrastrables con nombre y HEX. JSON `puntos_eisenhower.json`, puerto 8768.
- Habit Calendar V4: grilla mensual; ciclo sin marca → cruz roja → ticket verde; contadores, % sobre días registrados, navegación mensual. JSON `habitos_registros.json`, puerto 8767.
- Sleep Rhythm V4 (`widgets/sleep-rhythm/`, diseño MU/TH/UR): guarda con mosaic-store (`{ records: { fecha: { bed, wake } }, prefs: { crt, goal, margin } }`); períodos 7D/30D/90D/TODO (30D por defecto); promedios circulares; ecualizadores de hora de dormir y despertar; tendencia de 26 semanas; grilla de registro con objetivo de hora de dormir (verde cumplido, rojo no cumplido, amarillo atípica); importa `registros_sueno.json`, respaldos y JSON pegado. Probado en Mosaic real con datos sintéticos (2026-11-27). El conector (puerto 8766) y sus VBS siguen activos como respaldo hasta confirmar el uso diario.
- Deadline Radar (absorbido por Radar de Tareas, no se migra): tarea, inicio, entrega, punto HEX, barra de tiempo restante, completadas plegables. JSON `deadline_radar_datos.json`, puerto 8769.
- Pomodoro V4: tiempos configurables, MP3 hasta 12 MB con volumen y amplificación. `pomodoro_preferencias.json` y `pomodoro_alerta.mp3`. Sin feedback tras la última entrega.
- Time Budget: barra por actividades y tiempo libre, reinicio diario. Feedback pendiente.
- Bitcoin V2 (`widgets/bitcoin/Bitcoin_Mosaic.html`, diseño B · consola dividida; prototipos A/B/C en `widgets/_prototipos/bitcoin/`): derecha fija con precio (contador mecánico, todos los dígitos giran cada 5 s; ancho de dígito fijo medido con la fuente) y velas 1D/1W/1M/1Y con volumen y vela viva; izquierda con botón MERCADO/NOTICIAS (carga "sintonizando canal" 1 s + barrido 1 s; un segundo clic la salta). Datos: Coinbase WebSocket `ticker_batch` (cada 5 s, ~8,5 MB/día; el canal `ticker` gastaba ~390 MB/día) con respaldo REST cada 30 s; CoinGecko (panorama + CLP, 5 min); alternative.me (miedo/codicia); Marketaux (noticias, clave gratuita del usuario guardada en `data.store`; consulta `search=bitcoin` últimas 48 h; su sentiment se muestra como "TONO", no predice el precio). Alertas máx/mín 24 h y ±1 % en 5 min con falla de señal; "transmisión entrante" con noticias nuevas; sonido opcional. Guarda `{ prefs, news: { key, last, items }, cache: { pano, fng } }`. Probado en Mosaic real (2026-11-27). El widget antiguo `Bitcoin_Mosaic_Transparente.html` sigue en la carpeta.
- SUNIX: prototipo con puente MT5 de solo lectura; conexión no validada.

## Pendientes
Portfolio Tracker (prioridad Racional), Subscription Tracker (CLP), Vocabulary Trainer. Investigar antes de asumir APIs.
