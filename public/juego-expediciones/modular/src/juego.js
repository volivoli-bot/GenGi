import { COLS, ROWS, vecinosIdx, distancia, linea, idx } from './hex.js';
import { crearRng, semillaAleatoria } from './rng.js';
import { generarMapa, ENEMIGOS, NOMBRE_EDIFICIO, SORPRESAS } from './mapa.js';
import { RAZAS, OBJETOS, RANURAS, RAREZAS, TABLA_CAMINO, TABLA_CENTRAL, SOPAS, MEJORAS_REFUGIO, RECUPERACION_BASE, NOMBRE_TERRENO } from './datos.js';
import { etiquetaNivel, nivel1DeLaLetra, esNivel5, multiplicadorDificultad, opcionesNivel, TURNOS_BASE_POR_LETRA, turnosBaseDe } from './niveles.js';
import { NOMBRES } from './nombres.js';

export const VERSION_GUARDADO = 1;
export const CLAVE_GUARDADO = 'juego-expediciones.partida.v1';
export const TURNOS_BASE = 24;

export { TURNOS_BASE_POR_LETRA, turnosBaseDe };
// Valores provisionales, fáciles de cambiar (decisiones del equipo).
export const REGLAS = {
  perdidaVidaSinExtraer: 0.50, // fracción de la vida máxima
  perderBotinSinExtraer: true,
  xpConservadaSinExtraer: 0.25,
  curacionSantuario: 0.20,
  curacionRio: 0.08,
  reduccionPorRepeticion: 0.25,
  xpExtraNivel5: 0.25,
  reduccionXpRepeticion: 0.20,
};
export const CLAVE_HEROES_PERDIDOS = 'juego-expediciones.heroes-perdidos.v1';

// ---------- Inventario ----------
export function cantidad(inv, id) {
  const p = inv.find(x => x.id === id && !x.equipo);
  return p ? p.cantidad : 0;
}
export function anadir(inv, id, n = 1, equipo = null) {
  if (n <= 0 && !equipo) return;
  if (equipo) { inv.push({ id: equipo.uid, cantidad: 1, equipo }); return; }
  const p = inv.find(x => x.id === id && !x.equipo);
  if (p) p.cantidad += n; else inv.push({ id, cantidad: n });
}
export function quitar(inv, id, n = 1) {
  const i = inv.findIndex(x => (x.equipo ? x.id === id : x.id === id && !x.equipo));
  if (i < 0) return false;
  if (inv[i].equipo) { inv.splice(i, 1); return true; }
  if (inv[i].cantidad < n) return false;
  inv[i].cantidad -= n;
  if (inv[i].cantidad === 0) inv.splice(i, 1);
  return true;
}
export function cargaDe(inv) {
  let c = 0;
  for (const p of inv) {
    if (p.equipo) c += 2;
    else c += (OBJETOS[p.id]?.carga ?? 1) * p.cantidad;
  }
  return Math.round(c * 100) / 100;
}
export function nombreObjeto(p) {
  if (p.equipo) return `${p.equipo.nombre} (${RAREZAS[p.equipo.rareza].nombre})`;
  return OBJETOS[p.id]?.nombre ?? p.id;
}

// ---------- Héroe y partida ----------
export function nombreAlAzar(genero, rng = Math.random) {
  const lista = NOMBRES[genero];
  return lista[Math.floor(rng() * lista.length)];
}

export function crearHeroe({ nombre, genero, raza, semilla = semillaAleatoria() }) {
  const rng = crearRng(semilla);
  const r = raza || rng.elegir(Object.keys(RAZAS));
  const base = RAZAS[r];
  return {
    nombre: nombre.trim(), genero, raza: r, nivel: 1, xp: 0, puntos: 0,
    stats: { vida: base.vida, ataque: base.ataque, defensa: base.defensa, velocidad: base.velocidad, vision: base.vision, suerte: base.suerte, capacidad: base.capacidad },
    vida: base.vida,
    inventario: [],
    equipo: { arma: null, armadura: null, yelmo: null, botas: null, amuleto: null, anillo: null },
  };
}

export function nuevaPartida({ nombre, genero, raza, semilla }) {
  return {
    versionGuardado: VERSION_GUARDADO,
    creada: new Date().toISOString(),
    heroe: crearHeroe({ nombre, genero, raza, semilla }),
    almacen: [{ id: 'pocion', cantidad: 1 }],
    refugio: { nivel: 0, descansoDisponible: true },
    sopaActiva: null,
    progreso: { referencia: -1, trasFracaso: false },
    expedicion: null,
    resultado: null,
    perdida: false,
    contadorUid: 1,
    estadisticas: {
      expediciones: 0, extracciones: 0, fracasos: 0, enemigosDerrotados: 0, cofresAbiertos: 0,
      objetosRecogidos: 0, turnosUsados: 0, mejorNivel: -1, ultimas: [],
    },
  };
}

export function vidaMaxima(p, exp = p.expedicion) {
  let v = p.heroe.stats.vida;
  for (const k of RANURAS) { const e = p.heroe.equipo[k]; if (e?.vida) v += e.vida; }
  if (exp?.bonus?.vidaMax) v *= 1 + exp.bonus.vidaMax;
  else if (!exp && p.sopaActiva && SOPAS[p.sopaActiva].efecto.vidaMax) v *= 1 + SOPAS[p.sopaActiva].efecto.vidaMax;
  return Math.round(v);
}

export function statsEfectivos(p) {
  const h = p.heroe;
  const s = { ...h.stats };
  for (const k of RANURAS) {
    const e = h.equipo[k];
    if (!e) continue;
    if (e.ataque) s.ataque += e.ataque;
    if (e.defensa) s.defensa += e.defensa;
  }
  const b = p.expedicion?.bonus || {};
  if (b.ataque) s.ataque *= 1 + b.ataque;
  if (b.defensa) s.defensa *= 1 + b.defensa;
  if (p.expedicion?.herreria) { s.ataque *= 1.15; s.defensa *= 1.15; }
  s.vida = vidaMaxima(p);
  return { ...s, ataque: Math.round(s.ataque * 10) / 10, defensa: Math.round(s.defensa * 10) / 10 };
}

