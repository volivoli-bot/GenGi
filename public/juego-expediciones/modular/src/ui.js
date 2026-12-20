import * as J from './juego.js';
import { COLS, ROWS, vecinosIdx, distancia } from './hex.js';
import { RAZAS, STATS, OBJETOS, RANURAS, NOMBRE_RANURA, RAREZAS, SOPAS, MEJORAS_REFUGIO, NOMBRE_TERRENO } from './datos.js';
import { etiquetaNivel, esNivel5, regionDe } from './niveles.js';
import { NOMBRE_EDIFICIO, SORPRESAS } from './mapa.js';
import * as G from './graficos.js';

// Usa las piezas de conexión de assets/regiones/{id}/conexiones para caminos y ríos.
// Con false se usa la casilla fija camino.png / rio.png.
const USAR_CONEXIONES = true;
const reducirMov = window.matchMedia?.('(prefers-reduced-motion: reduce)');
const ico = (id, extra = '') => { const r = G.rutaIcono(id); return r ? `<img class="ico" src="${r}" alt="" ${extra}>` : ''; };

const app = document.getElementById('app');
const ui = {
  pantalla: 'inicio',
  pestana: 'refugio',
  genero: 'masculino',
  nombre: '',
  nombreGenerado: false,
  partida: J.cargar(),
  previa: null,
  hoja: null,
  seleccion: null,
  zoom: 1,
  desplX: 0,
  desplY: 0,
  aviso: '',
  puntosProv: {},
  confirmarNueva: false,
  confirmarBorrado: false,
  cartelSorpresa: false,
};
if (ui.partida) ui.pantalla = ui.partida.perdida ? 'fin' : ui.partida.expedicion ? 'expedicion' : ui.partida.resultado ? 'resultado' : 'refugio';
if (ui.partida?.expedicion?.mapa.sorpresa) ui.cartelSorpresa = false;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function guardar() {
  if (!ui.partida) return;
  if (ui.partida.perdida) { J.borrarGuardado(); return; }
  J.guardar(ui.partida);
}

function barraVida(actual, max) {
  const pct = Math.max(0, Math.min(100, (actual / max) * 100));
  return `<div class="barra vida ${pct <= 50 ? 'baja' : ''}" role="img" aria-label="Vida ${actual} de ${max}"><div style="width:${pct}%"></div></div>
  <div class="sec">${ico('vida')} Vida ${Math.max(0, Math.round(actual))} / ${max}</div>
  ${pct <= 50 ? '<div class="aviso">Si tu vida llega a 0, perderás la partida.</div>' : ''}`;
}

function render() {
  const p = ui.partida;
  let html = '';
  if (ui.pantalla === 'inicio') html = vistaInicio();
  else if (ui.pantalla === 'raza') html = vistaRaza();
  else if (ui.pantalla === 'fin') html = vistaFin();
  else if (ui.pantalla === 'resultado') html = vistaResultado();
  else if (ui.pantalla === 'expedicion' && p?.expedicion) html = vistaExpedicion();
  else html = vistaRefugio();
  app.innerHTML = html;
  if (ui.pantalla === 'expedicion' && p?.expedicion) dibujarMapa();
}

// ---------- Inicio ----------
function vistaInicio() {
  const hay = ui.partida && !ui.partida.perdida;
  const perdidos = J.leerHeroesPerdidos();
  return `<div class="pantalla">
    <h1>Mini-expediciones</h1>
    <p class="sec" style="text-align:center">Prototipo local. Guía a tu héroe por el mapa y consigue extraer antes de quedarte sin turnos.</p>
    ${hay ? `<div class="panel"><button class="principal" style="width:100%" data-a="continuar">Continuar con ${esc(ui.partida.heroe.nombre)}</button>
      ${ui.confirmarNueva ? `<p class="aviso">Una nueva partida sustituye a la actual.</p><div class="fila"><button class="peligro" data-a="nueva-si">Sí, empezar de nuevo</button><button data-a="nueva-no">Cancelar</button></div>` : `<button style="width:100%;margin-top:8px" data-a="nueva">Nueva partida</button>`}</div>` : ''}
    ${!hay || ui.creando ? `<div class="panel">
      <h2>Nuevo héroe</h2>
      <div class="fila" role="group" aria-label="Género">
        <button class="${ui.genero === 'masculino' ? 'sel' : ''}" data-a="genero" data-v="masculino" aria-pressed="${ui.genero === 'masculino'}">♂ Masculino ${ui.genero === 'masculino' ? '✓' : ''}</button>
        <button class="${ui.genero === 'femenino' ? 'sel' : ''}" data-a="genero" data-v="femenino" aria-pressed="${ui.genero === 'femenino'}">♀ Femenino ${ui.genero === 'femenino' ? '✓' : ''}</button>
      </div>
      <label for="nombre" style="display:block;margin:12px 0 4px">Nombre</label>
      <div class="fila" style="flex-wrap:nowrap">
        <input id="nombre" type="text" maxlength="16" value="${esc(ui.nombre)}" placeholder="Escribe un nombre" class="${ui.errorNombre ? 'invalido' : ''}" style="flex:1">
        <button data-a="dado" aria-label="Nombre al azar" style="flex:0 0 auto">🎲 Al azar</button>
      </div>
      ${ui.errorNombre ? `<div class="aviso">${esc(ui.errorNombre)}</div>` : '<div class="sec">De 1 a 16 letras. Se permiten espacios, apóstrofos y guiones.</div>'}
      <div class="tarjeta" style="margin:12px 0;text-align:center">❓<br>La raza se decide al azar al empezar</div>
      <button class="principal" style="width:100%" data-a="comenzar">Comenzar</button>
    </div>` : ''}
    ${perdidos.length ? `<div class="panel"><h3>Héroes perdidos</h3>${perdidos.slice().reverse().slice(0, 8).map(h => `<div>${esc(h.nombre)} (${esc(h.raza)}): llegó a ${esc(h.regionMasLejana)}. ${esc(h.causa)}.</div>`).join('')}<div class="sec">Este registro no da ventajas.</div></div>` : ''}
  </div>`;
}

function vistaRaza() {
  const h = ui.partida.heroe;
  const r = RAZAS[h.raza];
  return `<div class="pantalla"><div class="panel" style="text-align:center;border-color:${r.color}">
    <div class="retrato" style="margin:0 auto 8px;border-color:${r.color}">${iconoRaza(h.raza)}</div>
    <h2>${esc(h.nombre)}</h2>
    <p>Raza: <b style="color:${r.color}">${r.nombre}</b></p>
    <p class="sec">${r.rasgo}</p>
    <div class="tarjetas">${Object.entries(STATS).map(([k, s]) => `<div class="tarjeta">${s.nombre}<b>${h.stats[k]}</b></div>`).join('')}</div>
    <button class="principal" style="width:100%;margin-top:12px" data-a="ir-refugio">Ir al Refugio</button>
  </div></div>`;
}

