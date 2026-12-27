// Ficha del error: las dos líneas (castigo y mejor) con su valoración y su porqué. La usan el visor y el entrenador.
import { Chess } from './chess.js?v=35';
import { mv, say, plyOf, evalText, evSign } from './core.js?v=35';
import { explain, better } from './causas.js?v=35';
import { el } from './ui.js?v=35';
export const sp = x => (x || '').split(' ').filter(Boolean);
/* Corta una línea del motor donde la posición ya está en calma: sin capturas ni jaques a medias. Como mucho, 12 jugadas de cada bando */
export function calm(fen, us, min = 5) {
  const c = new Chess(fen), hot = []; let n = 0; for (const u of us.slice(0, 24)) { let m; try { m = c.move(mv(u)); } catch { break; } hot.push(!!m.captured || !!m.promotion || c.inCheck()); n++; }
  for (let i = min - 1; i < n; i++) if (!hot[i] && !hot[i + 1] && !(hot[i + 2] && i + 2 < n)) return us.slice(0, i + 1); return us.slice(0, n);
}
/* Valoración con signo y número, en verde a tu favor y en rojo en contra */
export const evTag = (cp, side, sign) => { const x = side === 'w' ? cp : -cp, m = Math.abs(cp) > 9000; return el('span', { className: 'evt ' + (x > 30 ? 'vg' : x < -30 ? 'vb' : 'v0'), textContent: '' }, m ? '' : el('span', { className: 'sg9', textContent: (sign || evSign(cp)) + ' ' }), evalText(cp)); };
/* Línea con jugadas que se tocan. on(i): se ha tocado la jugada i */
export function line(id, fen, us, on, mark = '') {
  const c = new Chess(fen), p0 = plyOf(fen), o = el('span', { className: 'pvl' }), ok = []; for (const u of us) { let m; try { m = c.move(mv(u)); } catch { break; } const i = ok.length, p = p0 + i, b = el('button', { className: 'pvm', textContent: (p % 2 === 0 ? (p >> 1) + 1 + '. ' : i ? '' : (p >> 1) + 1 + '... ') + say(m.san) + (i ? '' : mark), onclick: () => on(i) }); b.dataset.l = id; b.dataset.i = i; ok.push(u); o.append(b, ' '); }
  return { box: o, us: ok };
}
const SIGN = { 4: '??', 2: '?', 6: '?!' };
/* Todo lo que hace falta para pintar el error i de una partida */
export function errData(g, a, P, i, missed) {
  const fen = P.fens[i], u = P.info[i].u, best = sp(a.pv?.[i] || a.e[i][1]), after = sp(a.pv?.[i + 1] || a.e[i + 1][1]), A = a.e[i][0], B = a.e[i + 1][0], N = a.notes || {}, side = P.info[i].t; let why = N[i] || '', whyB = N['b' + i] || '';
  try { if (!why) why = explain({ fen, u, best, ref: after, a: A, b: B, missed }).txt; } catch (e) { console.error(e); } try { if (!whyB) whyB = better({ fen, u, best, ref: after, a: A, b: B }); } catch (e) { console.error(e); }
  return { i, fen, u, side, a: A, b: B, best, ref: [u, ...after], why, whyB, san: P.info[i].san };
}
/* Los bloques «El error» y «Lo mejor». tap(cuál, i) mueve el tablero */
export function errBlocks(d, g, tap, key = '') {
  const R = line(key + 'ref', d.fen, d.ref, i => tap('ref', i), SIGN[d.g] || ''), G = line(key + 'best', d.fen, d.best, i => tap('best', i)); d.refUs = R.us; d.bestUs = G.us;
  const bl = (cls, t, L, cp, w) => el('div', { className: 'fb ' + cls }, el('div', { className: 'fbh' }, el('b', { textContent: t })), el('p', { className: 'nln' }, L.box, evTag(cp, g.color)), w ? el('p', { className: 'nwhy', textContent: w }) : '');
  return [bl('fbe', 'El error', R, d.b, d.why), d.best.length ? bl('fbm', 'Lo mejor', G, d.a, d.whyB) : ''];
}
/* Cuánto se pierde: −0,78 (+1,27 a +0,49) */
export const delta = (d, val, col) => Math.abs(d.a) > 9000 || Math.abs(d.b) > 9000 ? el('span', { className: 'nab' }, '(', val(d.a, col), ' a ', val(d.b, col), ')') : el('span', { className: 'dlt' }, el('span', { className: 'num ' + (d.side === col ? 'nlo' : 'nga'), textContent: (d.side === col ? '−' : '+') + (Math.abs(d.a - d.b) / 100).toFixed(2).replace('.', ',') }), el('span', { className: 'nab' }, ' (', val(d.a, col), ' a ', val(d.b, col), ')'));