export function xpNecesaria(nivel) { return Math.ceil(50 * Math.pow(nivel, 1.5)); }

function ganarXp(p, cantidadXp) {
  const h = p.heroe;
  let xp = cantidadXp;
  if (h.raza === 'humano') xp *= 1.1;
  h.xp += Math.round(xp);
  let subidas = 0;
  while (h.xp >= xpNecesaria(h.nivel)) {
    h.xp -= xpNecesaria(h.nivel);
    h.nivel++;
    h.puntos += 3;
    subidas++;
  }
  return subidas;
}

export function asignarPunto(p, stat, delta) {
  const h = p.heroe;
  const coste = stat === 'vision' ? 3 : 1;
  if (delta > 0) {
    if (h.puntos < coste) return false;
    if (stat === 'vision' && h.stats.vision >= 5) return false;
    h.puntos -= coste;
    h.stats[stat] += stat === 'vida' ? 8 : 1;
    if (stat === 'vida') h.vida += 8;
  } else {
    return false; // los puntos confirmados no se retiran
  }
  return true;
}

export function recuperacionRefugio(p) {
  const n = p.refugio.nivel;
  return n === 0 ? RECUPERACION_BASE : MEJORAS_REFUGIO[n - 1].recuperacion;
}

function curar(p, fraccion, haciaAbajo = false) {
  const max = vidaMaxima(p);
  let f = fraccion;
  if (p.heroe.raza === 'angel') f *= 1.25;
  const antes = p.heroe.vida;
  const cantidad = haciaAbajo ? Math.floor(max * f + 1e-9) : Math.round(max * f);
  p.heroe.vida = Math.min(max, p.heroe.vida + cantidad);
  return p.heroe.vida - antes;
}

export function descansar(p) {
  if (p.perdida || p.expedicion) return { ok: false, mensaje: 'Ahora no puedes descansar.' };
  if (!p.refugio.descansoDisponible) return { ok: false, mensaje: 'Ya has descansado desde la última expedición.' };
  p.refugio.descansoDisponible = false;
  const n = curar(p, recuperacionRefugio(p));
  return { ok: true, mensaje: `Descansas en el Refugio y recuperas ${n} de vida.` };
}

export function mejorarRefugio(p) {
  const sig = MEJORAS_REFUGIO[p.refugio.nivel];
  if (!sig) return { ok: false, mensaje: 'El Refugio ya está al máximo.' };
  for (const [id, n] of Object.entries(sig.coste)) if (cantidad(p.almacen, id) < n) return { ok: false, mensaje: 'Te faltan materiales.' };
  for (const [id, n] of Object.entries(sig.coste)) quitar(p.almacen, id, n);
  p.refugio.nivel++;
  return { ok: true, mensaje: `Has construido: ${sig.nombre}.` };
}

export function cocinar(p, id) {
  const s = SOPAS[id];
  if (!s) return { ok: false, mensaje: 'Receta desconocida.' };
  if (p.sopaActiva) return { ok: false, mensaje: 'Ya tienes una sopa preparada para la siguiente expedición.' };
  for (const [ing, n] of Object.entries(s.ingredientes)) if (cantidad(p.almacen, ing) < n) return { ok: false, mensaje: 'Te faltan ingredientes.' };
  for (const [ing, n] of Object.entries(s.ingredientes)) quitar(p.almacen, ing, n);
  p.sopaActiva = id;
  const n = curar(p, s.cura);
  return { ok: true, mensaje: `Tomas ${s.nombre}: recuperas ${n} de vida. Bonus para la siguiente expedición: ${s.bonus}.` };
}

export function opcionesExpedicion(p) { return opcionesNivel(p.progreso); }

export function turnosExpedicion(p, nivel, sopa, sorpresa) {
  const h = p.heroe;
  const baseVel = RAZAS[h.raza].velocidad;
  let bonus = Math.min(3, Math.floor(Math.max(0, h.stats.velocidad - baseVel) / 10));
  if (h.raza === 'elfo') bonus += Math.min(3, Math.floor(Math.max(0, h.stats.velocidad - baseVel) / 5));
  const carga = cargaDe(h.inventario);
  const exceso = Math.max(0, carga - h.stats.capacidad);
  const penal = Math.min(6, Math.ceil(exceso / 2));
  let t = turnosBaseDe(nivel) + bonus - penal;
  if (sopa && SOPAS[sopa].efecto.turnos) t += SOPAS[sopa].efecto.turnos;
  if (sorpresa === 'tormenta') t -= 2;
  return Math.max(12, t);
}

// ---------- Expedición ----------
export function iniciarExpedicion(p, nivel, semilla = semillaAleatoria()) {
  const opciones = opcionesExpedicion(p).map(o => o.n);
  if (!opciones.includes(nivel)) throw new Error('Nivel no disponible');
  const mapa = generarMapa({ semilla, nivel });
  const sopa = p.sopaActiva;
  const bonus = sopa ? { ...SOPAS[sopa].efecto } : {};
  const turnos = turnosExpedicion(p, nivel, sopa, mapa.sorpresa);
  p.sopaActiva = null;
  p.expedicion = {
    nivel, semilla, mapa,
    pos: mapa.inicio,
    turnos, turnosMax: turnos,
    botin: [],
    xp: 0,
    bonus,
    sopa,
    estado: 'en_curso',
    combate: null,
    mensajes: [],
    antorcha: 0,
    revelado: [],
    lateralDescubierta: false,
    herreria: false,
    enemigosDerrotados: 0,
    enemigosNecesarios: null,
    cofresAbiertos: 0,
    repetido: opcionesExpedicion(p).find(o => o.n === nivel)?.tipo === 'anterior',
  };
  p.resultado = null;
  if (bonus.vidaMax) p.heroe.vida = Math.min(vidaMaxima(p), p.heroe.vida);
  p.expedicion.enemigosNecesarios = enemigosParaAbrir(p.expedicion);
  mapa.casillas[mapa.inicio].visitada = true;
  actualizarVision(p);
  const e = p.expedicion;
  log(e, `Empieza la expedición ${etiquetaNivel(nivel)} en ${mapa.region.nombre}.`);
  if (mapa.sorpresa) log(e, `Sorpresa del nivel 5: ${SORPRESAS[mapa.sorpresa].nombre}. ${SORPRESAS[mapa.sorpresa].texto}`);
  return e;
}

