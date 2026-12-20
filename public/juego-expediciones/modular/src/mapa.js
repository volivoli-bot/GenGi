import { COLS, ROWS, idx, vecinosIdx, distancia, conectado, componentes } from './hex.js';
import { crearRng } from './rng.js';
import { regionDe, esNivel5, multiplicadorDificultad, turnosBaseDe } from './niveles.js';

export const TOTAL = COLS * ROWS;
// Las 4 casillas del centro: columnas 5 y 6, filas 8 y 9 (índices desde 0).
export const CENTRO = [idx(5, 8), idx(6, 8), idx(5, 9), idx(6, 9)];

export const ENEMIGOS = {
  merodeador: { nombre: 'Merodeador', vida: 25, ataque: 8, defensa: 1, xp: 10, velocidad: 5 },
  lobo: { nombre: 'Lobo', vida: 20, ataque: 8, defensa: 0, xp: 10, velocidad: 7 },
  bandido: { nombre: 'Bandido', vida: 35, ataque: 8, defensa: 3, xp: 15, velocidad: 5 },
  golem: { nombre: 'Gólem', vida: 55, ataque: 7, defensa: 6, xp: 22, velocidad: 2 },
  espectro: { nombre: 'Espectro', vida: 30, ataque: 10, defensa: 2, xp: 20, velocidad: 5, ignoraDefensa: true },
  guardian: { nombre: 'Guardián del cofre', vida: 60, ataque: 11, defensa: 5, xp: 30, velocidad: 4 },
  guardianSalida: { nombre: 'Guardián de la salida', vida: 50, ataque: 7.5, defensa: 3, xp: 30, velocidad: 5, elite: true },
};

export const EDIFICIOS = ['santuario', 'mercader', 'campamento', 'atalaya', 'herreria', 'ruinas'];
export const NOMBRE_EDIFICIO = {
  santuario: 'Santuario', mercader: 'Mercader', campamento: 'Campamento',
  atalaya: 'Atalaya', herreria: 'Herrería', ruinas: 'Ruinas',
};

export const SORPRESAS = {
  guardianSalida: { nombre: 'Guardián de la salida', texto: 'Un enemigo de élite vigila junto a la extracción superior.' },
  nieblaEspesa: { nombre: 'Niebla espesa', texto: 'La Visión se reduce en 1 durante toda la expedición.' },
  tormenta: { nombre: 'Tormenta', texto: 'Los turnos disponibles se reducen en 2.' },
  emboscada: { nombre: 'Emboscada', texto: 'Hay 2 enemigos más de lo normal.' },
  cofreMaldito: { nombre: 'Cofre maldito', texto: 'El cofre central tiene mejor botín, pero abrirlo atrae a un enemigo.' },
  terrenoAgrietado: { nombre: 'Terreno agrietado', texto: 'Hay 2 colinas adicionales.' },
};

function casillaVacia(i, region) {
  return {
    i, q: i % COLS, r: Math.floor(i / COLS),
    terreno: 'vacia', contenido: null, region,
    interacciones: 0, visitada: false, talado: false, abierto: false, usado: false,
    visto: false, enemigo: null,
  };
}

function crecerConectado(rng, cantidad, libre, forma) {
  for (let intento = 0; intento < 80; intento++) {
    const candidatas = [];
    for (let i = 0; i < TOTAL; i++) if (libre(i)) candidatas.push(i);
    if (!candidatas.length) return null;
    const grupo = [rng.elegir(candidatas)];
    let ok = true;
    while (grupo.length < cantidad) {
      let frontera;
      if (forma === 'cadena') {
        // Solo se extiende desde los extremos actuales para no ramificar.
        const extremos = grupo.length === 1 ? [grupo[0]] : [grupo[0], grupo[grupo.length - 1]];
        frontera = [...new Set(extremos.flatMap(vecinosIdx))].filter(v => libre(v) && !grupo.includes(v));
        // Un extremo nuevo solo puede tocar el grupo en el extremo del que sale.
        frontera = frontera.filter(v => {
          const toca = vecinosIdx(v).filter(w => grupo.includes(w));
          return toca.length === 1;
        });
      } else {
        frontera = [...new Set(grupo.flatMap(vecinosIdx))].filter(v => libre(v) && !grupo.includes(v));
      }
      if (!frontera.length) { ok = false; break; }
      const nuevo = rng.elegir(frontera);
      if (forma === 'cadena' && grupo.length > 1 && vecinosIdx(nuevo).includes(grupo[0])) {
        grupo.unshift(nuevo);
      } else {
        grupo.push(nuevo);
      }
    }
    if (ok) return grupo;
  }
  return null;
}

