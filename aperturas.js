// Nombre de la apertura por las posiciones de la partida, con un árbol fijo. Da igual de qué web venga.
import RAW from './arbol.js?v=27';
import { keysOf, lineEnds } from './core.js?v=27';
const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const short = k => { const [a, b] = k.split('_').map(x => parseInt(x, 36)); let x = a * 65536 + (b & 65535), o = ''; for (let i = 0; i < 8; i++) { o = A[x % 64] + o; x = Math.floor(x / 64); } return o; };
/* Identificador corto y estable de cada rama, a partir de su nombre */
const idOf = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return (h >>> 0).toString(36); };
let NODES = null, POS = null, BY = null;
function init() { if (NODES) return; NODES = []; POS = new Map(); BY = new Map(); for (const l of RAW.trim().split('\n')) { const [f, v, ks] = l.split('|'), n = { f, v: v || 'General', fid: idOf(f), id: idOf(f + '|' + (v || 'General')) }; NODES.push(n); BY.set(n.id, n); for (let i = 0; i < ks.length; i += 8) POS.set(ks.slice(i, i + 8), n); } }
export const NONE = { f: 'Sin nombre', v: 'General', fid: 'x', id: 'x' };
export const nodes = () => { init(); return NODES; };
export const node = id => { init(); return BY.get(id) || NONE; };
export const fams = () => { init(); return [...new Map(NODES.map(n => [n.fid, n.f]))].sort((a, b) => a[1].localeCompare(b[1], 'es')); };
export const varsOf = fid => nodes().filter(n => n.fid === fid);
export const named = k => { init(); return POS.get(short(k)); };
/* La última posición conocida de las primeras 20 jugadas de cada bando */
export function openingOf(moves, fen) { init(); let n = null; if (fen) return NONE; for (const k of keysOf(null, moves.slice(0, 40))) n = POS.get(short(k)) || n; return n || NONE; }
/* Rama de un capítulo: donde caen más líneas suyas. Devuelve también las demás */
export function openingOfTree(root, side, fen) {
  init(); if (fen) return { n: NONE, all: [] }; const M = new Map(), E = lineEnds(root, side); for (const e of E.length ? E : [root]) { let n = null; for (let a = e; a; a = a.p) if (a.ply <= 40 && (n = POS.get(short(a.k)))) break; if (n) M.set(n, (M.get(n) || 0) + 1); }
  /* si la rama más repetida es una variante, gana dentro de la familia con más líneas */
  const F = new Map(); for (const [n, c] of M) F.set(n.fid, (F.get(n.fid) || 0) + c); const all = [...M].sort((a, b) => F.get(b[0].fid) - F.get(a[0].fid) || b[1] - a[1]); return { n: all[0]?.[0] || NONE, all };
}