function log(e, texto) {
  e.mensajes.push(texto);
  if (e.mensajes.length > 30) e.mensajes.shift();
}

export function visionActual(p) {
  const e = p.expedicion;
  let v = p.heroe.stats.vision;
  if (e.bonus.vision) v += e.bonus.vision;
  if (e.antorcha > 0) v += 1;
  if (e.mapa.sorpresa === 'nieblaEspesa') v -= 1;
  return Math.max(1, Math.min(6, v));
}

function bloqueaVision(c) {
  return c.terreno === 'montana' || (c.terreno === 'bosque' && !c.talado) || c.contenido === 'edificio';
}

export function actualizarVision(p) {
  const e = p.expedicion;
  const m = e.mapa;
  const radio = visionActual(p);
  const visibles = new Set([e.pos]);
  for (let i = 0; i < m.casillas.length; i++) {
    if (distancia(i, e.pos) > radio) continue;
    const l = linea(e.pos, i);
    let bloqueada = false;
    for (let k = 1; k < l.length - 1; k++) if (bloqueaVision(m.casillas[l[k]])) { bloqueada = true; break; }
    if (!bloqueada) visibles.add(i);
  }
  for (const r of e.revelado) visibles.add(r);
  for (const i of visibles) m.casillas[i].visto = true;
  e.visibles = [...visibles];
  if (distancia(e.pos, m.extracciones.lateral) <= 2 && !e.lateralDescubierta) {
    e.lateralDescubierta = true;
    log(e, 'Has descubierto una extracción cercana.');
  }
  return visibles;
}

export function esAdyacente(p, i) {
  return vecinosIdx(p.expedicion.pos).includes(i);
}

function costeEntrada(c) {
  if (c.terreno === 'colina') return 2;
  if (c.terreno === 'camino') return c.visitada ? 1 : 0;
  return 1;
}

function factorRendimiento(interacciones) {
  return Math.max(0, 1 - REGLAS.reduccionPorRepeticion * interacciones);
}

function rngExp(e) {
  e.contadorRng = (e.contadorRng || 0) + 1;
  return crearRng((e.semilla * 7919 + e.contadorRng * 104729) >>> 0);
}

/**
 * Enemigos que hay que derrotar para abrir las extracciones (estrategia.md, secciones 20, 21 y 23).
 * A1-A2: 1; A3-A4: 2; A5: 3.
 * Desde B1 (B, C, D, E...): 2 en niveles 1 a 4, 3 en niveles 5. El máximo es 3.
 */
export function enemigosBaseParaAbrir(nivel) {
  if (nivel <= 1) return 1;          // A1 y A2
  if (nivel <= 3) return 2;          // A3 y A4
  if (nivel === 4) return 3;         // A5
  return esNivel5(nivel) ? 3 : 2;    // desde B1: 2 en niveles 1-4, 3 en niveles 5
}

export function enemigosParaAbrir(e) {
  if (e.enemigosNecesarios != null) return e.enemigosNecesarios;
  const base = enemigosBaseParaAbrir(e.nivel);
  const total = e.mapa.casillas.filter(c => c.contenido === 'enemigo').length + (e.enemigosDerrotados || 0);
  if (total < base) return Math.max(1, total - 1);
  return base;
}

export function extraccionSellada(e) {
  return (e.enemigosDerrotados || 0) < enemigosParaAbrir(e);
}

export function esExtraccion(e, i) {
  return i === e.mapa.extracciones.superior || i === e.mapa.extracciones.lateral;
}

