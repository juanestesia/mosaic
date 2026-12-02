# Fork personal de Mosaic (base: Aetherion7/mosaic v1.12.26)

@AGENTS.md

El AGENTS.md importado arriba es del autor original (alemán): describe la arquitectura de Mosaic y remite a KONZEPT.md. Se aplica salvo donde este archivo lo reemplaza.

## Objetivo del fork
Cambios funcionales respecto de upstream (todo lo demás debe quedar idéntico para poder integrar sus versiones nuevas):
1. Puente de almacenamiento para que los widgets HTML guarden datos persistentes dentro de Mosaic, sin conectores externos (Python/BAT/VBS). Contrato abajo.
2. Navegación del tablero infinito (`src/components/board/InfiniteCanvas.tsx`, commit 92207b1; probado en Mosaic real en Windows):
   - Rueda (mouse o dos dedos en panel táctil): siempre zoom hacia el puntero. Sobre contenido con barra de desplazamiento dentro de un widget, la rueda desplaza ese contenido (igual que upstream).
   - Espacio + rueda: desplaza la vista (atajo para panel táctil). Ctrl + rueda y pellizcar: zoom.
   - Botón derecho mantenido y arrastrar: desplaza desde cualquier punto, también encima de widgets nativos (escucha en fase de captura) y de widgets HTML (mensaje `pan` del contrato, abajo). Se activa tras 4 px de movimiento; un clic derecho quieto conserva los menús contextuales y tras arrastrar se descarta el `contextmenu`. En modo foco se ignora el arrastre desde widgets HTML.
   - Sin cambios: botón central y Espacio + arrastrar desplazan, flechas desplazan, Ctrl +/- hace zoom.
   - Se descartó detectar mouse vs. panel táctil: la heurística (`wheelDeltaY` múltiplo de 120) falló con el mouse del usuario en Mosaic real.
   - Al integrar upstream, revisar `handleWheel` y los manejadores de puntero de ese archivo, y la creación de la blob URL en `HtmlWidget.tsx`.

## Reglas que reemplazan al AGENTS.md upstream
- La "Release-Regel" del autor NO aplica. No crear releases, tags, PRs a upstream ni ejecutar workflows sin aprobación explícita.
- No cambiar `name` en `electron/package.json`: determina la carpeta userData (`%APPDATA%\mosaic-electron`) donde están los tableros (IndexedDB). Cambiarlo deja la app vacía. Tampoco cambiar `build.appId` ni `build.productName` en package.json: el instalador los usa para reemplazar la instalación existente.
- `repository.url` debe apuntar al fork: electron-builder lo usa como canal de auto-update. Si apunta a Aetherion7, la app se actualiza a upstream y pierde el parche.
- Cambios mínimos y localizados. Marcar cada bloque propio con el comentario `// fork:` para facilitar los merges.

## Contrato del puente (v1, en master desde ce66e45; probado en Mosaic real en Windows)
Código: `src/lib/htmlStorageBridge.ts` (lógica), `HtmlWidget.tsx` (conexión con el iframe), tests en `src/__tests__/htmlStorageBridge.test.ts`. Los cambios al contrato requieren aprobación.
- Widget → Mosaic: `parent.postMessage({ mosaic: 'storage', v: 1, op: 'get' | 'set', reqId, value }, '*')`. `reqId`: string no vacío (≤ 200 caracteres) o número finito. Mensajes que no cumplen se ignoran sin respuesta.
- Mosaic → widget (respuesta): `{ mosaic: 'storage', v: 1, reqId, ok, value?, error? }`. `get` sin datos → `ok: true, value: null`. `set` correcto → `ok: true` sin `value`.
- Mosaic → widget (aviso): `{ mosaic: 'storage', v: 1, event: 'changed', value }` cuando `data.store` cambia por otra vía (otra instancia del widget, ventana anclada, respaldo restaurado). No se envía por los `set` del propio iframe.
- Errores: `too_large` (> 1 MB = 1 000 000 bytes UTF-8 del JSON; no se trunca ni se guarda), `not_serializable` (función, BigInt, circular, undefined), `unavailable` (el widget no está en el tablero activo).
- El valor se guarda normalizado por JSON (p. ej. `Date` pasa a string).
- Mosaic acepta un mensaje solo si `e.source === iframe.contentWindow`. El origen del iframe es `"null"`; no validar por origen. Cada widget solo accede a su propio `data.store` (clave = `widget.id`, nunca del mensaje).
- `set` guarda en `widget.data.store` con `updateWidgetQuiet` (sin historial de deshacer, sin recargar el iframe).
- Deshacer/rehacer conservan el `data.store` actual (`preserveHtmlStores` en `boardStore.ts`). El asistente de IA no ve ni puede sobrescribir `data.store` (`src/lib/ai/tools.ts`).
- Nunca añadir `allow-same-origin` al sandbox: con una blob URL, el widget heredaría el origen de Mosaic y podría leer todos sus datos.
- Arrastre con botón derecho (aprobado 2026-11-28; código `src/lib/htmlPanBridge.ts`, tests `src/__tests__/htmlPanBridge.test.ts`): Mosaic añade al final del HTML, al crear la blob URL, un `<script>` propio (`PAN_SCRIPT`); `data.html` no cambia y los widgets no necesitan código. Tras 4 px de arrastre con botón derecho (solo mouse) el script envía `{ mosaic: 'pan', v: 1, phase: 'start' | 'move' | 'end', x: screenX, y: screenY }`, captura el puntero y descarta el `contextmenu` siguiente. Mosaic lo acepta solo de su iframe (misma regla `e.source`), lo reenvía como evento de ventana `mosaic:html-pan` e `InfiniteCanvas` mueve la vista. Solo mueve la vista; no da acceso a datos.

## Verificación antes de dar algo por terminado
1. `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run build`. Pegar las líneas de resumen.
2. Tests unitarios del puente: mensaje de otra ventana ignorado, tamaño excedido, get sin datos, set seguido de get, recarga del iframe.
3. Distinguir lo probado en navegador o tests de lo probado en Mosaic real en Windows.

## Forma de trabajo
- Cambios que toquen más de un archivo: primero un plan (archivos, riesgos, pruebas) y esperar aprobación.
- Si algo no se sabe o no se verificó, decirlo. No inventar APIs; esta versión de Next.js difiere de la conocida (ver AGENTS.md).
- No leer datos reales del usuario (JSON de widgets, respaldos de Mosaic). Usar datos sintéticos.
- Responder en español, sin relleno.

## Widgets
Los widgets HTML viven en `widgets/`, con su propio `widgets/CLAUDE.md` (reglas de diseño e inventario, adaptado del AGENTS.md del proyecto MOSAIC Widgets).
