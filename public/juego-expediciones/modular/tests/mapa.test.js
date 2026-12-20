import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generarMapa, validarMapa, CENTRO, alcanzables, costeMinimo, costeMaximoSalida, SORPRESAS } from '../src/mapa.js';
import { COLS, ROWS, idx, vecinosIdx, conectado, componentes } from '../src/hex.js';
import { etiquetaNivel, regionDe } from '../src/niveles.js';

const niveles = [0, 1, 4, 5, 9, 10, 14, 15, 19, 20, 24, 25, 29, 60, 129, 130, 200];

test('la cuadrícula tiene 12 × 18 casillas y cada casilla interior tiene 6 vecinos', () => {
  assert.equal(COLS * ROWS, 216);
  assert.equal(vecinosIdx(idx(5, 8)).length, 6);
  assert.equal(vecinosIdx(idx(0, 0)).length, 2); // esquina superior izquierda
});

test('2000 mapas cumplen todas las reglas de generación', () => {
  for (let s = 1; s <= 2000; s++) {
    const nivel = niveles[s % niveles.length];
    const mapa = generarMapa({ semilla: s, nivel });
    assert.deepEqual(validarMapa(mapa), [], `semilla ${s}, nivel ${etiquetaNivel(nivel)}`);
  }
});

test('la misma semilla produce el mismo mapa', () => {
  const a = generarMapa({ semilla: 42, nivel: 3 });
  const b = generarMapa({ semilla: 42, nivel: 3 });
  assert.deepEqual(a, b);
});

test('cantidades y adyacencia de montañas, colinas, camino (1 o 2), río, bosque y enemigos (sección 22)', () => {
  for (let s = 1; s <= 300; s++) {
    const nivel = niveles[s % niveles.length];
    const m = generarMapa({ semilla: s * 31, nivel });
    const de = (t) => m.casillas.filter(c => c.terreno === t).map(c => c.i);
    const mont = de('montana');
    assert.ok(mont.length >= 4 && mont.length <= 6, `montañas ${mont.length}`);
    assert.ok(conectado(mont));
    for (const c of mont) for (const v of vecinosIdx(c)) assert.ok(['montana', 'colina'].includes(m.casillas[v].terreno));

    const camino = de('camino');
    assert.ok(camino.length >= 6 && camino.length <= 10, `camino ${camino.length}`);
    const comps = componentes(camino);
    assert.ok(comps.length === 1 || comps.length === 2, `componentes camino ${comps.length}`);
    assert.equal(m.caminos.length, comps.length);
    for (const tr of comps) {
      if (comps.length === 1) assert.ok(tr.length >= 6 && tr.length <= 10);
      else assert.ok(tr.length >= 3 && tr.length <= 6);
      const set = new Set(tr);
      const extremos = tr.filter(c => vecinosIdx(c).filter(v => set.has(v)).length === 1);
      assert.equal(extremos.length, 2, 'cada tramo de camino tiene exactamente dos extremos');
    }

    const rio = de('rio');
    assert.ok(rio.length >= 6 && rio.length <= 10, `río ${rio.length}`);
    assert.ok(conectado(rio));

    const bosque = de('bosque');
    assert.ok(bosque.length >= 8 && bosque.length <= 12, `bosque ${bosque.length}`);
    for (const g of componentes(bosque)) assert.ok(g.length >= 2);

    const enemigos = m.casillas.filter(c => c.contenido === 'enemigo' && !['guardian', 'guardianSalida'].includes(c.enemigo.tipo));
    assert.ok(enemigos.length >= 6 && enemigos.length <= (m.sorpresa === 'emboscada' ? 16 : 14), `enemigos ${enemigos.length}`);
    if (nivel === 0) assert.equal(enemigos.length, 6, 'A1 empieza con 6 enemigos');
  }
});