function esCadenaSinRamas(grupo) {
  if (!conectado(grupo)) return false;
  const set = new Set(grupo);
  const grados = grupo.map(c => vecinosIdx(c).filter(v => set.has(v)).length);
  if (grados.some(g => g > 2)) return false;
  return grupo.length === 1 || grados.filter(g => g === 1).length === 2;
}

function colocarUnCamino(rng, longitud, libreCamino, libreDestino, intentos = 45) {
  for (let t = 0; t < intentos; t++) {
    const cand = crecerConectado(rng, longitud, libreCamino, 'cadena');
    if (!cand || !esCadenaSinRamas(cand)) continue;
    const set = new Set(cand);
    const a = cand[0], b = cand[cand.length - 1];
    const fuera = (e) => vecinosIdx(e).filter(v => !set.has(v) && libreDestino(v));
    const fa = fuera(a), fb = fuera(b);
    if (!fa.length || !fb.length) continue;
    // Preferir extremos que solo toquen su extremo del camino para conexiones visuales limpias.
    const faLimpias = fa.filter(v => vecinosIdx(v).filter(w => set.has(w)).length === 1);
    const fbLimpias = fb.filter(v => vecinosIdx(v).filter(w => set.has(w)).length === 1);
    const poolA = faLimpias.length ? faLimpias : fa;
    const poolB = fbLimpias.length ? fbLimpias : fb;
    const ca = rng.elegir(poolA);
    let opcionesB = poolB.filter(v => v !== ca);
    if (!opcionesB.length) opcionesB = fb.filter(v => v !== ca);
    if (!opcionesB.length) continue;
    const cb = rng.elegir(opcionesB);
    const [cofreCamino, edificio] = rng() < 0.5 ? [ca, cb] : [cb, ca];
    return { casillas: cand, cofreCamino, edificio };
  }
  return null;
}

/** Alcanzabilidad: montaña y río bloquean siempre; el bosque bloquea hasta talarlo, pero se puede talar desde al lado. */
export function alcanzables(casillas, inicio, { permitirBosque = true } = {}) {
  const visto = new Set([inicio]);
  const pila = [inicio];
  const puedeEntrar = (c) => {
    if (c.terreno === 'montana' || c.terreno === 'rio') return false;
    if (c.terreno === 'bosque' && !c.talado && !permitirBosque) return false;
    return true;
  };
  while (pila.length) {
    const c = pila.pop();
    for (const v of vecinosIdx(c)) {
      if (visto.has(v)) continue;
      if (!puedeEntrar(casillas[v])) continue;
      visto.add(v);
      pila.push(v);
    }
  }
  return visto;
}

function adyacenteAlcanzable(casillas, objetivo, alcance) {
  if (alcance.has(objetivo)) return true;
  return vecinosIdx(objetivo).some(v => alcance.has(v));
}

export function generarMapa({ semilla, nivel = 0, sorpresa = null }) {
  const rng = crearRng(semilla);
  const region = regionDe(nivel);
  const sorpresaElegida = esNivel5(nivel) ? (sorpresa || rng.elegir(Object.keys(SORPRESAS))) : null;
  for (let intento = 1; intento <= 300; intento++) {
    const mapa = intentar(rng, nivel, region, sorpresaElegida);
    if (mapa && validarMapa(mapa).length === 0) {
      mapa.intentos = intento;
      mapa.semilla = semilla;
      return mapa;
    }
  }
  throw new Error('No se pudo generar un mapa válido');
}