/** Describe lo que ocurriría al actuar sobre una casilla adyacente. No cambia el estado. */
export function vistaPrevia(p, i) {
  const e = p.expedicion;
  if (!e || e.estado !== 'en_curso') return null;
  if (!esAdyacente(p, i)) return { valido: false, titulo: 'Demasiado lejos', texto: 'Solo puedes actuar sobre un hexágono adyacente.', coste: 0 };
  const c = e.mapa.casillas[i];
  const partes = [];
  let titulo = NOMBRE_TERRENO[c.terreno];
  let coste = 0;
  let accion = 'mover';
  let boton = 'Proceder';
  let valido = true;

  if (esExtraccion(e, i) && c.contenido !== 'enemigo' && extraccionSellada(e)) {
    const faltan = enemigosParaAbrir(e) - (e.enemigosDerrotados || 0);
    return { valido: false, titulo: 'Extracción sellada', texto: `La extracción está sellada. Derrota ${faltan} enemigo${faltan === 1 ? '' : 's'} más en esta expedición para abrirla. Llevas ${e.enemigosDerrotados || 0} de ${enemigosParaAbrir(e)}.`, coste: 0, accion: 'sellada', i };
  }
  if (esExtraccion(e, i) && c.contenido !== 'enemigo') {
    return { valido: true, titulo: 'Extracción', texto: 'Extraer. Conservarás el botín y la experiencia de esta expedición.', coste: costeEntrada(c), accion: 'extraer', boton: 'Extraer', i };
  }
  if (c.contenido === 'enemigo') {
    const en = c.enemigo;
    const s = statsEfectivos(p);
    const danoRecibido = Math.max(1, en.ataque - 0.5 * (en.ignoraDefensa ? s.defensa * 0.5 : s.defensa));
    return {
      valido: true, titulo: `Enemigo: ${en.nombre}`,
      texto: `Vida ${en.vida}/${en.vidaMax}, ataque ${en.ataque}, defensa ${en.defensa}. Cada golpe suyo te quitaría unos ${Math.round(danoRecibido)} de vida. El combate completo cuesta 1 turno.`,
      coste: 1, accion: 'combatir', boton: 'Combatir', i,
    };
  }
  if (c.contenido === 'cofreCamino' || c.contenido === 'cofreCentral') {
    const central = c.contenido === 'cofreCentral';
    titulo = central ? 'Cofre raro del centro' : 'Cofre del camino';
    if (c.abierto) return { valido: true, titulo, texto: `El cofre ya está abierto. Entrar cuesta ${costeEntrada(c)} turno(s).`, coste: costeEntrada(c), accion: 'mover', i };
    return { valido: true, titulo, texto: central ? 'Contiene de 2 a 4 objetos, con más probabilidad de objetos raros. Abrirlo cuesta 1 turno y entras en la casilla.' : 'Contiene de 1 a 3 objetos comunes o poco comunes. Abrirlo cuesta 1 turno y entras en la casilla.', coste: 1, accion: 'cofre', boton: 'Abrir', i };
  }
  if (c.contenido === 'edificio') {
    titulo = NOMBRE_EDIFICIO[c.edificio];
    const efectos = {
      santuario: `Recupera el ${Math.round(REGLAS.curacionSantuario * 100)} % de la vida máxima.`, mercader: 'Cambia 10 monedas por una poción de vida.',
      campamento: 'Da +2 turnos a la expedición.', atalaya: 'Revela el terreno en un radio de 4 casillas y la extracción lateral si está a 5 o menos.',
      herreria: 'Mejora un 15 % el ataque y la defensa durante esta expedición.', ruinas: '70 % de probabilidad de botín; 30 % de trampa que quita el 10 % de la vida máxima.',
    };
    if (c.usado) return { valido: false, titulo, texto: 'Ya has usado este edificio en esta expedición.', coste: 0, i };
    return { valido: true, titulo: `Edificio: ${titulo}`, texto: `${efectos[c.edificio]} Usarlo cuesta 1 turno. Solo se usa una vez.`, coste: 1, accion: 'edificio', boton: 'Usar', i };
  }
  if (c.terreno === 'montana' || c.terreno === 'rio' || (c.terreno === 'bosque' && !c.talado)) {
    const f = factorRendimiento(c.interacciones);
    coste = 1;
    if (c.terreno === 'montana') {
      accion = 'minar';
      partes.push(f > 0 ? `Minar minerales. Rendimiento: ${Math.round(f * 100)} % del inicial.` : 'La casilla está agotada y no dará recursos.');
      partes.push('La montaña es insuperable: no te mueves.');
      boton = 'Minar';
    } else if (c.terreno === 'rio') {
      accion = 'rio';
      const pct = Math.floor(REGLAS.curacionRio * f * 100 + 1e-9);
      partes.push(pct > 0 ? `Esta vez beber cura un ${pct} % de la vida máxima.` : 'Esta casilla de río ya no cura.');
      partes.push(f > 0 ? `Recursos: ${Math.round(f * 100)} % del inicial.` : 'Ya no quedan recursos.');
      partes.push('El río es insuperable: no te mueves.');
      boton = 'Beber y recoger';
    } else {
      accion = 'talar';
      partes.push('Recoger madera y hierbas. Después, esta casilla de bosque se podrá atravesar.');
      boton = 'Recoger';
    }
    partes.push('Cuesta 1 turno.');
    return { valido, titulo, texto: partes.join(' '), coste, accion, boton, i };
  }
  coste = costeEntrada(c);
  if (c.terreno === 'colina') partes.push('Cruzar la colina cuesta 2 turnos.');
  else if (c.terreno === 'camino') partes.push(c.visitada ? 'Ya has pisado este camino: cuesta 1 turno.' : 'Primera vez en este camino: cuesta 0 turnos.');
  else if (c.terreno === 'bosque') partes.push('Bosque ya recogido: se puede atravesar. Cuesta 1 turno.');
  else partes.push(`Moverse aquí cuesta ${coste} turno.`);
  if (coste > e.turnos) { valido = false; partes.push('No te quedan turnos suficientes.'); }
  return { valido, titulo, texto: partes.join(' '), coste, accion, boton, i };
}

function darBotin(p, id, n) {
  if (n <= 0) return;
  anadir(p.expedicion.botin, id, n);
  p.estadisticas.objetosRecogidos += n;
}

function crearEquipo(p, rng, tabla, nivel, minimo = null) {
  const suerte = p.heroe.stats.suerte;
  let t = tabla.map(([r, w]) => [r, w]);
  const despl = suerte * 0.5;
  t[0][1] = Math.max(0, t[0][1] - despl);
  const resto = t.slice(1).reduce((a, x) => a + x[1], 0);
  for (let k = 1; k < t.length; k++) t[k][1] += despl * t[k][1] / resto;
  if (nivel % 5 === 4 || p.expedicion.mapa.region.id === 'ruinas') { t[0][1] *= 0.8; t[2][1] *= 1.3; }
  let total = t.reduce((a, x) => a + x[1], 0);
  let x = rng() * total;
  let rareza = t[t.length - 1][0];
  for (const [r, w] of t) { if (x < w) { rareza = r; break; } x -= w; }
  const orden = ['comun', 'pocoComun', 'raro', 'epico'];
  if (minimo && orden.indexOf(rareza) < orden.indexOf(minimo)) rareza = minimo;
  const ranura = rng.elegir(RANURAS);
  const mult = RAREZAS[rareza].mult * multiplicadorDificultad(nivel);
  const nombres = { arma: 'Espada', armadura: 'Coraza', yelmo: 'Yelmo', botas: 'Botas', amuleto: 'Amuleto', anillo: 'Anillo' };
  const eq = { uid: 'eq' + (p.contadorUid++), ranura, rareza, nombre: `${nombres[ranura]}` };
  if (ranura === 'arma') eq.ataque = Math.max(1, Math.round(3 * mult));
  else if (ranura === 'armadura') eq.defensa = Math.max(1, Math.round(3 * mult));
  else if (ranura === 'yelmo' || ranura === 'botas') eq.defensa = Math.max(1, Math.round(1.5 * mult));
  else if (ranura === 'amuleto') eq.vida = Math.round(10 * mult);
  else eq.ataque = Math.max(1, Math.round(1.5 * mult));
  return eq;
}

