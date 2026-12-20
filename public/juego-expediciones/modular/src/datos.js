export const RAZAS = {
  humano: { nombre: 'Humano', color: '#C9A36A', vida: 100, ataque: 10, defensa: 5, velocidad: 5, vision: 2, suerte: 5, capacidad: 14, rasgo: '+10 % de experiencia' },
  elfo: { nombre: 'Elfo', color: '#5FAF7A', vida: 85, ataque: 10, defensa: 4, velocidad: 7, vision: 3, suerte: 7, capacidad: 12, rasgo: 'Turnos extra por Velocidad' },
  angel: { nombre: 'Ángel', color: '#F2E7B8', vida: 105, ataque: 8, defensa: 7, velocidad: 5, vision: 2, suerte: 6, capacidad: 12, rasgo: 'Las curaciones aumentan un 25 %' },
  demonio: { nombre: 'Demonio', color: '#A23B5A', vida: 110, ataque: 13, defensa: 4, velocidad: 5, vision: 2, suerte: 3, capacidad: 12, rasgo: '+10 % de daño y cura al derrotar enemigos' },
};

export const STATS = {
  vida: { nombre: 'Vida', efecto: '+8 de vida máxima por punto', coste: 1 },
  ataque: { nombre: 'Ataque', efecto: '+1 de daño por punto', coste: 1 },
  defensa: { nombre: 'Defensa', efecto: '+1 de defensa por punto', coste: 1 },
  velocidad: { nombre: 'Velocidad', efecto: 'Más turnos y mejor huida', coste: 1 },
  vision: { nombre: 'Visión', efecto: '+1 hexágono de visión (cuesta 3 puntos, máximo 5)', coste: 3, max: 5 },
  suerte: { nombre: 'Suerte', efecto: 'Más críticos y mejor botín', coste: 1 },
  capacidad: { nombre: 'Capacidad', efecto: '+1 de carga sin penalización', coste: 1 },
};

export const OBJETOS = {
  pocion: { nombre: 'Poción de vida', tipo: 'consumible', rareza: 'comun', carga: 1, descripcion: 'Recupera el 30 % de la vida máxima.' },
  racion: { nombre: 'Ración', tipo: 'consumible', rareza: 'comun', carga: 1, descripcion: 'Recupera el 10 % de la vida máxima. Sirve para cocinar.' },
  antorcha: { nombre: 'Antorcha', tipo: 'consumible', rareza: 'comun', carga: 1, descripcion: '+1 de Visión durante 5 turnos.' },
  madera: { nombre: 'Madera', tipo: 'material', rareza: 'comun', carga: 0.2 },
  mineral: { nombre: 'Mineral', tipo: 'material', rareza: 'comun', carga: 0.2 },
  gema: { nombre: 'Gema', tipo: 'material', rareza: 'raro', carga: 0.2 },
  hierbas: { nombre: 'Hierbas', tipo: 'material', rareza: 'comun', carga: 0.2 },
  pescado: { nombre: 'Pescado', tipo: 'material', rareza: 'comun', carga: 0.2 },
  monedas: { nombre: 'Monedas', tipo: 'monedas', rareza: 'comun', carga: 0 },
};

export const RANURAS = ['arma', 'armadura', 'yelmo', 'botas', 'amuleto', 'anillo'];
export const NOMBRE_RANURA = { arma: 'Arma', armadura: 'Armadura', yelmo: 'Yelmo', botas: 'Botas', amuleto: 'Amuleto', anillo: 'Anillo' };
export const RAREZAS = {
  comun: { nombre: 'Común', mult: 1.0, color: '#9a9a9a' },
  pocoComun: { nombre: 'Poco común', mult: 1.15, color: '#6FAF6B' },
  raro: { nombre: 'Raro', mult: 1.35, color: '#5B8DB8' },
  epico: { nombre: 'Épico', mult: 1.6, color: '#9B6BC2' },
};
export const TABLA_CAMINO = [['comun', 65], ['pocoComun', 27], ['raro', 7], ['epico', 1]];
export const TABLA_CENTRAL = [['comun', 25], ['pocoComun', 40], ['raro', 27], ['epico', 8]];

export const SOPAS = {
  hierbas: { nombre: 'Caldo de hierbas', ingredientes: { hierbas: 3 }, cura: 0.15, bonus: '+10 % de vida máxima', efecto: { vidaMax: 0.10 } },
  pescado: { nombre: 'Sopa de pescado', ingredientes: { pescado: 2, hierbas: 1 }, cura: 0.15, bonus: '+1 de Visión', efecto: { vision: 1 } },
  bosque: { nombre: 'Estofado del bosque', ingredientes: { racion: 2, madera: 2 }, cura: 0.25, bonus: '+10 % de Ataque', efecto: { ataque: 0.10 } },
  raices: { nombre: 'Sopa de raíces', ingredientes: { hierbas: 3, mineral: 1 }, cura: 0.20, bonus: '+10 % de Defensa', efecto: { defensa: 0.10 } },
  viajero: { nombre: 'Infusión del viajero', ingredientes: { hierbas: 2, pescado: 1 }, cura: 0.10, bonus: '+2 turnos', efecto: { turnos: 2 } },
};

export const MEJORAS_REFUGIO = [
  { nivel: 1, nombre: 'Hoguera cubierta', recuperacion: 0.15, coste: { madera: 6, hierbas: 3 } },
  { nivel: 2, nombre: 'Cabaña', recuperacion: 0.20, coste: { madera: 12, mineral: 6, hierbas: 4 } },
  { nivel: 3, nombre: 'Casa con cocina', recuperacion: 0.25, coste: { madera: 20, mineral: 12, gema: 1 } },
];
export const RECUPERACION_BASE = 0.10;

export const NOMBRE_TERRENO = {
  vacia: 'Casilla vacía', montana: 'Montaña alta', colina: 'Colina', camino: 'Camino', rio: 'Río', bosque: 'Bosque',
};
