// Si la página guardada es de otra versión, se recarga una vez
if (document.documentElement.dataset.v !== '34' && !location.search.includes('r=34')) location.replace(location.pathname + '?r=34' + location.hash);
import { Chess } from './chess.js?v=34';
import { PIECES } from './pieces.js?v=34';
import { START, buildTree, addCards, answers, isBad, grade, weakness, say, seq, plyOf, evalText, evalWord, isLeaf, critNodes, isCrit, setCrit, toMt, EVS, mv, pathTo } from './core.js?v=34';
import { evaluate } from './engine.js?v=34';
import { win } from './analiza.js?v=34';
import { calm, evTag, line as pvLine } from './ficha.js?v=34';
import * as D from './data.js?v=34';
import * as L from './lichess.js?v=34';
import { initGames } from './partidas.js?v=34';
import { initExercises } from './ejercicios.js?v=34';
import { initReports } from './informes.js?v=34';
import { initBook } from './repertorio.js?v=34';
import { initBoard } from './tablero.js?v=34';
import { initTypes } from './errores.js?v=34';
import { initSheet } from './planilla.js?v=34';
import { sheet, form, menu, toast } from './ui.js?v=34';
import { state, tally, picker, strip, table, pickList, poor } from './entrena.js?v=34';
import { okko } from './graficos.js?v=34';
import { openingOf, openingOfTree, node, NONE } from './aperturas.js?v=34';
import { fideSync } from './fide.js?v=34';
import { listInfo } from './jugadores.js?v=34';

const $ = id => document.getElementById(id);
const el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const today = (t = Date.now()) => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const title = s => s.alias || s.name;

import { isPhone } from './partidas.js?v=34';
let studies = [], trees = new Map(), cards = new Map(), stats = {}, log = {};
const DEF = { depth: 10, mrev: 3, alts: 0, sides: {}, off: {}, scope: '' }; let cfg = JSON.parse(JSON.stringify(DEF));

/* En el móvil la pantalla no se amplía: ni con dos dedos ni con doble toque */
if (matchMedia('(pointer:coarse)').matches) { for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, e => e.preventDefault(), { passive: false }); document.addEventListener('touchmove', e => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false }); document.addEventListener('dblclick', e => e.preventDefault(), { passive: false }); }

/* ================= Datos ================= */
let att = [], dirty = {}, dirtyLog = new Set(), saving = null, evals = new Map(), user = null;
const LS = () => 'pendiente-' + user.id;

async function load() {
  const r = await D.loadAll();
  studies = r.studies; stats = r.stats; log = r.log; evals = r.evals;
  cfg = { ...cfg, ...(r.profile.config || {}) }; cfg.sides ||= {}; cfg.off ||= {}; cfg0 = clone(cfg); X.types.rules();
  // respuestas que no llegaron a guardarse la última vez
  try { const o = JSON.parse(localStorage.getItem(LS()) || 'null'); if (o) for (const [k, v] of Object.entries(o)) if (!stats[k] || v[4] > stats[k][4]) dirty[k] = stats[k] = v; } catch {}
}
/* Guarda lo pendiente. Si ya hay un guardado en marcha, espera y guarda después lo que falte */
const keepLocal = () => { try { if (Object.keys(dirty).length) localStorage.setItem(LS(), JSON.stringify(dirty)); else localStorage.removeItem(LS()); } catch {} };
function flush() {
  if (!Object.keys(dirty).length && !dirtyLog.size) return saving || Promise.resolve(); keepLocal(); if (saving) return saving.then(flush);
  const part = dirty, days = dirtyLog; dirty = {}; dirtyLog = new Set(); let bad = false;
  const p = (async () => { if (Object.keys(part).length) await D.saveProgress(part); for (const d of days) await D.saveDay(d, log[d]); })().then(() => warn(''), () => { bad = true; dirty = { ...part, ...dirty }; for (const d of days) dirtyLog.add(d); warn('Sin guardar: se reintenta en la próxima línea'); }).then(() => { keepLocal(); if (saving === p) saving = null; return bad; });
  saving = p; return p;
}
/* Cada respuesta se guarda también suelta en «attempts». Si falta alguna en el progreso, se rehace desde ahí: el historial no se pierde */
function heal() {
  const M = new Map(); for (const a of att) { if (!a.exercise || !a.at || a.kind === 'plan') continue; const k = a.exercise.startsWith('n:') ? a.exercise : 'x:' + a.exercise; M.has(k) ? M.get(k).push(a) : M.set(k, [a]); } let n = 0;
  for (const [k, L] of M) { L.sort((a, b) => a.at.localeCompare(b.at)); const t0 = stats[k]?.[4] || 0; for (const a of L) { const t = +new Date(a.at); if (t < t0 + 15e3) continue; stats[k] = grade(stats[k], a.score >= .6, t, ''); dirty[k] = stats[k]; n++; } }
  if (n) flush(); return n;
}
/* Ajustes: se guarda solo lo que cambia aquí, sobre lo último que haya guardado cualquier otro dispositivo */
let cfgT, cfg0 = {}, pushing = null; const clone = o => JSON.parse(JSON.stringify(o ?? {})), plain = o => !!o && typeof o === 'object' && !Array.isArray(o);
function diff(a, b, path = [], out = []) { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = a[k], y = b[k]; if (plain(x) && plain(y)) diff(x, y, [...path, k], out); else if (JSON.stringify(x) !== JSON.stringify(y)) out.push([[...path, k], y === undefined ? undefined : JSON.parse(JSON.stringify(y))]); } return out; }
function apply(o, D2) { for (const [path, v] of D2) { let t = o; for (const k of path.slice(0, -1)) t = plain(t[k]) ? t[k] : (t[k] = {}); const k = path.at(-1); if (v === undefined) delete t[k]; else t[k] = v; } return o; }
const blend = (t, src) => { for (const k of Object.keys(t)) if (!(k in src)) delete t[k]; for (const k in src) if (plain(t[k]) && plain(src[k])) blend(t[k], src[k]); else t[k] = src[k]; };
async function syncCfg(push) { // trae los ajustes de otros dispositivos y, si toca, guarda los de aquí
  if (pushing) await pushing.catch(() => {}); return pushing = (async () => {
    const mine = diff(cfg0, cfg); if (push && !mine.length && push !== 'todo') return false; const before = clone(cfg), r = { ...DEF, ...(await D.getConfig()) }, m = apply(clone(r), mine);
    if (push) await D.saveProfile({ config: m, lichess: L.account() || null, chesscom: m.ccs?.[0] || null }); const late = diff(before, cfg), ch = JSON.stringify(before) !== JSON.stringify(m); cfg0 = push ? clone(m) : clone(r); blend(cfg, apply(clone(m), late)); if (late.length && push) saveCfg(); X.types.rules(); return ch;
  })().finally(() => { pushing = null; });
}
function saveCfg(all) { clearTimeout(cfgT); cfgT = setTimeout(() => syncCfg(all || true).then(() => warn('')).catch(() => { warn('Ajustes sin guardar'); cfgT = setTimeout(() => saveCfg(all), 15000); }), 500); }
let warnT = ''; const warn = t => { if (t !== warnT) { warnT = t; count(); } };
document.addEventListener('visibilitychange', () => { if (document.hidden && user) flush(); });

