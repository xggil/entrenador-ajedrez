// Análisis de una partida: signos, etiquetas de los errores y ejercicios que salen de ellos.
import { Chess } from './chess.js?v=34';
import { START } from './core.js?v=34';
import { evaluate } from './engine.js?v=34';
import { typeAll } from './errores.js?v=34';
import { calm } from './ficha.js?v=34';
export const win = cp => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, cp)))) - 1);
const mv = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
export const SIGN = { 4: '??', 2: '?', 6: '?!', 1: '!', 7: '□' };
export const SIGNW = { 4: 'Error grave', 2: 'Error', 6: 'Jugada dudosa', 1: 'Buena', 7: 'Única' };

export function positions(g) { const c = new Chess(g.fen || START), fens = [c.fen()], info = []; for (const u of g.moves.split(' ')) { const n = c.moves().length, m = c.move(mv(u)); info.push({ san: m.san, u, piece: m.piece, cap: !!m.captured, legal: n, t: m.color }); fens.push(c.fen()); } return { fens, info, end: c }; }
/* Partida decidida: 3 peones o más para el mismo bando antes y después. Ahí no hay error */
export const decided = (a, b) => (a >= 300 && b >= 300) || (a <= -300 && b <= -300);
/* Signo de cada jugada, con los umbrales de Lichess (5, 10 y 15 puntos de probabilidad de ganar) */
export function signs(e, info) {
  return info.map((m, i) => {
    const s = m.t === 'w' ? 1 : -1, a = win(e[i][0] * s), b = win(e[i + 1][0] * s), d = m.u === e[i][1] ? 0 : Math.max(0, a - b);
    if (decided(e[i][0] * s, e[i + 1][0] * s)) return { d: 0, g: 0 };
    let g = d >= 15 ? 4 : d >= 10 ? 2 : d >= 5 ? 6 : 0;
    if (!g && m.u === e[i][1] && m.legal > 1 && e[i][2] != null) { const gap = a - win(e[i][2] * s), back = m.cap && i && info[i - 1].cap && info[i - 1].u.slice(2, 4) === m.u.slice(2, 4); if (!back) g = gap >= 15 ? 7 : gap >= 8 ? 1 : 0; }
    return { d, g };
  });
}
/* Precisión como la de Lichess: media ponderada por la tensión de cada momento, combinada con la media armónica */
const w10 = cp => win(Math.max(-1000, Math.min(1000, cp)));
export function accuracy(cps, color, first = 'w') {
  const W = cps.map(w10), n = W.length - 1; if (n < 2) return null; const size = Math.max(2, Math.min(8, Math.floor(n / 10))), wins = [];
  for (let i = 0; i < Math.min(size, W.length) - 2; i++) wins.push(W.slice(0, size)); for (let i = 0; i + size <= W.length; i++) wins.push(W.slice(i, i + size));
  const sd = a => { const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); }, wt = wins.map(a => Math.max(.5, Math.min(12, sd(a)))); let sw = 0, sa = 0, sh = 0, k = 0;
  for (let i = 0; i < n; i++) { if ((i % 2 === 0) !== (color === first)) continue; const d = (W[i] - W[i + 1]) * (color === 'w' ? 1 : -1), a = d <= 0 ? 100 : Math.max(0, Math.min(100, 103.1668100711649 * Math.exp(-0.04354415386753951 * d) - 3.166924740191411 + 1)), q = wt[i] ?? wt.at(-1); sw += q; sa += q * a; sh += 1 / Math.max(1, a); k++; }
  return k ? Math.round((sa / sw + k / sh) / 2 * 10) / 10 : null;
}
const material = fen => (fen.split(' ')[0].match(/[nbrq]/gi) || []).length;
const phase = (i, fen) => material(fen) <= 6 ? 2 : i < 20 ? 0 : 1;
export function summarize(g, e, P) {
  const sg = signs(e, P.info), sum = { v: 2, acc: [], good: 0, n: [0, 0, 0], r: [0, 0, 0], f: [0, 0, 0], s: [0, 0, 0], c15: e[Math.min(30, e.length - 1)][0] }, errs = [];
  P.info.forEach((m, i) => {
    const me = m.t === g.color, { d, g: q } = sg[i];
    const k = q === 6 ? 0 : q === 2 ? 1 : q === 4 ? 2 : -1; if (k >= 0) sum[me ? 'n' : 'r'][k]++;
    if (!me) return; if (q === 1 || q === 7) sum.good++;
    const s = m.t === 'w' ? 1 : -1, w0 = win(e[i][0] * s), st = w0 >= 70 ? 0 : w0 <= 30 ? 2 : 1, f = phase(i, P.fens[i]); sum.f[f]++; sum.s[st]++;
    if (k < 0) return;
    const t = g.clocks?.[i] ?? null, prev = i ? sg[i - 1].d : 0, c = new Chess(P.fens[i + 1]); let hit = false;
    try { const r = c.move(mv(e[i + 1][1])); hit = !!r.captured || c.inCheck(); } catch {}
    errs.push({ p: i, u: m.u, b: e[i][1], a: e[i][0], c: e[i + 1][0], d: Math.round(d), g: q, f, s: st, m: m.piece, k: prev >= 10 ? 'ocasion' : hit ? 'golpe' : 'plan', t, q: g.kind === 'online' && t !== null && t < 10 });
  });
sum.acc = [accuracy(e.map(x => x[0]), g.color, P.info[0]?.t || 'w')];
  return { summary: sum, errors: errs };
}

