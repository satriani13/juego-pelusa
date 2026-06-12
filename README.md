# 🧶 Pelusa

Juego de cartas tradicional llevado al móvil, hecho con HTML, CSS y JavaScript puros (sin dependencias).

## Reglas

- Se juega con 60 cartas: números del 1 al 10, con 6 copias de cada uno, todas boca abajo en un mazo común.
- En tu turno tocas el mazo para sacar cartas, tantas como quieras, y se colocan sobre tu mesa.
- Si sacas un número que un rival tiene sobre la mesa, puedes **robarle esas cartas** — pero solo antes de sacar la siguiente carta. Si sacas otra antes de robar, pierdes la ocasión.
- ⚠️ Si sacas un número que **ya tienes tú**, haces **pelusa**: se retiran todas tus cartas (te quedas sin puntos) y termina tu turno.
- Cada jugador saca **una vez por ronda**: cuando todos han tenido su turno, se recuentan los puntos y empieza la siguiente mano.
- Se juegan **3 rondas** (rotando quién empieza). Gana quien acumule más puntos en total.

## Sonidos

Generados con Web Audio API (sin archivos externos): aviso de robo disponible, pelusa, cambio de ronda y final de partida.

## Modos de juego

- 🤖 **Contra la máquina** — la CPU calcula el riesgo de hacer pelusa para decidir si sigue sacando, y roba siempre que puede.
- 👥 **Multijugador (2-6)** — varios jugadores en el mismo móvil, por turnos, con nombres personalizables.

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
