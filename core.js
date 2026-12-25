// Núcleo compartido: convierte PGN de Lichess a un formato compacto, monta el árbol y saca las preguntas.
import { Chess } from './chess.js';

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const BAD = new Set([2, 4, 6]); // ?, ??, ?!
const GLYPH = { '!': 1, '?': 2, '!!': 3, '??': 4, '!?': 5, '?!': 6 };

/* ---------- PGN -> compacto ----------
   Movimientos en UCI, variantes entre paréntesis como en PGN, $n para signos y {texto} para comentarios. */
export function convertPgn(pgn) {
  const studies = new Map();
  for (const g of pgn.split(/(?=^\[Event ")/m)) {
    if (!g.trim().startsWith('[')) continue;
    const h = {};
    const head = g.match(/^(?:\s*\[[^\n]*\]\s*\n)+/);
    if (!head) continue;
    for (const m of head[0].matchAll(/\[(\w+) "((?:\\.|[^"\\])*)"\]/g)) h[m[1]] = m[2].replace(/\\(.)/g, '$1');
    const url = (h.ChapterURL || '').match(/study\/(\w{8})\/(\w{8})/);
    if (!url || (h.Variant && !/^(Standard|From Position)$/.test(h.Variant))) continue;
    if (!studies.has(url[1])) studies.set(url[1], { id: url[1], name: h.StudyName || 'Estudio', chapters: [] });
    const { text, w, b, first } = compact(g.slice(head[0].length), h.FEN);
    if (!text) continue;
    studies.get(url[1]).chapters.push({ id: url[2], name: h.ChapterName || h.Event, fen: h.FEN || '', o: (h.Orientation || 'white')[0], w, b, first, mt: text });
  }
  for (const s of studies.values()) guessSides(s);
  return [...studies.values()];
}

function compact(src, fen) {
  const c = new Chess(fen || START);
  const first = c.turn();
  const out = []; const stack = []; let depth = 0; // depth: jugadas aplicadas en la rama actual
  let w = 0, b = 0;
  const re = /\{([^}]*)\}|\$(\d+)|([()])|(\d+\.(?:\.\.)?|\.\.\.)|(1-0|0-1|1\/2-1\/2|\*)|([^\s(){}$]+)/g;
  let m;
  while ((m = re.exec(src))) {
    if (m[1] !== undefined) {
      const t = m[1].replace(/\[%[^\]]*\]/g, '').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
      if (t) out.push('{' + t + '}');
    } else if (m[2]) out.push('$' + m[2]);
    else if (m[3] === '(') {
      const undone = c.undo(); // la variante sustituye a la última jugada
      if (c.turn() === 'w') w++; else b++;
      stack.push({ undone, depth }); depth = 0; out.push('(');
    } else if (m[3] === ')') {
      while (depth-- > 0) c.undo();
      const s = stack.pop(); depth = s.depth;
      c.move({ from: s.undone.from, to: s.undone.to, promotion: s.undone.promotion });
      out.push(')');
    } else if (m[6]) {
      const gl = m[6].match(/^(.*?)([!?]{1,2})?$/);
      const mv = c.move(gl[1]); depth++;
      out.push(mv.from + mv.to + (mv.promotion || ''));
      if (gl[2]) out.push('$' + GLYPH[gl[2]]);
    }
  }
  return { text: out.join(' '), w, b, first };
}

/* Tu color en cada capítulo: tu bando tiene pocas alternativas y el rival muchas. */
function guessSides(s) {
  let W = 0, B = 0;
  for (const c of s.chapters) if (!c.fen) { W += c.w; B += c.b; }
  const prior = Math.max(-.7, Math.min(.7, 1.5 * Math.log((W + 1) / (B + 1))));
  for (const c of s.chapters) {
    if (c.fen) c.side = c.first;
    else if (c.o === 'b') c.side = 'b';
    else c.side = Math.log((c.w + 1) / (c.b + 1)) + prior > 0 ? 'b' : 'w';
    delete c.w; delete c.b; delete c.o; delete c.first;
  }
}

/* ---------- claves de posición (Zobrist con semilla fija: no cambiar, las estadísticas dependen de ella) ---------- */
let seed = 20261224;
const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return (t ^ t >>> 14) | 0; };
const PC = 'PNBRQKpnbrqk'; const Z1 = [], Z2 = [];
for (let i = 0; i < 12 * 64; i++) { Z1.push(rnd()); Z2.push(rnd()); }
const T1 = rnd(), T2 = rnd();
const sq = (s, i) => (8 - +s[i + 1]) * 8 + s.charCodeAt(i) - 97;

