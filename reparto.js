// Regla del repertorio: cada línea vive en la subapertura de su posición. Aquí se reparten los capítulos que mezclan varias.
import { buildTree, toMt, mergeTree, answers, isCrit, walk, pathTo, seq, newId, mv } from './core.js?v=34';
import { named, NONE } from './aperturas.js?v=34';
import { Chess } from './chess.js?v=34';
const CR = [250, 251], SMALL = 5;
/* Líneas que se entrenan: tu jugada principal y todas las del rival. Con blancas, todas las primeras jugadas */
export function trainEnds(root, side, fen) {
  const out = [], st = [root];
  while (st.length) { const n = st.pop(), mine = n.t === side, go = !mine || (!n.p && !fen) ? n.ch : [answers(n).main].filter(Boolean); if (!go.length) { if (n.p) out.push(n); continue; } for (let i = go.length; i--;) st.push(go[i]); }
  return out;
}
export const opAt = n => { for (let a = n; a; a = a.p) { if (a.ply > 40) continue; const x = named(a.k); if (x) return x; } return NONE; };
const lineKey = (e, side) => { let a = e; while (a && a.t === side) a = a.p; return a?.p ? a.k : 'f' + e.k; }, keys = (root, side, fen) => new Set(trainEnds(root, side, fen).map(e => lineKey(e, side)));
/* Trozos de un capítulo: [{n: rama, root, ends}], el primero es el que más líneas tiene */
export function pieces(root, side, fen, home) {
  const E = trainEnds(root, side, fen), M = new Map(); for (const e of E) { const n = opAt(e); M.has(n) ? M.get(n).push(e) : M.set(n, [e]); }
  if (M.size < 2) return [{ n: [...M.keys()][0] || home || NONE, whole: true, ends: E }];
  const L = [...M].map(([n, ends]) => ({ n, ends, keep: new Set(), w: new Map() })).sort((a, b) => b.ends.length - a.ends.length); for (const p of L) for (const e of p.ends) for (let a = e; a; a = a.p) { p.keep.add(a); p.w.set(a, (p.w.get(a) || 0) + 1); }
  /* Las variantes que no se entrenan van con la línea de la que cuelgan */
  const add = (p, x) => walk(x, y => p.keep.add(y)), on = new Set(L.flatMap(p => [...p.keep]));
  for (const x of on) for (const y of x.ch) { if (on.has(y)) continue; const C = L.filter(p => p.keep.has(x)), T = new Map(); walk(y, z => { if (!z.ch.length) { const o = opAt(z); T.set(o, (T.get(o) || 0) + 1); } }); const best = [...T].sort((a, b) => b[1] - a[1])[0]?.[0]; add(C.find(p => p.n === best) || C.sort((a, b) => b.w.get(x) - a.w.get(x))[0], y); }
  const copy = (x, p, up) => { const o = { ...x, p: up, n: x.n?.slice() || null, s: x.s?.slice(), ch: [] }; o.ch = x.ch.filter(y => p.keep.has(y)).map(y => copy(y, p, o)); return o; };
  return L.map(p => ({ n: p.n, root: copy(root, p, null), from: p.ends }));
}
const crits = (ch, root, side) => new Set(trainEnds(root, side, ch.fen).filter(e => isCrit(ch, e)).map(e => pathTo(e).map(a => a.u).join(' ')));
/* Deja marcadas como críticas exactamente las líneas de C */
function putCrit(ch, root, side, C) { walk(root, n => { if (n.n) { n.n = n.n.filter(x => !CR.includes(x)); if (!n.n.length) n.n = null; } }); delete ch.crit; const E = trainEnds(root, side, ch.fen), y = E.filter(e => C.has(pathTo(e).map(a => a.u).join(' '))); if (y.length && y.length === E.length) ch.crit = true; else for (const e of y) (e.n ||= []).push(250); }
const lcp = (A, B) => { let k = 0; const st = [[A, B, 0]]; while (st.length) { const [a, b, d] = st.pop(); k = Math.max(k, d); for (const y of b.ch) { const x = a.ch.find(c => c.u === y.u); if (x) st.push([x, y, d + 1]); } } return k; };
/* ¿Se pueden juntar sin que cambie ninguna línea que se entrena? */
function join(A, B, side) { const want = new Set([...keys(A, side), ...keys(B, side)]), R = buildTree({ fen: '', mt: toMt(A) }); mergeTree(R, buildTree({ fen: '', mt: toMt(B) })); const mt = toMt(R), T = buildTree({ fen: '', mt }), got = keys(T, side); return got.size === want.size && [...want].every(k => got.has(k)) ? T : null; }