const sideOf = ch => cfg.sides[ch.id] || ch.side;
const study4 = new Map();
async function build() {
  stale = false;
  X.games.bookChanged();
  cards = new Map(); study4.clear(); const crit = new Map(); let t = performance.now();
  for (const s of studies) for (const ch of s.chapters) {
    study4.set(ch.id, s);
    if (cfg.off[ch.id]) continue;
    if (!trees.has(ch.id)) trees.set(ch.id, buildTree(ch));
    addCards(cards, ch, trees.get(ch.id), sideOf(ch), cfg.depth * 2, !!+cfg.alts); const k = critNodes(ch, trees.get(ch.id), sideOf(ch), cfg.depth * 2); if (k.size) crit.set(ch.id, k);
    if (performance.now() - t > 60) { await wait(0); t = performance.now(); }
  }
  lines = makeLines(crit);
}
/* Una línea es un camino del repertorio hasta su final, con todas las respuestas del rival y tu jugada principal */
let lines = [];
function makeLines() {
  const M = new Map(), max = cfg.depth * 2;
  for (const s of studies) for (const ch of s.chapters) {
    if (cfg.off[ch.id]) continue; const side = sideOf(ch), st = [treeOf(ch)];
    while (st.length) {
      const n = st.pop(); let go = []; if (n.ply < max) { if (n.t !== side) go = n.ch; else { const { main, alts } = answers(n); go = !main ? [] : !n.p && !ch.fen ? n.ch : +cfg.alts ? [main, ...alts] : [main]; } }
      if (go.length) { for (let i = go.length; i--;) st.push(go[i]); continue; } if (!n.p) continue; let e = n; while (e && e.t === side) e = e.p; if (!e?.p) continue; // acaba siempre en una jugada tuya
      const id = 'n:' + side + e.k, o = M.get(id), c = isCrit(ch, n); if (o) { if (!o.refs.some(r => r.ch === ch)) o.refs.push({ ch, n: e, end: n }); o.crit ||= c; } else M.set(id, { id, side, crit: c, refs: [{ ch, n: e, end: n }] });
    }
  }
  return [...M.values()];
}
/* Posiciones donde te has salido del repertorio en el último año */
let devK = null; const devKeys = () => { if (devK) return devK; const L = X.games.list(); if (!L.length) return new Map(); devK = new Map(); const y = new Date(Date.now() - 365 * 864e5).toISOString(); for (const g of L) { if ((g.played_at || '') < y) continue; const d = X.games.deviation(g); if (d.t === 'yo' && !devK.has(g.color + d.k)) devK.set(g.color + d.k, g); } return devK; };
const isDev = l => l.dev ??= (K => K.size > 0 && l.refs.some(r => { for (let a = r.n; a; a = a.p) if (K.has(l.side + a.k)) return true; return false; }))(devKeys());
/* La partida más reciente en la que te saliste de esta línea */
const devGame = l => { const K = devKeys(); for (const r of l.refs) for (let a = r.n; a; a = a.p) { const g = K.get(l.side + a.k); if (g) return g; } return null; };
const hot = l => l.crit || isDev(l), lineSt = l => state(stats[l.id], cfg.mrev || 3, hot(l)), lineW = l => (l.crit ? 3 : 1) * (isDev(l) ? 3 : 1) * (poor(stats[l.id]) ? 3 : 1);