function intentar(rng, nivel, region, sorpresa) {
  const casillas = Array.from({ length: TOTAL }, (_, i) => casillaVacia(i, region.id));
  const ocupada = new Set();

  // Inicio y extracciones.
  const inicio = idx(rng.entero(0, COLS - 1), ROWS - 1);
  const extraccionSuperior = idx(rng.entero(0, COLS - 1), 0);
  // Lateral: izquierda o derecha, excluyendo la fila superior y la inferior.
  const lado = rng() < 0.5 ? 0 : COLS - 1;
  const extraccionLateral = idx(lado, rng.entero(1, ROWS - 2)); // filas 2 a 17 contando desde 1
  const cofreCentral = rng.elegir(CENTRO);
  for (const c of [inicio, extraccionSuperior, extraccionLateral, cofreCentral]) ocupada.add(c);
  casillas[cofreCentral].contenido = 'cofreCentral';

  const reservadas = new Set([inicio, extraccionSuperior, extraccionLateral, ...CENTRO]);
  // El terreno no ocupa las casillas reservadas ni sus vecinas de inicio y extracciones,
  // para que el héroe pueda empezar y salir.
  const protegidas = new Set(reservadas);
  for (const c of [inicio, extraccionSuperior, extraccionLateral]) for (const v of vecinosIdx(c)) protegidas.add(v);

  const libre = (i) => !ocupada.has(i) && !protegidas.has(i);

  // Montaña alta: de 4 a 6, conectadas y rodeadas de colinas (estrategia.md, sección 22).
  const nMont = region.id === 'montanas' ? rng.entero(5, 6) : rng.entero(4, 6);
  const libreMont = (i) => libre(i) && vecinosIdx(i).every(v => !reservadas.has(v));
  const montanas = crecerConectado(rng, nMont, libreMont, 'grupo');
  if (!montanas) return null;
  for (const m of montanas) { casillas[m].terreno = 'montana'; ocupada.add(m); }
  const colinas = new Set();
  for (const m of montanas) for (const v of vecinosIdx(m)) {
    if (casillas[v].terreno === 'montana') continue;
    if (reservadas.has(v)) return null;
    colinas.add(v);
  }
  for (const c of colinas) { casillas[c].terreno = 'colina'; ocupada.add(c); }

  // Río: grupo conectado de 6 a 10 casillas (estrategia.md, sección 22).
  const nRio = region.id === 'pantano' ? rng.entero(8, 10) : rng.entero(6, 10);
  const rio = crecerConectado(rng, nRio, libre, 'cadena') || crecerConectado(rng, nRio, libre, 'grupo');
  if (!rio) return null;
  for (const c of rio) { casillas[c].terreno = 'rio'; ocupada.add(c); }

  // Camino: de 6 a 10 en total. Un solo camino de 6 a 10 o, si no cabe, dos caminos separados
  // de 3 a 6 casillas cada uno, cada uno con su cofre y su edificio en extremos opuestos.
  const nCamino = rng.entero(6, 10);
  const libreDestino = (v) => libre(v) && casillas[v].terreno === 'vacia';
  let caminos = null;
  const uno = colocarUnCamino(rng, nCamino, libre, libreDestino, 35);
  if (uno) {
    caminos = [uno];
  } else {
    const pares = [];
    for (let n1 = 3; n1 <= 6; n1++) {
      const n2 = nCamino - n1;
      if (n2 >= 3 && n2 <= 6) pares.push([n1, n2]);
    }
    for (const [n1, n2] of rng.mezclar(pares)) {
      const r1 = colocarUnCamino(rng, n1, libre, libreDestino, 25);
      if (!r1) continue;
      const bloq1 = new Set([...r1.casillas, r1.cofreCamino, r1.edificio]);
      const tocaR1Casillas = new Set(r1.casillas.flatMap(vecinosIdx));
      const tocaR1Todo = new Set([...bloq1, ...tocaR1Casillas, ...vecinosIdx(r1.cofreCamino), ...vecinosIdx(r1.edificio)]);
      const libreCamino2 = (i) => libre(i) && !tocaR1Todo.has(i);
      const libreDestino2 = (v) => libreDestino(v) && !bloq1.has(v) && !tocaR1Casillas.has(v);
      const r2 = colocarUnCamino(rng, n2, libreCamino2, libreDestino2, 25);
      if (r2) { caminos = [r1, r2]; break; }
    }
  }
  if (!caminos) return null;

  const tiposEdificio = region.id === 'ruinas' ? [...EDIFICIOS, 'ruinas', 'ruinas'] : EDIFICIOS;
  for (const cam of caminos) {
    for (const c of cam.casillas) { casillas[c].terreno = 'camino'; ocupada.add(c); }
    casillas[cam.cofreCamino].contenido = 'cofreCamino';
    ocupada.add(cam.cofreCamino);
    casillas[cam.edificio].contenido = 'edificio';
    casillas[cam.edificio].edificio = rng.elegir(tiposEdificio);
    ocupada.add(cam.edificio);
  }
  const camino = caminos.flatMap(c => c.casillas);
  const cofreCamino = caminos[0].cofreCamino;
  const edificio = caminos[0].edificio;

  // Bosque: de 8 a 12 en total, en grupos de al menos 2 adyacentes (estrategia.md, sección 22).
  const nBosque = region.id === 'bosque' ? rng.entero(10, 12) : rng.entero(8, 12);
  const tamanos = repartirBosque(rng, nBosque);
  const bosques = [];
  for (const tam of tamanos) {
    // Separado de otros bosques para que los grupos no se unan.
    const libreBosque = (i) => libre(i) && !vecinosIdx(i).some(v => bosques.includes(v));
    const g = crecerConectado(rng, tam, libreBosque, 'grupo');
    if (!g) return null;
    for (const c of g) { casillas[c].terreno = 'bosque'; ocupada.add(c); bosques.push(c); }
  }

  if (sorpresa === 'terrenoAgrietado') {
    let puestas = 0;
    for (const i of rng.mezclar([...Array(TOTAL).keys()])) {
      if (puestas >= 2) break;
      if (libre(i) && casillas[i].terreno === 'vacia' && !casillas[i].contenido) {
        casillas[i].terreno = 'colina'; ocupada.add(i); puestas++;
      }
    }
  }

  // Enemigos: de 6 a 14, con 6 en A1 (estrategia.md, sección 22).
  let nEnemigos = 6 + Math.floor(nivel / 5);
  if (region.id === 'baldias') nEnemigos = Math.max(nEnemigos, rng.entero(11, 14));
  nEnemigos = Math.max(6, Math.min(14, nEnemigos));
  // La Emboscada añade siempre 2 enemigos, aunque se supere el máximo normal de 14.
  if (sorpresa === 'emboscada') nEnemigos += 2;

  const mult = multiplicadorDificultad(nivel);
  const crearEnemigo = (tipo, escalaVida = 1, escalaAtaque = 1) => {
    // Desde B, el Gólem y el Guardián del cofre son menos resistentes (estrategia.md, sección 21).
    let base = ENEMIGOS[tipo];
    if (nivel >= 5 && tipo === 'golem') base = { ...base, vida: 45, defensa: 5 };
    if (nivel >= 5 && tipo === 'guardian') base = { ...base, vida: 50 };
    const vida = Math.round(base.vida * mult * escalaVida);
    return {
      tipo, nombre: base.nombre, vida, vidaMax: vida,
      ataque: +(base.ataque * mult * escalaAtaque).toFixed(2),
      defensa: +(base.defensa * Math.pow(1.015, nivel)).toFixed(2),
      xp: Math.round(base.xp * mult), velocidad: base.velocidad,
      ignoraDefensa: !!base.ignoraDefensa, elite: !!base.elite,
    };
  };
  const letra = Math.floor(nivel / 5);
  let pesos;
  if (letra === 0) pesos = { merodeador: 50, lobo: 35, bandido: 15 };
  else if (letra === 1) pesos = { merodeador: 25, lobo: 45, bandido: 15, espectro: 15 };
  else if (letra === 2) pesos = { merodeador: 25, bandido: 25, golem: 35, espectro: 15 };
  else {
    pesos = { merodeador: 3, lobo: 2, bandido: 2, golem: 2, espectro: 2 };
    if (region.id === 'bosque') pesos.lobo += 4;
    if (region.id === 'montanas') pesos.golem += 3;
    if (region.id === 'pantano') pesos.espectro += 3;
    if (region.id === 'baldias') pesos.bandido += 4;
  }
  const bolsa = Object.entries(pesos).flatMap(([k, w]) => Array(w).fill(k));

  const libreEnemigo = [...Array(TOTAL).keys()].filter(i =>
    !ocupada.has(i) && !protegidas.has(i) && !casillas[i].contenido &&
    (casillas[i].terreno === 'vacia' || casillas[i].terreno === 'colina' || casillas[i].terreno === 'camino') &&
    distancia(i, inicio) > 2);
  const elegidos = rng.mezclar(libreEnemigo).slice(0, nEnemigos);
  if (elegidos.length < nEnemigos) return null;
  const enemigos = [];
  for (const i of elegidos) {
    casillas[i].contenido = 'enemigo';
    casillas[i].enemigo = crearEnemigo(rng.elegir(bolsa));
    ocupada.add(i);
    enemigos.push(i);
  }

  if (nivel >= 5 && rng() < 0.25) {
    const junto = vecinosIdx(cofreCentral).filter(v => !ocupada.has(v) && !reservadas.has(v) &&
      casillas[v].terreno !== 'montana' && casillas[v].terreno !== 'rio' && casillas[v].terreno !== 'bosque' && !casillas[v].contenido);
    if (junto.length) {
      const i = rng.elegir(junto);
      casillas[i].contenido = 'enemigo';
      casillas[i].enemigo = crearEnemigo('guardian');
      ocupada.add(i);
      enemigos.push(i);
    }
  }
  if (sorpresa === 'guardianSalida') {
    const junto = vecinosIdx(extraccionSuperior).filter(v => !ocupada.has(v) && v !== inicio &&
      ['vacia', 'colina', 'camino'].includes(casillas[v].terreno) && !casillas[v].contenido);
    // Si no hay sitio para el guardián, se descarta este mapa y se genera otro.
    if (!junto.length) return null;
    const i = rng.elegir(junto);
    casillas[i].contenido = 'enemigo';
    casillas[i].enemigo = crearEnemigo('guardianSalida', 2, 1.25);
    ocupada.add(i);
    enemigos.push(i);
  }

  return {
    nivel, region, sorpresa, casillas, inicio,
    extracciones: { superior: extraccionSuperior, lateral: extraccionLateral },
    cofreCentral, cofreCamino, edificio,
    caminos,
    cofresCamino: caminos.map(c => c.cofreCamino),
    edificios: caminos.map(c => c.edificio),
    grupos: { montanas, colinas: [...colinas], rio, camino, caminos: caminos.map(c => c.casillas), bosques, enemigos },
    crearEnemigoDatos: null,
  };
}

