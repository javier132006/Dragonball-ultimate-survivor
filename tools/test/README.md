# Pruebas automáticas

Abren el juego en un Chromium sin ventana (Playwright), lo recorren solas y avisan si algo falla: errores de
JavaScript, elementos que se salen de la pantalla, textos cortados o en español con el juego en inglés.

## Preparación (una vez)

Necesitas [Node.js](https://nodejs.org) 18 o más nuevo. Desde esta carpeta:

```bash
cd tools/test
npm install
npx playwright install chromium
```

## Ejecutarlas

```bash
npm test              # menús, partidas, versus e inglés (unos minutos)
npm run menus         # solo una: menus, play, versus, i18n o perf
node run.js menus i18n
```

`run.js` levanta su propio servidor con el juego, así que no hace falta abrir nada más. Al final sale un resumen
con ✓ o ✗ por prueba. Las capturas quedan en la carpeta temporal del sistema (`dbus-test`), o donde digas con la
variable `OUT`.

| Prueba | Qué hace |
| --- | --- |
| `menus` | Entra en todas las pantallas y pestañas del menú en móvil (1206×540) y ordenador (1280×720). Falla si hay errores, cosas fuera de la pantalla o textos cortados. |
| `play` | Juega partidas de Supervivencia con guerreros al azar: se mueve, elige cartas, se transforma, lanza la Ultimate, invoca al jefe y termina. `N=6` guerreros y `SECS=35` segundos por partida; `CHARS=goku,vegeta` para elegirlos. |
| `versus` | Tres combates del Modo Versus con parejas al azar y el primer combate de su historia, pulsando teclas al azar. |
| `i18n` | Con el juego en inglés recorre los menús, todas las fichas del bestiario, el final de partida y la imagen de «Compartir»; lista lo que siga en español. |
| `perf` | Partida con la horda al máximo y 6 técnicas a nivel 5: tiempo de JavaScript por fotograma, funciones más lentas, memoria y cambios del DOM. Solo informa (no falla salvo por errores). |

## Variables útiles

- `GAME_URL`: probar otra dirección (por ejemplo, la web publicada) sin el servidor de `run.js`: `GAME_URL=https://… node menus.js`.
- `THREE_LOCAL=/ruta/three.min.js`: usar Three.js desde el disco si el equipo no tiene acceso a internet.
- `VIEWS=movil` (menús), `VIEW=pc` (partidas), `LANG_T=en-US`, `SECS`, `N`, `CHARS`, `WARM` (perf: fotogramas de calentamiento).

Los textos en inglés se añaden con `tools/i18n_add.py` (ver `tools/i18n/README.md`).