function setup(fen) {
  const bd = Array(64).fill(''); let i = 0; const st = { bd, a: 0, b: 0 };
  const [pl, turn] = (fen || START).split(' ');
  for (const ch of pl) { if (ch === '/') continue; if (ch > '0' && ch < '9') i += +ch; else { put(st, i, ch); i++; } }
  if (turn === 'b') { st.a ^= T1; st.b ^= T2; }
  return st;
}
function put(st, i, p) {
  const old = st.bd[i];
  for (const x of [old, p]) if (x) { const k = PC.indexOf(x) * 64 + i; st.a ^= Z1[k]; st.b ^= Z2[k]; }
  st.bd[i] = p;
}
function apply(st, u) {
  const f = sq(u, 0), t = sq(u, 2), p = st.bd[f], undo = [[f, p], [t, st.bd[t]]];
  const P = p.toUpperCase();
  if (P === 'P' && (f - t) % 8 && !st.bd[t]) { const e = (f >> 3) * 8 + t % 8; undo.push([e, st.bd[e]]); put(st, e, ''); }
  if (P === 'K' && Math.abs(f - t) === 2) { const r = t > f ? t + 1 : t - 2, n = (f + t) / 2; undo.push([r, st.bd[r]], [n, '']); put(st, n, st.bd[r]); put(st, r, ''); }
  put(st, f, ''); put(st, t, u[4] ? (P === p ? u[4].toUpperCase() : u[4]) : p);
  st.a ^= T1; st.b ^= T2;
  return undo;
}
function unapply(st, undo) { for (const [i, p] of undo) put(st, i, p); st.a ^= T1; st.b ^= T2; }
const keyOf = st => (st.a >>> 0).toString(36) + '_' + (st.b >>> 0).toString(36);

/* Clave de cada posición de una partida */
export function keysOf(fen, ucis) { const st = setup(fen), o = [keyOf(st)]; for (const u of ucis) { apply(st, u); o.push(keyOf(st)); } return o; }

/* ---------- compacto -> árbol ---------- */
export function buildTree(ch) {
  const first = (ch.fen || START).split(' ')[1];
  const root = { u: '', p: null, ch: [], ply: 0, t: first, n: null, c: '' };
  let cur = root; const stack = []; const st = setup(ch.fen);
  root.k = keyOf(st);
  const undos = new Map(); // nodo -> cómo deshacerlo
  const goUp = to => { while (cur !== to) { unapply(st, undos.get(cur)); cur = cur.p; } };
  for (const m of ch.mt.matchAll(/\{([^}]*)\}|\$(\d+)|([()])|([a-h][1-8][a-h][1-8][qrbn]?)/g)) {
    if (m[1] !== undefined) cur.c += (cur.c ? ' ' : '') + m[1];
    else if (m[2]) (cur.n ||= []).push(+m[2]);
    else if (m[3] === '(') { stack.push(cur); goUp(cur.p); }
    else if (m[3] === ')') {
      const back = stack.pop(); goUp(back.p); undos.set(back, apply(st, back.u)); cur = back;
    } else {
      let nx = cur.ch.find(x => x.u === m[4]);
      const un = apply(st, m[4]);
      if (!nx) { nx = { u: m[4], p: cur, ch: [], ply: cur.ply + 1, t: cur.t === 'w' ? 'b' : 'w', n: null, c: '', k: keyOf(st) }; cur.ch.push(nx); }
      undos.set(nx, un); cur = nx;
    }
  }
  return root;
}

export const isBad = n => !!n.n && n.n.some(x => BAD.has(x));
/* Tus jugadas válidas en un nodo: la principal y, aparte, las alternativas */
export function answers(node) {
  const good = node.ch.filter(x => !isBad(x));
  return { main: good[0] || null, alts: good.slice(1) };
}

/* Recorre un capítulo y añade sus preguntas al mapa: una por posición, aunque salga en varios capítulos */
export function addCards(cards, ch, root, side, maxPly, withAlts) {
  const st = [root];
  while (st.length) {
    const n = st.pop();
    if (n.ply >= maxPly) continue;
    if (n.t !== side) { for (let i = n.ch.length; i--;) st.push(n.ch[i]); continue; }
    const { main, alts } = answers(n);
    if (!main) continue;
    // la primera jugada de la partida no se pregunta: depende de lo que quieras jugar ese día
    if (!n.p && !ch.fen) { for (let i = n.ch.length; i--;) st.push(n.ch[i]); continue; }
    const id = side + n.k;
    let c = cards.get(id);
    if (!c) cards.set(id, c = { id, main: new Set(), ok: new Set(), refs: [] });
    c.main.add(main.u); for (const a of [main, ...alts]) c.ok.add(a.u);
    c.refs.push({ ch, n });
    const go = withAlts ? [main, ...alts] : [main];
    for (let i = go.length; i--;) st.push(go[i]);
  }
}

