import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as J from '../src/juego.js';
import { vecinosIdx } from '../src/hex.js';
import { opcionesNivel, etiquetaNivel } from '../src/niveles.js';
import { NOMBRES } from '../src/nombres.js';

function almacenMemoria() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
}

test('hay 100 nombres distintos por género y las listas no se mezclan', () => {
  assert.equal(new Set(NOMBRES.masculino).size, 100);
  assert.equal(new Set(NOMBRES.femenino).size, 100);
  assert.ok(!NOMBRES.masculino.some(n => NOMBRES.femenino.includes(n)));
});

test('una expedición empieza con 24 turnos', () => {
  const p = J.nuevaPartida({ nombre: 'Aldric', genero: 'masculino', raza: 'humano' });
  const e = J.iniciarExpedicion(p, 0, 11);
  assert.equal(e.turnos, 24);
});

test('la elección de nivel sigue las decisiones del equipo', () => {
  assert.deepEqual(opcionesNivel({ referencia: -1, trasFracaso: false }).map(o => etiquetaNivel(o.n)), ['A1']);
  assert.deepEqual(opcionesNivel({ referencia: 0, trasFracaso: false }).map(o => etiquetaNivel(o.n)), ['A2', 'A1']);
  assert.deepEqual(opcionesNivel({ referencia: 6, trasFracaso: false }).map(o => etiquetaNivel(o.n)), ['B3', 'B1']);
  assert.deepEqual(opcionesNivel({ referencia: 9, trasFracaso: false }).map(o => etiquetaNivel(o.n)), ['C1', 'B4']);
  assert.deepEqual(opcionesNivel({ referencia: 5, trasFracaso: true }).map(o => etiquetaNivel(o.n)), ['B1']);
});

test('no extraer quita el 50 % de la vida máxima y vuelve al nivel 1 de la letra', () => {
  const p = J.nuevaPartida({ nombre: 'Aldric', genero: 'masculino', raza: 'humano' });
  p.progreso = { referencia: 7, trasFracaso: false }; // superado B3, opciones B4 y B2
  J.iniciarExpedicion(p, 8, 5); // B4
  const vida = p.heroe.vida;
  J.abandonarExpedicion(p);
  assert.equal(p.resultado.motivo, 'abandono');
  assert.deepEqual(J.opcionesExpedicion(p).map(o => etiquetaNivel(o.n)), ['B1']);
  // pierde 50 y recupera el 10 % al volver al Refugio
  assert.equal(p.heroe.vida, vida - 50 + 10);
  assert.equal(p.perdida, false);
});

test('si la penalización deja la vida en 0, se pierde la partida', () => {
  const p = J.nuevaPartida({ nombre: 'Aldric', genero: 'masculino', raza: 'humano' });
  J.iniciarExpedicion(p, 0, 5);
  p.heroe.vida = 50;
  J.abandonarExpedicion(p);
  assert.equal(p.perdida, true);
  assert.equal(p.heroe.vida, 0);
});

test('la vista previa de una casilla no adyacente no es válida y cancelar no gasta turnos', () => {
  const p = J.nuevaPartida({ nombre: 'Aldric', genero: 'masculino', raza: 'humano' });
  const e = J.iniciarExpedicion(p, 0, 9);
  const lejos = e.mapa.extracciones.superior;
  assert.equal(J.vistaPrevia(p, lejos).valido, false);
  const ady = vecinosIdx(e.pos)[0];
  J.vistaPrevia(p, ady);
  assert.equal(e.turnos, 24);
});

test('la partida se guarda y se recupera a mitad de expedición (y tolera almacenamiento bloqueado)', () => {
  const st = almacenMemoria();
  const p = J.nuevaPartida({ nombre: 'Brynna', genero: 'femenino', raza: 'elfo' });
  const e = J.iniciarExpedicion(p, 0, 21);
  e.turnos = 17;
  assert.ok(J.guardar(p, st));
  const q = J.cargar(st);
  assert.equal(q.heroe.nombre, 'Brynna');
  assert.equal(q.expedicion.turnos, 17);
  assert.equal(q.expedicion.pos, e.pos);
  assert.deepEqual(q.expedicion.mapa.extracciones, e.mapa.extracciones);

  // Compatibilidad con guardado anterior sin mapa.caminos
  const crudo = JSON.parse(J.serializar(p));
  delete crudo.expedicion.mapa.caminos;
  const qLegado = J.deserializar(JSON.stringify(crudo));
  assert.equal(qLegado.expedicion.mapa.caminos.length, 1);

  // Almacenamiento bloqueado (p. ej. file:// restringido) no rompe la sesión
  const bloqueado = {
    getItem() { throw new Error('SecurityError'); },
    setItem() { throw new Error('SecurityError'); },
    removeItem() { throw new Error('SecurityError'); },
  };
  assert.equal(J.guardar(p, bloqueado), false);
  assert.equal(J.cargar(bloqueado), null);
  assert.doesNotThrow(() => J.borrarGuardado(bloqueado));
  assert.deepEqual(J.leerHeroesPerdidos(bloqueado), []);
});