/* ================= Tablero ================= */
const B = $('board'); let pcs = {}, flip = false, chess = new Chess(), canMove = false, sel = null, onUser = null;
const xy = s => { let x = s.charCodeAt(0) - 97, y = 8 - s[1]; return flip ? [7 - x, 7 - y] : [x, y]; };
const place = (e, s) => { const [x, y] = xy(s); e.style.transform = `translate(${x * 100}%,${y * 100}%)`; };
function mk(c, t, s) { const e = el('div', { className: 'pc' }); e.innerHTML = `<svg viewBox="0 0 40 40">${PIECES[c + t]}</svg>`; place(e, s); B.append(e); pcs[s] = e; }
function mark(cls, ...ss) { B.querySelectorAll('.sq.' + cls).forEach(e => e.remove()); for (const s of ss) if (s) { const e = el('div', { className: 'sq ' + cls }); place(e, s); B.prepend(e); } }
let shapesOn = null, shp = [], drawFn = null, rightFn = null, tapFn = null;
function paintShapes() {
  B.querySelector('#shp')?.remove(); if (!shp.length) return; const COL = { G: '#0c7a63', R: '#c8321a', B: '#1f63c4', Y: '#d98200' }, c = q => xy(q).map(v => v * 12.5 + 6.25);
  B.insertAdjacentHTML('beforeend', `<svg id="shp" viewBox="0 0 100 100"><defs>${Object.entries(COL).map(([k, v]) => `<marker id="m${k}" viewBox="0 0 10 10" refX="4" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto"><path d="M0 0L10 5L0 10z" fill="${v}"/></marker>`).join('')}</defs>${shp.filter(x => /^[GRBY][a-h][1-8]([a-h][1-8])?$/.test(x)).map(x => { const k = x[0], [a, b] = c(x.slice(1, 3)); if (x.length === 3) return `<circle cx="${a}" cy="${b}" r="5.4" fill="none" stroke="${COL[k]}" stroke-width="1.1"/>`; const [p, q] = c(x.slice(3, 5)), d = Math.hypot(p - a, q - b), z = (d - 4.5) / d; return `<line x1="${a}" y1="${b}" x2="${a + (p - a) * z}" y2="${b + (q - b) * z}" stroke="${COL[k]}" stroke-width="1.9" opacity=".85" marker-end="url(#m${k})"/>`; }).join('')}</svg>`);
}
function draw(last) {
  B.replaceChildren(); pcs = {}; sel = null;
  for (let i = 0; i < 8; i++) {
    const f = el('span', { className: 'co', textContent: 'abcdefgh'[flip ? 7 - i : i] }); f.style.cssText = `left:${i * 12.5 + 10.3}%;bottom:2px`;
    const r = el('span', { className: 'co', textContent: flip ? i + 1 : 8 - i }); r.style.cssText = `left:2px;top:calc(${i * 12.5}% + 2px)`; B.append(f, r);
  }
  for (const row of chess.board()) for (const p of row) if (p) mk(p.color, p.type, p.square);
  mark('last', ...(last ? [last.slice(0, 2), last.slice(2, 4)] : [])); paintShapes();
}
function arrow(u) {
  $('arrow')?.remove(); if (!u) return;
  const c = s => xy(s).map(v => v * 12.5 + 6.25), [a, b] = c(u.slice(0, 2)), [x, y] = c(u.slice(2, 4)), d = Math.hypot(x - a, y - b), q = (d - 5) / d;
  B.insertAdjacentHTML('beforeend', `<svg id="arrow" viewBox="0 0 100 100"><defs><marker id="ah" viewBox="0 0 10 10" refX="4" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto"><path d="M0 0L10 5L0 10z" fill="#0c7a63"/></marker></defs><line x1="${a}" y1="${b}" x2="${a + (x - a) * q}" y2="${b + (y - b) * q}" stroke="#0c7a63" stroke-width="2.4" opacity=".9" marker-end="url(#ah)"/></svg>`);
}
/* Aplica la jugada en la partida y en el tablero */
function play(u) {
  const m = chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  arrow(); mark('sel'); mark('dot'); mark('bad'); mark('good'); sel = null;
  const e = pcs[m.from]; delete pcs[m.from];
  const cap = m.isEnPassant() ? m.to[0] + m.from[1] : m.to;
  const dead = pcs[cap]; if (dead) { delete pcs[cap]; setTimeout(() => dead.remove(), 120); }
  pcs[m.to] = e; place(e, m.to);
  if (m.promotion) e.innerHTML = `<svg viewBox="0 0 40 40">${PIECES[m.color + m.promotion]}</svg>`;
  if (m.isKingsideCastle() || m.isQueensideCastle()) { const r = m.from[1], [a, b] = m.isKingsideCastle() ? ['h' + r, 'f' + r] : ['a' + r, 'd' + r]; const t = pcs[a]; delete pcs[a]; pcs[b] = t; place(t, b); }
  mark('last', m.from, m.to);
  return m;
}
const at = ev => { const r = B.getBoundingClientRect(); let x = Math.floor((ev.clientX - r.left) / r.width * 8), y = Math.floor((ev.clientY - r.top) / r.height * 8); if (x < 0 || y < 0 || x > 7 || y > 7) return null; if (flip) { x = 7 - x; y = 7 - y; } return 'abcdefgh'[x] + (8 - y); };
const legal = (f, t) => chess.moves({ square: f, verbose: true }).some(m => m.to === t);
let drag = null, hold = null, holdT = 0;
B.addEventListener('pointerdown', ev => {
  const s = at(ev); if (!s) return; if (tapFn) return tapFn(s);
  if (drawFn || (ev.button === 2 && rightFn)) { shapesOn = { s, f: drawFn || rightFn }; try { B.setPointerCapture(ev.pointerId); } catch {} return; }
  if (rightFn && owner === 'nb' && ev.pointerType === 'touch') { clearTimeout(holdT); hold = { x: ev.clientX, y: ev.clientY }; holdT = setTimeout(() => { if (drag) { const e = pcs[drag.s]; if (e) { e.classList.remove('drag'); place(e, drag.s); } drag = null; } pick(null); mark('sel', s); shapesOn = { s, f: rightFn }; navigator.vibrate?.(15); try { B.setPointerCapture(ev.pointerId); } catch {} }, 420); }
  if (!canMove || ev.button) return;
  if (sel && sel !== s && legal(sel, s)) { const f = sel; pick(null); return onUser(f, s); }
  const p = chess.get(s);
  if (p && p.color === chess.turn()) { drag = { s, was: sel === s, x: ev.clientX, y: ev.clientY, on: false }; pick(s); try { B.setPointerCapture(ev.pointerId); } catch {} } else pick(null);
});
B.addEventListener('pointermove', ev => {
  if (hold && Math.hypot(ev.clientX - hold.x, ev.clientY - hold.y) > 8) { clearTimeout(holdT); hold = null; }
  if (!drag) return; if (!drag.on && Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) < 6) return;
  drag.on = true; const e = pcs[drag.s], r = B.getBoundingClientRect(), w = r.width / 8; e.classList.add('drag');
  e.style.transform = `translate(${ev.clientX - r.left - w / 2}px,${ev.clientY - r.top - w * .75}px) scale(1.25)`;
});
const drop = ev => {
  clearTimeout(holdT); hold = null;
  if (shapesOn) { const d = shapesOn, t = ev.type === 'pointerup' && at(ev); shapesOn = null; mark('sel'); if (t) d.f(d.s, t); return; }
  if (!drag) return; const d = drag; drag = null; const e = pcs[d.s];
  if (!d.on) { if (d.was) pick(null); return; }
  e.classList.remove('drag'); const t = ev.type === 'pointerup' ? at(ev) : null; place(e, d.s);
  if (t && t !== d.s && canMove && legal(d.s, t)) { pick(null); onUser(d.s, t); }
};
B.addEventListener('contextmenu', e => rightFn && e.preventDefault()); B.addEventListener('pointerup', drop); B.addEventListener('pointercancel', drop);
function pick(s) { sel = s; mark('sel', s); mark('dot', ...(s ? new Set(chess.moves({ square: s, verbose: true }).map(m => m.to)) : [])); }

/* ================= Entrenamiento ================= */
let stale = false, line = null, run = 0; const P1 = picker();
const inScope = (l, sc = cfg.scope) => {
  if (sc === 'crit') return l.crit; if (sc.startsWith('k:') && !l.crit) return false; const k = sc.slice(0, 2).replace('k:', 'f:'), v = sc.slice(2);
  if (k === 'f:') return l.side === v[0] && l.refs.some(r => opOf(r.ch).fid === v.slice(1)); if (k === 'v:') return l.side === v[0] && l.refs.some(r => opOf(r.ch).id === v.slice(1)); if (k === 'c:') return l.refs.some(r => r.ch.id === v); if (sc === 'w' || sc === 'b') return l.side === sc; return true;
};
const pool = () => chosen ? lines.filter(l => inScope(l)) : lines;
const say1 = (t, cls = '') => { $('ask').textContent = t; $('ask').className = cls; };
const btn = (d, n, a) => { $('next').hidden = !n; $('again').hidden = !a; $('nav2').hidden = !a; };
const cid = n => line.side + n.k;

async function start(L) {
  if ($('train').hidden || owner !== 'ab') { stale = true; return; }
  const me = ++run; canMove = false; NT = []; $('note').textContent = ''; $('moves').textContent = ''; btn(0, 0, 0); arrow(); count(); $('why').hidden = true; $('tgs').replaceChildren(); $('crit').disabled = true; $('crit').setAttribute('aria-pressed', 'false'); peekEnd = null;
  if (!L && !chosen) { say1('Elige qué entrenar'); $('ctx').textContent = 'Todo, un color, una apertura o una subapertura, en el desplegable de arriba.'; chess = new Chess(); flip = false; draw(); return; }
  if (!lines.length) { say1(studies.length ? 'No hay ningún capítulo activado.' : 'Todavía no hay repertorio.'); $('ctx').textContent = 'Ve a Repertorio para crear o importar aperturas.'; return; }
  const A = pool(); L ||= P1.next(A, lineSt, lineW);
  if (!L) { const kc = cfg.scope === 'crit' || cfg.scope.startsWith('k:'); say1(kc ? 'No hay líneas críticas aquí.' : 'Aquí no hay ninguna línea.'); $('ctx').textContent = kc ? 'Márcalas con la estrella mientras entrenas, o en Repertorio.' : 'Elige otra parte del repertorio arriba.'; chess = new Chess(); draw(); return; }
  const refs = L.refs.filter(r => cfg.scope[1] !== ':' || (cfg.scope[0] === 'c' ? r.ch.id === cfg.scope.slice(2) : opOf(r.ch)['fk'.includes(cfg.scope[0]) ? 'fid' : 'id'] === cfg.scope.slice(3))), ref = (refs.length ? refs : L.refs)[0], path = [ref.n]; while (path[0].p) path.unshift(path[0].p);
  const side = L.side, st = lineSt(L), mine = path.filter((n, i) => n.t === side && i < path.length - 1 && (n.p || ref.ch.fen)), known = n => stats[side + n.k]?.[0] >= 1, last = mine.at(st === 'ko' || hot(L) ? -8 : -4) || mine[0], first = mine.find(n => !known(n)), from = Math.min(first ? first.ply : 1e9, last?.ply ?? 0) - path[0].ply;
  line = { L, ref, path, side, from, ok: 0, ko: 0, sans: [], ucis: [], fen: ref.ch.fen || START, t0: Date.now(), st }; critBtn();
  flip = side === 'b'; chess = new Chess(line.fen); const jump = Math.max(0, from - 5);
  for (let i = 1; i <= jump; i++) rec(chess.move(mv(path[i].u)), path[i]);
  draw(jump ? path[jump].u : null); history(); const dg = isDev(L) && devGame(L), tags = [st === 'ko' ? 'fallada la última vez' : st === 'old' ? 'toca revisarla' : st === 'ok' ? 'repaso' : '', L.crit ? 'crítica' : '', dg ? `te saliste con ${X.games.devSan(dg)} contra ${X.games.player(dg, dg.color === 'w' ? 'b' : 'w')}${dg.played_at ? ', ' + new Date(dg.played_at).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}` : ''].filter(Boolean).join(', ');
  $('ctx').textContent = `${chName(ref.ch).split(' · ')[0]}${tags ? ` (${tags})` : ''}`; say1(side === 'w' ? 'Llevas blancas' : 'Llevas negras'); let cur = path[jump]; await wait(450);
  for (let i = jump + 1; i < path.length && me === run; i++) {
    const nx = path[i]; if (cur.t !== side || i - 1 < from) { await wait(cur.t !== side && i > from ? 400 : 190); if (me !== run) return; rec(play(nx.u), nx); history(); cur = nx; continue; }
    await ask(cur, nx, me); if (me !== run) return; cur = nx;
  }
  if (me === run) finish(cur);
}
function rec(m, n) { line.sans.push(m.san); line.ucis.push(n.u); line.node = n; note(n); }
function history(upto = line.sans.length) {
  const h = $('moves'), p0 = plyOf(line.fen);
  h.replaceChildren(...line.sans.map((x, i) => el('span', { className: i === upto - 1 ? 'on' : '', textContent: ((p0 + i) % 2 === 0 ? ((p0 + i) >> 1) + 1 + '. ' : i ? '' : ((p0 + i) >> 1) + 1 + '... ') + say(x) + ' ' })));
  const o = h.querySelector('.on'); if (o) h.scrollTop = o.offsetTop - h.clientHeight / 2; }

function ask(cur, want, me) {
  return new Promise(done => {
    let tries = 0, graded = false, shown = false; const id = cid(cur), card = cards.get(id), okSet = card?.ok || new Set([want.u]);
    const last = line.sans.at(-1);
    say1(last ? 'Te juegan ' + say(last) + '. ¿Qué respondes?' : (line.side === 'w' ? 'Juegan blancas. ' : 'Juegan negras. ') + '¿Qué juegas?');
    btn(0, 0, 0); canMove = true;
    const score = (ok, wrong) => { if (graded) return; graded = true; record(id, ok, wrong); line[ok ? 'ok' : 'ko']++; };
    const show = () => { shown = true; arrow(want.u); say1('Es ' + say(sanOf(want.u)) + '. Hazla en el tablero.', 'ko'); };
    onUser = async (f, t) => {
      if (me !== run) return;
      const hit = [want.u, ...okSet].find(u => u.slice(0, 4) === f + t), u = hit || f + t;
      if (u === want.u) {
        score(true); canMove = false; btn(0, 0, 0); $('why').hidden = true; const m = play(u); rec(m, want); history(); mark('good', t);
        say1((shown || tries ? 'Eso es: ' : 'Bien: ') + say(m.san), 'ok');
        await wait(450); mark('good'); return done();
      }
      if (hit) { say1('También tienes ' + say(sanOf(u)) + ' en tu repertorio. Aquí busco otra.'); return; }
      const mine = cur.ch.find(x => x.u.slice(0, 4) === f + t);
      tries++; score(false, u); mark('bad', t);
      setTimeout(() => mark('bad'), 700); refute(cur, f + t, me, () => !graded || canMove);
      if (tries > 2) show();
      else say1('No es ' + say(sanOf(f + t)) + `. Te ${tries === 1 ? 'quedan 2 intentos' : 'queda 1 intento'}.` + (mine && isBad(mine) ? ' La tienes marcada como dudosa.' : ''), 'ko');
    };
  });
}
/* Por qué no vale lo que has jugado: la línea del motor y cómo acaba, sin enseñar la buena */
let peekEnd = null, whyT = 0;
async function refute(cur, u, me) {
  const W = $('why'), tk = ++whyT, fen = chess.fen(), c = new Chess(fen), s = line.side === 'w' ? 1 : -1; let m; try { m = c.move({ ...mv(u), promotion: 'q' }); } catch { return; } u = m.from + m.to + (m.promotion || ''); W.hidden = false; W.className = ''; W.replaceChildren(el('p', { className: 'soft', textContent: `Mirando ${say(m.san)}…` }));
  const jobs = [], over = c.isGameOver(), R = {}, e0 = evals.get(cur.k); if (!e0) jobs.push({ k: 'a', fen, pv: 1 }); if (!over) jobs.push({ k: 'b', fen: c.fen(), pv: 1 }); try { await evaluate(jobs, 15, (k, r) => { R[k] = r; }, () => tk !== whyT || me !== run); } catch { W.hidden = true; return; }
  if (tk !== whyT || me !== run || W.hidden) return; const a = e0?.cp ?? R.a?.cp ?? 0, b = over ? (c.isCheckmate() ? s * 10000 : 0) : R.b.cp, soft = win(a * s) - win(b * s) < 5, us = [u, ...calm(c.fen(), R.b?.pv || [], 4)];
  const back = el('button', { className: 'fc', textContent: 'Volver a la posición', hidden: true, onclick: () => peekEnd?.() }), show = i => { const g = new Chess(fen); for (const x of us.slice(0, i + 1)) g.move(mv(x)); peekEnd = () => { peekEnd = null; back.hidden = true; W.querySelectorAll('.on').forEach(x => x.classList.remove('on')); chess = new Chess(fen); draw(line.ucis.at(-1)); canMove = true; }; chess = g; canMove = false; draw(us[i]); back.hidden = false; W.querySelectorAll('.pvm').forEach((x, j) => x.classList.toggle('on', j === i)); };
  W.className = soft ? 'okm' : ''; W.replaceChildren(...(soft ? [el('p', {}, el('b', { textContent: 'No es mala, pero no es tu repertorio.' }))] : []), el('p', {}, pvLine('why', fen, us, show).box, evTag(b, line.side)), back);
}
const sanOf = u => { const m = chess.moves({ verbose: true }).find(m => m.from + m.to === u.slice(0, 4) && (!u[4] || m.promotion === u[4])); return m ? m.san : u; };
/* Comentarios: el de la última jugada blanca y el de la última negra, cada uno con su jugada. Se quedan hasta tu siguiente jugada */
let NT = []; const noteRow = (san, ply, n) => el('p', { className: 'ntr', title: 'Tocar para editarlo', onclick: () => editNote(n) }, el('b', { textContent: ((ply >> 1) + 1) + (ply % 2 ? '... ' : '. ') + say(san) + ': ' }), n.c);
let noted = null; function note(n) {
  noted = n; const L = []; for (let a = n, i = 0; a?.p && i < 2; a = a.p, i++) if (a.c) { const k = a.ply - 1, sans = line?.all || line?.sans || []; if (sans[k]) L.unshift(noteRow(sans[k], plyOf(line.fen) + k, a)); }
  if (n?.p && !n.c && line) { const k = n.ply - 1, sn = line.sans[k]; if (sn) L.push(el('button', { className: 'fc', textContent: 'Comentar ' + ((plyOf(line.fen) + k >> 1) + 1) + ((plyOf(line.fen) + k) % 2 ? '...' : '.') + say(sn), onclick: () => editNote(n) })); } $('note').replaceChildren(...L); $('note').scrollTop = 0;
}
/* Corrige el comentario de una jugada en el capítulo que se está entrenando */
function editNote(n) {
  const ch = line.ref.ch, ta = el('textarea', { rows: 3, value: n.c || '', ariaLabel: 'Comentario' }), end = async ok => { const v = ta.value.replace(/[{}]/g, '').trim(); if (ok && v !== (n.c || '')) { const was = n.c; n.c = v; if (!await saveCh(ch)) n.c = was; else toast('Comentario guardado'); } note(noted); };
  ta.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') end(false); if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) end(true); }; $('note').replaceChildren(ta, el('div', { className: 'act' }, el('button', { className: 'main', textContent: 'Guardar', onclick: () => end(true) }), el('button', { textContent: 'Cancelar', onclick: () => end(false) }))); ta.focus();
}
/* Guarda un capítulo sin volver a montar el entrenamiento */
async function saveCh(ch) { const s0 = stale; ch.mt = toMt(treeOf(ch)); try { await X.book.save(study4.get(ch.id), ch); if (!s0) stale = false; return true; } catch (e) { console.error(e); toast('No se ha podido guardar. Comprueba la conexión.'); return false; } }

function record(id, ok, wrong) {
  const isNew = !stats[id], d = log[today()] ||= [0, 0, 0];
  stats[id] = grade(stats[id], ok, Date.now(), wrong); dirty[id] = stats[id];
  d[ok ? 0 : 1]++; if (isNew) d[2]++; dirtyLog.add(today());
}
function finish(end) {
  canMove = false; const t = line.ok + line.ko, ok = !line.ko, id = line.L.id; stats[id] = grade(stats[id], ok, Date.now(), ''); dirty[id] = stats[id]; P1.done(id, ok); X.attempt({ exercise: id, kind: 'linea', score: ok ? 1 : 0, ms: Math.min(36e5, Date.now() - line.t0) });
  say1(ok ? 'Línea OK' : `Línea KO: ${line.ko} ${line.ko === 1 ? 'fallo' : 'fallos'} de ${t}`, ok ? 'ok' : 'ko'); if (!ok) $('ctx').textContent = 'Volverá a salir dentro de unas líneas.'; else
$('ctx').textContent = chName(line.ref.ch); line.done = true; endEval(); note(end); gamesOn();
  const us = line.ucis.slice(), ch = line.ref.ch, st = study4.get(ch.id); $('li').onclick = () => X.ana.chapter(st, ch, us);
  line.at = line.sans.length; btn(0, 1, 1); nav(0); flush(); count(); scopeN();
}
/* Valoración del final de la línea: tu signo si lo has puesto; si no, la del motor, que se guarda */
async function endEval() {
  const me = line, n = me.ref.end, own = (n.n || []).map(x => EVS[x]).filter(Boolean).at(-1), put = cp => { if (line !== me) return; $('ctx').append(' · Final: ', evTag(cp, me.side, own)); }; let e = evals.get(n.k); if (e) return put(e.cp); if (own) $('ctx').append(' · Final: ' + own);
  try { let r = null; const f = fenOf(me.ref.ch, n); if (f.g.isGameOver()) return; await evaluate([{ k: 0, fen: f.fen, pv: 1 }], 16, (_, z) => { r = z; }, () => line !== me); if (!r) return; e = { cp: r.cp, d: 16, best: r.best }; evals.set(n.k, e); D.saveEvals(new Map([[n.k, e]])).catch(() => {}); if (!own) put(e.cp); } catch {}
}
/* Tus partidas que pasaron por esta línea; primero aquellas en las que te saliste */
function gamesOn(all) {
  const me = line, B = $('tgs'); if (me.ref.ch.fen) return; const L = X.games.onLine(pathTo(me.ref.end), me.side); if (!L.length) return B.replaceChildren(); const n = all ? 200 : 6, day = g => g.played_at ? new Date(g.played_at).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' }) : 'sin fecha';
  B.replaceChildren(el('h3', { textContent: L.length === 1 ? 'Una partida tuya pasó por aquí' : `${L.length.toLocaleString('es')} partidas tuyas pasaron por aquí` }), ...L.slice(0, n).map(({ g, d, deep }) => el('button', { className: 'tg1' + (d?.t === 'yo' ? ' yo' : ''), onclick: () => { me.hold = true; X.games.open(g.id, d ? d.ply + 1 : deep + 1); } }, el('b', { className: 'num', textContent: (g.result || '–').replace('1/2-1/2', '½-½') }), el('span', { textContent: X.games.player(g, g.color === 'w' ? 'b' : 'w') }), el('span', { className: 'soft', textContent: day(g) }), el('span', { className: 'tgx', textContent: !d ? 'Seguiste la línea' : d.t === 'yo' ? `Te saliste: ${X.games.devSan(g)} (tenías ${X.games.had(g)})` : `Se salió el rival: ${X.games.devSan(g)}` }))), L.length > n ? el('button', { className: 'fc', textContent: `Ver las ${L.length}`, onclick: () => gamesOn(true) }) : '');
}
function nav(d) {
  line.at = Math.max(0, Math.min(line.sans.length, line.at + d)); $('prev').disabled = !line.at; $('fwd').disabled = line.at === line.sans.length;
  if (!d) return; repaint();
}
function repaint() { chess = new Chess(line.fen); for (const s of line.sans.slice(0, line.at)) chess.move(s);
  let n = line.node; for (let i = line.sans.length; i > line.at; i--) n = n.p;
  draw(line.at ? line.ucis[line.at - 1] : null); history(line.at); note(n);
}
$('prev').onclick = () => nav(-1); $('fwd').onclick = () => nav(1);
$('next').onclick = () => start(); $('again').onclick = () => start(line.L);
document.addEventListener('keydown', e => { if ($('train').hidden || e.target.closest?.('select,input,dialog')) return; if (!$('nav2').hidden && e.key === 'ArrowLeft') nav(-1); else if (!$('nav2').hidden && e.key === 'ArrowRight') nav(1); else if (e.key === 'Enter' && !$('next').hidden && e.target.tagName !== 'BUTTON') start(); });

const lineName = l => { const r = l.refs[0], us = pathTo(r.n).map(a => a.u), g = new Chess(r.ch.fen || START), sans = us.map(u => g.move(mv(u)).san); return [chName(r.ch), `… ${seq(sans.slice(-5), Math.max(0, sans.length - 5) + plyOf(r.ch.fen))}`]; };
function count() { const A = pool(); $('cnt').textContent = warnT; $('cnt').hidden = !warnT; strip($('als'), tally(A, lineSt), 'Líneas', () => pickList('Líneas KO', A.filter(l => lineSt(l) === 'ko').map(l => [...lineName(l), () => start(l)]))); }
/* Arriba: todo, un color o una apertura; al elegir apertura, su subapertura o un capítulo */
let chosen = false;
function scopes() {
  const o = (v, t) => el('option', { value: v, textContent: t }), g = (l, ...k) => { const x = el('optgroup', { label: l }); x.append(...k); return x; }, G = X.book.groups(studies.flatMap(s => s.chapters.filter(c => !cfg.off[c.id]).map(ch => ({ s, ch, side: sideOf(ch), op: opOf(ch) })))), fk = x => 'f:' + x.k;
  const find = sc => sc[1] !== ':' ? null : G.find(x => sc[0] === 'f' || sc[0] === 'k' ? fk(x).slice(2) === sc.slice(2) : sc[0] === 'v' ? x.side === sc[2] && x.vars.some(v => v.n.id === sc.slice(3)) : x.items.some(i => i.ch.id === sc.slice(2)));
  let cur = find(cfg.scope || ''); if (!cur && !['all', 'w', 'b', 'crit'].includes(cfg.scope)) { cfg.scope = 'all'; chosen = false; }
  const S1 = $('scope'), L = c => G.filter(x => x.side === c).map(x => o(fk(x), x.f)); S1.replaceChildren(...(chosen ? [] : [o('', 'Elige qué entrenar')]), o('all', 'Todo'), o('w', 'Blancas'), o('b', 'Negras'), o('crit', '★ Críticas'), g('Con blancas', ...L('w')), g('Con negras', ...L('b'))); S1.value = !chosen ? '' : cur ? fk(cur) : cfg.scope;
  const S2 = $('scope2'); S2.hidden = !chosen || !cur || (cur.items.length < 2 && !lines.some(l => l.crit && inScope(l, fk(cur)))); if (!S2.hidden) { S2.replaceChildren(o(fk(cur), 'Toda la apertura'), o('k:' + cur.k, '★ Solo las críticas'), ...cur.vars.map(v => g(v.n.v, o('v:' + cur.side + v.n.id, `${v.n.v}: todo`), ...v.items.map(x => o('c:' + x.ch.id, x.ch.name))))); S2.value = cfg.scope; } scopeN();
}
/* Junto a cada nombre, las hechas y el total */
function scopeN() { if (!lines.length) return; const T = new Map(), add = (k, d) => { const x = T.get(k) || [0, 0]; x[0] += d; x[1]++; T.set(k, x); }; for (const l of lines) { const st = lineSt(l), d = st === 'ok' || st === 'ko' ? 1 : 0; add('all', d); add(l.side, d); if (l.crit) { add('crit', d); for (const f of new Set(l.refs.map(r => opOf(r.ch).fid))) add('k:' + l.side + f, d); } for (const k of new Set(l.refs.flatMap(r => { const n = opOf(r.ch); return ['c:' + r.ch.id, 'f:' + l.side + n.fid, 'v:' + l.side + n.id]; }))) add(k, d); } for (const q of [...$('scope').options, ...$('scope2').options]) { if (!q.value) continue; q._t ||= q.textContent; const x = T.get(q.value) || [0, 0]; q.textContent = `${q._t} (${x[0]}/${x[1]})`; } }
/* La estrella marca la línea que estás haciendo: amarilla, crítica; blanca, no */
const critBtn = () => { const L = line?.L, b = $('crit'); b.disabled = !L; b.setAttribute('aria-pressed', !!L?.crit); b.title = L?.crit ? 'Quitar de líneas críticas' : 'Marcar esta línea como crítica'; b.ariaLabel = b.title; };
$('crit').onclick = async () => { const L = line?.L; if (!L) return; const on = !L.crit, C = on ? [line.ref] : L.refs.filter(r => isCrit(r.ch, r.end)); for (const r of C) setCrit(r.ch, r.end, on); L.crit = on; critBtn(); let ok = true; for (const ch of new Set(C.map(r => r.ch))) ok = await saveCh(ch) && ok; if (!ok) { for (const r of C) setCrit(r.ch, r.end, !on); L.crit = !on; critBtn(); return; } toast(on ? 'Línea marcada como crítica' : 'Ya no es crítica'); count(); scopeN(); };
$('tset').onclick = async () => { const N = a => a.map(x => [x, x]), r = await form('Ajustes del entrenamiento', [{ k: 'mrev', t: 'Volver a pedir lo que hiciste bien', opts: MREV, v: cfg.mrev || 3 }, { k: 'depth', t: 'Entrenar hasta la jugada', opts: N([6, 8, 10, 12, 15, 20, 30]), v: cfg.depth }, { k: 'nlim', t: 'Teórico: el repertorio cuenta hasta la jugada', opts: N([8, 10, 12, 15, 18, 20, 25]), v: cfg.nlim || 15 }, { k: 'alts', t: 'Mis jugadas alternativas', opts: [[0, 'Solo mi línea principal'], [1, 'Preguntar también las alternativas']], v: +cfg.alts }], 'Guardar', 'Las líneas críticas, las que más fallas y aquellas de las que te saliste en una partida vuelven en un tercio de ese tiempo.'); if (!r) return; for (const k in r) cfg[k] = +r[k]; saveCfg(); X.games.bookChanged(); devK = null; await build(); scopes(); start(); };
const MREV = [[1, 'Al mes'], [2, 'A los 2 meses'], [3, 'A los 3 meses'], [6, 'A los 6 meses'], [12, 'Al año'], [600, 'Nunca']];
$('scope2').onchange = e => setScope(e.target.value);
$('scope').onchange = e => e.target.value && setScope(e.target.value);
function setScope(v) { cfg.scope = v; chosen = true; P1.reset(); scopes(); saveCfg(); view('train'); start(); }

/* ================= Secciones ================= */
const VIEWS = ['login', 'train', 'rep', 'stats', 'cta', 'tac', 'pla', 'exd', 'par', 'inf', 'ana', 'ent'];
let owner = 'ab', now = 'login', group = 'ap', begun = false;
/* Menú de arriba en cada sección */
const SUB = {
  ap: ['Aperturas', [['train', 'Entrenar'], ['rep', 'Repertorio'], ['stats', 'Informe']]],
  tac: ['Táctica', [['tac', 'Entrenar Táctica'], ['exd:tactica', 'Informe']]],
  pla: ['Errores', [['pla', 'Entrenar'], ['exd:error', 'Informe']]],
  par: ['Partidas', [['par', 'Lista'], ['arbol', 'Árbol']]],
  inf: ['Informes', [['inf:pro', 'Historial'], ['inf:tip', 'Errores'], ['inf:ape', 'Aperturas'], ['inf:err', 'Fases'], ['inf:res', 'Resumen']]],
};
const cur = (q, f) => document.querySelectorAll(q).forEach(b => f(b) ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
function menuBar(key) {
  const S = SUB[group], n = $('sub'); n.hidden = !S || now === 'login'; document.querySelector('header h1').classList.toggle('on', now === 'cta' || now === 'login'); if (!S) return;
  n.setAttribute('aria-label', S[0]); n.replaceChildren(...S[1].map(([k, t]) => { const b = el('button', { textContent: t, onclick: () => X.go(k) }); if (k === key) b.setAttribute('aria-current', 'page'); return b; })); const on = n.querySelector('[aria-current]'); if (on) n.scrollLeft = on.offsetLeft - n.offsetLeft + on.offsetWidth - n.clientWidth;
}
async function view(v, key) {
  if (v !== 'ana' && X.ana.isOpen()) X.ana.leave(); if (v !== 'tac' && v !== 'pla') X.exercises.halt();
  now = v; const G = { train: 'ap', rep: 'ap', stats: 'ap', tac: 'tac', pla: 'pla', par: 'par', ent: 'par', inf: 'inf' }[v]; if (G) group = G; if (v === 'cta') group = '';
  for (const s of VIEWS) $(s).hidden = s !== v; $('tabs').hidden = $('acc').hidden = v === 'login'; if (v !== 'tac' && v !== 'pla') X.exercises.stop();
  menuBar(key || (v === 'ana' ? (X.ana.state()?.kind === 'cap' ? 'rep' : X.ana.state()?.kind === 'game' ? 'par' : 'arbol') : v === 'inf' ? 'inf:' + X.reports.tab : v)); cur('#tabs button', b => b.dataset.m === group); cur('#acc', () => v === 'cta');
  if (v === 'rep') { if (stale) await build(); X.book.show(); } if (v === 'cta') account(); if (v === 'stats') { if (stale) await build(); flush(); showStats(); }
  if (v === 'par') X.games.show(); if (v === 'inf') X.reports.show(); if (v === 'tac') X.exercises.show('tactica'); if (v === 'pla') X.exercises.show('error');
  if (v === 'train' && (stale || owner !== 'ab' || !begun)) { const s = stale, re = owner !== 'ab' || !begun; begun = true; X.board.mount('ab'); if (s) { await build(); scopes(); } if (line?.hold && line.done) { line.hold = false; flip = line.side === 'b'; canMove = false; repaint(); btn(0, 1, 1); if (s) line.L = lines.find(l => l.id === line.L.id) || line.L; } else if (s || re) start(); }
  if (v !== 'ana') $(v).scrollTop = 0;
}
$('tabs').querySelectorAll('button').forEach(b => b.onclick = () => X.go({ ap: 'train', tac: 'tac', pla: 'pla', par: 'par', inf: 'inf:res' }[b.dataset.m]));
$('acc').onclick = () => view('cta');

const opS = new Set();
function showStats() {
  const A = lines.filter(() => true), S = l => stats[l.id], bySide = [['w', 'Blancas'], ['b', 'Negras']].map(([c, n]) => ({ n, items: A.filter(l => l.side === c), go: () => X.trainScope(c), sub: [...new Map(A.filter(l => l.side === c).flatMap(l => l.refs.map(r => { const n = opOf(r.ch); return [n.fid, n.f]; })))].sort((a, b) => a[1].localeCompare(b[1], 'es')).map(([fid, f]) => ({ n: f, items: A.filter(l => l.side === c && l.refs.some(r => opOf(r.ch).fid === fid)), go: () => X.trainScope('f:' + c + fid) })) })).filter(r => r.items.length);
  if (!opS.size) bySide.forEach(r => opS.add('Apertura' + r.n)); const B = el('div', { className: 'stbx' }); strip(B, tally(A, lineSt), 'Líneas', () => pickList('Líneas KO', A.filter(l => lineSt(l) === 'ko').map(l => [...lineName(l), () => { setScope('all'); start(l); }]))); const worst = A.filter(l => S(l)?.[3]).sort((a, b) => weakness(S(b)) - weakness(S(a))).slice(0, 8);
  $('sbody').replaceChildren(B, ...okko({ rows: X.attempts(['linea']), name: 'linea', X, unit: 'líneas', redo: showStats }), el('h2', { textContent: 'Por apertura' }), table('Apertura', bySide, lineSt, S, opS, showStats), ...(worst.length ? [el('h2', { textContent: 'Lo que más fallas' }), ...worst.map(l => { const [a, b] = lineName(l), s = S(l); return el('div', { className: 'wk' }, el('div', {}, el('b', { textContent: a }), el('br'), el('span', { className: 'soft', textContent: `${b}. ${s[3]} KO de ${s[2] + s[3]}` })), el('button', { textContent: 'Repetir', onclick: async () => { await X.trainScope('all'); start(l); } })); })] : []));
}

/* ================= Lo que comparten las demás secciones ================= */
const X = {
  $, el, D, L, wait, title, sideOf, treeOf: ch => treeOf(ch), fenOf: (ch, n) => fenOf(ch, n), studies: () => studies, evals: () => evals, cfg: () => cfg, saveCfg: () => saveCfg(), view: (v, k) => view(v, k), flush: () => flush(), current: () => now, stale: () => { stale = true; devK = null; OPS.clear(); X.games.bookChanged(); }, opOf: ch => opOf(ch), opAll: ch => opAll(ch), chName: ch => chName(ch), opChanged: () => { OPS.clear(); }, dropTree: id => trees.delete(id), scopes: () => { studyIndex(); scopes(); },
  trainScope: async v => { if (stale) await build(); setScope(v); }, trainLine: async (ch, end, side) => { delete cfg.off[ch.id]; await build(); const L = lines.filter(l => l.side === side && l.refs.some(r => r.ch.id === ch.id && pathTo(r.end).includes(end))); if (!L.length) return toast('Esta línea no tiene posiciones que entrenar.'); cfg.scope = 'c:' + ch.id; chosen = true; scopes(); saveCfg(); await view('train'); start(L[0]); },
  async go(k) {
    const [a, b, c] = k.split(':'); if (a === 'arbol') return X.ana.tree();
    if (a === 'exd') { X.exercises.panel(b); group = b === 'error' ? 'pla' : 'tac'; return view('exd', k); } if (a === 'inf') { X.reports.tab = b || 'res'; return view('inf', 'inf:' + X.reports.tab); } if (a === 'par') X.games.home(); return view(a);
  },
  get stats() { return stats; }, attempts: k => att.filter(a => k.includes(a.kind)).map(a => ({ at: new Date(a.at), ok: a.score >= .6, id: a.exercise })), attempt: a => { const r = { ...a, at: new Date().toISOString() }; att.push(r); D.saveAttempt(r).catch(() => {}); }, trainLines: () => lines, dirty: id => { dirty[id] = stats[id]; }, newExercises() {},
  board: {
    mount(id) { if (owner === id) return; run++; shp = []; drawFn = tapFn = null; B.classList.remove('drw'); owner = id; canMove = false; onUser = null; $(id).append(B); },
    set(fen, black, last) { flip = !!black; chess = new Chess(fen); arrow(); draw(last); }, play: u => play(u), arrow: u => arrow(u),
    shapes(a) { shp = a || []; paintShapes(); }, draw(f) { drawFn = f; B.classList.toggle('drw', !!f); }, onRight(f) { rightFn = (a, b) => { if (owner === 'nb') f(a, b); }; }, tap(f) { tapFn = f; }, icon: p => `<svg viewBox="0 0 40 40">${PIECES[(p === p.toUpperCase() ? 'w' : 'b') + p.toLowerCase()]}</svg>`, raw(map, black) { flip = !!black; shp = []; chess = { board: () => [Object.entries(map).map(([q, p]) => ({ square: q, type: p.toLowerCase(), color: p === p.toUpperCase() ? 'w' : 'b' }))] }; canMove = false; draw(); },
    ask(f) { canMove = !!f; onUser = f; if (!f) pick(null); }, flash(s) { mark('bad', s); setTimeout(() => mark('bad'), 700); },
  },
};
X.toast = toast; X.games = initGames(X); X.exercises = initExercises(X); X.types = initTypes(X); X.reports = initReports(X); X.book = initBook(X); X.ana = initBoard(X); X.sheet = initSheet(X);

/* Apertura de cada capítulo: la elegida a mano o donde caen más líneas suyas */
const OPS = new Map(); function opAll(ch) { let r = OPS.get(ch.id); if (!r || r.mt !== ch.mt.length) OPS.set(ch.id, r = { mt: ch.mt.length, ...openingOfTree(treeOf(ch), sideOf(ch), ch.fen) }); return r.all; }
function opOf(ch) { const c = cfg.caps?.[ch.id]; if (c) { const n = node(c); if (n !== NONE) return n; } opAll(ch); return OPS.get(ch.id).n; }
/* La rama de cada capítulo queda fija la primera vez: añadirle líneas no lo mueve */
function fixCaps() { let n = 0; for (const s of studies) for (const ch of s.chapters) if (!cfg.caps?.[ch.id] && ch.mt) { const o = opOf(ch); if (o !== NONE) { (cfg.caps ||= {})[ch.id] = o.id; n++; } } if (n) saveCfg(); }
const chName = ch => { const n = opOf(ch); return `${n.f}${n.v === 'General' ? '' : ': ' + n.v} · ${X.book?.full(ch) || ch.name}`; };
const studyIndex = () => { study4.clear(); for (const s of studies) for (const c of s.chapters) study4.set(c.id, s); };
const treeOf = ch => { if (!trees.has(ch.id)) trees.set(ch.id, buildTree(ch)); return trees.get(ch.id); };
const fenOf = (ch, n) => { const us = []; for (let a = n; a.p; a = a.p) us.unshift(a.u); const g = new Chess(ch.fen || START); for (const u of us) g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); return { fen: g.fen(), sans: g.history(), g }; };
/* ================= Cuenta y sincronización ================= */
function account() {
  const u = L.account(); $('uno').value = cfg.nombre || ''; $('uap').value = cfg.apellido || ''; $('who').textContent = user.email; $('lis').textContent = u ? 'Conectado como ' + u + ' en este dispositivo.' : 'Conecta tu cuenta para cargar tus partidas online e importar estudios, también los privados. La app solo podrá leerlos.';
  $('lic').textContent = u ? 'Desconectar' : 'Conectar con Lichess'; $('lic').className = u ? '' : 'main'; $('cimp').hidden = !u; X.sheet.account(); X.book.remind(); X.games.accounts(); fideBox();
}
/* Estado de la lista FIDE y rivales por identificar */
async function fideBox() { const B = $('fdb'), n = X.games.noIds(); let t; try { const i = await listInfo(), d = (Date.now() - new Date(i.at)) / 864e5; t = `Lista FIDE de ${new Date(Math.floor(i.ym / 100), i.ym % 100 - 1).toLocaleDateString('es', { month: 'long', year: 'numeric' })}, con ${i.n.toLocaleString('es')} jugadores.${d > 45 ? ' Hace más de un mes que no se renueva.' : ''}`; } catch { t = 'La lista FIDE no responde ahora.'; } B.replaceChildren(el('p', { className: 'soft', textContent: t }), n ? el('button', { textContent: `Rivales sin ID FIDE (${n})`, onclick: () => X.games.review().then(fideBox) }) : ''); }
// Solo se guarda lo que se escribe a mano: el navegador rellena estos campos por su cuenta con el correo.
for (const [i, k] of [['uno', 'nombre'], ['uap', 'apellido']]) {
  let typed = 0; const f = $(i);
  f.addEventListener('keydown', e => { if (e.isTrusted && e.key !== 'Tab' && e.key !== undefined) typed = 1; }); f.addEventListener('paste', () => typed = 1);
  f.addEventListener('beforeinput', e => { if (/^(insertText|insertComposition|insertFromPaste|delete)/.test(e.inputType)) typed = 1; });
  f.onchange = () => { const v = f.value.trim(), ok = typed && !v.includes('@'); typed = 0; if (!ok) { f.value = cfg[k] || ''; return; } cfg[k] = v; saveCfg(); $('unm').textContent = 'Guardado.'; };
  f.addEventListener('focus', () => { if (f.value !== (cfg[k] || '')) f.value = cfg[k] || ''; });
}
$('lic').onclick = async () => { if (L.account()) { await L.disconnect(); account(); } else L.connect(); };
$('out').onclick = async () => { await flush(); await D.sb.auth.signOut(); location.reload(); };
const authErr = e => /not invited|no invitado|saving new user/i.test(e.message) ? 'Ese correo no está invitado.' : /invalid login/i.test(e.message) ? 'Correo o contraseña incorrectos.' : /not confirmed/i.test(e.message) ? 'Falta confirmar el correo. Mira tu bandeja de entrada.' : /already registered/i.test(e.message) ? 'Ese correo ya tiene cuenta. Pulsa Entrar.' : /password/i.test(e.message) ? 'La contraseña tiene que tener al menos 8 caracteres.' : 'No se ha podido entrar. ' + e.message;
const auth = async create => {
  if (!$('lf').reportValidity()) return; const c = { email: $('mail').value.trim(), password: $('pass').value }; $('in').disabled = $('new').disabled = true; $('lm').textContent = 'Un momento…'; $('lm').className = 'soft';
  const { data, error } = await (create ? D.sb.auth.signUp(c) : D.sb.auth.signInWithPassword(c)); $('in').disabled = $('new').disabled = false;
  if (error) { $('lm').textContent = authErr(error); $('lm').className = 'err'; return; }
  if (!data.session) { $('lm').textContent = 'Cuenta creada. Confirma el correo que te hemos enviado y después pulsa Entrar.'; return; }
  $('pass').value = ''; enter(data.session.user);
};
$('lf').onsubmit = e => { e.preventDefault(); auth(false); }; $('new').onclick = () => auth(true);

async function enter(u, justLinked) {
  user = u; draw(); X.loading = true; await view(justLinked ? 'cta' : 'inf');
  try {
    await load(); await build(); scopes(); $('ctx').textContent = '';
    if (cards.size) { if (!$('train').hidden) start(); else stale = false; } else if (!L.account()) { say1('Aún no hay repertorio'); $('ctx').textContent = 'Créalo en Repertorio, o conecta Lichess en Cuenta para importar tus estudios.'; } else { say1('Aún no hay repertorio'); $('ctx').textContent = 'Créalo o impórtalo de Lichess en Repertorio.'; }
    if (justLinked) saveCfg('todo'); X.exercises.ready(); delete cfg.solocrit; critBtn(); X.book.sort(); fixCaps(); scopes();
    Promise.all([X.games.load().then(() => { X.loading = false; if (!$('inf').hidden) X.reports.show(); }), X.exercises.load(), X.reports.load(), D.loadAttempts().then(r => { att = r; heal(); }).catch(() => {})]).then(() => { devK = null; for (const l of lines) delete l.dev; if (!$('train').hidden) count(); if (!$('stats').hidden) showStats(); const v = ['tac', 'pla', 'par', 'inf'].find(s => !$(s).hidden); if (v) view(v); fromLink(); }).catch(e => console.error(e)).then(() => X.book.transfer(t => { $('ctx').textContent = t || $('ctx').textContent; if (t === '') { X.scopes(); if (!$('train').hidden && owner === 'ab' && !line?.ok && !line?.ko) build().then(() => start()); if (!$('rep').hidden) X.book.show(); if (!$('par').hidden) X.games.refresh(); } })).then(() => fideSync(X)).then(() => X.games.auto()).then(() => X.games.upgrade()).then(() => X.types.upgrade()).then(() => X.games.idents().catch(() => {})).then(() => { if (!isPhone) X.games.longer(X.games.list().filter(g => g.kind === 'lenta' && g.status === 'analizada' && g.errors?.length)); }).catch(e => console.error(e));
  } catch (e) { X.loading = false; $('iw').textContent = 'No he podido cargar tus datos. Comprueba la conexión y vuelve a abrir la app.'; say1('No he podido cargar tus datos.', 'ko'); $('ctx').textContent = 'Comprueba la conexión y vuelve a abrir la app.'; console.error(e); }
}
/* Vuelta desde la página que lee planillas: las jugadas llegan en el enlace */
function fromLink() { const m = location.hash.match(/^#planilla=(.+)$/); if (!m) return; window.history.replaceState(null, '', location.pathname); X.sheet.open(decodeURIComponent(m[1])); }
window.addEventListener('hashchange', () => user && fromLink());
/* Al volver a la app: trae lo que hayas cambiado en otro dispositivo */
let lastSee = Date.now();
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) { lastSee = Date.now(); return; } if (!user || Date.now() - lastSee < 20000 || X.ana.isOpen() || document.querySelector('dialog[open]')) return;
  syncCfg(false).then(ch => { if (!ch || document.querySelector('dialog[open]')) return; if (now === 'cta' && !document.activeElement?.matches('input')) account(); if (now === 'inf') X.reports.show(); }).catch(() => {});
  try { const T = new Map((await D.studyStamps()).map(r => [r.id, r.synced_at])); let ch = false; for (const s of [...studies]) if (!T.has(s.id)) { studies.splice(studies.indexOf(s), 1); ch = true; }
    for (const [id, t] of T) { const o = studies.find(s => s.id === id); if (o && +new Date(o.synced_at) === +new Date(t)) continue; const r = await D.getStudy(id); if (!r) continue; for (const c of [...(o?.chapters || []), ...r.chapters]) trees.delete(c.id); if (o) studies[studies.indexOf(o)] = r; else studies.push(r); ch = true; }
    if (ch) { X.book.sort(); X.stale(); X.scopes(); if (!$('rep').hidden) X.book.show(); } } catch {}
});
let linked = false, linkErr = ''; try { linked = await L.finishConnect(); } catch (e) { linkErr = e.message; }
const { data: { session } } = await D.sb.auth.getSession();
if (session) { await enter(session.user, linked || !!linkErr); if (linkErr) $('lis').textContent = linkErr; } else view('login');
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
