// Cuadrícula hexagonal de 12 columnas x 18 filas, hexágonos con punta arriba,
// disposición odd-r: las filas impares se desplazan media casilla a la derecha.
export const COLS = 12;
export const ROWS = 18;

export const idx = (q, r) => r * COLS + q;
export const dentro = (q, r) => q >= 0 && q < COLS && r >= 0 && r < ROWS;

const DIRS_PAR = [[1, 0], [-1, 0], [0, -1], [-1, -1], [0, 1], [-1, 1]];
const DIRS_IMPAR = [[1, 0], [-1, 0], [1, -1], [0, -1], [1, 1], [0, 1]];

export function vecinos(q, r) {
  const dirs = (r & 1) ? DIRS_IMPAR : DIRS_PAR;
  const out = [];
  for (const [dq, dr] of dirs) {
    const nq = q + dq, nr = r + dr;
    if (dentro(nq, nr)) out.push({ q: nq, r: nr });
  }
  return out;
}

export function vecinosIdx(i) {
  const q = i % COLS, r = Math.floor(i / COLS);
  return vecinos(q, r).map(p => idx(p.q, p.r));
}

export function aCubicas(q, r) {
  const x = q - (r - (r & 1)) / 2;
  const z = r;
  const y = -x - z;
  return { x, y, z };
}

export function distancia(a, b) {
  const A = aCubicas(a % COLS, Math.floor(a / COLS));
  const B = aCubicas(b % COLS, Math.floor(b / COLS));
  return Math.max(Math.abs(A.x - B.x), Math.abs(A.y - B.y), Math.abs(A.z - B.z));
}

export function sonVecinos(a, b) {
  return distancia(a, b) === 1;
}

export function conectado(celdas) {
  if (celdas.length === 0) return true;
  const set = new Set(celdas);
  const visto = new Set([celdas[0]]);
  const pila = [celdas[0]];
  while (pila.length) {
    const c = pila.pop();
    for (const v of vecinosIdx(c)) {
      if (set.has(v) && !visto.has(v)) { visto.add(v); pila.push(v); }
    }
  }
  return visto.size === set.size;
}

export function componentes(celdas) {
  const set = new Set(celdas);
  const visto = new Set();
  const grupos = [];
  for (const c of celdas) {
    if (visto.has(c)) continue;
    const grupo = [];
    const pila = [c];
    visto.add(c);
    while (pila.length) {
      const x = pila.pop();
      grupo.push(x);
      for (const v of vecinosIdx(x)) if (set.has(v) && !visto.has(v)) { visto.add(v); pila.push(v); }
    }
    grupos.push(grupo);
  }
  return grupos;
}

// Línea entre dos hexágonos, para comprobar bloqueos de visión.
export function linea(a, b) {
  const A = aCubicas(a % COLS, Math.floor(a / COLS));
  const B = aCubicas(b % COLS, Math.floor(b / COLS));
  const N = distancia(a, b);
  const res = [];
  if (N === 0) return [a];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    let x = A.x + (B.x - A.x) * t + 1e-6;
    let y = A.y + (B.y - A.y) * t + 1e-6;
    let z = A.z + (B.z - A.z) * t - 2e-6;
    let rx = Math.round(x), ry = Math.round(y), rz = Math.round(z);
    const dx = Math.abs(rx - x), dy = Math.abs(ry - y), dz = Math.abs(rz - z);
    if (dx > dy && dx > dz) rx = -ry - rz;
    else if (dy > dz) ry = -rx - rz;
    else rz = -rx - ry;
    const r = rz;
    const q = rx + (r - (r & 1)) / 2;
    if (dentro(q, r)) res.push(idx(q, r));
  }
  return res;
}