function contenidoCofre(p, rng, central) {
  const e = p.expedicion;
  const n = central ? rng.entero(2, 4) : rng.entero(1, 3);
  const tabla = central ? TABLA_CENTRAL : TABLA_CAMINO;
  const obtenidos = [];
  const maldito = central && e.mapa.sorpresa === 'cofreMaldito';
  for (let k = 0; k < n; k++) {
    const tipo = rng();
    if (tipo < (central ? 0.6 : 0.4)) {
      const eq = crearEquipo(p, rng, tabla, e.nivel, maldito ? 'raro' : null);
      e.botin.push({ id: eq.uid, cantidad: 1, equipo: eq });
      obtenidos.push(nombreObjeto({ equipo: eq }));
    } else {
      const id = rng.elegir(central ? ['pocion', 'antorcha', 'gema', 'monedas', 'pocion'] : ['pocion', 'racion', 'monedas', 'antorcha']);
      const cant = id === 'monedas' ? rng.entero(5, central ? 30 : 15) : 1;
      darBotin(p, id, cant);
      obtenidos.push(`${OBJETOS[id].nombre} ×${cant}`);
    }
  }
  p.estadisticas.objetosRecogidos += n;
  return obtenidos;
}

function gastarTurnos(p, n) {
  const e = p.expedicion;
  e.turnos = Math.max(0, e.turnos - n);
  if (e.antorcha > 0) e.antorcha = Math.max(0, e.antorcha - n);
}

function comprobarFinTurnos(p) {
  const e = p.expedicion;
  if (e.estado === 'en_curso' && e.turnos <= 0 && !e.combate) terminarExpedicion(p, 'sin_turnos');
}

function moverA(e, i) {
  e.pos = i;
  e.mapa.casillas[i].visitada = true;
}

/** Ejecuta la acción confirmada sobre la casilla adyacente. */
export function ejecutar(p, i) {
  const e = p.expedicion;
  const pv = vistaPrevia(p, i);
  if (!pv || !pv.valido) return pv;
  const c = e.mapa.casillas[i];
  const rng = rngExp(e);
  const max = vidaMaxima(p);
  switch (pv.accion) {
    case 'extraer':
      gastarTurnos(p, Math.min(pv.coste, e.turnos));
      moverA(e, i);
      terminarExpedicion(p, 'extraida');
      return pv;
    case 'combatir':
      gastarTurnos(p, 1);
      e.combate = { casilla: i, registro: [`Te enfrentas a ${c.enemigo.nombre}.`] };
      if (c.enemigo.tipo === 'lobo' && c.enemigo.velocidad > statsEfectivos(p).velocidad) {
        golpeEnemigo(p, rng);
      }
      if (p.heroe.vida <= 0) morir(p);
      return pv;
    case 'mover':
      gastarTurnos(p, pv.coste);
      moverA(e, i);
      log(e, `Avanzas a ${pv.titulo.toLowerCase()} (−${pv.coste} turno${pv.coste === 1 ? '' : 's'}).`);
      break;
    case 'cofre': {
      gastarTurnos(p, 1);
      c.abierto = true;
      moverA(e, i);
      const central = c.contenido === 'cofreCentral';
      const items = contenidoCofre(p, rng, central);
      e.xp += central ? 30 : 10;
      e.cofresAbiertos++;
      p.estadisticas.cofresAbiertos++;
      log(e, `Abres el ${central ? 'cofre raro' : 'cofre del camino'}: ${items.join(', ')}.`);
      if (central && e.mapa.sorpresa === 'cofreMaldito') {
        const junto = vecinosIdx(i).filter(v => {
          const x = e.mapa.casillas[v];
          return !x.contenido && ['vacia', 'colina', 'camino'].includes(x.terreno) && !esExtraccion(e, v) && v !== e.pos;
        });
        if (junto.length) {
          const v = rng.elegir(junto);
          const mult = multiplicadorDificultad(e.nivel);
          const base = ENEMIGOS.espectro;
          e.mapa.casillas[v].contenido = 'enemigo';
          e.mapa.casillas[v].enemigo = { tipo: 'espectro', nombre: 'Espectro maldito', vida: Math.round(base.vida * mult), vidaMax: Math.round(base.vida * mult), ataque: +(base.ataque * mult).toFixed(2), defensa: base.defensa, xp: Math.round(base.xp * mult), velocidad: 5, ignoraDefensa: true };
          log(e, 'El cofre estaba maldito: aparece un espectro junto a él.');
        }
      }
      break;
    }
    case 'edificio': {
      gastarTurnos(p, 1);
      c.usado = true;
      switch (c.edificio) {
        case 'santuario': log(e, `El santuario te cura ${curar(p, REGLAS.curacionSantuario)} de vida.`); break;
        case 'mercader':
          if (cantidad(e.botin, 'monedas') >= 10) { quitar(e.botin, 'monedas', 10); darBotin(p, 'pocion', 1); log(e, 'El mercader te cambia 10 monedas por una poción de vida.'); }
          else log(e, 'El mercader pide 10 monedas por una poción y no tienes suficientes.');
          break;
        case 'campamento': e.turnos += 2; e.turnosMax += 2; log(e, 'Descansas en el campamento: +2 turnos.'); break;
        case 'atalaya': {
          for (let k = 0; k < e.mapa.casillas.length; k++) if (distancia(k, i) <= 4) e.revelado.push(k);
          if (distancia(i, e.mapa.extracciones.lateral) <= 5 && !e.lateralDescubierta) { e.lateralDescubierta = true; log(e, 'Desde la atalaya ves la extracción lateral.'); }
          log(e, 'Desde la atalaya ves el terreno cercano.');
          break;
        }
        case 'herreria': e.herreria = true; log(e, 'La herrería mejora tu equipo: +15 % de ataque y defensa en esta expedición.'); break;
        case 'ruinas':
          if (rng() < 0.7) { const items = contenidoCofre(p, rng, false); log(e, `En las ruinas encuentras: ${items.join(', ')}.`); }
          else { const d = Math.round(max * 0.1); p.heroe.vida -= d; log(e, `Una trampa en las ruinas te quita ${d} de vida.`); }
          break;
      }
      break;
    }
    case 'minar': {
      gastarTurnos(p, 1);
      const f = factorRendimiento(c.interacciones);
      c.interacciones++;
      const n = Math.floor(3 * f + 1e-9);
      darBotin(p, 'mineral', n);
      let extra = '';
      if (f > 0 && rng() < 0.2 * f) { darBotin(p, 'gema', 1); extra = ' y 1 gema'; }
      if (n > 0) e.xp += 3;
      log(e, n > 0 ? `Minas ${n} de mineral${extra}.` : 'La montaña está agotada.');
      break;
    }
    case 'rio': {
      gastarTurnos(p, 1);
      const f = factorRendimiento(c.interacciones);
      c.interacciones++;
      const cura = curar(p, REGLAS.curacionRio * f, true);
      const pez = Math.floor(2 * f + 1e-9), hierba = Math.floor(1 * f + 1e-9);
      darBotin(p, 'pescado', pez);
      darBotin(p, 'hierbas', hierba);
      if (pez + hierba > 0) e.xp += 3;
      log(e, `Bebes del río y recuperas ${cura} de vida. Recoges ${pez} de pescado y ${hierba} de hierbas.`);
      break;
    }
    case 'talar': {
      gastarTurnos(p, 1);
      const f = factorRendimiento(c.interacciones);
      c.interacciones++;
      c.talado = true;
      const mad = Math.floor(3 * f + 1e-9), hi = Math.floor(2 * f + 1e-9);
      darBotin(p, 'madera', mad);
      darBotin(p, 'hierbas', hi);
      if (rng() < 0.3 * f) darBotin(p, 'racion', 1);
      if (mad + hi > 0) e.xp += 3;
      log(e, `Recoges ${mad} de madera y ${hi} de hierbas. El bosque ya se puede atravesar.`);
      break;
    }
  }
  if (p.heroe.vida <= 0 && e.estado === 'en_curso') { morir(p); return pv; }
  actualizarVision(p);
  comprobarFinTurnos(p);
  return pv;
}

