// Stockfish en el navegador: varios motores de un hilo en paralelo.
class Motor {
  constructor() { this.w = new Worker(new URL('./stockfish-19-lite-single.js', import.meta.url)); this.w.onmessage = e => this.on?.(String(e.data)); this.ready = new Promise((ok, ko) => { this.w.onerror = () => ko(new Error('No se ha podido arrancar el motor.')); this.on = l => { if (l === 'uciok') this.say('isready'); if (l === 'readyok') ok(); }; this.say('uci'); }); }
  say(c) { this.w.postMessage(c); }
  async go(fen, depth) {
    await this.ready; const black = fen.split(' ')[1] === 'b';
    return new Promise(ok => {
      let cp = null, d = 0;
      this.on = l => {
        const m = l.match(/^info .*?\bdepth (\d+).*?score (cp|mate) (-?\d+)(?! (?:upper|lower)bound)/);
        if (m) { d = +m[1]; const v = +m[3]; cp = m[2] === 'cp' ? v : v > 0 ? 10000 - v : -10000 - v; }
        if (l.startsWith('bestmove')) { const b = l.split(' ')[1]; ok({ cp: cp === null ? 0 : black ? -cp : cp, d: depth, best: /^[a-h]/.test(b) ? b : '' }); }
      };
      this.say('position fen ' + fen); this.say('go depth ' + depth);
    });
  }
}
let pool = null;
/* jobs: [{k, fen}] ; each(k, resultado, hechas) ; stop() devuelve true para parar */
export async function evaluate(jobs, depth, each, stop) {
  pool ||= Array.from({ length: Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) }, () => new Motor());
  let i = 0, done = 0;
  await Promise.all(pool.map(async m => { while (i < jobs.length && !stop()) { const j = jobs[i++]; const r = await m.go(j.fen, depth); await each(j.k, r, ++done); } }));
}
