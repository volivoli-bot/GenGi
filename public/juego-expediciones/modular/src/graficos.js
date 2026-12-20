// Carga de recursos gráficos desde assets/manifiesto.json (o incrustados en versión de archivo único)
const BASE = 'assets/';
export let manifiesto = null;
const cache = new Map();
let alCargar = () => {};
export function onImagenCargada(f) { alCargar = f; }
function embebidos() { return globalThis.__JUEGO_ASSETS__ || null; }
export function ruta(r) { return resolverRuta(r); }
function resolverRuta(ruta) {
  if (!ruta) return '';
  const emb = embebidos();
  if (emb?.imagenes && Object.prototype.hasOwnProperty.call(emb.imagenes, ruta)) return emb.imagenes[ruta];
  return BASE + ruta;
}
export function img(ruta) {
  if (!ruta) return null;
  let im = cache.get(ruta);
  if (!im) {
    im = new Image();
    im.onload = () => alCargar();
    im.onerror = () => console.error('No se pudo cargar ' + ruta);
    im.src = resolverRuta(ruta);
    cache.set(ruta, im);
  }
  return im.complete && im.naturalWidth ? im : null;
}
export async function cargarManifiesto() {
  const emb = embebidos();
  if (emb?.manifiesto) {
    manifiesto = emb.manifiesto;
  } else {
    try { manifiesto = await (await fetch(BASE + 'manifiesto.json', { cache: 'no-cache' })).json(); }
    catch (err) { console.error('No se pudo cargar el manifiesto', err); manifiesto = null; }
  }
  if (!manifiesto) return;
  for (const h of Object.values(manifiesto.heroes)) { img(h.retrato); img(h.hojaSprites); }
  for (const en of Object.values(manifiesto.enemigos)) img(en.hojaSprites);
  for (const r of Object.values(manifiesto.regiones)) {
    Object.values(r.casillas).forEach(img);
    for (const t of ['camino', 'rio']) Object.values(r.conexiones?.[t] || {}).forEach(img);
  }
}
const ALIAS_ENEMIGO = { guardian: 'guardianSalida' };
export function datosHeroe(raza, genero) { return manifiesto?.heroes[raza + '_' + genero] || manifiesto?.heroes[raza + '_masculino']; }
export function datosEnemigo(tipo) { return manifiesto?.enemigos[ALIAS_ENEMIGO[tipo] || tipo] || manifiesto?.enemigos.merodeador; }
export function rutaRetrato(raza, genero) { const h = datosHeroe(raza, genero); return h ? resolverRuta(h.retrato) : ''; }
export function rutaIcono(id) { const r = manifiesto?.iconos?.[id]; return r ? resolverRuta(r) : ''; }
export function region(id) { return manifiesto?.regiones[id] || manifiesto?.regiones.pradera; }