/* Nombre estándar: las jugadas que definen al capítulo dentro de su subapertura, siguiendo la rama con más líneas */
export function movesName(root, side, used, op, max = 5) {
  const W = new Map(); for (const e of trainEnds(root, side)) for (let a = e; a; a = a.p) W.set(a, (W.get(a) || 0) + 1);
  const kids = n => n.ch.filter(x => W.has(x)).sort((a, b) => W.get(b) - W.get(a)), has = n => { let r = false; walk(n, y => { if (named(y.k) === op) r = true; }); return r; }, isOp = n => { for (let a = n; a; a = a.p) { const x = named(a.k); if (x) return x === op; } return false; };
  let n = root, path = []; while (true) { const K = kids(n); if (!K.length) break; const t = isOp(n) || !op ? (K.length === 1 || W.get(K[0]) > W.get(n) * .65 ? K[0] : null) : K.find(has) || K[0]; if (!t) break; path.push(t); n = t; }
  const c = new Chess(), S = path.map(x => c.move(mv(x.u)).san); let d = path.findIndex(x => named(x.k) === op); if (d < 0) d = 0; if (!S.length) return 'Varias';
  const cut = Math.min(S.length, d + max); let t = seq(S.slice(d, cut), d);
  if (cut === S.length && cut - d < 2) { const K = kids(n), o = K.slice(0, 3).map((x, i) => { const s = c.move(mv(x.u)).san; c.undo(); return i ? seq([s], S.length).replace(/^[\d.]+\s*/, '') : seq([s], S.length); }); if (o.length > 1) t += (S.length % 2 ? ' con ' : ' y ') + o.slice(0, -1).join(', ') + (K.length > 3 ? ', ' : ' o ') + o.at(-1) + (K.length > 3 ? '…' : ''); }
  for (let k = cut + 1; used.has(t) && k <= Math.min(S.length, d + 9); k++) t = seq(S.slice(d, k), d);
  if (used.has(t)) { let k = 2; while (used.has(`${t} (${k})`)) k++; t = `${t} (${k})`; } used.add(t); return t;
}
const poorName = s => /^(chapter|cap[ií]tulo)\s*\d+/i.test(s) || /\bclases\b/i.test(s);