function iconoRaza(r, genero = ui.partida?.heroe?.genero || 'masculino') {
  const ruta = G.rutaRetrato(r, genero);
  return ruta ? `<img src="${ruta}" alt="Retrato ${esc(RAZAS[r]?.nombre || r)} ${esc(genero)}">` : ({ humano: '🧑', elfo: '🧝', angel: '😇', demonio: '😈' }[r] || '🧑');
}

// ---------- Refugio ----------
function pestanas() {
  const t = [['refugio', ico('refugio'), 'Refugio'], ['inventario', ico('inventario'), 'Inventario'], ['nivel', ico('nivel'), 'Nivel'], ['estadisticas', ico('estadisticas'), 'Estadísticas']];
  return `<nav class="pestanas">${t.map(([id, ic, n]) => `<button class="${ui.pestana === id ? 'activa' : ''}" data-a="pestana" data-v="${id}"><span>${ic}</span>${n}</button>`).join('')}</nav>`;
}

function cabecera() {
  const h = ui.partida.heroe;
  const r = RAZAS[h.raza];
  const nec = J.xpNecesaria(h.nivel);
  return `<div class="panel">
    <div class="cabecera">
      <div class="retrato" style="border-color:${r.color}">${iconoRaza(h.raza)}</div>
      <div style="flex:1"><b style="font-size:18px">${esc(h.nombre)}</b><div class="sec">${r.nombre} · Nivel ${h.nivel}</div>
      <div class="barra xp"><div style="width:${Math.min(100, h.xp / nec * 100)}%"></div></div><div class="sec">XP ${h.xp} / ${nec}</div></div>
    </div>
    <div style="margin-top:8px">${barraVida(h.vida, J.vidaMaxima(ui.partida))}</div>
    ${ui.partida.sopaActiva ? `<div>${ico('sopa')} Sopa preparada: ${SOPAS[ui.partida.sopaActiva].nombre} (${SOPAS[ui.partida.sopaActiva].bonus})</div>` : ''}
  </div>`;
}

function vistaRefugio() {
  const p = ui.partida;
  let cuerpo = '';
  if (ui.pestana === 'refugio') cuerpo = tabRefugio();
  if (ui.pestana === 'inventario') cuerpo = tabInventario();
  if (ui.pestana === 'nivel') cuerpo = tabNivel();
  if (ui.pestana === 'estadisticas') cuerpo = tabEstadisticas();
  return `<div class="pantalla">${cabecera()}${ui.aviso ? `<div class="panel">${esc(ui.aviso)}</div>` : ''}${cuerpo}</div>${pestanas()}${ui.hoja ? hojaRefugio() : ''}`;
}

function ilustracionRefugio(n) { return ['🔥 Hoguera', '🔥⛺ Hoguera cubierta', '🛖 Cabaña', '🏠🍲 Casa con cocina'][n]; }

function tabRefugio() {
  const p = ui.partida;
  const h = p.heroe;
  const carga = J.cargaDe(h.inventario);
  const prog = p.progreso;
  const ultimo = p.estadisticas.mejorNivel;
  return `
  <div class="panel" style="text-align:center;font-size:30px">${ilustracionRefugio(p.refugio.nivel)}<div class="sec" style="font-size:14px">Refugio, mejora ${p.refugio.nivel} de 3</div></div>
  <div class="tarjetas">
    <div class="tarjeta">Turnos por expedición<b>${J.turnosExpedicion(p, 0, p.sopaActiva, null)}</b></div>
    <div class="tarjeta">Carga<b>${carga} / ${h.stats.capacidad}</b></div>
    <div class="tarjeta">Mejor nivel superado<b>${ultimo >= 0 ? etiquetaNivel(ultimo) : '—'}</b></div>
    <div class="tarjeta">Próxima región<b>${regionDe(J.opcionesExpedicion(p)[0].n).nombre}</b></div>
  </div>
  ${prog.trasFracaso ? `<div class="panel aviso">Tras el fracaso, la siguiente expedición es ${etiquetaNivel(prog.referencia)}.</div>` : ''}
  <button class="principal" style="min-height:60px;font-size:19px" data-a="lanzar">Lanzar expedición</button>
  <div class="fila">
    <button data-a="hoja" data-v="descanso">💤 Descansar</button>
    <button data-a="hoja" data-v="cocina">🥣 Cocina</button>
    <button data-a="hoja" data-v="mejora">🔨 Mejorar Refugio</button>
  </div>`;
}

function hojaRefugio() {
  const p = ui.partida;
  const h = p.heroe;
  const max = J.vidaMaxima(p);
  let contenido = '';
  if (ui.hoja === 'nivel') {
    const ops = J.opcionesExpedicion(p);
    contenido = `<h3>Elige el nivel de la expedición</h3>
      ${h.vida <= max * J.REGLAS.perdidaVidaSinExtraer ? '<p class="aviso">Si no extraes, tu vida llegará a 0 y perderás la partida.</p>' : ''}
      ${ops.map(o => `<button class="opcion ${o.tipo}" data-a="empezar" data-v="${o.n}">
        <b style="font-size:20px">${etiquetaNivel(o.n)}</b> · ${esc(o.texto)}<br>
        <span class="sec">${regionDe(o.n).nombre} · Dificultad ${'◆'.repeat((o.n % 5) + 1)}${esNivel5(o.n) ? ' · ❓ Dificultad desconocida' : ''}</span></button>`).join('')}
      <button style="width:100%" data-a="cerrar-hoja">Cancelar</button>`;
  } else if (ui.hoja === 'descanso') {
    const rec = J.recuperacionRefugio(p);
    contenido = `<h3>Descansar</h3><p>Recuperas el ${Math.round(rec * 100)} % de la vida máxima. Vida: ${h.vida} / ${max}.</p>
      <p class="sec">Puedes descansar una vez cada vez que vuelves de una expedición.</p>
      <div class="acciones"><button class="principal" data-a="descansar" ${p.refugio.descansoDisponible ? '' : 'disabled'}>Descansar</button><button data-a="cerrar-hoja">Cerrar</button></div>`;
  } else if (ui.hoja === 'cocina') {
    contenido = `<h3>Cocina</h3><p class="sec">Solo puede haber una sopa activa para la siguiente expedición.</p>` +
      Object.entries(SOPAS).map(([id, s]) => {
        const falta = Object.entries(s.ingredientes).some(([i, n]) => J.cantidad(p.almacen, i) < n);
        return `<div class="tarjeta" style="margin-bottom:8px;${falta ? 'opacity:.6' : ''}"><b>${s.nombre}</b>
          ${Object.entries(s.ingredientes).map(([i, n]) => `<span class="${J.cantidad(p.almacen, i) < n ? 'aviso' : ''}">${OBJETOS[i].nombre} ${J.cantidad(p.almacen, i)}/${n}</span>`).join(' · ')}<br>
          <span class="sec">Recupera ${Math.round(s.cura * 100)} % de vida · ${s.bonus}</span><br>
          <button data-a="cocinar" data-v="${id}" ${falta || p.sopaActiva ? 'disabled' : ''}>Preparar</button></div>`;
      }).join('') + `<button style="width:100%" data-a="cerrar-hoja">Cerrar</button>`;
  } else if (ui.hoja === 'mejora') {
    const sig = MEJORAS_REFUGIO[p.refugio.nivel];
    contenido = `<h3>Mejorar Refugio</h3><p>Nivel actual: ${p.refugio.nivel}. Al volver de una expedición recuperas el ${Math.round(J.recuperacionRefugio(p) * 100)} % de la vida máxima.</p>`;
    if (sig) {
      const falta = Object.entries(sig.coste).some(([i, n]) => J.cantidad(p.almacen, i) < n);
      contenido += `<div class="tarjeta"><b>${sig.nombre}</b><br>Recupera el ${Math.round(sig.recuperacion * 100)} % de la vida máxima al volver.<br>
        ${Object.entries(sig.coste).map(([i, n]) => `<span class="${J.cantidad(p.almacen, i) < n ? 'aviso' : ''}">${OBJETOS[i].nombre} ${J.cantidad(p.almacen, i)}/${n}</span>`).join(' · ')}<br>
        <button class="principal" data-a="mejorar" ${falta ? 'disabled' : ''}>Construir</button></div>`;
    } else contenido += '<p>El Refugio está al máximo.</p>';
    contenido += `<button style="width:100%;margin-top:8px" data-a="cerrar-hoja">Cerrar</button>`;
  } else if (ui.hoja === 'objeto') {
    contenido = detalleObjeto();
  }
  return `<div class="fondo-modal" data-a="cerrar-hoja"></div><div class="hoja" role="dialog">${contenido}</div>`;
}