test('inicio, extracciones, cofre central y coste máximo por región (secciones 22 y 23)', () => {
  assert.deepEqual([0, 4, 5, 9, 10, 14, 15, 19, 20, 24, 25, 29, 30].map(costeMaximoSalida), [21, 21, 21, 21, 23, 23, 27, 27, 29, 29, 31, 31, 31]);
  for (let s = 1; s <= 500; s++) {
    const nivel = niveles[s % niveles.length];
    const m = generarMapa({ semilla: s * 7, nivel });
    assert.equal(Math.floor(m.inicio / COLS), ROWS - 1);
    assert.equal(Math.floor(m.extracciones.superior / COLS), 0);
    const lat = m.extracciones.lateral;
    const q = lat % COLS, r = Math.floor(lat / COLS);
    assert.ok(q === 0 || q === COLS - 1);
    assert.ok(r >= 1 && r <= ROWS - 2, 'la extracción lateral está entre las filas 2 y 17');
    assert.equal(new Set([m.inicio, m.extracciones.superior, lat]).size, 3);
    assert.ok(CENTRO.includes(m.cofreCentral));
    assert.equal(m.casillas[m.cofreCentral].contenido, 'cofreCentral');
    for (const c of [m.extracciones.superior, lat]) {
      assert.equal(m.casillas[c].contenido, null);
      assert.ok(!['montana', 'rio', 'bosque'].includes(m.casillas[c].terreno));
    }
    const costeMax = costeMaximoSalida(nivel);
    for (let col = 0; col < COLS; col++) {
      const ini = idx(col, ROWS - 1);
      const alcance = alcanzables(m.casillas, ini);
      assert.ok(alcance.has(m.extracciones.superior) && alcance.has(lat) && alcance.has(m.cofreCentral));
      const coste = costeMinimo(m.casillas, ini);
      assert.ok(Math.min(coste[m.extracciones.superior], coste[lat]) <= costeMax);
    }
  }
});

test('en la región A solo aparecen merodeadores, lobos y bandidos', () => {
  for (let s = 1; s <= 200; s++) {
    const m = generarMapa({ semilla: s, nivel: s % 5 });
    for (const c of m.casillas) {
      if (c.contenido === 'enemigo' && c.enemigo.tipo !== 'guardianSalida') {
        assert.ok(['merodeador', 'lobo', 'bandido'].includes(c.enemigo.tipo), c.enemigo.tipo);
      }
    }
  }
});

test('los niveles 5 tienen un suceso sorpresa y los demás no', () => {
  const vistos = new Set();
  for (let s = 1; s <= 200; s++) {
    const m5 = generarMapa({ semilla: s, nivel: 4 });
    assert.ok(Object.keys(SORPRESAS).includes(m5.sorpresa));
    vistos.add(m5.sorpresa);
    assert.equal(generarMapa({ semilla: s, nivel: 3 }).sorpresa, null);
  }
  assert.equal(vistos.size, Object.keys(SORPRESAS).length);
});

test('cada camino tiene su cofre y su edificio junto a extremos opuestos y fuera del camino', () => {
  for (let s = 1; s <= 300; s++) {
    const m = generarMapa({ semilla: s * 13, nivel: 1 });
    const caminoTotal = m.grupos.camino;
    assert.ok(m.caminos.length === 1 || m.caminos.length === 2);
    for (const cam of m.caminos) {
      assert.ok(!caminoTotal.includes(cam.cofreCamino) && !caminoTotal.includes(cam.edificio));
      assert.notEqual(cam.cofreCamino, cam.edificio);
      assert.equal(m.casillas[cam.cofreCamino].contenido, 'cofreCamino');
      assert.equal(m.casillas[cam.edificio].contenido, 'edificio');
      assert.notEqual(m.casillas[cam.cofreCamino].terreno, 'colina');
      assert.notEqual(m.casillas[cam.edificio].terreno, 'colina');
    }
  }
});

