// Si la página guardada es de otra versión, se recarga una vez
if (document.documentElement.dataset.v !== '21' && !location.search.includes('r=21')) location.replace(location.pathname + '?r=21' + location.hash);
import { Chess } from './chess.js?v=21';
import { PIECES } from './pieces.js?v=21';
import { START, buildTree, addCards, answers, isBad, grade, weakness, say, seq, plyOf, evalText, evalWord, isLeaf, critNodes, mv, pathTo } from './core.js?v=21';
import * as D from './data.js?v=21';
import * as L from './lichess.js?v=21';
import { initGames } from './partidas.js?v=21';
import { initExercises } from './ejercicios.js?v=21';
import { initReports } from './informes.js?v=21';
import { initBook } from './repertorio.js?v=21';
import { initBoard } from './tablero.js?v=21';
import { initTypes } from './errores.js?v=21';
import { initSheet } from './planilla.js?v=21';
import { sheet, form, menu, toast } from './ui.js?v=21';

const $ = id => document.getElementById(id);
const el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const today = (t = Date.now()) => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const title = s => s.alias || s.name;

import { isPhone } from './partidas.js?v=21';
let studies = [], trees = new Map(), cards = new Map(), stats = {}, log = {};
const DEF = { depth: 10, neu: 30, alts: 0, sides: {}, off: {}, scope: 'all' }; let cfg = JSON.parse(JSON.stringify(DEF));

/* ================= Datos ================= */
let dirty = {}, dirtyLog = new Set(), saving = null, evals = new Map(), user = null;
const LS = () => 'pendiente-' + user.id;