function listaObjetos(inv, origen) {
  if (!inv.length) return '<p class="sec">Vacío.</p>';
  return `<div class="rejilla">${inv.map(it => {
    const color = it.equipo ? RAREZAS[it.equipo.rareza].color : (OBJETOS[it.id]?.rareza === 'raro' ? RAREZAS.raro.color : RAREZAS.comun.color);
    const ic = it.equipo ? ({ arma: '🗡', armadura: '🛡', yelmo: '⛑', botas: '🥾', amuleto: '📿', anillo: '💍' }[it.equipo.ranura]) : ({ pocion: '🧪', racion: '🍖', antorcha: '🔥', madera: '🪵', mineral: '⛏', gema: '💎', hierbas: '🌿', pescado: '🐟', monedas: '🪙' }[it.id] || '▪');
    return `<button class="obj" style="border-color:${color}" data-a="objeto" data-v="${esc(it.id)}" data-o="${origen}">${ic}<span>${esc(J.nombreObjeto(it))}</span>${it.equipo ? '' : `<span>×${it.cantidad}</span>`}</button>`;
  }).join('')}</div>`;
}

function tabInventario() {
  const p = ui.partida;
  const h = p.heroe;
  const carga = J.cargaDe(h.inventario);
  return `<div class="panel"><h3>Carga ${carga} / ${h.stats.capacidad}</h3>
    ${carga > h.stats.capacidad ? `<div class="aviso">Sobrecarga: −${Math.min(6, Math.ceil((carga - h.stats.capacidad) / 2))} turnos</div>` : ''}
    <h3 style="margin-top:10px">Equipo</h3>
    <div class="rejilla" style="grid-template-columns:repeat(3,1fr)">${RANURAS.map(r => {
      const e = h.equipo[r];
      return `<button class="obj" style="border-color:${e ? RAREZAS[e.rareza].color : '#5a4a36'}" data-a="desequipar" data-v="${r}" ${e ? '' : 'disabled'}><span class="sec">${NOMBRE_RANURA[r]}</span>${e ? esc(e.nombre) : '—'}</button>`;
    }).join('')}</div>
    <h3 style="margin-top:10px">Mochila</h3>
    ${h.inventario.length ? listaObjetos(h.inventario, 'mochila') : '<p class="sec">Aún no llevas objetos en la mochila.</p>'}
    <h3 style="margin-top:10px">Almacén del Refugio</h3>
    ${p.almacen.length ? listaObjetos(p.almacen, 'almacen') : '<p class="sec">Aún no tienes objetos. Sal de expedición para conseguir botín.</p>'}
  </div>`;
}

function detalleObjeto() {
  const p = ui.partida;
  const { id, origen } = ui.seleccion;
  const inv = origen === 'almacen' ? p.almacen : p.heroe.inventario;
  const it = inv.find(x => x.id === id);
  if (!it) return '<button data-a="cerrar-hoja">Cerrar</button>';
  let desc = '';
  if (it.equipo) {
    const e = it.equipo;
    desc = `${NOMBRE_RANURA[e.ranura]} · ${RAREZAS[e.rareza].nombre}<br>${[e.ataque && `Ataque +${e.ataque}`, e.defensa && `Defensa +${e.defensa}`, e.vida && `Vida +${e.vida}`].filter(Boolean).join(', ')}`;
  } else desc = OBJETOS[it.id]?.descripcion || `Tipo: ${OBJETOS[it.id]?.tipo || ''}. Cantidad: ${it.cantidad}.`;
  const botones = [];
  if (it.equipo && origen === 'mochila') botones.push(`<button class="principal" data-a="equipar" data-v="${esc(id)}">Equipar</button>`);
  if (!it.equipo && ['pocion', 'racion'].includes(it.id) && origen === 'mochila') botones.push(`<button data-a="usar" data-v="${esc(id)}">Usar</button>`);
  if (origen === 'mochila') botones.push(`<button data-a="al-almacen" data-v="${esc(id)}">Guardar en el almacén</button>`);
  if (origen === 'almacen') botones.push(`<button data-a="a-mochila" data-v="${esc(id)}">Llevar en la mochila</button>`);
  botones.push(`<button class="peligro" data-a="descartar" data-v="${esc(id)}">Descartar</button>`);
  return `<h3>${esc(J.nombreObjeto(it))}</h3><p>${desc}</p><div class="acciones" style="flex-wrap:wrap">${botones.join('')}</div><button style="width:100%;margin-top:8px" data-a="cerrar-hoja">Cerrar</button>`;
}