function repartirBosque(rng, total) {
  const grupos = rng.entero(1, Math.floor(total / 2));
  const tam = Array(grupos).fill(2);
  let resto = total - 2 * grupos;
  while (resto > 0) { tam[rng.entero(0, grupos - 1)]++; resto--; }
  return tam;
}

export const COSTE_MAXIMO_SALIDA = 21;

/** Coste máximo de ruta hasta al menos una extracción (estrategia.md, secciones 22 y 23). */
export function costeMaximoSalida(nivel = 0) {
  if (nivel < 5) return 21;
  return turnosBaseDe(nivel) - 5;
}

/** Coste mínimo en turnos desde un inicio hasta cada casilla. El bosque sin recoger cuesta 1 turno para despejarlo y 1 para entrar. */
export function costeMinimo(casillas, inicio) {
  const dist = new Array(casillas.length).fill(Infinity);
  dist[inicio] = 0;
  // Dijkstra simple: el mapa es pequeño.
  const pendiente = new Set([inicio]);
  while (pendiente.size) {
    let u = -1;
    for (const x of pendiente) if (u < 0 || dist[x] < dist[u]) u = x;
    pendiente.delete(u);
    for (const v of vecinosIdx(u)) {
      const c = casillas[v];
      if (c.terreno === 'montana' || c.terreno === 'rio') continue;
      let coste;
      if (c.terreno === 'colina') coste = 2;
      else if (c.terreno === 'camino') coste = 0;
      else if (c.terreno === 'bosque' && !c.talado) coste = 2;
      else coste = 1;
      if (dist[u] + coste < dist[v]) { dist[v] = dist[u] + coste; pendiente.add(v); }
    }
  }
  return dist;
}