// ---------- Combate ----------
function dano(ataque, defensa, rng) {
  const base = Math.max(1, ataque - 0.5 * defensa);
  return base * (0.9 + rng() * 0.2);
}

function golpeEnemigo(p, rng) {
  const e = p.expedicion;
  const en = e.mapa.casillas[e.combate.casilla].enemigo;
  const s = statsEfectivos(p);
  const def = en.ignoraDefensa ? s.defensa * 0.5 : s.defensa;
  const d = Math.max(1, Math.round(dano(en.ataque, def, rng)));
  p.heroe.vida -= d;
  e.combate.registro.push(`${en.nombre} te golpea y pierdes ${d} de vida.`);
}

function morir(p) {
  terminarExpedicion(p, 'muerte');
}

function enemigoDerrotado(p) {
  const e = p.expedicion;
  const i = e.combate.casilla;
  const c = e.mapa.casillas[i];
  const en = c.enemigo;
  const rng = rngExp(e);
  e.xp += en.xp;
  e.enemigosDerrotados++;
  p.estadisticas.enemigosDerrotados++;
  const botin = [];
  if (en.tipo === 'bandido' || rng() < 0.3) { const m = rng.entero(3, 12); darBotin(p, 'monedas', m); botin.push(`${m} monedas`); }
  if (en.elite || en.tipo === 'guardian') {
    const eq = crearEquipo(p, rng, TABLA_CENTRAL, e.nivel, 'raro');
    e.botin.push({ id: eq.uid, cantidad: 1, equipo: eq });
    botin.push(nombreObjeto({ equipo: eq }));
  } else if (rng() < 0.15) { darBotin(p, 'pocion', 1); botin.push('1 poción'); }
  if (p.heroe.raza === 'demonio') curar(p, 0.03 / 1);
  c.contenido = null;
  c.enemigo = null;
  if (!esExtraccion(e, i)) moverA(e, i);
  log(e, `Derrotas a ${en.nombre}${botin.length ? ': ' + botin.join(', ') : ''}.`);
  if (e.enemigosDerrotados === enemigosParaAbrir(e)) log(e, 'Las extracciones se han abierto. Ya puedes extraer.');
  else if (extraccionSellada(e)) log(e, `Extracción sellada: ${e.enemigosDerrotados} de ${enemigosParaAbrir(e)} enemigos derrotados.`);
  e.combate = null;
  if (esExtraccion(e, i)) { terminarExpedicion(p, 'extraida'); return; }
  actualizarVision(p);
  comprobarFinTurnos(p);
}