function tabNivel() {
  const p = ui.partida;
  const h = p.heroe;
  const prov = ui.puntosProv;
  const gastados = Object.entries(prov).reduce((a, [k, n]) => a + n * STATS[k].coste, 0);
  const nec = J.xpNecesaria(h.nivel);
  return `<div class="panel"><h3>Nivel ${h.nivel}</h3>
    <div class="barra xp"><div style="width:${Math.min(100, h.xp / nec * 100)}%"></div></div><div class="sec">XP ${h.xp} / ${nec}</div>
    <p>Puntos por repartir: <b>${h.puntos - gastados}</b></p>
    <div class="lista-stats">${Object.entries(STATS).map(([k, s]) => {
      const extra = prov[k] || 0;
      const valor = h.stats[k] + extra * (k === 'vida' ? 8 : 1);
      return `<div class="stat"><div><b>${s.nombre}</b><div class="sec">${s.efecto}</div></div>
        <div class="${extra ? 'pendiente' : ''}" style="font-size:18px">${valor}</div>
        <div class="stat-botones">${h.puntos > 0 ? `<button data-a="punto-" data-v="${k}" ${extra ? '' : 'disabled'} aria-label="Quitar punto de ${s.nombre}">−</button><button data-a="punto+" data-v="${k}" ${h.puntos - gastados < s.coste || (k === 'vision' && valor >= 5) ? 'disabled' : ''} aria-label="Añadir punto a ${s.nombre}">+</button>` : ''}</div></div>`;
    }).join('')}</div>
    ${h.puntos > 0 ? `<div class="fila" style="margin-top:10px"><button data-a="deshacer">Deshacer</button><button class="principal" data-a="confirmar-puntos" ${gastados ? '' : 'disabled'}>Confirmar</button></div>` : '<p class="sec">Sube de nivel para conseguir puntos.</p>'}
  </div>`;
}

function tabEstadisticas() {
  const st = ui.partida.estadisticas;
  const pct = st.expediciones ? Math.round(st.extracciones / st.expediciones * 100) : 0;
  const perdidos = J.leerHeroesPerdidos();
  return `<div class="panel"><h3>Total</h3>
    <div class="tarjetas">
      <div class="tarjeta">Expediciones<b>${st.expediciones}</b></div>
      <div class="tarjeta">Extracciones<b>${st.extracciones}</b></div>
      <div class="tarjeta">Fracasos<b>${st.fracasos}</b></div>
      <div class="tarjeta">Éxito<b>${pct} %</b></div>
      <div class="tarjeta">Mayor nivel superado<b>${st.mejorNivel >= 0 ? etiquetaNivel(st.mejorNivel) : '—'}</b></div>
      <div class="tarjeta">Turnos por expedición<b>${st.expediciones ? (st.turnosUsados / st.expediciones).toFixed(1) : '—'}</b></div>
      <div class="tarjeta">Enemigos derrotados<b>${st.enemigosDerrotados}</b></div>
      <div class="tarjeta">Cofres abiertos<b>${st.cofresAbiertos}</b></div>
      <div class="tarjeta">Objetos recogidos<b>${st.objetosRecogidos}</b></div>
      <div class="tarjeta">Héroes perdidos<b>${perdidos.length}</b></div>
    </div>
    <h3 style="margin-top:12px">Últimas expediciones</h3>
    ${st.ultimas.length ? `<div class="hist">${st.ultimas.map(u => `<div title="${u.nivel}" style="background:${u.exito ? 'var(--cura)' : 'var(--peligro)'}"></div>`).join('')}</div><div class="sec">${st.ultimas.map(u => `${u.nivel}${u.exito ? '✓' : '✗'}`).join(' · ')}</div>` : '<p class="sec">Todavía no hay expediciones.</p>'}
  </div>`;
}

function vistaResultado() {
  const r = ui.partida.resultado;
  const exito = r.motivo === 'extraida';
  return `<div class="pantalla"><div class="panel">
    <h2 style="color:${exito ? 'var(--cura)' : 'var(--peligro)'}">${exito ? 'Extracción lograda' : 'Expedición fallida'}</h2>
    <p>Nivel ${esc(r.nivel)} · Turnos usados: ${r.turnosUsados}</p>
    ${r.mensajes.map(m => `<p>${esc(m)}</p>`).join('')}
    <p>Experiencia: ${r.xp}</p>
    ${r.botin.length ? `<p>Botín: ${r.botin.map(esc).join(', ')}</p>` : ''}
    <div style="margin-top:8px">${barraVida(ui.partida.heroe.vida, J.vidaMaxima(ui.partida))}</div>
    <button class="principal" style="width:100%;margin-top:12px" data-a="volver-refugio">Volver al Refugio</button>
  </div></div>`;
}

function vistaFin() {
  const p = ui.partida;
  const r = p?.resultado;
  return `<div class="pantalla"><div class="panel" style="border-color:var(--peligro)">
    <h2 style="color:var(--peligro)">Fin de la partida</h2>
    <p>${esc(p.heroe.nombre)} se ha perdido. ${esc(r?.causa || '')}.</p>
    ${r ? r.mensajes.map(m => `<p>${esc(m)}</p>`).join('') : ''}
    <p class="sec">Expediciones: ${p.estadisticas.expediciones} · Extracciones: ${p.estadisticas.extracciones} · Mejor nivel: ${p.estadisticas.mejorNivel >= 0 ? etiquetaNivel(p.estadisticas.mejorNivel) : '—'}</p>
    <p>Se pierden el héroe, su inventario y las mejoras del Refugio. Solo queda el registro de héroes perdidos.</p>
    ${ui.confirmarBorrado ? `<div class="fila"><button class="peligro" data-a="borrar-si">Borrar y crear otro héroe</button><button data-a="borrar-no">Cancelar</button></div>` : `<button class="principal" style="width:100%" data-a="borrar">Empezar con un héroe nuevo</button>`}
  </div></div>`;
}

