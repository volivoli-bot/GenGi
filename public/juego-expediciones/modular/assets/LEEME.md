# Guía de integración de recursos gráficos (`juego/assets/`)

Todos los recursos están en formato **PNG con fondo transparente real (RGBA)** y estilo **minimalista de fantasía**, legibles desde ~30 px por hexágono en móvil hasta pantallas de escritorio.

## 1. Estructura y manifiesto

Carga `assets/manifiesto.json` para obtener todas las rutas relativas, tamaños y parámetros de animación sin escribir rutas a mano.

- `heroes/{raza}_{genero}_retrato.png`: retratos circulares `256×256` para el Refugio y la ficha del héroe.
- `heroes/{raza}_{genero}_sprites.png`: hojas de sprites `512×640` (cuadrícula uniforme `4×5` de fotogramas `128×128`).
- `enemigos/{id}_sprites.png`: hojas de sprites `512×640` (`4×5` de `128×128`) para `merodeador`, `lobo`, `bandido`, `golem`, `espectro` y `guardianSalida` (élite con aura roja).
- `regiones/{id}/`: **17 casillas hexagonales con punta arriba** (`128×148` px) por cada id de región de `src/niveles.js`:
  - `pradera` → **A · Bosque de fantasía**
  - `bosque` → **B · Desierto** (palmeras y cactus en `bosque`, oasis en `rio`)
  - `montanas` → **C · Nieve** (río helado, abetos nevados)
  - `pantano` → **D · Pantano** (árboles retorcidos, agua turbia)
  - `baldias` → **E · Infierno** (ríos de lava, árboles quemados)
  - `ruinas` → **F · Ruinas antiguas** (canales de piedra, columnas con árboles)
- `iconos/`: **15 iconos** `64×64` PNG para pestañas, HUD, contador de enemigos derrotados (`enemigo_derrotado.png`) y las 6 sorpresas del nivel 5 (`sorpresa_*.png`).

## 2. Casillas de extracción abiertas y selladas

Cada región incluye tanto la versión abierta como la sellada de ambas salidas:
- Abiertas: `extraccion_superior.png` (dorado) y `extraccion_lateral.png` (turquesa).
- Selladas: `extraccion_superior_sellada.png` y `extraccion_lateral_sellada.png` (piedra gris apagada con cadenas y candado).

Usa la versión sellada mientras queden enemigos por derrotar para desbloquear la extracción, junto con `iconos/enemigo_derrotado.png` en el contador de la interfaz.

## 3. Animaciones (cuadrícula 4×5 de 128×128 px)

| Animación | Fila | Fotogramas | FPS | Repite | Índices en Phaser 3 (`4 cols`) |
|---|---:|---:|---:|---|---|
| `reposo` | 0 | 4 | 4 | Sí | `0..3` |
| `movimiento` | 1 | 4 | 10 | Sí | `4..7` |
| `ataque` | 2 | 4 | 10 | No | `8..11` |
| `danio` | 3 | 3 | 12 | No | `12..14` |
| `muerte` | 4 | 4 | 6 | No | `16..19` |

### Ejemplo rápido en HTML5 Canvas 2D (prototipo actual)

```js
function dibujarFotograma(ctx, img, fila, col, x, y, tamDestino) {
  ctx.drawImage(img, col * 128, fila * 128, 128, 128, x - tamDestino / 2, y - tamDestino * 0.85, tamDestino, tamDestino);
}
```

### Ejemplo rápido en Phaser 3

```js
this.load.spritesheet('humano_masculino', 'assets/heroes/humano_masculino_sprites.png', {
  frameWidth: 128,
  frameHeight: 128,
});
this.anims.create({
  key: 'humano_masculino_reposo',
  frames: this.anims.generateFrameNumbers('humano_masculino', { start: 0, end: 3 }),
  frameRate: 4,
  repeat: -1,
});
```

## 4. Geometría del hexágono con punta arriba

Cada casilla mide `128×148` px (proporción regular `W = √3 · R`, `H = 2 · R`). Al dibujarla en la cuadrícula de `12×18` sobre un hexágono de radio `R`, escala la imagen a ancho `√3 · R` y alto `2 · R` centrada en `(cx, cy)`. Para reducir repetición visual en casillas vacías, alterna `vacia_1`, `vacia_2` y `vacia_3` según `(q * 7 + r * 13) % 3`.

Si está activa la opción **reducir animaciones**, deja fijo el fotograma `0` de `reposo` (o el último fotograma en `muerte`).

## 5. Caminos y ríos conectados con sus vecinos

`camino.png` y `rio.png` muestran una franja vertical fija. Para que el camino y el río conecten con las casillas vecinas cuando cambian de dirección, usa las piezas de `regiones/{id}/conexiones/`:

1. Dibuja `camino_centro.png` o `rio_centro.png`, que es el suelo de la región con un punto central.
2. Encima, dibuja `camino_lado_N.png` o `rio_lado_N.png` por cada lado N que tenga al otro lado una casilla vecina del mismo tipo.

| N | Lado del hexágono |
|---:|---|
| 0 | Superior derecho |
| 1 | Derecho |
| 2 | Inferior derecho |
| 3 | Inferior izquierdo |
| 4 | Izquierdo |
| 5 | Superior izquierdo |

Para saber qué lado corresponde a cada vecino, compara el centro en pantalla de la casilla con el de la vecina. En los extremos del camino, donde están el cofre y el edificio, puedes dibujar también el lado que apunta hacia ellos para que el camino llegue hasta allí. En el Desierto, el río es un oasis; las piezas de conexión lo convierten en un canal de agua turquesa.

## 6. Correcciones de la revisión

- Las casillas del Infierno (`baldias`) se han aclarado para que la montaña, la colina, el edificio y el resto de elementos se distingan del suelo.
- En las hojas de sprites, la fila de movimiento (fila 1) tiene ahora un balanceo y una inclinación visibles. En la fila de muerte (fila 4), la figura cae hasta quedar tumbada y sigue siendo reconocible.

## 7. Revisión de caminos, ríos y tamaño de los personajes (13:07)

- Las franjas de los caminos y los ríos en `conexiones/` son más anchas y tienen un borde oscuro para que se distingan en móvil. Los ríos tienen además una línea clara en el centro.
- En el Desierto, `rio_centro.png` vuelve a ser un oasis con una palmera. Los tramos que lo conectan con las casillas vecinas son arroyos estrechos.
- Las casillas del Infierno tienen colores más saturados y cálidos.
- Las figuras de las hojas de sprites se han ampliado dentro de cada fotograma de 128 × 128, manteniendo los pies en la misma posición. El tamaño de los fotogramas no cambia.