/* ---------- repaso espaciado ---------- */
export const DAYS = [0, 1, 3, 7, 16, 35, 90];
const DAY = 864e5;
/* estadística de una pregunta: [nivel, vence, aciertos, fallos, última vez, última jugada errónea] */
export function grade(s, ok, now, wrong) {
  s = s ? s.slice() : [0, 0, 0, 0, 0, ''];
  const due = !s[4] || s[1] <= now;
  if (ok) {
    s[2]++;
    if (due) { s[0] = Math.min(DAYS.length - 1, s[0] + 1); s[1] = dayStart(now + DAYS[s[0]] * DAY); }
  } else { s[3]++; s[0] = 0; s[1] = now; s[5] = wrong || s[5] || ''; }
  s[4] = now;
  return s;
}
const dayStart = t => { const d = new Date(t); d.setHours(4, 0, 0, 0); return +d; };
/* Peso de una pregunta: cuanto más falla, más sale */
export function weakness(s) { return s ? (s[3] + .3) / (s[2] + s[3] + 1) * (1 + Math.min(s[3], 6) / 3) : .3; }

/* ---------- notación algebraica en español ---------- */
const ES = { N: 'C', B: 'A', R: 'T', Q: 'D', K: 'R' };
export const say = san => (san || '').replace(/[NBRQK]/g, p => ES[p]);
export const plyOf = fen => { const f = (fen || START).split(' '); return ((+f[5] || 1) - 1) * 2 + (f[1] === 'b' ? 1 : 0); };
/* 1. e4 c5 2. Cf3 ... ; si empieza el negro: 5... Cf6 6. Ag5 */
export const seq = (sans, ply = 0) => sans.map((s, i) => { const p = ply + i, n = (p >> 1) + 1; return (p % 2 === 0 ? n + '. ' : i ? '' : n + '... ') + say(s); }).join(' ');

/* ---------- valoraciones ---------- */
export const isLeaf = (n, side) => n.t === side ? !answers(n).main : !n.ch.length;
/* Finales de línea: tu jugada principal y todas las del rival */
export function lineEnds(root, side) {
  const out = [], st = [root];
  while (st.length) { const n = st.pop(); if (isLeaf(n, side)) { if (n.p) out.push(n); continue; } const go = n.t === side ? [answers(n).main] : n.ch; for (let i = go.length; i--;) st.push(go[i]); }
  return out;
}
/* Posiciones donde elige el rival y hay respuesta preparada: para buscar huecos */
export function rivalNodes(root, side, maxPly) {
  const out = [], st = [root];
  while (st.length) { const n = st.pop(); if (n.ply > maxPly || isLeaf(n, side)) continue; if (n.t !== side && n.p) out.push(n); st.push(...(n.t === side ? [answers(n).main] : n.ch)); }
  return out;
}
/* Valor del capítulo si el rival elige siempre lo mejor (centipeones desde blancas). Incompleto = null */
export function treeValue(n, side, ev) {
  if (isLeaf(n, side)) return ev.get(n.k)?.cp ?? null;
  if (n.t === side) return treeValue(answers(n).main, side, ev);
  const s = side === 'w' ? 1 : -1; let best = null;
  for (const c of n.ch) { const v = treeValue(c, side, ev); if (v !== null && (best === null || v * s < best * s)) best = v; }
  const own = n.p && ev.get(n.k); // el motor puede tener algo mejor para el rival que lo que hay en el estudio
  return own && best !== null && own.cp * s < best * s ? own.cp : best;
}
/* Jugadas del rival que faltan en el estudio y le dan al menos 0,3 más que las que sí están */
export function holes(root, side, ev, maxPly) {
  const s = side === 'w' ? 1 : -1, out = [];
  for (const n of rivalNodes(root, side, maxPly)) {
    const e = ev.get(n.k); if (!e?.best || n.ch.some(c => c.u === e.best)) continue;
    let m = null; for (const c of n.ch) { const v = treeValue(c, side, ev); if (v !== null && (m === null || v * s < m)) m = v * s; }
    if (m !== null && Math.abs(m) < 5000 && m - e.cp * s >= 30) out.push({ n, best: e.best, cp: e.cp, gain: m - e.cp * s });
  }
  return out.sort((a, b) => b.gain - a.gain);
}
export function evalText(cp) {
  if (cp == null) return '–';
  if (Math.abs(cp) > 9000) return (cp > 0 ? '+' : '−') + 'mate en ' + (10000 - Math.abs(cp));
  return (cp > 0 ? '+' : cp < 0 ? '−' : '') + (Math.abs(cp) / 100).toFixed(2).replace('.', ',');
}
export function evalWord(cp) {
  if (cp == null) return 'sin valorar'; const a = Math.abs(cp), w = cp > 0 ? 'blanca' : 'negra';
  return a <= 30 ? 'igualdad' : a <= 80 ? 'ligera ventaja ' + w : a <= 180 ? 'ventaja ' + w : 'ventaja decisiva ' + w;
}