// ---------- Expedición ----------
function vistaExpedicion() {
  const p = ui.partida;
  const e = p.expedicion;
  const max = J.vidaMaxima(p);
  const claseTurnos = e.turnos <= 3 ? 'rojo' : e.turnos <= 6 ? 'naranja' : '';
  const distSup = distancia(e.pos, e.mapa.extracciones.superior);
  const ultimos = e.mensajes.slice(-3);
  return `<div class="pantalla exp">
    <div class="exp-top">
      <div><b>${etiquetaNivel(e.nivel)}</b><div class="sec">${esc(e.mapa.region.nombre)}</div>${e.mapa.sorpresa ? `<button style="min-height:32px;padding:2px 8px;font-size:13px" data-a="sorpresa">${ico('sorpresa_' + e.mapa.sorpresa)} ${esc(SORPRESAS[e.mapa.sorpresa].nombre)}</button>` : ''}</div>
      <div class="turnos ${claseTurnos}">${ico('turnos')} Turnos: ${e.turnos} / ${e.turnosMax}</div>
      <button data-a="pausa" aria-label="Pausa">⏸</button>
      <div style="grid-column:1 / -1">${barraVida(p.heroe.vida, max)}</div>
      <div class="sec" style="grid-column:1 / -1">↑ Extracción superior a ${distSup} casillas${e.lateralDescubierta ? ` · Extracción lateral a ${distancia(e.pos, e.mapa.extracciones.lateral)}` : ''}</div>
      <div class="sec" style="grid-column:1 / -1">${J.extraccionSellada(e) ? `${ico('enemigo_derrotado')} 🔒 Extracción sellada: ${e.enemigosDerrotados} de ${J.enemigosParaAbrir(e)} enemigos derrotados` : `${ico('enemigo_derrotado')} 🔓 Extracciones abiertas: ya puedes extraer (${e.enemigosDerrotados} derrotados)`}</div>
    </div>
    <div class="exp-cuerpo">
      <div class="mapa-wrap" id="mapa-wrap">
        <canvas id="mapa" aria-label="Mapa de la expedición"></canvas>
        <div class="mapa-controles">
          <button data-a="zoom+" aria-label="Ampliar">＋</button>
          <button data-a="zoom-" aria-label="Reducir">－</button>
          <button data-a="centrar" aria-label="Centrar en el héroe">◎</button>
        </div>
      </div>
      <div class="exp-lateral">
        <div class="panel mensajes">${ultimos.map(m => `<div>${esc(m)}</div>`).join('') || '<span class="sec">Toca un hexágono adyacente resaltado.</span>'}</div>
        <div class="panel" style="margin-top:8px"><b>Botín de la expedición</b> <span class="sec">(se pierde si no extraes)</span>
          ${listaObjetos(e.botin, 'botin')}
          <div class="fila" style="margin-top:6px">
            ${J.cantidad(e.botin, 'pocion') + J.cantidad(p.heroe.inventario, 'pocion') > 0 ? '<button data-a="consumir" data-v="pocion">🧪 Usar poción</button>' : ''}
            ${J.cantidad(e.botin, 'antorcha') + J.cantidad(p.heroe.inventario, 'antorcha') > 0 ? '<button data-a="consumir" data-v="antorcha">🔥 Encender antorcha</button>' : ''}
          </div>
        </div>
        <div class="leyenda panel" style="margin-top:8px">${leyenda(e.mapa.region.id)}</div>
      </div>
    </div>
  </div>
  ${hojaExpedicion()}`;
}

function hojaExpedicion() {
  const p = ui.partida;
  const e = p.expedicion;
  if (ui.cartelSorpresa && e.mapa.sorpresa) {
    const s = SORPRESAS[e.mapa.sorpresa];
    return `<div class="fondo-modal"></div><div class="hoja" role="dialog"><h2>${ico('sorpresa_' + e.mapa.sorpresa, 'style="width:40px;height:40px"')} Nivel ${etiquetaNivel(e.nivel)}: ${esc(s.nombre)}</h2><p>${esc(s.texto)}</p><div class="acciones"><button class="principal" data-a="cerrar-sorpresa">Continuar</button></div></div>`;
  }
  if (ui.hoja === 'pausa') {
    return `<div class="fondo-modal"></div><div class="hoja" role="dialog"><h3>Pausa</h3><p class="sec">La partida se guarda automáticamente. Puedes cerrar el juego y continuar después.</p>
      <div class="acciones"><button data-a="cerrar-hoja">Seguir</button><button class="peligro" data-a="abandonar">Abandonar expedición</button></div>
      <p class="aviso">Abandonar cuenta como no extraer.</p></div>`;
  }
  if (e.combate) {
    const c = e.mapa.casillas[e.combate.casilla];
    const en = c.enemigo;
    const poc = J.cantidad(e.botin, 'pocion') + J.cantidad(p.heroe.inventario, 'pocion');
    const rac = J.cantidad(e.botin, 'racion') + J.cantidad(p.heroe.inventario, 'racion');
    return `<div class="hoja" role="dialog"><h3>Combate: ${esc(en.nombre)}</h3>
      <canvas id="combate-cv" class="combate-cv" aria-hidden="true"></canvas>
      <div class="barra"><div style="width:${Math.max(0, en.vida / en.vidaMax * 100)}%;background:var(--peligro)"></div></div>
      <div class="sec">Vida del enemigo ${Math.max(0, en.vida)} / ${en.vidaMax} · Tu vida ${Math.max(0, p.heroe.vida)} / ${J.vidaMaxima(p)}</div>
      <div class="registro">${e.combate.registro.slice(-5).map(esc).join('<br>')}</div>
      <div class="acciones"><button class="principal" data-a="combate" data-v="atacar">Atacar</button>
      <button data-a="combate" data-v="pocion" ${poc ? '' : 'disabled'}>Poción (${poc})</button>
      <button data-a="combate" data-v="racion" ${rac ? '' : 'disabled'}>Ración (${rac})</button>
      <button data-a="combate" data-v="huir">Huir</button></div></div>`;
  }
  if (ui.previa !== null) {
    const pv = J.vistaPrevia(p, ui.previa);
    if (!pv) return '';
    return `<div class="hoja" role="dialog"><h3>${esc(pv.titulo)}</h3><p>${esc(pv.texto)}</p><p class="sec">Coste: ${pv.coste} turno${pv.coste === 1 ? '' : 's'}</p>
      <div class="acciones">${pv.valido ? `<button class="principal" data-a="proceder">${esc(pv.boton || 'Proceder')}</button>` : ''}<button data-a="cancelar">Cancelar</button></div></div>`;
  }
  if (ui.avisoLejos) return `<div class="hoja" style="padding:8px 14px"><span class="sec">Demasiado lejos: solo puedes actuar sobre un hexágono adyacente.</span></div>`;
  return '';
}

function leyenda(id) {
  const R = G.region(id);
  const t = [['montana', 'Montaña'], ['colina', 'Colina'], ['camino', 'Camino'], ['rio', 'Río'], ['bosque', 'Bosque'], ['cofre_camino', 'Cofre'], ['edificio', 'Edificio'], ['extraccion_superior', 'Extracción']];
  return t.map(([k, n]) => `<span>${R ? `<img class="ico" src="${G.ruta(R.casillas[k])}" alt="">` : ''}${n}</span>`).join('') + `<span>${ico('enemigo_derrotado')}Enemigo</span>`;
}

// ---------- Animaciones ----------
const anim = { heroe: null, enemigos: new Map(), mov: null, muertes: [] };
const ahora = () => performance.now();
function fotograma(datos, estado) {
  const an = datos.animaciones;
  if (reducirMov?.matches) return { fila: an.reposo.fila, col: 0, fin: !!estado && estado.nombre !== 'reposo' };
  let nombre = estado?.nombre || 'reposo';
  let t = estado ? ahora() - estado.t0 : ahora();
  if (t < 0) { nombre = 'reposo'; t = ahora(); }
  const a = an[nombre] || an.reposo;
  let k = Math.floor(t / 1000 * a.fps);
  let fin = false;
  if (a.repite) k %= a.fotogramas; else if (k >= a.fotogramas) { k = a.fotogramas - 1; fin = true; }
  return { fila: a.fila, col: k, fin };
}
function dibujarSprite(ctx, datos, estado, x, y, tam, alfa = 1) {
  const hoja = datos && G.img(datos.hojaSprites);
  if (!hoja) return null;
  const f = fotograma(datos, estado);
  const fw = datos.tamanoFotograma.ancho, fh = datos.tamanoFotograma.alto;
  ctx.globalAlpha = alfa;
  ctx.drawImage(hoja, f.col * fw, f.fila * fh, fw, fh, x - tam / 2, y - tam * 0.85, tam, tam);
  ctx.globalAlpha = 1;
  return f;
}
let bucle = 0;
function bucleAnimacion() {
  bucle = 0;
  if (ui.pantalla !== 'expedicion' || !ui.partida?.expedicion) return;
  dibujarMapa();
}
function arrancarBucle() {
  if (bucle) return;
  if (reducirMov?.matches && !anim.mov && !anim.muertes.length) return;
  bucle = requestAnimationFrame(bucleAnimacion);
}
G.onImagenCargada(() => { if (ui.pantalla === 'expedicion' && ui.partida?.expedicion) dibujarMapa(); });