export function accionCombate(p, accion, objeto = null) {
  const e = p.expedicion;
  if (!e?.combate) return;
  const c = e.mapa.casillas[e.combate.casilla];
  const en = c.enemigo;
  const rng = rngExp(e);
  const s = statsEfectivos(p);
  if (accion === 'atacar') {
    let d = dano(s.ataque * (p.heroe.raza === 'demonio' ? 1.1 : 1), en.defensa, rng);
    const critico = rng() < Math.min(0.3, 0.05 + s.suerte * 0.01);
    if (critico) d *= 1.5;
    d = Math.max(1, Math.round(d));
    en.vida -= d;
    e.combate.registro.push(`Golpeas a ${en.nombre} y le quitas ${d} de vida${critico ? ' (crítico)' : ''}.`);
    if (en.vida <= 0) { enemigoDerrotado(p); return; }
    golpeEnemigo(p, rng);
  } else if (accion === 'objeto') {
    const fuente = cantidad(e.botin, objeto) > 0 ? e.botin : p.heroe.inventario;
    if (!quitar(fuente, objeto, 1)) return;
    if (objeto === 'pocion') e.combate.registro.push(`Usas una poción y recuperas ${curar(p, 0.30)} de vida.`);
    if (objeto === 'racion') e.combate.registro.push(`Comes una ración y recuperas ${curar(p, 0.10)} de vida.`);
    golpeEnemigo(p, rng);
  } else if (accion === 'huir') {
    const prob = Math.min(0.9, Math.max(0.2, 0.6 + 0.02 * (s.velocidad - en.velocidad)));
    if (rng() < prob) {
      e.combate = null;
      log(e, `Huyes de ${en.nombre}.`);
      actualizarVision(p);
      comprobarFinTurnos(p);
      return;
    }
    e.combate.registro.push('Intentas huir, pero no lo consigues.');
    golpeEnemigo(p, rng);
  }
  if (p.heroe.vida <= 0) morir(p);
}

export function usarConsumible(p, id, desdeExpedicion = true) {
  const e = p.expedicion;
  const fuente = desdeExpedicion && e && cantidad(e.botin, id) > 0 ? e.botin : p.heroe.inventario;
  if (!quitar(fuente, id, 1)) return false;
  if (id === 'pocion') curar(p, 0.30);
  if (id === 'racion') curar(p, 0.10);
  if (id === 'antorcha' && e) { e.antorcha = 5; actualizarVision(p); }
  return true;
}

export function soltar(p, id, n = 1) {
  const e = p.expedicion;
  return quitar(e ? e.botin : p.heroe.inventario, id, n);
}

// ---------- Fin de expedición ----------
function terminarExpedicion(p, motivo) {
  const e = p.expedicion;
  if (e.estado !== 'en_curso') return;
  const st = p.estadisticas;
  const nivel = e.nivel;
  const usados = e.turnosMax - e.turnos;
  st.expediciones++;
  st.turnosUsados += Math.max(0, usados);
  const maxAntes = vidaMaxima(p, e);
  const res = { motivo, nivel: etiquetaNivel(nivel), turnosUsados: Math.max(0, usados), botin: [], xp: 0, mensajes: [] };
  e.combate = null;

  if (motivo === 'extraida') {
    e.estado = 'extraida';
    st.extracciones++;
    let xp = e.xp + 20 + 2 * nivel;
    if (esNivel5(nivel)) xp *= 1 + REGLAS.xpExtraNivel5;
    if (e.repetido) xp *= 1 - REGLAS.reduccionXpRepeticion;
    // El botín extraído pasa al inventario y al almacén.
    for (const it of e.botin) {
      if (it.equipo) p.heroe.inventario.push(it);
      else anadir(p.almacen, it.id, it.cantidad);
      res.botin.push(`${nombreObjeto(it)} ×${it.cantidad}`);
    }
    res.xp = Math.round(xp);
    const subidas = ganarXp(p, xp);
    if (subidas) res.mensajes.push(`Subes ${subidas} nivel${subidas > 1 ? 'es' : ''}. Tienes puntos de estadística para repartir.`);
    // Superar un nivel repetido no hace retroceder el progreso alcanzado.
    p.progreso = { referencia: Math.max(p.progreso.referencia, nivel), trasFracaso: false };
    st.mejorNivel = Math.max(st.mejorNivel, nivel);
    const cura = curar(p, recuperacionRefugio(p));
    // La recuperación al volver es la única de este regreso; el botón Descansar no la repite.
    p.refugio.descansoDisponible = false;
    res.mensajes.push(cura > 0 ? `Extracción lograda. Al volver al Refugio recuperas ${cura} de vida.` : 'Extracción lograda. Vuelves al Refugio con la vida al máximo.');
    st.ultimas.push({ nivel: res.nivel, exito: true });
  } else {
    e.estado = 'fallida';
    st.fracasos++;
    st.ultimas.push({ nivel: res.nivel, exito: false });
    if (REGLAS.perderBotinSinExtraer) res.mensajes.push('Pierdes el botín recogido en esta expedición. Conservas el equipo que llevabas equipado.');
    else for (const it of e.botin) { if (it.equipo) p.heroe.inventario.push(it); else anadir(p.almacen, it.id, it.cantidad); }
    if (motivo === 'muerte') {
      p.heroe.vida = 0;
      p.perdida = true;
      res.mensajes.unshift('Tu héroe ha muerto durante la expedición. Se pierde toda la partida.');
    } else {
      const perdida = Math.round(maxAntes * REGLAS.perdidaVidaSinExtraer);
      p.heroe.vida -= perdida;
      res.mensajes.unshift(`No has conseguido extraer: pierdes ${perdida} de vida (el ${Math.round(REGLAS.perdidaVidaSinExtraer * 100)} % de la vida máxima).`);
      const xp = Math.round(e.xp * REGLAS.xpConservadaSinExtraer);
      res.xp = xp;
      if (xp) ganarXp(p, xp);
      if (p.heroe.vida <= 0) {
        p.heroe.vida = 0;
        p.perdida = true;
        res.mensajes.push('Tu vida ha llegado a 0. Se pierde toda la partida.');
      } else {
        const vuelta = nivel1DeLaLetra(nivel);
        p.progreso = { referencia: vuelta, trasFracaso: true };
        res.mensajes.push(`La siguiente expedición vuelve a ${etiquetaNivel(vuelta)}.`);
        const cura = curar(p, recuperacionRefugio(p));
        p.refugio.descansoDisponible = false;
        res.mensajes.push(`Al volver al Refugio recuperas ${cura} de vida.`);
      }
    }
  }
  if (st.ultimas.length > 10) st.ultimas.shift();
  if (p.perdida) {
    res.causa = motivo === 'muerte' ? 'Murió durante la expedición' : 'Su vida llegó a 0 al no extraer';
    registrarHeroePerdido(p, res.causa);
  }
  // La vida máxima vuelve a la normal al terminar el efecto de la sopa.
  p.heroe.vida = Math.min(p.heroe.vida, vidaMaxima(p, null));
  p.resultado = res;
  p.expedicion = null;
}

