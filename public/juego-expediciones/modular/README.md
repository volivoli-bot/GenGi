# Prototipo del juego de expediciones

Prototipo local para navegador y móvil. No está publicado.

## Ejecutar

Desde esta carpeta:

```
python3 -m http.server 8080
```

Después, abre http://localhost:8080 en el navegador.

## Pruebas

```
npm test
```

Las pruebas incluyen la generación de 2000 mapas y las reglas de la partida.

## Reglas provisionales

Los valores provisionales están en `REGLAS`, en `src/juego.js`: pérdida del 50 % de la vida máxima al no extraer, pérdida del botín de esa expedición, curación del santuario del 20 %, curación del río del 8 %, reducción del 25 % por repetir recursos, 25 % extra de experiencia en los niveles 5 y 20 % menos de experiencia al repetir un nivel anterior.

Los turnos base son 24 en la región A y, según la sección 21 de `estrategia.md`, 26 en B, 28 en C, 30 en D, 31 en E y 32 desde F (`TURNOS_BASE_POR_LETRA`, en `src/juego.js`). El ataque del Merodeador es 8 (`ENEMIGOS`, en `src/mapa.js`). La recuperación del Refugio es del 10 % y llega al 15 %, 20 % y 25 % con sus mejoras (`src/datos.js`).

La partida se guarda en el navegador con `localStorage`.