// Lado del hexágono (0 superior derecho … 5 superior izquierdo) según la dirección hacia la vecina.
const LADO_POR_ANGULO = (dx, dy) => ((Math.round(Math.atan2(dy, dx) * 180 / Math.PI / 60) + 1) % 6 + 6) % 6;

let geo = null;
function dibujarMapa() {
  const canvas = document.getElementById('mapa');
  if (!canvas) return;
  const p = ui.partida, e = p.expedicion;
  const wrap = document.getElementById('mapa-wrap');
  const anchoCss = wrap.clientWidth;
  const size = (anchoCss / (Math.sqrt(3) * (COLS + 0.5))) * ui.zoom;
  const w = Math.sqrt(3) * size;
  const altoCss = size * (1.5 * (ROWS - 1) + 2) * 1 + 4;
  const dpr = window.devicePixelRatio || 1;
  const visibleAlto = Math.min(altoCss, window.innerHeight * 0.68);
  if (canvas.width !== Math.round(anchoCss * dpr) || canvas.height !== Math.round(visibleAlto * dpr)) {
    canvas.width = Math.round(anchoCss * dpr);
    canvas.height = Math.round(visibleAlto * dpr);
    canvas.style.height = visibleAlto + 'px';
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#0B0D14';
  ctx.fillRect(0, 0, anchoCss, visibleAlto);

  const centro = (i) => {
    const q = i % COLS, r = Math.floor(i / COLS);
    return { x: w * (q + 0.5 * (r & 1)) + w / 2 + ui.desplX, y: size * 1.5 * r + size + 2 + ui.desplY };
  };
  if (!ui.manual && altoCss > visibleAlto) {
    const hy = size * 1.5 * Math.floor(e.pos / COLS) + size;
    ui.desplY = Math.min(0, Math.max(visibleAlto - altoCss, visibleAlto / 2 - hy));
  }
  if (ui.zoom === 1) ui.desplX = 0;
  geo = { size, w, centro, anchoCss, visibleAlto, altoCss };

  const visibles = new Set(e.visibles);
  const ady = new Set(vecinosIdx(e.pos));
  const R = G.region(e.mapa.region.id);
  const casilla = (clave) => R && G.img(R.casillas[clave]);
  const pieza = (tipo, k) => R?.conexiones?.[tipo] && G.img(R.conexiones[tipo][k]);
  const pintar = (im, x, y, alfa = 1) => { if (!im) return false; ctx.globalAlpha = alfa; ctx.drawImage(im, x - w / 2, y - size, w, size * 2); ctx.globalAlpha = 1; return true; };
  const hexPath = (x, y, s) => {
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = Math.PI / 180 * (60 * k - 90);
      const px = x + s * Math.cos(a), py = y + s * Math.sin(a);
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };
  const vacia = (c) => { const q = c.i % COLS, r = Math.floor(c.i / COLS); return 'vacia_' + ((q * 7 + r * 13) % 3 + 1); };
  const conecta = (v, tipo) => v.terreno === tipo || (tipo === 'camino' && (v.contenido === 'cofreCamino' || v.contenido === 'edificio'));
  const dibujarTerreno = (c, x, y) => {
    const t = c.terreno;
    if ((t === 'camino' || t === 'rio') && USAR_CONEXIONES && pieza(t, 'centro')) {
      pintar(pieza(t, 'centro'), x, y);
      for (const v of vecinosIdx(c.i)) {
        if (!conecta(e.mapa.casillas[v], t)) continue;
        const cv = centro(v);
        pintar(pieza(t, 'lado_' + LADO_POR_ANGULO(cv.x - x, cv.y - y)), x, y);
      }
      return true;
    }
    if (t === 'bosque') return pintar(casilla(c.talado ? 'bosque_talado' : 'bosque'), x, y);
    if (t === 'montana' || t === 'colina' || t === 'camino' || t === 'rio') return pintar(casilla(t), x, y);
    return pintar(casilla(vacia(c)), x, y);
  };

  const enemigosVistos = [];
  for (const c of e.mapa.casillas) {
    const { x, y } = centro(c.i);
    if (y < -size * 2 || y > visibleAlto + size * 2) continue;
    const vis = visibles.has(c.i);
    if (!c.visto && !vis) {
      if (!pintar(casilla('niebla'), x, y)) { hexPath(x, y, size - 1); ctx.fillStyle = '#0B0D14'; ctx.fill(); }
      continue;
    }
    if (!dibujarTerreno(c, x, y)) { hexPath(x, y, size - 1); ctx.fillStyle = '#3a4a3a'; ctx.fill(); }
    if (c.contenido === 'cofreCamino') pintar(casilla('cofre_camino'), x, y, c.abierto ? 0.4 : 1);
    if (c.contenido === 'cofreCentral') pintar(casilla('cofre_central'), x, y, c.abierto ? 0.4 : 1);
    if (c.contenido === 'edificio') pintar(casilla('edificio'), x, y, c.usado ? 0.5 : 1);
    if (c.contenido === 'enemigo' && c.enemigo) enemigosVistos.push(c);
    if (!vis) { hexPath(x, y, size - 1); ctx.fillStyle = 'rgba(40,40,52,.5)'; ctx.fill(); }
  }
  const sellada = J.extraccionSellada(e);
  const dibujarExtraccion = (i, clave, color) => {
    const { x, y } = centro(i);
    if (!pintar(casilla(clave + (sellada ? '_sellada' : '')), x, y)) {
      ctx.font = `${Math.max(10, size * 0.9)}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
      ctx.fillText(sellada ? '🔒' : '⛩', x, y + 1);
    }
    hexPath(x, y, size - 1);
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();
  };
  dibujarExtraccion(e.mapa.extracciones.superior, 'extraccion_superior', 'rgba(217,164,65,.9)');
  if (e.lateralDescubierta) dibujarExtraccion(e.mapa.extracciones.lateral, 'extraccion_lateral', 'rgba(70,200,180,.9)');

  for (const i of ady) {
    const { x, y } = centro(i);
    hexPath(x, y, size - 2);
    ctx.strokeStyle = ui.previa === i ? '#ffffff' : 'rgba(217,164,65,.95)';
    ctx.lineWidth = ui.previa === i ? 3 : 2;
    ctx.stroke();
  }

  // Cada fotograma se dibuja a 1,5 veces el ancho del hexágono (ancho = √3 · radio), como pidió Diseño.
  const tam = size * Math.sqrt(3) * 1.5;
  for (const c of enemigosVistos) {
    const { x, y } = centro(c.i);
    const d = G.datosEnemigo(c.enemigo.tipo);
    const est = anim.enemigos.get(c.i);
    const f = dibujarSprite(ctx, d, est, x, y + size * 0.55, tam, visibles.has(c.i) ? 1 : 0.6);
    if (f && est && f.fin) anim.enemigos.delete(c.i);
    if (!f) { ctx.font = `${size * 0.85}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#F1E6D0'; ctx.fillText('☠', x, y); }
  }
  // Enemigos derrotados: se muestra la muerte antes de quitarlos.
  anim.muertes = anim.muertes.filter(m => {
    const { x, y } = centro(m.i);
    const f = dibujarSprite(ctx, G.datosEnemigo(m.tipo), m, x + (m.i === e.pos ? size * 0.35 : 0), y + size * 0.55, tam);
    return !!f && !reducirMov?.matches && ahora() - m.t0 < 1400;
  });

  let hp = centro(e.pos);
  let estH = anim.heroe;
  if (anim.mov) {
    const k = Math.min(1, (ahora() - anim.mov.t0) / anim.mov.dur);
    if (k >= 1 || reducirMov?.matches) anim.mov = null;
    else {
      const a = centro(anim.mov.desde), b = centro(anim.mov.hasta);
      hp = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
      estH = { nombre: 'movimiento', t0: anim.mov.t0 };
    }
  }
  const dH = G.datosHeroe(p.heroe.raza, p.heroe.genero);
  const fH = dibujarSprite(ctx, dH, estH, hp.x - (anim.muertes.some(m => m.i === e.pos) ? size * 0.3 : 0), hp.y + size * 0.55, tam);
  if (fH && anim.heroe && estH === anim.heroe && fH.fin) anim.heroe = anim.heroe.siguiente || null;
  if (!fH) { ctx.beginPath(); ctx.arc(hp.x, hp.y, size * 0.55, 0, Math.PI * 2); ctx.fillStyle = RAZAS[p.heroe.raza].color; ctx.fill(); }
  dibujarCombate(dH, estH);
  arrancarBucle();
}

// Héroe y enemigo grandes en la hoja de combate, para que se vean las animaciones en móvil.
function dibujarCombate(dH, estH) {
  const cv = document.getElementById('combate-cv');
  const e = ui.partida.expedicion;
  if (!cv || !e.combate) return;
  const anchoCss = cv.clientWidth || 300, altoCss = 96, dpr = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(anchoCss * dpr)) { cv.width = Math.round(anchoCss * dpr); cv.height = altoCss * dpr; cv.style.height = altoCss + 'px'; }
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, anchoCss, altoCss);
  const ci = e.combate.casilla, en = e.mapa.casillas[ci].enemigo;
  dibujarSprite(ctx, dH, estH, anchoCss * 0.3, altoCss * 0.98, 110);
  if (en) {
    const d = G.datosEnemigo(en.tipo);
    ctx.save(); ctx.translate(anchoCss * 0.7, 0); ctx.scale(-1, 1);
    dibujarSprite(ctx, d, anim.enemigos.get(ci), 0, altoCss * 0.98, 110);
    ctx.restore();
  }
}

