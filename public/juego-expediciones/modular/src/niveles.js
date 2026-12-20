// Nivel de expedición: índice n desde A1 = 0. Cada letra tiene 5 niveles.
// Después de Z siguen letras dobles: AA, AB... y así sin límite.

export function letras(indiceLetra) {
  let s = '';
  let n = indiceLetra + 1;
  while (n > 0) {
    const resto = (n - 1) % 26;
    s = String.fromCharCode(65 + resto) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

export function etiquetaNivel(n) {
  if (n < 0) return null;
  return letras(Math.floor(n / 5)) + ((n % 5) + 1);
}

export function indiceLetra(n) { return Math.floor(n / 5); }
export function esNivel5(n) { return n % 5 === 4; }
export function multiplicadorDificultad(n) { return Math.pow(1.03, n); }
export function nivel1DeLaLetra(n) { return Math.floor(n / 5) * 5; }

/** Turnos base por región (estrategia.md, secciones 21 y 23). A: 24; B: 26; C: 28; D: 32; E: 34; F y siguientes: 36. */
export const TURNOS_BASE_POR_LETRA = [24, 26, 28, 32, 34, 36];
export function turnosBaseDe(nivel) {
  return TURNOS_BASE_POR_LETRA[Math.min(Math.max(0, Math.floor(nivel / 5)), TURNOS_BASE_POR_LETRA.length - 1)];
}


const REGIONES = [
  { id: 'pradera', nombre: 'Bosque de fantasía' },
  { id: 'bosque', nombre: 'Desierto' },
  { id: 'montanas', nombre: 'Nieve' },
  { id: 'pantano', nombre: 'Pantano' },
  { id: 'baldias', nombre: 'Infierno' },
  { id: 'ruinas', nombre: 'Ruinas antiguas' },
];

export function regionDe(n) {
  const l = indiceLetra(n);
  const base = REGIONES[l % REGIONES.length];
  const grado = Math.floor(l / REGIONES.length);
  return { ...base, grado, nombre: base.nombre + (grado > 0 ? ` ${grado + 1}` : '') };
}

/**
 * Opciones de nivel para lanzar una expedición (decisiones del equipo, estrategia.md sección 19).
 * Al principio solo se puede jugar A1.
 * Tras superar X: el siguiente a X y el anterior a X. Tras superar A1: A2 y A1.
 * Tras un fracaso, la siguiente expedición es obligatoriamente el nivel 1 de esa letra.
 */
export function opcionesNivel(progreso) {
  if (progreso.trasFracaso) {
    const base = progreso.referencia;
    return [{ n: base, tipo: 'repetir', texto: `Vuelves a ${etiquetaNivel(base)}` }];
  }
  const x = progreso.referencia;
  if (x < 0) return [{ n: 0, tipo: 'inicial', texto: 'Nivel inicial' }];
  const opciones = [{ n: x + 1, tipo: 'avanzar', texto: 'Siguiente nivel' }];
  if (x - 1 >= 0) opciones.push({ n: x - 1, tipo: 'anterior', texto: 'Nivel anterior' });
  else opciones.push({ n: 0, tipo: 'repetir', texto: 'Repetir A1' });
  return opciones;
}
