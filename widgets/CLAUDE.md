# Widgets HTML para Mosaic

Esta carpeta contiene widgets HTML autocontenidos que se pegan en el widget HTML de Mosaic (Code → pegar → Apply). Usuario en Windows 11. Trabajar un widget por vez y validar diseño y funcionamiento antes de cambios adicionales.

## Diseño
- Cada widget nuevo se diseña desde cero. Antes de diseñarlo, avisar al usuario y proponer direcciones a alto nivel (prototipos navegables en `widgets/_prototipos/<widget>/`); no partir de código.
- Dirección visual: terminal retro-futurista (Alien Isolation), tele de tubo lavada, neones, títulos rayados estilo "84", gráficos tipo ecualizador VFD, información decorativa "inútil". Referencias en `D:\Mosaic Widgets\Refs`.
- Arranque animado por bloques (~5 s) solo al abrir; acciones frecuentes sin animación larga; respetar "reducir animaciones".
- Explicar cada dato con un subtítulo breve; los gráficos deben decir qué representa cada eje.

## Entorno de ejecución
- Iframe con `sandbox="allow-scripts allow-forms allow-popups"` cargado desde una blob URL: origen opaco. `localStorage`, `IndexedDB` y cookies no funcionan; no usarlos.
- No asumir portapapeles, popups ni acceso a archivos o a otros widgets. Manejar errores de forma explícita. `<input type="file">` funciona en el sandbox (probado en Mosaic real).
- Persistencia: solo el puente `postMessage` del fork (contrato en el CLAUDE.md raíz) mediante la capa `widgets/_lib/mosaic-store.js`. Ver "Capa de guardado". No hay conectores externos (Python/BAT/VBS): se retiraron todos el 2026-11-28 y no se deben volver a crear.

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
- Nunca credenciales ni claves en el HTML.
- No leer ni subir JSON personales, audio ni respaldos. Este repositorio es público: solo código.
- Pruebas con datos sintéticos. Distinguir lo probado en navegador de lo probado en Mosaic real.

