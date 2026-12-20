#!/usr/bin/env node
// Genera una versión en un solo archivo HTML autocontenido (funciona con file:// y en móvil).
// Uso: node scripts/build-single-html.mjs [ruta-salida]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dir = dirname(fileURLToPath(import.meta.url));
const juegoDir = resolve(__dir, '..');
const salida = resolve(process.argv[2] || resolve(juegoDir, '..', 'juego-expediciones.html'));

const MODULOS = [
  './hex.js',
  './rng.js',
  './niveles.js',
  './datos.js',
  './nombres.js',
  './graficos.js',
  './mapa.js',
  './juego.js',
  './ui.js',
];

function mimeDe(ruta) {
  const ext = extname(ruta).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.svg') return 'image/svg+xml';
  if (ext === '.gif') return 'image/gif';
  return 'application/octet-stream';
}

function recopilarRutas(manifiesto) {
  const rutas = new Set();
  for (const h of Object.values(manifiesto.heroes || {})) {
    if (h.retrato) rutas.add(h.retrato);
    if (h.hojaSprites) rutas.add(h.hojaSprites);
  }
  for (const en of Object.values(manifiesto.enemigos || {})) {
    if (en.hojaSprites) rutas.add(en.hojaSprites);
  }
  for (const r of Object.values(manifiesto.regiones || {})) {
    for (const v of Object.values(r.casillas || {})) if (v) rutas.add(v);
    for (const t of ['camino', 'rio']) {
      for (const v of Object.values(r.conexiones?.[t] || {})) if (v) rutas.add(v);
    }
  }
  for (const v of Object.values(manifiesto.iconos || {})) {
    if (v) rutas.add(v);
  }
  return [...rutas];
}

function transformarModulo(codigo) {
  const exports = new Set();
  const lineas = codigo.split(/\r?\n/);
  const out = [];
  for (const linea of lineas) {
    let m;
    if ((m = linea.match(/^import\s+\*\s+as\s+(\w+)\s+from\s+['"](.+?)['"];?\s*$/))) {
      out.push(`const ${m[1]} = __req('${m[2]}');`);
      continue;
    }
    if ((m = linea.match(/^import\s+\{([^}]+)\}\s+from\s+['"](.+?)['"];?\s*$/))) {
      out.push(`const {${m[1]}} = __req('${m[2]}');`);
      continue;
    }
    if ((m = linea.match(/^export\s+\{([^}]+)\};?\s*$/))) {
      for (const parte of m[1].split(',')) {
        const nom = parte.trim().split(/\s+as\s+/)[0].trim();
        if (nom) exports.add(nom);
      }
      continue;
    }
    if ((m = linea.match(/^export\s+(async\s+)?function\s+(\w+)/))) {
      exports.add(m[2]);
      out.push(linea.replace(/^export\s+/, ''));
      continue;
    }
    if ((m = linea.match(/^export\s+(const|let|var)\s+(\w+)/))) {
      exports.add(m[2]);
      out.push(linea.replace(/^export\s+/, ''));
      continue;
    }
    out.push(linea);
  }
  if (exports.size) {
    const props = [...exports].map(n => `${n}: { enumerable: true, get: () => ${n} }`).join(', ');
    out.push(`Object.defineProperties(exp, { ${props} });`);
  }
  return out.join('\n');
}

const css = readFileSync(resolve(juegoDir, 'styles.css'), 'utf8');
const manifiesto = JSON.parse(readFileSync(resolve(juegoDir, 'assets/manifiesto.json'), 'utf8'));
const rutas = recopilarRutas(manifiesto);
const imagenes = {};
for (const ruta of rutas) {
  const abs = resolve(juegoDir, 'assets', ruta);
  if (!existsSync(abs)) throw new Error('Falta imagen referenciada en manifiesto: ' + ruta);
  const b64 = readFileSync(abs).toString('base64');
  imagenes[ruta] = `data:${mimeDe(ruta)};base64,${b64}`;
}

const modulosJs = MODULOS.map(id => {
  const archivo = resolve(juegoDir, 'src', id.replace(/^\.\//, ''));
  const src = readFileSync(archivo, 'utf8');
  const cuerpo = transformarModulo(src);
  const fnHead = id === './ui.js' ? 'async function (exp, __req)' : 'function (exp, __req)';
  return `__def('${id}', ${fnHead} {\n${cuerpo}\n});`;
}).join('\n\n');

const escaparScript = (s) => s.replace(/<\/script/gi, '<\\/script');
const assetsJson = escaparScript(JSON.stringify({ manifiesto, imagenes }));
const bundleJs = escaparScript(`(function () {
  'use strict';
  const __mods = Object.create(null);
  function __def(id, fn) {
    const exp = {};
    fn(exp, (dep) => {
      if (!__mods[dep]) throw new Error('Módulo no encontrado: ' + dep);
      return __mods[dep];
    });
    __mods[id] = exp;
  }
${modulosJs}
})();`);

const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#1E1A17">
  <title>Mini-expediciones · versión jugable</title>
  <style>
${css}
  </style>
</head>
<body>
  <div id="app" aria-live="polite"></div>
  <noscript>Este juego necesita JavaScript.</noscript>
  <script>
window.__JUEGO_ASSETS__ = ${assetsJson};
  </script>
  <script>
${bundleJs}
  </script>
</body>
</html>
`;

writeFileSync(salida, html, 'utf8');
const mb = (Buffer.byteLength(html, 'utf8') / (1024 * 1024)).toFixed(2);
console.log(`Generado ${salida} (${mb} MB, ${rutas.length} imágenes incrustadas, ${MODULOS.length} módulos)`);
