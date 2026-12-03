# Widgets HTML para Mosaic (fork de juanestesia)

Esta carpeta contiene widgets HTML hechos para pegar dentro de [Mosaic](https://github.com/Aetherion7/mosaic), el tablero personal de Aetherion7. Cada widget es un solo archivo `.html`, sin instalación ni dependencias.

Los widgets están pensados para este fork de Mosaic, que les permite **guardar sus datos**. También funcionan en el Mosaic original, pero ahí no guardan nada (ver más abajo).

---

## Los widgets

| Widget | Archivo | Para qué sirve |
| --- | --- | --- |
| Radar de Tareas | [`radar-tareas/Radar_Tareas_Mosaic.html`](radar-tareas/Radar_Tareas_Mosaic.html) | Gestor de tareas en forma de radar: el centro eres tú, la distancia es el tiempo hasta la entrega y el color indica si te alcanza el tiempo. Captura rápida en una línea (`Informe banco !! vie 1h`), sugerencia de qué hacer ahora, cronómetro, mini tareas, bitácora semanal e informe de cuánto te demoras de verdad. |
| Sleep Rhythm | [`sleep-rhythm/Sleep_Rhythm_Mosaic.html`](sleep-rhythm/Sleep_Rhythm_Mosaic.html) | Registro de sueño: hora de dormir y despertar, promedios de 7/30/90 días, tendencia de 26 semanas y objetivo de hora de dormir. |
| Bitcoin | [`bitcoin/Bitcoin_Mosaic.html`](bitcoin/Bitcoin_Mosaic.html) | Precio de Bitcoin en vivo (Coinbase), velas de 1 día a 1 año, panorama del mercado en USD y CLP, índice de miedo/codicia y noticias. Es informativo: no da consejos de inversión. |
| Suscripciones | [`suscripciones/Suscripciones_Mosaic.html`](suscripciones/Suscripciones_Mosaic.html) | Control de suscripciones en pesos chilenos: totales por mes y año, próximos cobros con avisos, calendario, períodos de prueba y "dinero dormido" en servicios que no usas. |
| Frases | [`frases/Frases_Mosaic.html`](frases/Frases_Mosaic.html) | Frases que quieres tener presentes. La frase del momento aparece grande y cambia cada cierto tiempo. Cada día que marcas "la tuve en mente hoy", tu isla crece: plantas, una casa que se amplía y habitantes que reaccionan al estado del jardín. |
| Pomodoro | [`pomodoro/Pomodoro_Mosaic.html`](pomodoro/Pomodoro_Mosaic.html) | Temporizador de foco con forma de caldera de locomotora. Eliges minutos de foco y de descanso; al terminar el foco empieza el descanso, y si quieres seguir trabajando pulsas FLOWTIME (+5, +10 o +15 min). Sube de nivel con los minutos acumulados y muestra los días con foco de la semana. |

Todos tienen estética de terminal retro (tubo de TV, neones) y un indicador de guardado en una esquina. La mayoría permite exportar e importar un respaldo de sus datos en JSON.

Las carpetas que empiezan con `_` son de desarrollo y no hace falta usarlas: `_prototipos/` (diseños descartados o de prueba), `_pruebas/` (Mosaic simulado para probar), `_lib/` (la capa de guardado que cada widget lleva copiada adentro) y `_tools/` (herramienta para la fuente, ver más abajo).

---

## Mosaic original vs. este fork

Este repositorio es una copia (fork) de Mosaic v1.12.26 de Aetherion7 con dos cambios. Todo lo demás es igual al original.

| | Mosaic original (Aetherion7) | Este fork |
| --- | --- | --- |
| Widgets HTML guardan datos | No. Lo que escribas se pierde al cerrar o recargar el widget. | Sí. Cada widget guarda sus datos dentro de Mosaic, junto con el tablero. |
| Rueda del mouse | Desplaza el tablero | Hace zoom hacia el puntero |
| Desplazar el tablero | Botón central o Espacio + arrastrar | Lo mismo, y además botón derecho mantenido + arrastrar (desde cualquier punto, incluso encima de los widgets), o Espacio + rueda |
| Actualizaciones automáticas | Desde las versiones de Aetherion7 | Desde las versiones publicadas en este fork (por ahora no hay ninguna) |

**Cómo funciona el guardado:** Mosaic muestra cada widget HTML en un espacio aislado que no puede guardar nada por sí mismo. El fork agrega un canal de mensajes para que cada widget pida "guárdame esto" y Mosaic lo guarde dentro de ese mismo widget. Cada widget solo ve sus propios datos, nunca los de otros widgets ni los del tablero. No hace falta ningún programa externo.

**En el Mosaic original** los widgets se ven y funcionan mientras están abiertos, pero el indicador dice `SIN PUENTE · NO SE GUARDA` y no guardan nada.

---

## Cómo usar los widgets

### 1. Tener el Mosaic de este fork (para que guarden)

Este fork no tiene instaladores publicados, así que hay que generarlo en tu computador (Windows):

1. Instala [Git](https://git-scm.com/) y [Node.js 22 LTS](https://nodejs.org/).
2. Descarga el código y genera el instalador:
   ```powershell
   git clone https://github.com/juanestesia/mosaic.git
   cd mosaic
   npm ci
   npm run electron:ci-build
   ```
3. Ejecuta el instalador que queda en la carpeta `release\` (por ejemplo `mosaic-1.12.26-win-x64.exe`). Windows puede mostrar el aviso de SmartScreen porque el instalador no está firmado. Elige "Más información" y luego "Ejecutar de todas formas".

**Importante si ya usas el Mosaic original:** el fork usa el mismo nombre interno de aplicación. El instalador **reemplaza** tu Mosaic actual y usa la misma carpeta de datos (`%APPDATA%\mosaic-electron`), así que tus tableros siguen ahí. Aun así, exporta un respaldo de tus tableros desde Mosaic antes de instalar. Para volver al original, instala de nuevo el instalador de Aetherion7.

Si solo quieres probar los widgets sin guardar, puedes saltarte este paso y usar el Mosaic original.

### 2. Pegar un widget

1. Abre el archivo del widget en GitHub (tabla de arriba) y descárgalo con el botón "Download raw file".
2. Copia todo su contenido. En Windows, desde PowerShell, este comando lo copia sin romper tildes ni ñ:
   ```powershell
   Get-Content "$env:USERPROFILE\Downloads\Frases_Mosaic.html" -Raw -Encoding UTF8 | Set-Clipboard
   ```
   Cambia el nombre del archivo por el del widget que descargaste.
3. En Mosaic, agrega un widget **HTML** al tablero. Abre **Code**, pega el contenido y pulsa **Apply**.
4. Revisa el indicador de la esquina: `GUARDADO` significa que funciona el guardado. `SIN PUENTE · NO SE GUARDA` significa que estás en el Mosaic original.

Para actualizar un widget a una versión nueva, repite el paso 2 en el mismo widget. Los datos se conservan, porque se guardan aparte del código.

### Notas por widget

- **Bitcoin:** las noticias usan [Marketaux](https://www.marketaux.com/), que pide una clave gratuita. Créala en su sitio y pégala en los ajustes del widget. La clave se guarda solo dentro de tu Mosaic. El precio y los gráficos funcionan sin clave. El widget necesita internet; los demás funcionan sin conexión.
- **Suscripciones:** por ahora solo trabaja en pesos chilenos (CLP).
- **Frases:** empieza vacío. Agrega tus propias frases desde el botón de agregar.
- **Pomodoro:** los sonidos se habilitan con el primer clic en el widget (regla del navegador). Si cierras Mosaic con un ciclo en marcha, al volver el widget sigue donde iba o cuenta lo que ya terminó.

---

## La fuente Aeruno

Los títulos y números de los widgets están diseñados para la fuente **Aeruno**. Esa fuente tiene una licencia de uso personal y **no se incluye en este repositorio**.

Sin Aeruno, los widgets usan Cascadia Mono o Consolas, que vienen con Windows. Todo funciona igual; solo cambia el estilo de títulos y números.

Si compras o descargas tu propia copia de Aeruno, puedes incrustarla en un widget con la herramienta incluida (requiere Node.js):

```powershell
node widgets/_tools/incrustar-fuente.mjs widgets/frases/Frases_Mosaic.html "C:\ruta\a\tu\Aeruno.otf"
```

Esto crea una copia con la fuente adentro en `widgets/_local/`, una carpeta que Git ignora. Pega esa copia en Mosaic. No subas ni compartas esa copia, porque contiene la fuente.

Respeta la licencia de la fuente que uses. La versión de prueba (trial) de Aeruno no trae tildes: el widget de Frases las dibuja por su cuenta para que se vean bien.

---

## Licencia

Mosaic es de **Aetherion7** y usa la licencia [PolyForm Noncommercial 1.0.0](../LICENSE.md). Este fork y sus widgets se distribuyen bajo esa misma licencia. En resumen, y sin reemplazar el texto de la licencia:

- Puedes usarlo, modificarlo y compartirlo **sin fines comerciales**: uso personal, estudio, organizaciones sin fines de lucro, etc.
- **No** puedes venderlo ni usarlo en un producto o servicio comercial.
- Si lo compartes, mantén el aviso de licencia y el crédito a Aetherion7.

Este fork no es un proyecto oficial de Mosaic ni de Aetherion7. Los problemas de estos widgets o del guardado se reportan en este repositorio, no en el original.

---

## Tus datos

- Los datos de cada widget se guardan **solo en tu computador**, dentro de los tableros de Mosaic. Este repositorio contiene solo código: ningún dato personal.
- Los widgets no envían tus datos a ningún servidor. Bitcoin solo consulta servicios públicos de precios y noticias.
- Usa el respaldo (exportar/importar JSON) de cada widget antes de cambios grandes, como reinstalar Mosaic o cambiar de computador.
