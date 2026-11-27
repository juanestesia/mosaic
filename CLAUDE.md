# Fork personal de Mosaic (base: Aetherion7/mosaic v1.12.26)

@AGENTS.md

El AGENTS.md importado arriba es del autor original (alemán): describe la arquitectura de Mosaic y remite a KONZEPT.md. Se aplica salvo donde este archivo lo reemplaza.

## Objetivo del fork
Único cambio funcional: un puente de almacenamiento para que los widgets HTML guarden datos persistentes dentro de Mosaic, sin conectores externos (Python/BAT/VBS). Todo lo demás debe quedar idéntico a upstream para poder integrar sus versiones nuevas.

## Reglas que reemplazan al AGENTS.md upstream
- La "Release-Regel" del autor NO aplica. No crear releases, tags, PRs a upstream ni ejecutar workflows sin aprobación explícita.
- No cambiar `build.appId` ni `build.productName` en package.json: determinan la carpeta userData donde están los tableros (IndexedDB). Cambiarlos deja la app vacía.
- `repository.url` debe apuntar al fork: electron-builder lo usa como canal de auto-update. Si apunta a Aetherion7, la app se actualiza a upstream y pierde el parche.
- Cambios mínimos y localizados. Marcar cada bloque propio con el comentario `// fork:` para facilitar los merges.

## Contrato del puente (propuesta; no implementar sin aprobación)
- Widget → Mosaic: `parent.postMessage({ mosaic: 'storage', v: 1, op: 'get' | 'set', reqId, value }, '*')`.
- Mosaic → widget: `{ mosaic: 'storage', v: 1, reqId, ok, value?, error? }`.
- Mosaic acepta un mensaje solo si `e.source === iframe.contentWindow`. El origen del iframe es `"null"`; no validar por origen.
- `set` guarda en `widget.data.store` con `updateWidgetQuiet` (sin historial de deshacer, sin recargar el iframe). Límite de tamaño a definir (propuesta: 1 MB serializado); si se excede, responder con error y no truncar.
- Nunca añadir `allow-same-origin` al sandbox: con una blob URL, el widget heredaría el origen de Mosaic y podría leer todos sus datos.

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
