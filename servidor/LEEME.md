# Servidor de «Adrián contra los zombis»

Es el programa que une a los jugadores en las salas: **Node.js + Socket.IO**. Sirve para los tres juegos:

- **Combate** (1 contra 1 y todos contra todos): el servidor es el árbitro. Lleva la vida, las muertes, el tiempo y el marcador. Si hay bots en la sala, el árbitro es el dispositivo del anfitrión.
- **Zombis en cooperativo**: el dispositivo del anfitrión mueve a los zombis y el servidor reparte los datos.
- **Mundo abierto**: todos comparten la misma ciudad. Si quien creó la sala se va, los demás siguen jugando.

## Encenderlo en tu ordenador

Necesitas Node.js 18 o más nuevo (es gratis, de nodejs.org).

1. Abre una terminal en esta carpeta (`servidor`).
2. La primera vez, instala Socket.IO: `npm install`
3. Enciéndelo: `node server.js`

La terminal te enseña dos direcciones:

- `http://localhost:3000` para jugar en ese ordenador.
- `http://192.168.x.x:3000` para jugar desde el móvil u otro ordenador **conectado a la misma Wi-Fi**.

Si Windows pregunta por el cortafuegos, permite el acceso solo en redes privadas.
Para apagarlo: Ctrl + C.

## Jugar por Internet, fuera de casa

El servidor tiene que estar en un alojamiento que ejecute Node.js y dé dirección `https://`.
GitHub Pages **no** sirve para esto: solo guarda páginas, no ejecuta programas.
En el alojamiento: carpeta `servidor`, instalación `npm install`, arranque `npm start`.
El puerto lo coge solo de la variable `PORT`.

Después, en el juego: **CONFIGURACIÓN → Servidor para jugar en línea**, pega la dirección y pulsa **GUARDAR Y COMPROBAR**.
Tus amigos no tienen que configurar nada: el enlace de la invitación ya los lleva al servidor.

Si no hay ningún servidor encendido, el juego sigue teniendo salas: conecta los dispositivos directamente entre sí.

## Qué hay en cada archivo

| Archivo | Para qué sirve |
| --- | --- |
| `server.js` | Enciende el servidor, entrega el juego y recibe los mensajes |
| `salas.js` | Salas privadas: códigos, quién entra, quién sale, y el reloj de los duelos |
| `arbitro.js` | Reglas del 1 contra 1. Es una copia automática de `src/81_arbitro.js`: no se edita aquí |
| `prueba.js` | Comprobación rápida: `npm test` |

El juego se busca en `servidor/publico/index.html`, en la carpeta de encima o en `web/index.html`.

## Dónde va cada archivo del juego

Los tres van juntos, en la misma carpeta:

| Archivo o carpeta | Qué es |
| --- | --- |
| `index.html` | El panel con los tres juegos, más Zombis y Combate |
| `mundo-abierto.html` | La página de la ciudad |
| `mundo/` | Lo que necesita la ciudad: programa, personas, armas y sonidos |

Si falta la carpeta `mundo/`, Zombis y Combate funcionan igual, pero la ciudad no se abre.
La ciudad necesita una dirección web o este servidor: no funciona abriendo el archivo con doble clic.

## Límites

- Jugadores por sala: 1 contra 1, 2. Todos contra todos, 6. Zombis, 4. Mundo abierto, 8.
- No hay cuentas ni base de datos: las salas se borran al vaciarse. Tus victorias y derrotas se guardan en tu dispositivo.
- La voz se enciende sola al entrar en una sala. La primera vez, el navegador pide permiso para usar el micrófono: hay que pulsar **Permitir**. Eso lo exige el navegador y ningún juego puede saltárselo.
- El micrófono solo funciona en `https://` o en `localhost`: por la Wi-Fi con `http://` el juego va, pero sin voz.