/* L: [{s, ch, side, off, n}] con todo el repertorio. work: capítulos que hay que mirar. Cambia los capítulos y devuelve lo que ha hecho */
export function arrange(L, { work = null, treeOf = ch => buildTree(ch), rename = false, id = () => newId('app-') } = {}) {
  const log = [], out = [], small = [], hosts = new Map(), hk = x => x.side + x.n.id + (x.off ? 'x' : ''), host = x => { const k = hk(x); hosts.has(k) ? hosts.get(k).push(x) : hosts.set(k, [x]); };
  const usedBy = new Map(), used = x => { const k = x.side + x.n.id; if (!usedBy.has(k)) usedBy.set(k, new Set()); return usedBy.get(k); };
  for (const x of L) {
    const { ch, side } = x; if (ch.fen || (work && !work.has(ch))) { x.n ||= NONE; out.push(x); host(x); used(x).add(ch.name); continue; }
    const root = treeOf(ch), P = pieces(root, side, ch.fen, x.n); if (P[0].whole) { if (P[0].n !== NONE) x.n = P[0].n; x.n ||= NONE; x.root = root; out.push(x); host(x); used(x).add(ch.name); continue; }
    const C = crits(ch, root, side), tot = P.reduce((a, p) => a + p.from.length, 0), nm = ch.name;
    P.forEach((p, i) => { const y = { ...x, n: p.n, root: p.root, lines: p.from.length, C, was: nm, part: true }; if (!i) { y.ch = ch; y.keepName = p.from.length >= tot * .8; y.touched = true; } else y.ch = { id: id(), name: '', fen: '', side, mt: '' }; if (i && p.from.length <= SMALL) small.push(y); else { out.push(y); host(y); y.log = { de: nm, a: p.n, lineas: p.from.length, nuevo: i > 0 }; } });
  }
  const absorb = (h, y) => { const T = join(h.root ||= treeOf(h.ch), y.root, y.side); if (!T) return false; const C = new Set([...(h.C || crits(h.ch, h.root, h.side)), ...[...y.C].filter(c => trainEnds(y.root, y.side).some(e => pathTo(e).map(a => a.u).join(' ') === c))]); h.root = T; h.C = C; h.touched = true; log.push({ de: y.was, a: y.n, lineas: y.lines, en: h }); return true; };
  /* Los trozos pequeños, al capítulo de su subapertura que más coincide; si no hay, juntos en uno */
  for (const y of small.sort((a, b) => b.lines - a.lines)) { const H = (hosts.get(hk(y)) || []).filter(h => !h.ch.fen).map(h => [h, lcp(h.root ||= treeOf(h.ch), y.root)]).sort((a, b) => b[1] - a[1]); if (H.some(([h]) => absorb(h, y))) continue; out.push(y); host(y); y.log = { de: y.was, a: y.n, lineas: y.lines, nuevo: true }; }
  for (const x of out) {
    if (x.touched || x.part) { const C = x.C || crits(x.ch, x.root, x.side); putCrit(x.ch, x.root, x.side, C); x.ch.mt = toMt(x.root); }
    if (x.part && !x.keepName || (rename && poorName(x.ch.name))) { const w = x.ch.name; used(x).delete(w); x.ch.name = movesName(x.root ||= treeOf(x.ch), x.side, used(x), x.n); x.renamed = w || null; } else if (x.part) used(x).add(x.ch.name);
    if (x.log) log.push({ ...x.log, en: x });
  }
  return { out, log };
}

/* Jugadas de un capítulo desde la 1: S (hasta donde se bifurca), d (dónde aparece su subapertura) y t (las que lo distinguen) */
export function chapterMoves(root, side, op, used = new Set(), max = 5) {
  const E = trainEnds(root, side), W = new Map(); for (const e of E) for (let a = e; a; a = a.p) W.set(a, (W.get(a) || 0) + 1); const H = new Set(); if (op) for (const e of E) { let h = false; for (let a = e; a; a = a.p) { if (named(a.k) === op) h = true; if (h) H.add(a); } }
  const kids = n => n.ch.filter(x => W.has(x)).sort((a, b) => W.get(b) - W.get(a)), isOp = n => { for (let a = n; a; a = a.p) { const x = named(a.k); if (x) return x === op; } return false; };
  let n = root; const path = []; while (true) { const K = kids(n); if (!K.length) break; const t = isOp(n) || !op ? (K.length === 1 || W.get(K[0]) > W.get(n) * .65 ? K[0] : null) : K.find(x => H.has(x)) || K[0]; if (!t) break; path.push(t); n = t; }
  const c = new Chess(), S = path.map(x => c.move(mv(x.u)).san); let d = path.findIndex(x => named(x.k) === op); if (d < 0) d = 0; if (!S.length) return { S, d: 0, op: [], pre: '', t: '' };
  let k = Math.min(S.length, d + max), t = ''; const base = d + 1 < S.length ? d + 1 : d, mk = q => { let x = seq(S.slice(base, q), base); if (q === S.length && q - base < 3) { const K = kids(n), o = K.slice(0, 3).map((y, i) => { const z = c.move(mv(y.u)).san; c.undo(); return i ? seq([z], S.length).replace(/^[\d.]+\s*/, '') : seq([z], S.length); }); if (o.length > 1) x += (x ? ' con ' : '') + o.slice(0, -1).join(', ') + (K.length > 3 ? ', ' : ' o ') + o.at(-1) + (K.length > 3 ? '…' : ''); } return x; };
  t = mk(k); while (used.has(t) && k < S.length && k < d + 14) t = mk(++k); used.add(t); return { S, d, op: S.slice(0, d + 1), pre: seq(S.slice(0, base), 0), t };
}