export function validarMapa(mapa) {
  const errores = [];
  const { casillas, inicio, extracciones } = mapa;
  if (casillas.length !== TOTAL) errores.push('El mapa no tiene 216 casillas');
  if (Math.floor(inicio / COLS) !== ROWS - 1) errores.push('El inicio no está en la fila inferior');
  if (Math.floor(extracciones.superior / COLS) !== 0) errores.push('La extracción superior no está en la fila superior');
  const lat = extracciones.lateral, lq = lat % COLS, lr = Math.floor(lat / COLS);
  if (!(lq === 0 || lq === COLS - 1)) errores.push('La extracción lateral no está en un lateral');
  if (lr === 0 || lr === ROWS - 1) errores.push('La extracción lateral está en la fila superior o inferior');
  if (new Set([inicio, extracciones.superior, lat]).size !== 3) errores.push('Inicio y extracciones coinciden');

  const cuenta = (t) => casillas.filter(c => c.terreno === t).map(c => c.i);
  const mont = cuenta('montana');
  if (mont.length < 4 || mont.length > 6) errores.push(`Montañas: ${mont.length}`);
  if (!conectado(mont)) errores.push('Las montañas no están conectadas');
  for (const m of mont) for (const v of vecinosIdx(m)) {
    if (!['montana', 'colina'].includes(casillas[v].terreno)) errores.push(`La montaña ${m} no está rodeada de colina`);
  }
  if (casillas.some(c => c.terreno === 'montana' && c.contenido)) errores.push('Montaña con contenido');

  const camino = cuenta('camino');
  if (camino.length < 6 || camino.length > 10) errores.push(`Camino: ${camino.length}`);
  const compsCamino = componentes(camino);
  if (compsCamino.length < 1 || compsCamino.length > 2) errores.push(`Componentes de camino: ${compsCamino.length}`);
  const setTodoCamino = new Set(camino);
  const caminosLista = Array.isArray(mapa.caminos)
    ? mapa.caminos
    : [{ casillas: camino, cofreCamino: mapa.cofreCamino, edificio: mapa.edificio }];
  if (caminosLista.length !== compsCamino.length) errores.push('La lista de caminos no coincide con los componentes del mapa');
  const todosDestinos = new Set();
  for (const cam of caminosLista) {
    const tr = cam.casillas || [];
    if (compsCamino.length === 1) {
      if (tr.length < 6 || tr.length > 10) errores.push(`Longitud de camino único: ${tr.length}`);
    } else {
      if (tr.length < 3 || tr.length > 6) errores.push(`Longitud de tramo de camino: ${tr.length}`);
    }
    if (!esCadenaSinRamas(tr)) errores.push('Un camino no es una cadena sin ramas');
    const set = new Set(tr);
    if (tr.some(c => !setTodoCamino.has(c))) errores.push('Camino fuera de casillas de camino');
    const extremos = tr.filter(c => vecinosIdx(c).filter(v => set.has(v)).length === 1);
    if (extremos.length !== 2) errores.push('Un camino no tiene exactamente dos extremos');
    if (casillas[cam.cofreCamino]?.contenido !== 'cofreCamino') errores.push('Falta el cofre del camino');
    if (casillas[cam.edificio]?.contenido !== 'edificio') errores.push('Falta el edificio');
    if (cam.cofreCamino === cam.edificio || setTodoCamino.has(cam.cofreCamino) || setTodoCamino.has(cam.edificio)) {
      errores.push('Cofre y edificio del camino mal colocados');
    }
    todosDestinos.add(cam.cofreCamino);
    todosDestinos.add(cam.edificio);
    if (extremos.length === 2) {
      const e0 = vecinosIdx(extremos[0]), e1 = vecinosIdx(extremos[1]);
      const ok = (e0.includes(cam.cofreCamino) && e1.includes(cam.edificio)) || (e1.includes(cam.cofreCamino) && e0.includes(cam.edificio));
      if (!ok) errores.push('Cofre y edificio no están en extremos opuestos');
    }
  }
  if (todosDestinos.size !== caminosLista.length * 2) errores.push('Hay cofres o edificios de camino repetidos');
  const cofresMapa = casillas.filter(c => c.contenido === 'cofreCamino').length;
  const edificiosMapa = casillas.filter(c => c.contenido === 'edificio').length;
  if (cofresMapa !== caminosLista.length) errores.push(`Cofres de camino en mapa: ${cofresMapa}`);
  if (edificiosMapa !== caminosLista.length) errores.push(`Edificios en mapa: ${edificiosMapa}`);

  const rio = cuenta('rio');
  if (rio.length < 6 || rio.length > 10) errores.push(`Río: ${rio.length}`);
  if (!conectado(rio)) errores.push('El río no está conectado');

  const bosque = cuenta('bosque');
  if (bosque.length < 8 || bosque.length > 12) errores.push(`Bosque: ${bosque.length}`);
  for (const g of componentes(bosque)) if (g.length < 2) errores.push('Hay un grupo de bosque de una sola casilla');

  const enemigos = casillas.filter(c => c.contenido === 'enemigo');
  const normales = enemigos.filter(c => !['guardian', 'guardianSalida'].includes(c.enemigo.tipo));
  const maxEnemigos = mapa.sorpresa === 'emboscada' ? 16 : 14;
  if (normales.length < 6 || normales.length > maxEnemigos) errores.push(`Enemigos: ${normales.length}`);
  if (mapa.sorpresa === 'guardianSalida') {
    const guardian = casillas.find(c => c.contenido === 'enemigo' && c.enemigo.tipo === 'guardianSalida');
    if (!guardian || !vecinosIdx(mapa.extracciones.superior).includes(guardian.i)) errores.push('Falta el Guardián de la salida junto a la extracción superior');
  }

  if (!CENTRO.includes(mapa.cofreCentral) || casillas[mapa.cofreCentral].contenido !== 'cofreCentral') errores.push('Cofre central mal colocado');
  if (casillas[mapa.cofreCentral].terreno !== 'vacia') errores.push('Cofre central sobre terreno no vacío');

  for (const c of [inicio, extracciones.superior, lat]) {
    if (['montana', 'rio', 'bosque'].includes(casillas[c].terreno) || casillas[c].contenido) errores.push(`Casilla reservada ${c} ocupada`);
  }

  const costeMax = costeMaximoSalida(mapa.nivel ?? 0);
  for (let q = 0; q < COLS; q++) {
    const ini = idx(q, ROWS - 1);
    const alcance = alcanzables(casillas, ini);
    if (!alcance.has(extracciones.superior)) errores.push(`Extracción superior inaccesible desde el inicio ${q}`);
    if (!alcance.has(lat)) errores.push(`Extracción lateral inaccesible desde el inicio ${q}`);
    if (!alcance.has(mapa.cofreCentral)) errores.push(`Cofre central inaccesible desde el inicio ${q}`);
    const costes = costeMinimo(casillas, ini);
    const mejor = Math.min(costes[extracciones.superior], costes[lat]);
    if (!(mejor <= costeMax)) errores.push(`Desde el inicio ${q} la salida más cercana cuesta ${mejor} turnos (máximo ${costeMax})`);
  }
  const alcance = alcanzables(casillas, inicio);
  for (const c of casillas) {
    if (c.contenido !== 'enemigo') continue;
    // El enemigo debe estar al alcance: en una casilla alcanzable o junto a una alcanzable.
    if (!alcance.has(c.i) && !vecinosIdx(c.i).some(v => alcance.has(v))) errores.push(`Enemigo aislado en ${c.i}`);
  }
  for (const cam of caminosLista) {
    if (!adyacenteAlcanzable(casillas, cam.cofreCamino, alcance)) errores.push('Cofre del camino inaccesible');
    if (!adyacenteAlcanzable(casillas, cam.edificio, alcance)) errores.push('Edificio del camino inaccesible');
    for (const c of [cam.cofreCamino, cam.edificio]) {
      if (casillas[c].terreno === 'colina') errores.push('El cofre o el edificio del camino está sobre una colina');
    }
  }
  for (const c of [extracciones.superior, lat]) {
    if (casillas[c].contenido) errores.push('Una extracción contiene otro elemento');
  }
  return errores;
}
