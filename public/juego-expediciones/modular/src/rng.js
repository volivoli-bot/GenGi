// Generador pseudoaleatorio con semilla (mulberry32), para mapas reproducibles.
export function crearRng(semilla) {
  let a = semilla >>> 0;
  const rng = function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.entero = (min, max) => min + Math.floor(rng() * (max - min + 1)); // inclusivo
  rng.elegir = (arr) => arr[Math.floor(rng() * arr.length)];
  rng.mezclar = (arr) => {
    const a2 = arr.slice();
    for (let i = a2.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a2[i], a2[j]] = [a2[j], a2[i]];
    }
    return a2;
  };
  return rng;
}

export function semillaAleatoria() {
  return Math.floor(Math.random() * 2 ** 31);
}
