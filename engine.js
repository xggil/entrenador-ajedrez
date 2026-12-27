// Stockfish en el navegador: varios motores de un hilo en paralelo.
class Motor {
  constructor() { this.w = new Worker(new URL('./stockfish-19-lite-single.js', import.meta.url)); this.w.onmessage = e => this.on?.(String(e.data)); this.ready = new Promise((ok, ko) => { this.w.onerror = e => { e.preventDefault?.(); this.dead = true; const er = new Error('El motor se ha parado. Recarga la app.'); ko(er); this.fail?.(er); }; this.on = l => { if (l === 'uciok') this.say('isready'); if (l === 'readyok') ok(); }; this.say('uci'); }); }
  say(c) { this.w.postMessage(c); }
  /* De una en una: si dos partes de la app piden a la vez, la segunda espera */
  go(...a) { const r = (this.q || Promise.resolve()).then(() => this.run(...a)); this.q = r.catch(() => {}); return r; }
  async run(fen, depth, n = 1) {
    await this.ready; const black = fen.split(' ')[1] === 'b', sg = v => black ? -v : v;
    if (n !== this.n) { this.say('setoption name MultiPV value ' + n); this.n = n; }
    if (this.dead) throw new Error('El motor se ha parado. Recarga la app.');
    return new Promise((ok, ko) => {
      this.fail = ko; const L = [];
      this.on = l => {
        const m = l.match(/^info .*?\bscore (cp|mate) (-?\d+)/);
        if (m && !/bound/.test(l)) { const i = +(l.match(/multipv (\d+)/)?.[1] || 1) - 1, v = +m[2], pv = l.match(/ pv (.+)$/)?.[1].split(' ') || []; if (pv.length || !L[i]) L[i] = { cp: sg(m[1] === 'cp' ? v : v > 0 ? 10000 - v : -10000 - v), pv }; }
        if (l.startsWith('bestmove')) { const b = l.split(' ')[1]; ok({ cp: L[0]?.cp ?? 0, d: depth, best: /^[a-h]/.test(b) ? b : '', cp2: L[1]?.cp, pv: L[0]?.pv || [], lines: L.filter(x => x?.pv.length) }); }
      };
      this.say('position fen ' + fen); this.say('go depth ' + depth);
    });
  }
}
let pool = null;
/* jobs: [{k, fen, pv: nº de líneas}] ; each(k, resultado, hechas) ; stop() devuelve true para parar */
export async function evaluate(jobs, depth, each, stop) {
  pool ||= Array.from({ length: Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) }, () => new Motor());
  let i = 0, done = 0;
  await Promise.all(pool.map(async m => { while (i < jobs.length && !stop()) { const j = jobs[i++]; let r; try { r = await m.go(j.fen, depth, j.pv); } catch (e) { /* motor caído: se cambia por otro y se repite una vez */ const k = pool?.indexOf(m) ?? -1; m.w.terminate(); m = new Motor(); if (k >= 0) pool[k] = m; r = await m.go(j.fen, depth, j.pv); } await each(j.k, r, ++done); } }));
}
/* Motor en directo para el tablero de análisis: tres líneas que se van afinando hasta la profundidad 24 */
export class Live {
  constructor() { this.m = null; this.tok = 0; this.busy = null; }
  async look(fen, each, max = 24) {
    const me = ++this.tok; if (this.m?.dead) { this.m = null; this.busy = null; } this.m ||= new Motor(); await this.m.ready; if (me !== this.tok) return;
    if (this.busy) { this.m.say('stop'); await this.busy; } if (me !== this.tok) return;
    const black = fen.split(' ')[1] === 'b', sg = v => black ? -v : v, L = []; let last = 0, dep = 0;
    if (this.m.n !== 3) { this.m.say('setoption name MultiPV value 3'); this.m.n = 3; }
    this.busy = new Promise(done => { this.m.fail = done;
      this.m.on = l => {
        const m = l.match(/^info depth (\d+) .*?\bscore (cp|mate) (-?\d+)/);
        if (m && !/bound/.test(l)) { const i = +(l.match(/multipv (\d+)/)?.[1] || 1) - 1, v = +m[3], pv = l.match(/ pv (.+)$/)?.[1].trim().split(' ') || []; if (pv.length) { L[i] = { cp: sg(m[2] === 'cp' ? v : v > 0 ? 10000 - v : -10000 - v), pv, d: +m[1] }; dep = Math.max(dep, +m[1]); } if (me === this.tok && dep > 5 && performance.now() - last > 200) { last = performance.now(); each(L.filter(Boolean), dep, false); } }
        if (l.startsWith('bestmove')) { this.busy = null; if (me === this.tok) each(L.filter(Boolean), dep, true); done(); }
      };
      this.m.say('position fen ' + fen); this.m.say('go depth ' + max);
    });
  }
  stop() { this.tok++; if (this.busy) this.m.say('stop'); }
}