export function abandonarExpedicion(p) {
  if (p.expedicion) terminarExpedicion(p, 'abandono');
}

// ---------- Equipo ----------
export function equipar(p, uid) {
  const i = p.heroe.inventario.findIndex(x => x.equipo && x.id === uid);
  if (i < 0) return false;
  const [it] = p.heroe.inventario.splice(i, 1);
  const anterior = p.heroe.equipo[it.equipo.ranura];
  if (anterior) p.heroe.inventario.push({ id: anterior.uid, cantidad: 1, equipo: anterior });
  p.heroe.equipo[it.equipo.ranura] = it.equipo;
  p.heroe.vida = Math.min(p.heroe.vida, vidaMaxima(p));
  return true;
}
export function desequipar(p, ranura) {
  const eq = p.heroe.equipo[ranura];
  if (!eq) return false;
  p.heroe.equipo[ranura] = null;
  p.heroe.inventario.push({ id: eq.uid, cantidad: 1, equipo: eq });
  p.heroe.vida = Math.min(p.heroe.vida, vidaMaxima(p));
  return true;
}
export function guardarEnAlmacen(p, uid) {
  const i = p.heroe.inventario.findIndex(x => x.id === uid);
  if (i < 0) return;
  const [it] = p.heroe.inventario.splice(i, 1);
  if (it.equipo) p.almacen.push(it); else anadir(p.almacen, it.id, it.cantidad);
}
export function llevarDelAlmacen(p, id, n = 1) {
  const i = p.almacen.findIndex(x => x.id === id);
  if (i < 0) return;
  const it = p.almacen[i];
  if (it.equipo) { p.almacen.splice(i, 1); p.heroe.inventario.push(it); return; }
  const k = Math.min(n, it.cantidad);
  quitar(p.almacen, id, k);
  anadir(p.heroe.inventario, id, k);
}

// ---------- Guardado ----------
export function serializar(p) { return JSON.stringify(p); }

function almacenamientoSeguro(storage) {
  if (storage !== undefined) return storage;
  try { return globalThis.localStorage || null; } catch { return null; }
}

export function deserializar(texto) {
  const p = JSON.parse(texto);
  if (!p || typeof p !== 'object' || !p.heroe || !p.estadisticas) throw new Error('Guardado no válido');
  if (p.versionGuardado !== VERSION_GUARDADO) throw new Error('Versión de guardado no compatible');
  if (p.expedicion) {
    p.expedicion.visibles = p.expedicion.visibles || [];
    const m = p.expedicion.mapa;
    if (m && !Array.isArray(m.caminos) && m.cofreCamino != null && m.edificio != null) {
      const cas = m.grupos?.camino || (m.casillas || []).filter(c => c.terreno === 'camino').map(c => c.i);
      m.caminos = [{ casillas: cas, cofreCamino: m.cofreCamino, edificio: m.edificio }];
      m.cofresCamino = [m.cofreCamino];
      m.edificios = [m.edificio];
    }
  }
  return p;
}

export function guardar(p, storage) {
  const st = almacenamientoSeguro(storage);
  if (!st) return false;
  try {
    const previo = st.getItem(CLAVE_GUARDADO);
    if (previo) st.setItem(CLAVE_GUARDADO + '.copia', previo);
    st.setItem(CLAVE_GUARDADO, serializar(p));
    return true;
  } catch { return false; }
}

export function cargar(storage) {
  const st = almacenamientoSeguro(storage);
  if (!st) return null;
  for (const clave of [CLAVE_GUARDADO, CLAVE_GUARDADO + '.copia']) {
    let t = null;
    try { t = st.getItem(clave); } catch { return null; }
    if (!t) continue;
    try { return deserializar(t); } catch { /* probar la copia */ }
  }
  return null;
}

export function borrarGuardado(storage) {
  const st = almacenamientoSeguro(storage);
  if (!st) return;
  try {
    st.removeItem(CLAVE_GUARDADO);
    st.removeItem(CLAVE_GUARDADO + '.copia');
  } catch { /* sin almacenamiento */ }
}

export { etiquetaNivel, idx, COLS, ROWS };

export function registrarHeroePerdido(p, causa, storage) {
  const registro = {
    nombre: p.heroe.nombre,
    raza: RAZAS[p.heroe.raza].nombre,
    nivelHeroe: p.heroe.nivel,
    regionMasLejana: etiquetaNivel(Math.max(0, p.estadisticas.mejorNivel, p.expedicion?.nivel ?? 0)),
    causa,
    fecha: new Date().toISOString(),
  };
  p.heroePerdido = registro;
  const st = almacenamientoSeguro(storage);
  if (!st) return registro;
  try {
    const lista = leerHeroesPerdidos(st);
    lista.push(registro);
    st.setItem(CLAVE_HEROES_PERDIDOS, JSON.stringify(lista.slice(-50)));
  } catch { /* sin almacenamiento */ }
  return registro;
}

export function leerHeroesPerdidos(storage) {
  const st = almacenamientoSeguro(storage);
  if (!st) return [];
  try { return JSON.parse(st.getItem(CLAVE_HEROES_PERDIDOS) || '[]'); } catch { return []; }
}

export function nombreValido(nombre) {
  const n = (nombre || '').trim();
  return n.length >= 1 && n.length <= 16 && /^[\p{L}][\p{L} '\-]*$/u.test(n);
}