function casillaEn(px, py) {
  if (!geo) return -1;
  let mejor = -1, dmin = Infinity;
  for (let i = 0; i < COLS * ROWS; i++) {
    const { x, y } = geo.centro(i);
    const d = Math.hypot(x - px, y - py);
    if (d < dmin) { dmin = d; mejor = i; }
  }
  return dmin <= geo.size ? mejor : -1;
}

// ---------- Eventos ----------
function despuesDeAccion() {
  const p = ui.partida;
  guardar();
  if (p.perdida) ui.pantalla = 'fin';
  else if (!p.expedicion && p.resultado) ui.pantalla = 'resultado';
  ui.previa = null;
  render();
}

app.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-a]');
  if (!b || b.disabled) return;
  const a = b.dataset.a, v = b.dataset.v;
  const p = ui.partida;
  ui.aviso = '';
  switch (a) {
    case 'continuar': ui.pantalla = p.expedicion ? 'expedicion' : p.resultado ? 'resultado' : 'refugio'; break;
    case 'nueva': ui.confirmarNueva = true; break;
    case 'nueva-no': ui.confirmarNueva = false; break;
    case 'nueva-si': J.borrarGuardado(); ui.partida = null; ui.confirmarNueva = false; ui.creando = true; break;
    case 'genero':
      if (ui.genero !== v && ui.nombreGenerado) ui.nombre = J.nombreAlAzar(v);
      ui.genero = v; break;
    case 'dado': ui.nombre = J.nombreAlAzar(ui.genero); ui.nombreGenerado = true; ui.errorNombre = ''; break;
    case 'comenzar': {
      const campo = document.getElementById('nombre');
      const nombre = (campo?.value ?? ui.nombre).trim();
      ui.nombre = nombre;
      if (!J.nombreValido(nombre)) { ui.errorNombre = nombre ? 'Usa entre 1 y 16 letras, con espacios, apóstrofos o guiones.' : 'Escribe un nombre o pulsa el dado'; break; }
      ui.errorNombre = '';
      ui.partida = J.nuevaPartida({ nombre, genero: ui.genero });
      ui.creando = false;
      ui.pantalla = 'raza';
      ui.pestana = 'refugio';
      guardar();
      break;
    }
    case 'ir-refugio': ui.pantalla = 'refugio'; break;
    case 'pestana': ui.pestana = v; ui.puntosProv = {}; break;
    case 'lanzar': ui.hoja = 'nivel'; break;
    case 'hoja': ui.hoja = v; break;
    case 'cerrar-hoja': ui.hoja = null; ui.seleccion = null; break;
    case 'empezar':
      J.iniciarExpedicion(p, Number(v));
      ui.pantalla = 'expedicion';
      ui.zoom = 1; ui.manual = false; ui.desplY = 0;
      ui.cartelSorpresa = !!p.expedicion.mapa.sorpresa;
      guardar();
      break;
    case 'descansar': ui.aviso = J.descansar(p).mensaje; ui.hoja = null; guardar(); break;
    case 'cocinar': ui.aviso = J.cocinar(p, v).mensaje; ui.hoja = null; guardar(); break;
    case 'mejorar': ui.aviso = J.mejorarRefugio(p).mensaje; ui.hoja = null; guardar(); break;
    case 'objeto':
      if (b.dataset.o === 'botin') return;
      ui.seleccion = { id: v, origen: b.dataset.o }; ui.hoja = 'objeto'; break;
    case 'equipar': J.equipar(p, v); ui.hoja = null; guardar(); break;
    case 'desequipar': J.desequipar(p, v); guardar(); break;
    case 'usar': J.usarConsumible(p, v, false); ui.hoja = null; guardar(); break;
    case 'al-almacen': J.guardarEnAlmacen(p, v); ui.hoja = null; guardar(); break;
    case 'a-mochila': J.llevarDelAlmacen(p, v, 99); ui.hoja = null; guardar(); break;
    case 'descartar': {
      if (!ui.confirmarDescarte) { ui.confirmarDescarte = true; b.textContent = 'Confirmar descarte'; return; }
      ui.confirmarDescarte = false;
      const inv = ui.seleccion.origen === 'almacen' ? p.almacen : p.heroe.inventario;
      const i = inv.findIndex(x => x.id === v);
      if (i >= 0) inv.splice(i, 1);
      ui.hoja = null; guardar(); break;
    }
    case 'punto+': ui.puntosProv[v] = (ui.puntosProv[v] || 0) + 1; break;
    case 'punto-': ui.puntosProv[v] = Math.max(0, (ui.puntosProv[v] || 0) - 1); break;
    case 'deshacer': ui.puntosProv = {}; break;
    case 'confirmar-puntos':
      for (const [k, n] of Object.entries(ui.puntosProv)) for (let t = 0; t < n; t++) J.asignarPunto(p, k, 1);
      ui.puntosProv = {}; guardar(); break;
    case 'volver-refugio': p.resultado = null; ui.pantalla = 'refugio'; ui.pestana = 'refugio'; guardar(); break;
    case 'borrar': ui.confirmarBorrado = true; break;
    case 'borrar-no': ui.confirmarBorrado = false; break;
    case 'borrar-si': J.borrarGuardado(); ui.partida = null; ui.confirmarBorrado = false; ui.pantalla = 'inicio'; ui.nombre = ''; ui.creando = true; break;
    // expedición
    case 'cerrar-sorpresa': ui.cartelSorpresa = false; break;
    case 'sorpresa': ui.cartelSorpresa = true; break;
    case 'pausa': ui.hoja = 'pausa'; break;
    case 'abandonar': ui.hoja = null; J.abandonarExpedicion(p); despuesDeAccion(); return;
    case 'proceder': {
      const desde = p.expedicion.pos, vidaAntes = p.heroe.vida;
      J.ejecutar(p, ui.previa);
      const hasta = p.expedicion?.pos;
      if (p.expedicion?.combate && p.heroe.vida < vidaAntes) { anim.enemigos.set(p.expedicion.combate.casilla, { nombre: 'ataque', t0: ahora() }); anim.heroe = { nombre: 'danio', t0: ahora() + 250 }; }
      if (p.expedicion && hasta !== desde && distancia(desde, hasta) === 1) anim.mov = { desde, hasta, t0: ahora(), dur: 400 };
      despuesDeAccion(); return;
    }
    case 'cancelar': ui.previa = null; break;
    case 'combate': {
      const ex = p.expedicion, ci = ex.combate.casilla, en = ex.mapa.casillas[ci].enemigo;
      const vidaH = p.heroe.vida, vidaE = en.vida, tipo = en.tipo;
      if (v === 'pocion' || v === 'racion') J.accionCombate(p, 'objeto', v);
      else J.accionCombate(p, v);
      if (p.expedicion) {
        const golpeado = p.heroe.vida < vidaH;
        const muerto = !p.expedicion.mapa.casillas[ci].enemigo;
        if (v === 'atacar') {
          anim.heroe = { nombre: 'ataque', t0: ahora(), siguiente: golpeado ? { nombre: 'danio', t0: ahora() + 650 } : null };
          if (muerto) { anim.enemigos.delete(ci); anim.muertes.push({ i: ci, tipo, nombre: 'muerte', t0: ahora() + 250 }); }
          else {
            anim.enemigos.set(ci, { nombre: 'danio', t0: ahora() + 250 });
            if (golpeado) setTimeout(() => { if (ui.partida?.expedicion?.mapa.casillas[ci].enemigo) anim.enemigos.set(ci, { nombre: 'ataque', t0: ahora() }); }, 520);
          }
        } else if (golpeado) {
          anim.enemigos.set(ci, { nombre: 'ataque', t0: ahora() });
          anim.heroe = { nombre: 'danio', t0: ahora() + 250 };
        }
      }
      despuesDeAccion(); return;
    }
    case 'consumir': J.usarConsumible(p, v, true); guardar(); break;
    case 'zoom+': ui.zoom = Math.min(2.5, ui.zoom + 0.25); break;
    case 'zoom-': ui.zoom = Math.max(1, ui.zoom - 0.25); if (ui.zoom === 1) { ui.manual = false; ui.desplX = 0; } break;
    case 'centrar': ui.manual = false; ui.desplX = 0; break;
  }
  render();
});