export async function analyse(g, stop, progress) {
  const depth = g.kind === 'lenta' ? 18 : 14, P = positions(g), e = [], pv = {};
  const jobs = P.fens.map((fen, k) => ({ k, fen, pv: 2 }));
  if (P.end.isGameOver()) { jobs.pop(); e[P.fens.length - 1] = [P.end.isCheckmate() ? (P.end.turn() === 'w' ? -10000 : 10000) : 0, '', null]; }
  await evaluate(jobs, depth, (k, r, n) => { e[k] = [r.cp, r.best, r.cp2 ?? null]; pv[k] = r.pv; progress?.(n / jobs.length); }, stop);
  if (stop()) return null;
  /* De los errores tuyos, la línea entera hasta que la posición queda en calma; del resto, ocho medias jugadas */
  const { summary, errors } = summarize(g, e, P), keep = {}, full = i => calm(P.fens[i], pv[i] || []).join(' '); for (const x of errors) keep[x.p] = full(x.p), keep[x.p + 1] = full(x.p + 1);
  signs(e, P.info).forEach((s, i) => { if ([2, 4, 6].includes(s.g)) { keep[i + 1] ||= pv[i + 1]?.slice(0, 8).join(' '); keep[i] ||= pv[i]?.slice(0, 8).join(' '); } });
  typeAll(g, P, errors, e, keep, g.errors); const exercises = await makeExercises(g, P, e, errors, depth, stop); if (stop()) return null;
  return { summary, errors, analysis: { depth, e, pv: keep, lg: 1 }, exercises };
}

const PH = ['apertura', 'medio juego', 'final'];
async function makeExercises(g, P, e, errors, depth, stop) {
  const out = [];
  for (const x of errors) {
    if (x.q || x.g === 6 && (g.kind !== 'lenta' || x.k !== 'plan') || stop()) continue;
    const side = P.info[x.p].t, last = x.p ? P.info[x.p - 1].u : '';
    if (x.k === 'plan' && x.f === 1) { // decisión de medio juego: valorar y encontrar una buena jugada
      let r; await evaluate([{ k: 0, fen: P.fens[x.p], pv: 4 }], depth, (_, q) => { r = q; }, stop); if (!r) continue;
      const s = side === 'w' ? 1 : -1, top = win(r.cp * s), ok = r.lines.filter(l => top - win(l.cp * s) <= 3).map(l => l.pv[0]);
      out.push(row(g, x, 'plan', P.fens[x.p], { cp: r.cp, ok, pv: r.lines[0].pv.slice(0, 8), last, bad: x.u }));
    } else {
      const sol = await solve(P.fens[x.p], e[x.p], depth, stop); if (sol) out.push(row(g, x, 'tactica', P.fens[x.p], { sol, last, bad: x.u, th: [PH[x.f], x.k === 'ocasion' ? 'castigar un error' : 'no dejar escapar'] }));
      if (g.kind === 'lenta' && x.k === 'golpe') { const r = await solve(P.fens[x.p + 1], e[x.p + 1], depth, stop); if (r) out.push({ ...row(g, x, 'tactica', P.fens[x.p + 1], { sol: r, last: x.u, th: [PH[x.f], 'lo que permitiste'] }), id: `g:${g.id}:${x.p}r` }); }
    }
  }
  return out;
}
const row = (g, x, kind, fen, data) => ({ id: `g:${g.id}:${x.p}`, kind, fen, data, source: 'auto', game_id: g.id, priority: g.kind === 'lenta' ? 2 : 1 });
/* Sigue la solución mientras tu jugada sea claramente la única buena (hasta 3 jugadas) */
async function solve(fen, first, depth, stop) {
  const sol = [], c = new Chess(fen), s = c.turn() === 'w' ? 1 : -1; let cur = first;
  for (let i = 0; i < 3; i++) {
    if (!cur?.[1] || cur[2] === null || win(cur[0] * s) - win(cur[2] * s) < 10) break;
    c.move(mv(cur[1])); sol.push(cur[1]); if (c.isGameOver()) break;
    const ask = async () => { let r = null; await evaluate([{ k: 0, fen: c.fen(), pv: 2 }], depth, (_, q) => { r = [q.cp, q.best, q.cp2 ?? null]; }, stop); return r; };
    const rep = await ask(); if (!rep?.[1]) break; c.move(mv(rep[1])); if (c.isGameOver()) break; const nx = await ask(); if (!nx) break; sol.push(rep[1]); cur = nx;
  }
  if (sol.length % 2 === 0) sol.pop(); return sol.length ? sol : null;
}

/* Partidas analizadas antes: alarga las líneas de tus errores. Devuelve true si ha cambiado algo */
export async function longer(g, a, stop, P = positions(g)) {
  if (a.lg || !g.errors) return false; const ks = [...new Set(g.errors.filter(x => !x.q).flatMap(x => [x.p, x.p + 1]))].filter(k => P.fens[k] && a.e[k]?.[1]), jobs = ks.map(k => ({ k, fen: P.fens[k], pv: 1 })), pv = { ...a.pv };
  await evaluate(jobs, g.kind === 'lenta' ? 18 : 15, (k, r) => { const old = pv[k] || '', first = a.e[k][1], L = r.pv[0] === first ? r.pv : null; if (L && L.length > old.split(' ').length) pv[k] = calm(P.fens[k], L).join(' '); }, stop); if (stop()) return false;
  a.pv = pv; a.lg = 1; return true;
}
