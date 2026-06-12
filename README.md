# 🧶 Pelusa

Juego de cartas tradicional llevado al móvil, hecho con HTML, CSS y JavaScript puros (sin dependencias).

## Reglas

- Se juega con 60 cartas: números del 1 al 10, con 6 copias de cada uno, todas boca abajo en un mazo común.
- En tu turno tocas el mazo para sacar cartas, tantas como quieras, y se colocan sobre tu mesa.
- Si sacas un número que tu rival tiene sobre la mesa, puedes **robarle esas cartas** — pero solo antes de sacar la siguiente carta. Si sacas otra antes de robar, pierdes la ocasión.
- La ronda termina cuando se agota el mazo y cada jugador suma el valor de sus cartas.
- Se juegan **3 rondas** (alternando quién empieza). Gana quien acumule más puntos en total.

## Modos de juego

- 🤖 **Contra la máquina** — la CPU saca de 2 a 4 cartas por turno y roba siempre que puede.
- 👥 **2 jugadores** — en el mismo móvil, por turnos.

## Cómo jugar

Abre `index.html` en cualquier navegador. Está optimizado para móvil (pantalla vertical), pero funciona también en escritorio.

Para servirlo en local:

```bash
npx http-server -p 8765 .
```

## Estructura

| Archivo      | Contenido                                  |
|--------------|--------------------------------------------|
| `index.html` | Estructura de la mesa y pantallas          |
| `styles.css` | Diseño móvil, animaciones y tema de tapete |
| `game.js`    | Lógica del juego, IA y renderizado         |