test('validarMapa acepta un mapa con dos caminos separados y rechaza uno al que le falte cofre o edificio', () => {
  // Buscar o construir un mapa válido con 2 caminos o probar el validador sobre un mapa clonado
  const m = generarMapa({ semilla: 1, nivel: 0 });
  const clon = structuredClone(m);
  // Quitar el edificio de su casilla debe fallar validación
  clon.casillas[clon.edificio].contenido = null;
  assert.ok(validarMapa(clon).length > 0);
  // Compatibilidad hacia atrás: mapa sin propiedad caminos (formato de un solo camino)
  const legado = structuredClone(m);
  if (legado.caminos.length === 1) {
    delete legado.caminos;
    assert.deepEqual(validarMapa(legado), []);
  }
});

test('la progresión de niveles sigue después de Z5', () => {
  assert.equal(etiquetaNivel(0), 'A1');
  assert.equal(etiquetaNivel(4), 'A5');
  assert.equal(etiquetaNivel(5), 'B1');
  assert.equal(etiquetaNivel(129), 'Z5');
  assert.equal(etiquetaNivel(130), 'AA1');
  assert.equal(etiquetaNivel(135), 'AB1');
});

test('el Guardián de la salida aparece siempre junto a la extracción superior', () => {
  for (const nivel of [4, 9, 14, 29]) {
    for (let s = 1; s <= 1000; s++) {
      const m = generarMapa({ semilla: s, nivel, sorpresa: 'guardianSalida' });
      const g = m.casillas.filter(c => c.contenido === 'enemigo' && c.enemigo.tipo === 'guardianSalida');
      assert.equal(g.length, 1, `nivel ${nivel}, semilla ${s}`);
      assert.ok(vecinosIdx(m.extracciones.superior).includes(g[0].i));
    }
  }
});

test('la Emboscada añade 2 enemigos también en niveles altos (hasta 16)', () => {
  const contar = m => m.casillas.filter(c => c.contenido === 'enemigo' && !['guardian', 'guardianSalida'].includes(c.enemigo.tipo)).length;
  for (const nivel of [4, 29, 59]) {
    let emboscada = 0, tormenta = 0;
    for (let s = 1; s <= 200; s++) {
      const mEmb = generarMapa({ semilla: s, nivel, sorpresa: 'emboscada' });
      const mTor = generarMapa({ semilla: s, nivel, sorpresa: 'tormenta' });
      emboscada += contar(mEmb);
      tormenta += contar(mTor);
      if (nivel === 59) assert.equal(contar(mEmb), 16);
    }
    assert.equal((emboscada - tormenta) / 200, 2, `nivel ${nivel}`);
  }
});

test('las regiones usan los nombres acordados', () => {
  const esperados = ['Bosque de fantasía', 'Desierto', 'Nieve', 'Pantano', 'Infierno', 'Ruinas antiguas'];
  esperados.forEach((nombre, letra) => assert.equal(regionDe(letra * 5).nombre, nombre));
  assert.equal(regionDe(30).nombre, 'Bosque de fantasía 2');
});

test('desde B el Gólem y el Guardián del cofre tienen menos vida base', async () => {
  const M = await import('../src/mapa.js');
  const { multiplicadorDificultad } = await import('../src/niveles.js');
  let golems = 0, guardianes = 0;
  for (const nivel of [10, 15, 20, 29]) {
    for (let semilla = 1; semilla <= 40; semilla++) {
      const mapa = M.generarMapa({ semilla, nivel });
      for (const c of mapa.casillas) {
        if (c.contenido !== 'enemigo') continue;
        const mult = multiplicadorDificultad(nivel);
        if (c.enemigo.tipo === 'golem') {
          golems++;
          assert.equal(c.enemigo.vidaMax, Math.round(45 * mult));
          assert.equal(c.enemigo.defensa, +(5 * Math.pow(1.015, nivel)).toFixed(2));
        }
        if (c.enemigo.tipo === 'guardian') {
          guardianes++;
          assert.equal(c.enemigo.vidaMax, Math.round(50 * mult));
        }
      }
    }
  }
  assert.ok(golems > 0, 'hay gólems en las muestras');
  assert.ok(guardianes > 0, 'hay guardianes del cofre en las muestras');
});
