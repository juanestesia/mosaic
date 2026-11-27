// Genera una copia LOCAL de un widget con la fuente Aeruno incrustada (base64) en el
// marcador `/* @fuente-aeruno */`. La fuente tiene licencia de uso personal: la copia
// generada va a widgets/_local/ (excluida de git) y solo se pega en tu Mosaic.
//
// Uso:  node widgets/_tools/incrustar-fuente.mjs <widget.html> <fuente.otf>
// Ej.:  node widgets/_tools/incrustar-fuente.mjs widgets/sleep-rhythm/Sleep_Rhythm_Mosaic.html "D:\Fuentes\AERUNO-Trial.otf"
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const [widget, font] = process.argv.slice(2)
if (!widget || !font) {
  console.error('Uso: node widgets/_tools/incrustar-fuente.mjs <widget.html> <fuente.otf>')
  process.exit(1)
}
const MARK = '/* @fuente-aeruno */'
const html = readFileSync(widget, 'utf8')
if (!html.includes(MARK)) {
  console.error(`El widget no tiene el marcador ${MARK}`)
  process.exit(1)
}
const ext = path.extname(font).toLowerCase()
const type = ext === '.woff2' ? 'woff2' : ext === '.woff' ? 'woff' : ext === '.ttf' ? 'truetype' : 'opentype'
const mime = ext === '.woff2' ? 'font/woff2' : ext === '.woff' ? 'font/woff' : ext === '.ttf' ? 'font/ttf' : 'font/otf'
const b64 = readFileSync(font).toString('base64')
const rule = `@font-face { font-family: 'Aeruno'; src: url(data:${mime};base64,${b64}) format('${type}'); font-display: block; }`
const out = html.replace(MARK, rule)

const outDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../_local')
mkdirSync(outDir, { recursive: true })
const dest = path.join(outDir, path.basename(widget))
// Con BOM: Windows PowerShell 5.1 lee como ANSI los archivos UTF-8 sin BOM (Get-Content)
// y al copiar al portapapeles convierte "ñ" en "Ã±". El BOM no llega al portapapeles.
writeFileSync(dest, '﻿' + out)
console.log(`Listo: ${dest} (${Math.round(Buffer.byteLength(out) / 1024)} KB, fuente ${Math.round(b64.length / 1024)} KB en base64)`)