async function load() {
  const r = await D.loadAll();
  studies = r.studies; stats = r.stats; log = r.log; evals = r.evals;
  cfg = { ...cfg, ...(r.profile.config || {}) }; cfg.sides ||= {}; cfg.off ||= {}; cfg0 = clone(cfg); X.types.rules();
  // respuestas que no llegaron a guardarse la última vez
  try { const o = JSON.parse(localStorage.getItem(LS()) || 'null'); if (o) for (const [k, v] of Object.entries(o)) if (!stats[k] || v[4] > stats[k][4]) dirty[k] = stats[k] = v; } catch {}
}
function flush() { return saving ||= (async () => {
  const part = dirty, days = dirtyLog; dirty = {}; dirtyLog = new Set();
  try {
    if (Object.keys(part).length) await D.saveProgress(part);
    for (const d of days) await D.saveDay(d, log[d]);
    if (!Object.keys(dirty).length) try { localStorage.removeItem(LS()); } catch {}
    warn('');
  } catch (e) {
    dirty = { ...part, ...dirty }; for (const d of days) dirtyLog.add(d);
    try { localStorage.setItem(LS(), JSON.stringify(dirty)); } catch {}
    warn('Sin guardar: se reintenta en la próxima línea');
  } finally { saving = null; }
})(); }
/* Ajustes: se guarda solo lo que cambia aquí, sobre lo último que haya guardado cualquier otro dispositivo */
let cfgT, cfg0 = {}, pushing = null; const clone = o => JSON.parse(JSON.stringify(o ?? {})), plain = o => !!o && typeof o === 'object' && !Array.isArray(o);
function diff(a, b, path = [], out = []) { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = a[k], y = b[k]; if (plain(x) && plain(y)) diff(x, y, [...path, k], out); else if (JSON.stringify(x) !== JSON.stringify(y)) out.push([[...path, k], y === undefined ? undefined : JSON.parse(JSON.stringify(y))]); } return out; }
function apply(o, D2) { for (const [path, v] of D2) { let t = o; for (const k of path.slice(0, -1)) t = plain(t[k]) ? t[k] : (t[k] = {}); const k = path.at(-1); if (v === undefined) delete t[k]; else t[k] = v; } return o; }
const blend = (t, src) => { for (const k of Object.keys(t)) if (!(k in src)) delete t[k]; for (const k in src) if (plain(t[k]) && plain(src[k])) blend(t[k], src[k]); else t[k] = src[k]; };
async function syncCfg(push) { // trae los ajustes de otros dispositivos y, si toca, guarda los de aquí
  if (pushing) await pushing.catch(() => {}); return pushing = (async () => {
    const mine = diff(cfg0, cfg); if (push && !mine.length && push !== 'todo') return false; const before = clone(cfg), r = { ...DEF, ...(await D.getConfig()) }, m = apply(clone(r), mine);
    if (push) await D.saveProfile({ config: m, lichess: L.account() || null, chesscom: m.ccuser || null }); const late = diff(before, cfg), ch = JSON.stringify(before) !== JSON.stringify(m); cfg0 = push ? clone(m) : clone(r); blend(cfg, apply(clone(m), late)); if (late.length && push) saveCfg(); X.types.rules(); return ch;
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
  if (crit.size) for (const c of cards.values()) { const k = r => crit.get(r.ch.id)?.get(r.n); c.crit = c.refs.some(r => k(r)) || c.refs.every(r => k(r) !== undefined); }
  for (const c of cards.values()) for (const r of c.refs) { const k = cost(r.n) + (r.ch.fen ? 8 : 0); if (!(c.cost < k)) c.cost = k; }
}
/* Orden de estudio: primero lo que sale antes y lo que el rival juega como línea principal */
function cost(n) { let x = n.ply * .5; for (let a = n; a.p; a = a.p) if (a.p.t !== n.t) { const i = a.p.ch.indexOf(a); if (i) x += 1.5 + i * .5; } return x; }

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
let stale = false, line = null, run = 0, lines = 0, relearn = [], recent = [];
const inScope = (c, sc = cfg.scope) => {
  if (cfg.solocrit && !c.crit) return false;
  const [k, v] = [sc.slice(0, 2), sc.slice(2)];
  if (k === 's:') return c.refs.some(r => study4.get(r.ch.id).id === v);
  if (k === 'c:') return c.refs.some(r => r.ch.id === v);
  if (sc === 'w' || sc === 'b') return c.id[0] === sc;
  if (sc === 'fail') return isWeak(c.id);
  return true;
};
const isWeak = id => { const s = stats[id]; return !!s && s[3] > 0 && (s[0] < 3 || s[3] / (s[2] + s[3]) > .34); };
const isDue = id => { const s = stats[id]; return !!s && s[1] <= Date.now(); };
const newLeft = () => cfg.neu - (log[today()]?.[2] || 0);

function choose() {
  const pool = [...cards.values()].filter(c => inScope(c));
  const r = relearn.find(x => x.at <= lines && cards.has(x.id)); if (r) { relearn = relearn.filter(x => x !== r); return cards.get(r.id); }
  const fresh = a => { const f = a.filter(c => !recent.includes(c.id)); return f.length ? f : a; };
  const top = (a, f) => fresh(a).reduce((m, c) => { const w = f(c); return !m || w > m.w ? { c, w } : m; }, null)?.c;
  const due = pool.filter(c => isDue(c.id)), neu = cfg.scope === 'fail' ? [] : pool.filter(c => !stats[c.id]);
  const only = a => { const k = a.filter(c => c.crit); return k.length ? k : a; }; // las críticas, primero
  const byWeak = c => weakness(stats[c.id]) * (.6 + Math.random() * .8);
  if (due.length && (newLeft() <= 0 || !neu.length || Math.random() < .75)) return top(only(due), byWeak);
  if (neu.length && newLeft() > 0) return top(only(neu), c => -c.cost - Math.random());
  const seen = pool.filter(c => stats[c.id]);
  // todo al día: práctica libre, con más peso para lo que fallas
  if (seen.length) { const a = fresh(seen); let x = Math.random() * a.reduce((s, c) => s + weakness(stats[c.id]), 0); for (const c of a) if ((x -= weakness(stats[c.id])) <= 0) return c; return a[0]; }
  return top(neu, c => -c.cost);
}
const say1 = (t, cls = '') => { $('ask').textContent = t; $('ask').className = cls; };
const btn = (d, n, a) => { $('dunno').hidden = !d; $('next').hidden = !n; $('again').hidden = !a; $('nav2').hidden = !a; };
const cid = n => line.side + n.k;

async function start(card, repeat) {
  if ($('train').hidden || owner !== 'ab') { stale = true; return; }
  const me = ++run; canMove = false; $('note').textContent = ''; $('moves').textContent = ''; btn(0, 0, 0); arrow();
  if (!cards.size) { say1(studies.length ? 'No hay ningún capítulo activado.' : 'Todavía no hay repertorio.'); $('ctx').textContent = 'Ve a Repertorio para crear o importar aperturas.'; return; }
  card ||= choose();
  if (!card) { say1(cfg.solocrit ? 'No hay líneas críticas aquí.' : cfg.scope === 'fail' ? 'No tienes fallos pendientes.' : 'Aquí no hay nada que preguntar.'); $('ctx').textContent = cfg.solocrit ? 'Márcalas con la estrella en Repertorio, o quita el filtro ★ de arriba.' : 'Elige otra parte del repertorio arriba.'; chess = new Chess(); draw(); count(); return; }
  recent = [card.id, ...recent].slice(0, 6);
  const refs = card.refs.filter(r => cfg.scope[1] !== ':' || (cfg.scope[0] === 'c' ? r.ch.id : study4.get(r.ch.id).id) === cfg.scope.slice(2));
  const ref = repeat || (refs.length ? refs : card.refs)[Math.floor(Math.random() * (refs.length || card.refs.length))];
  const path = []; for (let n = ref.n; n; n = n.p) path.unshift(n);
  const side = card.id[0];
  let from = path.findIndex(n => n.t === side && n.ch.length && (!stats[side + n.k] || isDue(side + n.k) || n === ref.n) && (n.p || ref.ch.fen)); if (repeat) from = Math.min(from, line?.from ?? from);
  line = { card, ref, path, side, from, ok: 0, ko: 0, sans: [], ucis: [], fen: ref.ch.fen || START, wasNew: !stats[card.id] };
  flip = side === 'b'; chess = new Chess(line.fen);
  const jump = Math.max(0, from - 5);
  for (let i = 1; i <= jump; i++) rec(chess.move({ from: path[i].u.slice(0, 2), to: path[i].u.slice(2, 4), promotion: path[i].u[4] }), path[i]);
  draw(jump ? path[jump].u : null); history(); count();
  $('ctx').textContent = title(study4.get(ref.ch.id)); say1(side === 'w' ? 'Llevas blancas' : 'Llevas negras');
  let cur = path[jump]; await wait(500);
  while (me === run) {
    if (cur.t !== side) {
      if (!cur.ch.length || cur.ply >= cfg.depth * 2) break;
      const nx = path[cur.ply + 1] || reply(cur); await wait(cur.ply >= from ? 420 : 200); if (me !== run) return;
      rec(play(nx.u), nx); history(); cur = nx; continue;
    }
    if (cur.ply >= cfg.depth * 2) break;
    const past = cur.ply >= path.length - 1, want = (!past && path[cur.ply + 1]) || answers(cur).main;
    if (!want) break;
    const s = stats[cid(cur)];
    if (cur.ply > ref.n.ply && !s && !line.wasNew && newLeft() <= 0) break;
    if (cur.ply < from || (cur !== ref.n && s && s[0] >= 3 && s[1] > Date.now())) { await wait(200); if (me !== run) return; rec(play(want.u), want); history(); cur = want; continue; }
    await ask(cur, want, me); if (me !== run) return;
    cur = want;
  }
  if (me === run) finish(cur);
}
/* El rival elige: más probable la rama con más trabajo pendiente para ti */
function reply(n) {
  const w = n.ch.map((c, i) => { const s = stats[line.side + c.k]; return (c.ch.length ? 1 : .15) * (s ? .15 + 2 * weakness(s) * (s[1] <= Date.now() ? 2 : 1) : 1) + (i ? 0 : .4); });
  let x = Math.random() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < w.length; i++) if ((x -= w[i]) <= 0) return n.ch[i]; return n.ch[0];
}
function rec(m, n) { line.sans.push(m.san); line.ucis.push(n.u); line.node = n; }
function history(upto = line.sans.length) {
  const h = $('moves'), p0 = plyOf(line.fen);
  h.replaceChildren(...line.sans.map((x, i) => el('span', { className: i === upto - 1 ? 'on' : '', textContent: ((p0 + i) % 2 === 0 ? ((p0 + i) >> 1) + 1 + '. ' : i ? '' : ((p0 + i) >> 1) + 1 + '... ') + say(x) + ' ' })));
  const o = h.querySelector('.on'); if (o) h.scrollTop = o.offsetTop - h.clientHeight / 2; }

function ask(cur, want, me) {
  return new Promise(done => {
    let tries = 0, graded = false, shown = false; const id = cid(cur), card = cards.get(id), okSet = card?.ok || new Set([want.u]);
    const last = line.sans.at(-1);
    say1(last ? 'Te juegan ' + say(last) + '. ¿Qué respondes?' : (line.side === 'w' ? 'Juegan blancas. ' : 'Juegan negras. ') + '¿Qué juegas?');
    note(cur.p ? cur : null); btn(1, 0, 0); canMove = true;
    const score = (ok, wrong) => { if (graded) return; graded = true; record(id, ok, wrong); line[ok ? 'ok' : 'ko']++; };
    const show = () => { shown = true; arrow(want.u); say1('Es ' + say(sanOf(want.u)), 'ko'); note(want); };
    $('dunno').onclick = () => { if (me !== run || shown) return; score(false); $('dunno').hidden = true; show(); };
    onUser = async (f, t) => {
      if (me !== run) return;
      const hit = [want.u, ...okSet].find(u => u.slice(0, 4) === f + t), u = hit || f + t;
      if (u === want.u) {
        score(true); canMove = false; btn(0, 0, 0); const m = play(u); rec(m, want); history(); mark('good', t);
        say1((shown || tries ? 'Eso es: ' : 'Bien: ') + say(m.san), 'ok'); note(want);
        await wait(want.c ? Math.min(2600, 700 + want.c.length * 18) : 450); mark('good'); return done();
      }
      if (hit) { say1('También tienes ' + say(sanOf(u)) + ' en tu repertorio. Aquí busco otra.'); note(null); return; }
      const mine = cur.ch.find(x => x.u.slice(0, 4) === f + t);
      tries++; score(false, u); mark('bad', t);
      setTimeout(() => mark('bad'), 700);
      if (tries > 1) { $('dunno').hidden = true; show(); }
      else { say1('No es ' + say(sanOf(f + t)) + '. Prueba otra vez.', 'ko'); note(mine && isBad(mine) ? { c: 'La tienes marcada como dudosa en el estudio. ' + mine.c } : null); }
    };
  });
}
const sanOf = u => { const m = chess.moves({ verbose: true }).find(m => m.from + m.to === u.slice(0, 4) && (!u[4] || m.promotion === u[4])); return m ? m.san : u; };
function note(n) { $('note').textContent = n?.c || ''; $('note').scrollTop = 0; }

function record(id, ok, wrong) {
  const isNew = !stats[id], d = log[today()] ||= [0, 0, 0];
  stats[id] = grade(stats[id], ok, Date.now(), wrong, cards.get(id)?.crit); dirty[id] = stats[id];
  d[ok ? 0 : 1]++; if (isNew) d[2]++; dirtyLog.add(today());
  relearn = relearn.filter(x => x.id !== id); if (!ok) relearn.push({ id, at: lines + 3 });
  count();
}
function finish(end) {
  lines++; canMove = false; const t = line.ok + line.ko;
  say1(!t ? 'Línea repasada' : line.ko ? `Línea terminada: ${line.ok} de ${t} a la primera` : 'Línea perfecta', line.ko ? '' : 'ok');
  $('ctx').textContent = title(study4.get(line.ref.ch.id)) + ' · ' + line.ref.ch.name + (isLeaf(end, line.side) ? ' · Final: ' + evalText(evals.get(end.k)?.cp) + ' (' + evalWord(evals.get(end.k)?.cp) + ')' : ''); note(end);
  const us = line.ucis.slice(), ch = line.ref.ch, st = study4.get(ch.id); $('li').onclick = () => X.ana.chapter(st, ch, us);
  line.at = line.sans.length; btn(0, 1, 1); nav(0); flush();
}
function nav(d) {
  line.at = Math.max(0, Math.min(line.sans.length, line.at + d)); $('prev').disabled = !line.at; $('fwd').disabled = line.at === line.sans.length;
  if (!d) return; chess = new Chess(line.fen); for (const s of line.sans.slice(0, line.at)) chess.move(s);
  let n = line.node; for (let i = line.sans.length; i > line.at; i--) n = n.p;
  draw(line.at ? line.ucis[line.at - 1] : null); history(line.at); note(n);
}
$('prev').onclick = () => nav(-1); $('fwd').onclick = () => nav(1);
$('next').onclick = () => start(); $('again').onclick = () => start(line.card, line.ref);
document.addEventListener('keydown', e => { if ($('train').hidden || e.target.closest?.('select,input,dialog')) return; if (!$('nav2').hidden && e.key === 'ArrowLeft') nav(-1); else if (!$('nav2').hidden && e.key === 'ArrowRight') nav(1); else if (e.key === 'Enter' && !$('next').hidden && e.target.tagName !== 'BUTTON') start(); });

function count() {
  let d = 0; for (const c of cards.values()) if (isDue(c.id) && inScope(c)) d++;
  const n = Math.max(0, newLeft()); $('cnt').textContent = warnT || `${d} por repasar, ${n} nuevas hoy`;
}
function scopes() {
  const o = (v, t) => el('option', { value: v, textContent: t }), g = (l, ...k) => { const x = el('optgroup', { label: l }); x.append(...k); return x; };
  $('scope').replaceChildren(o('all', 'Todo el repertorio'), o('w', 'Con blancas'), o('b', 'Con negras'), o('fail', 'Mis fallos'), g('Por apertura', ...studies.map(s => o('s:' + s.id, title(s)))));
  if (cfg.scope[0] === 'c' && cfg.scope[1] === ':') { const s = study4.get(cfg.scope.slice(2)), c = s?.chapters.find(c => c.id === cfg.scope.slice(2)); if (c) $('scope').append(g('Capítulo', o(cfg.scope, c.name))); else cfg.scope = 'all'; }
  $('scope').value = cfg.scope; if (!$('scope').value) $('scope').value = cfg.scope = 'all';
}
const critBtn = () => { $('crit').setAttribute('aria-pressed', !!cfg.solocrit); };
$('crit').onclick = () => { cfg.solocrit = !cfg.solocrit; saveCfg(); critBtn(); relearn = []; toast(cfg.solocrit ? 'Solo líneas críticas' : 'Todas las líneas'); start(); };
$('tset').onclick = async () => { const N = a => a.map(x => [x, x]), r = await form('Ajustes del entrenamiento', [{ k: 'depth', t: 'Entrenar hasta la jugada', opts: N([6, 8, 10, 12, 15, 20, 30]), v: cfg.depth }, { k: 'neu', t: 'Posiciones nuevas al día', opts: N([0, 10, 20, 30, 50, 100]), v: cfg.neu }, { k: 'alts', t: 'Mis jugadas alternativas', opts: [[0, 'Solo mi línea principal'], [1, 'Preguntar también las alternativas']], v: +cfg.alts }], 'Guardar', `Ahora entrenas ${cards.size.toLocaleString('es')} posiciones. Cuando se acaban las nuevas, solo repasas.`); if (!r) return; for (const k in r) cfg[k] = +r[k]; saveCfg(); await build(); start(); };
$('scope').onchange = e => setScope(e.target.value);
function setScope(v) { cfg.scope = v; relearn = []; scopes(); saveCfg(); view('train'); start(); }

/* ================= Secciones ================= */
const VIEWS = ['login', 'train', 'rep', 'stats', 'cta', 'tac', 'pla', 'exd', 'par', 'inf', 'ana', 'ent'];
let owner = 'ab', now = 'login', group = 'ap';
/* Menú de arriba en cada sección */
const SUB = {
  ap: ['Aperturas', [['train', 'Entrenar'], ['rep', 'Repertorio'], ['stats', 'Datos']]],
  tac: ['Táctica', [['tac', 'Entrenar'], ['tac:tipo', 'Mis errores'], ['tac:fallo', 'Fallados'], ['exd:tactica:temas', 'Temas'], ['exd:tactica:datos', 'Datos']]],
  pla: ['Planes', [['pla', 'Entrenar'], ['pla:fallo', 'Fallados'], ['exd:plan:datos', 'Datos']]],
  par: ['Partidas', [['par', 'Lista'], ['arbol', 'Árbol']]],
  inf: ['Informes', [['inf:res', 'Resumen'], ['inf:err', 'Errores'], ['inf:ape', 'Aperturas'], ['inf:pro', 'Progreso'], ['inf:tip', 'Tipos']]],
};
const cur = (q, f) => document.querySelectorAll(q).forEach(b => f(b) ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
function menuBar(key) {
  const S = SUB[group], n = $('sub'); n.hidden = !S || now === 'login'; document.querySelector('header h1').classList.toggle('on', now === 'cta' || now === 'login'); if (!S) return;
  n.setAttribute('aria-label', S[0]); n.replaceChildren(...S[1].map(([k, t]) => { const b = el('button', { textContent: t, onclick: () => X.go(k) }); if (k === key) b.setAttribute('aria-current', 'page'); return b; }));
}
async function view(v, key) {
  if (v !== 'ana' && X.ana.isOpen()) X.ana.leave();
  now = v; const G = { train: 'ap', rep: 'ap', stats: 'ap', tac: 'tac', pla: 'pla', par: 'par', ent: 'par', inf: 'inf' }[v]; if (G) group = G; if (v === 'cta') group = '';
  for (const s of VIEWS) $(s).hidden = s !== v; $('tabs').hidden = $('acc').hidden = v === 'login'; if (v !== 'tac' && v !== 'pla') X.exercises.stop();
  menuBar(key || (v === 'ana' ? (X.ana.state()?.kind === 'cap' ? 'rep' : X.ana.state()?.kind === 'game' ? 'par' : 'arbol') : v === 'inf' ? 'inf:' + X.reports.tab : v)); cur('#tabs button', b => b.dataset.m === group); cur('#acc', () => v === 'cta');
  if (v === 'rep') { if (stale) await build(); X.book.show(); } if (v === 'cta') account(); if (v === 'stats') { if (stale) await build(); flush(); showStats(); }
  if (v === 'par') X.games.show(); if (v === 'inf') X.reports.show(); if (v === 'tac') X.exercises.show('tactica'); if (v === 'pla') X.exercises.show('plan');
  if (v === 'train' && (stale || owner !== 'ab')) { const s = stale, re = owner !== 'ab'; X.board.mount('ab'); if (s) { await build(); scopes(); } if (s || re) start(); }
  if (v !== 'ana') $(v).scrollTop = 0;
}
$('tabs').querySelectorAll('button').forEach(b => b.onclick = () => X.go({ ap: 'train', tac: 'tac', pla: 'pla', par: 'par', inf: 'inf:res' }[b.dataset.m]));
$('acc').onclick = () => view('cta');

function showStats() {
  const all = [...cards.values()], sn = all.filter(c => stats[c.id]), master = all.filter(c => stats[c.id]?.[0] >= 4).length;
  let ok = 0, ko = 0, streak = 0; const day = i => today(Date.now() - i * 864e5);
  for (let i = 0; i < 30; i++) { const d = log[day(i)]; if (d) { ok += d[0]; ko += d[1]; } }
  for (let i = log[day(0)] ? 0 : 1; log[day(i)]; i++) streak++;
  $('tiles').replaceChildren(...[[sn.filter(c => isDue(c.id)).length, 'por repasar ahora'], [ok + ko ? Math.round(100 * ok / (ok + ko)) + ' %' : '–', 'a la primera, 30 días'], [`${sn.length.toLocaleString('es')}`, `vistas de ${all.length.toLocaleString('es')}; ${master} dominadas`], [streak, streak === 1 ? 'día seguido' : 'días seguidos']].map(([a, b]) => el('div', {}, el('b', { textContent: a }), b)));
  const ds = Array.from({ length: 14 }, (_, i) => day(13 - i)), mx = Math.max(10, ...ds.map(d => (log[d]?.[0] || 0) + (log[d]?.[1] || 0)));
  $('days').replaceChildren(...ds.map(d => { const [a, b] = log[d] || [0, 0], o = el('i', { className: 'o' }), k = el('i', { className: 'k' }); o.style.height = a / mx * 80 + '%'; k.style.height = b / mx * 80 + '%'; return el('div', { title: `${a} aciertos, ${b} fallos` }, k, o, String(+d.slice(8))); }));
  const wk = sn.filter(c => stats[c.id][3]).sort((a, b) => weakness(stats[b.id]) - weakness(stats[a.id])).slice(0, 10);
  $('weak').replaceChildren(...(wk.length ? wk.map(c => {
    const s = stats[c.id], r = c.refs[0], us = []; for (let n = r.n; n.p; n = n.p) us.unshift(n.u);
    const g = new Chess(r.ch.fen || START), sans = us.map(u => g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san);
    const w = s[5] && g.moves({ verbose: true }).find(m => m.from + m.to === s[5].slice(0, 4));
    return el('div', { className: 'wk' }, el('div', {}, el('b', { textContent: title(study4.get(r.ch.id)) + ' · ' + r.ch.name }), el('br'), el('span', { className: 'soft', textContent: `${sans.length ? '… ' + seq(sans.slice(-4), Math.max(0, sans.length - 4) + plyOf(r.ch.fen)) : 'Posición inicial'}. ${s[3]} ${s[3] === 1 ? 'fallo' : 'fallos'} de ${s[2] + s[3]}${w ? '; jugaste ' + say(w.san) : ''}` })),
      el('button', { textContent: 'Practicar', onclick: () => { cfg.scope = 'fail'; scopes(); view('train'); start(c); } }));
  }) : [el('p', { textContent: 'Aún no hay fallos. Aparecerán aquí en cuanto entrenes.' })]));
  $('by').replaceChildren(...studies.map(s => {
    const cs = all.filter(c => c.refs.some(r => study4.get(r.ch.id) === s)), se = cs.filter(c => stats[c.id]), m = se.filter(c => stats[c.id][0] >= 4).length, a = se.reduce((x, c) => x + stats[c.id][2], 0), b = se.reduce((x, c) => x + stats[c.id][3], 0);
    const i1 = el('i'), i2 = el('i'); i1.style.width = 100 * m / (cs.length || 1) + '%'; i2.style.width = 100 * (se.length - m) / (cs.length || 1) + '%';
    return el('div', { className: 'st' }, el('b', { textContent: title(s) }), el('span', { className: 'soft', textContent: a + b ? `${Math.round(100 * a / (a + b))} % de acierto, ${se.length} de ${cs.length}` : `sin empezar, ${cs.length}` }), el('div', { className: 'tr' }, i1, i2));
  }));
}

/* ================= Lo que comparten las demás secciones ================= */
const X = {
  $, el, D, L, wait, title, sideOf, treeOf: ch => treeOf(ch), fenOf: (ch, n) => fenOf(ch, n), studies: () => studies, evals: () => evals, cfg: () => cfg, saveCfg: () => saveCfg(), view: (v, k) => view(v, k), flush: () => flush(), current: () => now, stale: () => { stale = true; X.games.bookChanged(); }, dropTree: id => trees.delete(id), scopes: () => { studyIndex(); scopes(); },
  trainScope: async v => { if (stale) await build(); setScope(v); }, trainLine: async (ch, end, side) => { delete cfg.off[ch.id]; if (stale || !study4.has(ch.id)) await build(); let n = end; while (n && !(n.t === side && cards.has(side + n.k))) n = n.p; if (!n) return toast('Esta línea no tiene posiciones que entrenar.'); cfg.scope = 'c:' + ch.id; cfg.solocrit = false; critBtn(); scopes(); await view('train'); start(cards.get(side + n.k), { ch, n: cards.get(side + n.k).refs.find(r => r.ch.id === ch.id)?.n || n }); },
  async go(k) {
    const [a, b, c] = k.split(':'); if (a === 'arbol') return X.ana.tree();
    if (a === 'tac' || a === 'pla') { X.exercises.mode(a === 'tac' ? 'tactica' : 'plan', b || ''); return view(a, k); } if (a === 'exd') { X.exercises.panel(b, c); group = b === 'plan' ? 'pla' : 'tac'; return view('exd', k); } if (a === 'inf') { X.reports.tab = b || 'res'; return view('inf', 'inf:' + X.reports.tab); } if (a === 'par') X.games.home(); return view(a);
  },
  get stats() { return stats; }, dirty: id => { dirty[id] = stats[id]; }, newExercises() {},
  board: {
    mount(id) { if (owner === id) return; run++; shp = []; drawFn = tapFn = null; B.classList.remove('drw'); owner = id; canMove = false; onUser = null; $(id).append(B); },
    set(fen, black, last) { flip = !!black; chess = new Chess(fen); arrow(); draw(last); }, play: u => play(u), arrow: u => arrow(u),
    shapes(a) { shp = a || []; paintShapes(); }, draw(f) { drawFn = f; B.classList.toggle('drw', !!f); }, onRight(f) { rightFn = (a, b) => { if (owner === 'nb') f(a, b); }; }, tap(f) { tapFn = f; }, icon: p => `<svg viewBox="0 0 40 40">${PIECES[(p === p.toUpperCase() ? 'w' : 'b') + p.toLowerCase()]}</svg>`, raw(map, black) { flip = !!black; shp = []; chess = { board: () => [Object.entries(map).map(([q, p]) => ({ square: q, type: p.toLowerCase(), color: p === p.toUpperCase() ? 'w' : 'b' }))] }; canMove = false; draw(); },
    ask(f) { canMove = !!f; onUser = f; if (!f) pick(null); }, flash(s) { mark('bad', s); setTimeout(() => mark('bad'), 700); },
  },
};
X.toast = toast; X.games = initGames(X); X.exercises = initExercises(X); X.types = initTypes(X); X.reports = initReports(X); X.book = initBook(X); X.ana = initBoard(X); X.sheet = initSheet(X);

const studyIndex = () => { study4.clear(); for (const s of studies) for (const c of s.chapters) study4.set(c.id, s); };
const treeOf = ch => { if (!trees.has(ch.id)) trees.set(ch.id, buildTree(ch)); return trees.get(ch.id); };
const fenOf = (ch, n) => { const us = []; for (let a = n; a.p; a = a.p) us.unshift(a.u); const g = new Chess(ch.fen || START); for (const u of us) g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); return { fen: g.fen(), sans: g.history(), g }; };
/* ================= Cuenta y sincronización ================= */
function account() {
  const u = L.account(); $('uno').value = cfg.nombre || ''; $('uap').value = cfg.apellido || ''; $('who').textContent = user.email; $('lis').textContent = u ? 'Conectado como ' + u + ' en este dispositivo.' : 'Conecta tu cuenta para cargar tus partidas online e importar estudios, también los privados. La app solo podrá leerlos.';
  $('lic').textContent = u ? 'Desconectar' : 'Conectar con Lichess'; $('lic').className = u ? '' : 'main'; $('cimp').hidden = !u; X.sheet.account(); X.book.remind();
}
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
  user = u; draw(); await view(justLinked ? 'cta' : 'train'); say1('Cargando tu repertorio…'); $('ctx').textContent = '';
  try {
    await load(); await build(); scopes();
    if (cards.size) start(); else if (!L.account()) { say1('Aún no hay repertorio'); $('ctx').textContent = 'Créalo en Repertorio, o conecta Lichess en Cuenta para importar tus estudios.'; } else { say1('Aún no hay repertorio'); $('ctx').textContent = 'Créalo o impórtalo de Lichess en Repertorio.'; }
    if (justLinked) saveCfg('todo'); X.exercises.ready(); critBtn(); X.book.sort(); scopes();
    Promise.all([X.games.load(), X.exercises.load(), X.reports.load()]).then(() => { const v = ['tac', 'pla', 'par', 'inf'].find(s => !$(s).hidden); if (v) view(v); fromLink(); }).catch(e => console.error(e)).then(() => X.book.transfer(t => { $('ctx').textContent = t || $('ctx').textContent; if (t === '') { X.scopes(); if (!$('train').hidden && owner === 'ab' && !line?.ok && !line?.ko) build().then(() => start()); if (!$('rep').hidden) X.book.show(); if (!$('par').hidden) X.games.refresh(); } })).then(() => X.games.auto()).then(() => X.games.upgrade()).then(() => X.types.upgrade()).catch(e => console.error(e));
  } catch (e) { say1('No he podido cargar tus datos.', 'ko'); $('ctx').textContent = 'Comprueba la conexión y vuelve a abrir la app.'; console.error(e); }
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