## Inventario (widgets en uso; probados en Mosaic real salvo donde se indica)
- Radar de Tareas V1 (`widgets/radar-tareas/Radar_Tareas_Mosaic.html`, diseño A · sonar azul; prototipos A/B/C en `widgets/_prototipos/tareas/`, servidor "widgets-tareas" puerto 8790). Radar circular: centro = tú; distancia = tiempo hasta la entrega (anillos HOY/3 D/1 SEM/2 SEM/1 MES, sin fecha en órbita exterior); ángulo = área (1–5 sectores editables); tamaño del punto = horas de trabajo; color = margen (trabajo pendiente vs horas libres hasta la entrega). Etiquetas con placa, sin solaparse, ×1 en el centro a ×0,5 en el borde. Captura en una línea (`Informe banco !! vie 1h`, `30 min al día`, `martes y jueves`, `#área`, `@tipo`). Tres modos: bloque (estimación), diario (min/día) y días fijos (ritmo % por sesión). Mini tareas marcables dentro del panel de cada tarea (máx. 30 de 80 caracteres; barra de avance; anillo en el radar al marcar; aviso al completarlas todas). AHORA sugerida, HOY máx. 3, capacidad del día, cronómetro real que sobrevive al cierre (pregunta si pasa de 8 h), calibración real/estimado por tipo (desde 2 registros) e informe 30/90 días, bitácora semanal, revisión de estancadas (> 14 días), edición, respaldo JSON, ajustes. Animaciones: alerta + fax cenital que imprime la ficha y la entrega al radar con pop; al enganchar, foco y duelo de cohetes; al terminar, implosión con partículas a la bitácora. Guarda `{ tasks, log, hoy, eng, seq, areas, prefs }` (log máx. 5000; k = fin/dosis/sesion; cada tarea lleva `subs: [{ id, txt, done }]`, campo añadido sin subir `schema`). Probado en Mosaic real (2026-11-27).
- Sleep Rhythm V4 (`widgets/sleep-rhythm/`, diseño MU/TH/UR): guarda `{ records: { fecha: { bed, wake } }, prefs: { crt, goal, margin } }`; períodos 7D/30D/90D/TODO (30D por defecto); promedios circulares; ecualizadores de hora de dormir y despertar; tendencia de 26 semanas; grilla de registro con objetivo de hora de dormir (verde cumplido, rojo no cumplido, amarillo atípica); importa respaldos y JSON pegado; borrar todo el registro con confirmación propia. Probado en Mosaic real (2026-11-27).
- Bitcoin V2 (`widgets/bitcoin/Bitcoin_Mosaic.html`, diseño B · consola dividida; prototipos A/B/C en `widgets/_prototipos/bitcoin/`): derecha fija con precio (contador mecánico, todos los dígitos giran cada 5 s; ancho de dígito fijo medido con la fuente) y velas 1D/1W/1M/1Y con volumen y vela viva; izquierda con botón MERCADO/NOTICIAS (carga "sintonizando canal" 1 s + barrido 1 s; un segundo clic la salta). Datos: Coinbase WebSocket `ticker_batch` (cada 5 s, ~8,5 MB/día; el canal `ticker` gastaba ~390 MB/día) con respaldo REST cada 30 s; CoinGecko (panorama + CLP, 5 min); alternative.me (miedo/codicia); Marketaux (noticias, clave gratuita del usuario guardada en `data.store`; consulta `search=bitcoin` últimas 48 h; su sentiment se muestra como "TONO", no predice el precio). Alertas máx/mín 24 h y ±1 % en 5 min con falla de señal; "transmisión entrante" con noticias nuevas; sonido opcional. Guarda `{ prefs, news: { key, last, items }, cache: { pano, fng } }`. Probado en Mosaic real (2026-11-27).
- Suscripciones V1 (`widgets/suscripciones/Suscripciones_Mosaic.html`, diseño A · terminal de cargos, fósforo verde; prototipos A/B/C en `widgets/_prototipos/suscripciones/`). Solo CLP (conversión de monedas pendiente). Guarda `{ subs, prefs: { warn, warnA, warnT, crt }, seq }` (schema 1). Cada sub: `{ id, name, cycle: m|t|a|s, anchor (próximo cobro conocido), since?, state: activa|prueba|pausada|cancelada, trialEnd?, ended?, cat, pay, use: si|poco|nada|null, notes, prices: [{ from, amount }] }`. Totales (mes, año, gastado en el año, por día), próximos cobros 31 d con avisos (3/14/3 d configurables), ecualizador por categoría, calendario mensual, lista con marca de uso y % de cambio de precio, "dinero dormido", pruebas vencidas pasan solas a activas, ocultar detenidas, ajustes, respaldo exportar/importar (pegado o archivo). Probado en Mosaic real (2026-11-28).
- Frases V1 (`widgets/frases/Frases_Mosaic.html`, diseño B2 · Isla; prototipos A/B/B2/C en `widgets/_prototipos/frases/`). Arriba, tablilla: la frase se cincela, rota cada 1 h (15/30/60/120/240 min), pausa, "LA TUVE EN MENTE HOY" y palitos tallados. Abajo, isla: cada frase es una planta (6 etapas) con flora que se densifica con el cuidado; río con puente, muelle de 14 tablas (una por día) con pescador que pesca o duerme según la salud del jardín (`0,6·últimos 7 días + 0,4·(1 − marchitas) + 0,1 si hoy se marcó`; buena ≥ 0,5); casa de 11 niveles por días acumulados (cimientos 1 … torre con farol 130) con módulos cocina, pozo, gimnasio, huerto y torre; habitantes con rutas y globos según el estado. No volver a poner texto largo explicando el jardín. Fuente Aeruno con tildes dibujadas por CSS (`.ac::after`, la versión de prueba no las trae). Guarda `{ frases: [{ id, txt, src, added, days }], prefs: { every, crt }, rot: { id, at }, paused, seq }` (schema 1; máx. 500 frases de 220 caracteres). Respaldo exportar/importar (`fmt: 'frases'`). Probado en host simulado (2026-11-30); falta probarlo en Mosaic real.

## Pendientes
Portfolio Tracker (prioridad Racional), Vocabulary Trainer, conversión de monedas en Suscripciones. Investigar antes de asumir APIs.
