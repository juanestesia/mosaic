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
- Persistencia objetivo: puente `postMessage` del fork (contrato en el CLAUDE.md raíz) mediante una capa común `load()` / `save()`. La capa se encarga del guardado diferido, la versión del formato, el indicador de estado y de no sobrescribir datos al arrancar o si falla la conexión.
- Persistencia antigua (en retiro): conectores Python en localhost + JSON + BAT/VBS en `shell:startup`. No modificarlos ni detenerlos. Para migrar: leer el JSON una última vez a través del conector y guardarlo con el puente; conservar el JSON como respaldo.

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