test('se puede llegar a la extracción superior y completar la expedición', () => {
  const p = J.nuevaPartida({ nombre: 'Aldric', genero: 'masculino', raza: 'humano' });
  const e = J.iniciarExpedicion(p, 0, 4);
  // Recorrido automático: avanza hacia la extracción superior evitando enemigos si puede.
  let pasos = 0;
  while (p.expedicion && pasos++ < 80) {
    const ex = p.expedicion;
    if (ex.combate) { J.accionCombate(p, 'atacar'); continue; }
    const objetivo = ex.mapa.extracciones.superior;
    const opciones = vecinosIdx(ex.pos)
      .map(i => ({ i, pv: J.vistaPrevia(p, i) }))
      .filter(o => o.pv.valido && ['mover', 'extraer', 'talar', 'cofre'].includes(o.pv.accion))
      .sort((a, b) => Math.abs(Math.floor(a.i / 12) - 0) - Math.abs(Math.floor(b.i / 12) - 0) || Math.abs(a.i - objetivo) - Math.abs(b.i - objetivo));
    const extraer = opciones.find(o => o.pv.accion === 'extraer');
    if (extraer) { J.ejecutar(p, extraer.i); break; }
    const siguiente = opciones.find(o => o.pv.accion !== 'talar' && Math.floor(o.i / 12) < Math.floor(ex.pos / 12)) || opciones[0];
    if (!siguiente) break;
    J.ejecutar(p, siguiente.i);
    p.heroe.vida = Math.max(p.heroe.vida, 1);
  }
  assert.ok(p.resultado, 'la expedición termina');
});

test('las extracciones empiezan selladas y se abren al derrotar los enemigos exigidos (secciones 20, 21 y 23)', () => {
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5, 8, 9, 10, 13, 14, 15, 18, 19, 20, 24, 29].map(J.enemigosBaseParaAbrir),
    [1, 1, 2, 2, 3, 2, 2, 3,  2,  2,  3,  2,  2,  3,  2,  3,  3]
  );
  const p = J.nuevaPartida({ nombre: 'Aldric', genero: 'masculino', raza: 'humano' });
  const e = J.iniciarExpedicion(p, 0, 4);
  assert.equal(J.enemigosParaAbrir(e), 1);
  assert.equal(J.extraccionSellada(e), true);
  const salida = e.mapa.extracciones.superior;
  e.pos = vecinosIdx(salida).find(v => !['montana', 'rio'].includes(e.mapa.casillas[v].terreno) && e.mapa.casillas[v].contenido !== 'enemigo');
  const turnos = e.turnos;
  const pv = J.vistaPrevia(p, salida);
  assert.equal(pv.valido, false);
  assert.match(pv.texto, /sellada/);
  J.ejecutar(p, salida);
  assert.equal(p.expedicion.turnos, turnos);
  assert.equal(p.expedicion.pos, e.pos);
  assert.equal(p.resultado, null);
  e.enemigosDerrotados = 1;
  assert.equal(J.extraccionSellada(e), false);
  assert.equal(J.vistaPrevia(p, salida).accion, 'extraer');
  J.ejecutar(p, salida);
  assert.equal(p.resultado.motivo, 'extraida');
});

test('la curación del río disminuye un 25 % de su valor inicial en cada uso repetido', () => {
  const p = J.nuevaPartida({ nombre: 'Aldric', genero: 'masculino', raza: 'humano' });
  const e = J.iniciarExpedicion(p, 0, 4);
  const rio = e.mapa.casillas.find(c => c.terreno === 'rio' && vecinosIdx(c.i).some(v => ['vacia', 'colina', 'camino'].includes(e.mapa.casillas[v].terreno) && !e.mapa.casillas[v].contenido && !J.esExtraccion(e, v)));
  e.pos = vecinosIdx(rio.i).find(v => ['vacia', 'colina', 'camino'].includes(e.mapa.casillas[v].terreno) && !e.mapa.casillas[v].contenido && !J.esExtraccion(e, v));
  e.turnos = 24;
  const vidas = [];
  for (let k = 0; k < 6; k++) {
    p.heroe.vida = 20;
    J.ejecutar(p, rio.i);
    vidas.push(p.heroe.vida);
  }
  assert.deepEqual(vidas, [28, 26, 24, 22, 20, 20]);
});

test('los turnos base aumentan desde la región B y D según las secciones 21 y 23', () => {
  assert.deepEqual(
    [0, 4, 5, 9, 10, 14, 15, 19, 20, 24, 25, 29, 30, 59].map(J.turnosBaseDe),
    [24, 24, 26, 26, 28, 28, 32, 32, 34, 34, 36, 36, 36, 36]
  );
  const p = J.nuevaPartida({ nombre: 'Aldric', genero: 'masculino', raza: 'humano' });
  assert.equal(J.turnosExpedicion(p, 0, null, null), 24);
  assert.equal(J.turnosExpedicion(p, 5, null, null), 26);
  assert.equal(J.turnosExpedicion(p, 10, null, 'tormenta'), 26);
  assert.equal(J.turnosExpedicion(p, 15, null, null), 32);
  assert.equal(J.turnosExpedicion(p, 20, null, null), 34);
  assert.equal(J.turnosExpedicion(p, 25, null, null), 36);
});
