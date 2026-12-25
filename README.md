# Entrenador de ajedrez

App web para entrenar el repertorio de aperturas a partir de estudios de Lichess, con repaso espaciado y valoraciones de Stockfish. Fase 1: Aperturas.

Es una web estática sin compilación: se publica tal cual en GitHub Pages. Los datos están en Supabase, separados por usuario. `config.js` lleva solo la clave pública. Este repositorio no contiene repertorios ni datos personales.

## Licencias de terceros
- Stockfish.js : GPL-3.0, ver `LICENSE-stockfish.txt`. Código fuente: https://github.com/nmrugg/stockfish.js
- chess.js y supabase-js: ver los archivos `LICENSE-*`
- Piezas (`pieces.js`): Cburnett y Rfc1394, CC BY-SA 3.0, versión de cm-chessboard