app.addEventListener('input', (ev) => {
  if (ev.target.id === 'nombre') { ui.nombre = ev.target.value; ui.nombreGenerado = false; }
});

// Toque y arrastre en el mapa
let puntero = null;
app.addEventListener('pointerdown', (ev) => {
  if (ev.target.id !== 'mapa') return;
  puntero = { x: ev.clientX, y: ev.clientY, dx: ui.desplX, dy: ui.desplY, movido: false };
});
app.addEventListener('pointermove', (ev) => {
  if (!puntero || ev.target.id !== 'mapa') return;
  const dx = ev.clientX - puntero.x, dy = ev.clientY - puntero.y;
  if (Math.hypot(dx, dy) > 8) {
    puntero.movido = true;
    ui.manual = true;
    ui.desplY = puntero.dy + dy;
    if (ui.zoom > 1) ui.desplX = puntero.dx + dx;
    if (geo) {
      ui.desplY = Math.min(0, Math.max(Math.min(0, geo.visibleAlto - geo.altoCss), ui.desplY));
    }
    dibujarMapa();
  }
});
app.addEventListener('pointerup', (ev) => {
  if (!puntero || ev.target.id !== 'mapa') { puntero = null; return; }
  const movido = puntero.movido;
  puntero = null;
  if (movido) return;
  const p = ui.partida;
  if (!p?.expedicion || p.expedicion.combate || ui.cartelSorpresa || ui.hoja) return;
  const rect = ev.target.getBoundingClientRect();
  const i = casillaEn(ev.clientX - rect.left, ev.clientY - rect.top);
  if (i < 0) return;
  if (J.esAdyacente(p, i)) { ui.previa = i; ui.avisoLejos = false; }
  else if (i !== p.expedicion.pos) {
    ui.previa = null;
    ui.avisoLejos = true;
    clearTimeout(ui.temporizadorLejos);
    ui.temporizadorLejos = setTimeout(() => { ui.avisoLejos = false; render(); }, 1200);
  }
  render();
});
window.addEventListener('resize', () => { if (ui.pantalla === 'expedicion') dibujarMapa(); });

await G.cargarManifiesto();
render();
