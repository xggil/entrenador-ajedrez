import { Chess } from './chess.js';
import { PIECES } from './pieces.js';
import { START, convertPgn, buildTree, addCards, answers, isBad, grade, weakness, say, seq, plyOf, lineEnds, rivalNodes, treeValue, holes, evalText, evalWord, isLeaf } from './core.js';
import * as D from './data.js';
import * as L from './lichess.js';
import { evaluate } from './engine.js';
import { initGames } from './partidas.js';
import { initExercises } from './ejercicios.js';
import { initReports } from './informes.js';

const $ = id => document.getElementById(id);
const el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const today = (t = Date.now()) => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const title = s => s.alias || s.name;

let studies = [], trees = new Map(), cards = new Map(), stats = {}, log = {};
let cfg = { depth: 10, neu: 30, alts: 0, sides: {}, off: {}, scope: 'all' };

/* ================= Datos ================= */
let dirty = {}, dirtyLog = new Set(), saving = null, evals = new Map(), user = null;
const LS = () => 'pendiente-' + user.id;

async function load() {
  const r = await D.loadAll();
  studies = r.studies; stats = r.stats; log = r.log; evals = r.evals;
  cfg = { ...cfg, ...(r.profile.config || {}) }; cfg.sides ||= {}; cfg.off ||= {};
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
let cfgT; const prof = () => ({ config: cfg, lichess: L.account() || null, chesscom: cfg.ccuser || null });
function saveCfg() { clearTimeout(cfgT); cfgT = setTimeout(() => D.saveProfile(prof()).catch(() => warn('Ajustes sin guardar')), 500); }
let warnT = ''; const warn = t => { if (t !== warnT) { warnT = t; count(); } };
document.addEventListener('visibilitychange', () => { if (document.hidden && user) flush(); });

const sideOf = ch => cfg.sides[ch.id] || ch.side;
const study4 = new Map();
async function build() {
  X.games.bookChanged();
  cards = new Map(); study4.clear(); let t = performance.now();
  for (const s of studies) for (const ch of s.chapters) {
    study4.set(ch.id, s);
    if (cfg.off[ch.id]) continue;
    if (!trees.has(ch.id)) trees.set(ch.id, buildTree(ch));
    addCards(cards, ch, trees.get(ch.id), sideOf(ch), cfg.depth * 2, !!+cfg.alts);
    if (performance.now() - t > 60) { await wait(0); t = performance.now(); }
  }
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
function draw(last) {
  B.replaceChildren(); pcs = {}; sel = null;
  for (let i = 0; i < 8; i++) {
    const f = el('span', { className: 'co', textContent: 'abcdefgh'[flip ? 7 - i : i] }); f.style.cssText = `left:${i * 12.5 + 10.3}%;bottom:2px`;
    const r = el('span', { className: 'co', textContent: flip ? i + 1 : 8 - i }); r.style.cssText = `left:2px;top:calc(${i * 12.5}% + 2px)`; B.append(f, r);
  }
  for (const row of chess.board()) for (const p of row) if (p) mk(p.color, p.type, p.square);
  mark('last', ...(last ? [last.slice(0, 2), last.slice(2, 4)] : []));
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
let drag = null;
B.addEventListener('pointerdown', ev => {
  if (!canMove) return; const s = at(ev); if (!s) return;
  if (sel && sel !== s && legal(sel, s)) { const f = sel; pick(null); return onUser(f, s); }
  const p = chess.get(s);
  if (p && p.color === chess.turn()) { drag = { s, was: sel === s, x: ev.clientX, y: ev.clientY, on: false }; pick(s); try { B.setPointerCapture(ev.pointerId); } catch {} } else pick(null);
});
B.addEventListener('pointermove', ev => {
  if (!drag) return; if (!drag.on && Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) < 6) return;
  drag.on = true; const e = pcs[drag.s], r = B.getBoundingClientRect(), w = r.width / 8; e.classList.add('drag');
  e.style.transform = `translate(${ev.clientX - r.left - w / 2}px,${ev.clientY - r.top - w * .75}px) scale(1.25)`;
});
const drop = ev => {
  if (!drag) return; const d = drag; drag = null; const e = pcs[d.s];
  if (!d.on) { if (d.was) pick(null); return; }
  e.classList.remove('drag'); const t = ev.type === 'pointerup' ? at(ev) : null; place(e, d.s);
  if (t && t !== d.s && canMove && legal(d.s, t)) { pick(null); onUser(d.s, t); }
};
B.addEventListener('pointerup', drop); B.addEventListener('pointercancel', drop);
function pick(s) { sel = s; mark('sel', s); mark('dot', ...(s ? new Set(chess.moves({ square: s, verbose: true }).map(m => m.to)) : [])); }

/* ================= Entrenamiento ================= */
let line = null, run = 0, lines = 0, relearn = [], recent = [];
const inScope = (c, sc = cfg.scope) => {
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
  const byWeak = c => weakness(stats[c.id]) * (.6 + Math.random() * .8);
  if (due.length && (newLeft() <= 0 || !neu.length || Math.random() < .75)) return top(due, byWeak);
  if (neu.length && newLeft() > 0) return top(neu, c => -c.cost - Math.random());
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
  if (!cards.size) { say1(studies.length ? 'No hay ningún capítulo activado.' : 'Todavía no hay estudios.'); $('ctx').textContent = 'Ve a Repertorio para activarlos o cargarlos.'; return; }
  card ||= choose();
  if (!card) { say1(cfg.scope === 'fail' ? 'No tienes fallos pendientes.' : 'Aquí no hay nada que preguntar.'); $('ctx').textContent = 'Elige otra parte del repertorio arriba.'; chess = new Chess(); draw(); count(); return; }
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
  stats[id] = grade(stats[id], ok, Date.now(), wrong); dirty[id] = stats[id];
  d[ok ? 0 : 1]++; if (isNew) d[2]++; dirtyLog.add(today());
  relearn = relearn.filter(x => x.id !== id); if (!ok) relearn.push({ id, at: lines + 3 });
  count();
}
function finish(end) {
  lines++; canMove = false; const t = line.ok + line.ko;
  say1(!t ? 'Línea repasada' : line.ko ? `Línea terminada: ${line.ok} de ${t} a la primera` : 'Línea perfecta', line.ko ? '' : 'ok');
  $('ctx').textContent = title(study4.get(line.ref.ch.id)) + ' · ' + line.ref.ch.name + (isLeaf(end, line.side) ? ' · Final: ' + evalText(evals.get(end.k)?.cp) + ' (' + evalWord(evals.get(end.k)?.cp) + ')' : ''); note(end);
  $('li').href = `https://lichess.org/study/${study4.get(line.ref.ch.id).id}/${line.ref.ch.id}`;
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
document.addEventListener('keydown', e => { if ($('train').hidden || e.target.closest?.('select,input')) return; if (!$('nav2').hidden && e.key === 'ArrowLeft') nav(-1); else if (!$('nav2').hidden && e.key === 'ArrowRight') nav(1); else if (e.key === 'Enter' && !$('next').hidden && e.target.tagName !== 'BUTTON') start(); });

function count() {
  let d = 0; for (const c of cards.values()) if (isDue(c.id) && inScope(c)) d++;
  const n = Math.max(0, newLeft()); $('cnt').textContent = warnT || `${d} por repasar, ${n} nuevas hoy`;
}
function scopes() {
  const o = (v, t) => el('option', { value: v, textContent: t }), g = (l, ...k) => { const x = el('optgroup', { label: l }); x.append(...k); return x; };
  $('scope').replaceChildren(o('all', 'Todo el repertorio'), o('w', 'Con blancas'), o('b', 'Con negras'), o('fail', 'Mis fallos'), g('Por estudio', ...studies.map(s => o('s:' + s.id, title(s)))));
  if (cfg.scope[0] === 'c' && cfg.scope[1] === ':') { const s = study4.get(cfg.scope.slice(2)), c = s?.chapters.find(c => c.id === cfg.scope.slice(2)); if (c) $('scope').append(g('Capítulo', o(cfg.scope, c.name))); else cfg.scope = 'all'; }
  $('scope').value = cfg.scope; if (!$('scope').value) $('scope').value = cfg.scope = 'all';
}
$('scope').onchange = e => setScope(e.target.value);
function setScope(v) { cfg.scope = v; relearn = []; scopes(); saveCfg(); view('train'); start(); }

/* ================= Secciones ================= */
let stale = false;
const VIEWS = ['login', 'train', 'lines', 'rep', 'stats', 'cta', 'tac', 'pla', 'par', 'inf'];
let owner = 'ab';
const cur = (q, f) => document.querySelectorAll(q).forEach(b => f(b) ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
async function view(v) {
  const ap = ['train', 'lines', 'rep', 'stats'].includes(v);
  for (const s of VIEWS) $(s).hidden = s !== v;
  $('sub').hidden = !ap; document.querySelector('header h1').classList.toggle('on', !ap); $('tabs').hidden = $('acc').hidden = v === 'login';
  cur('#sub button', b => b.dataset.v === v); cur('#tabs button', b => b.dataset.m === (ap ? 'ap' : v)); X.exercises.stop();
  if (v === 'rep') rep(); if (v === 'cta') account(); if (v === 'lines') { if (stale) await build(); showLines(); } if (v === 'stats') { flush(); showStats(); }
  if (v === 'par') X.games.show(); if (v === 'inf') X.reports.show(); if (v === 'tac') X.exercises.show('tactica'); if (v === 'pla') X.exercises.show('plan');
  if (v === 'train' && (stale || owner !== 'ab')) { const s = stale, re = owner !== 'ab'; X.board.mount('ab'); stale = false; if (s) { await build(); scopes(); } if (s || re) start(); }
  $(v).scrollTop = 0;
}
document.querySelectorAll('#sub button').forEach(b => b.onclick = () => view(b.dataset.v));
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => view(b.dataset.m === 'ap' ? 'train' : b.dataset.m));
$('acc').onclick = () => view('cta');

const opts = (id, a, k) => { $(id).replaceChildren(...a.map(x => el('option', { value: x, textContent: x }))); $(id).value = cfg[k]; $(id).onchange = async e => { cfg[k] = +e.target.value; saveCfg(); stale = true; if (k === 'depth') { await build(); depthN(); } }; };
const depthN = () => { $('depthn').textContent = cards.size.toLocaleString('es') + ' posiciones tuyas en total'; };
function rep() {
  opts('depth', [6, 8, 10, 12, 15, 20, 30], 'depth'); opts('neu', [0, 10, 20, 30, 50, 100], 'neu'); depthN();
  $('alts').value = +cfg.alts; $('alts').onchange = async e => { cfg.alts = +e.target.value; saveCfg(); stale = true; await build(); depthN(); };
  const open = new Set([...document.querySelectorAll('#studies details[open]')].map(d => d.dataset.id));
  $('studies').replaceChildren(...studies.map(s => {
    const n = s.chapters.filter(c => !cfg.off[c.id]).length, d = el('details', { open: open.has(s.id) }); d.dataset.id = s.id;
    const cnt = el('span', { className: 'soft', textContent: `${n} de ${s.chapters.length} capítulos` });
    const upd = () => { cnt.textContent = `${s.chapters.filter(c => !cfg.off[c.id]).length} de ${s.chapters.length} capítulos`; };
    const all = el('input', { type: 'checkbox', checked: n > 0 }); all.onchange = () => { for (const c of s.chapters) if (all.checked) delete cfg.off[c.id]; else cfg.off[c.id] = 1; stale = true; saveCfg(); rep(); };
    const tr = el('button', { textContent: 'Entrenar', onclick: async () => { if (stale) { stale = false; await build(); } setScope('s:' + s.id); } });
    d.append(el('summary', {}, el('span', { textContent: title(s) }), cnt), el('div', { className: 'ch' }, el('label', {}, all, 'Estudio completo'), tr),
      ...s.chapters.map(c => {
        const i = el('input', { type: 'checkbox', checked: !cfg.off[c.id] }); i.onchange = () => { if (i.checked) delete cfg.off[c.id]; else cfg.off[c.id] = 1; stale = true; saveCfg(); upd(); };
        const b = el('button', { textContent: sideOf(c) === 'w' ? 'Blancas' : 'Negras', title: 'Cambiar tu color' }); b.onclick = () => { cfg.sides[c.id] = sideOf(c) === 'w' ? 'b' : 'w'; b.textContent = sideOf(c) === 'w' ? 'Blancas' : 'Negras'; stale = true; saveCfg(); };
        const go = el('button', { textContent: 'Entrenar', onclick: async () => { delete cfg.off[c.id]; await build(); stale = false; setScope('c:' + c.id); } });
        return el('div', { className: 'ch' }, el('label', {}, i, el('span', { textContent: c.name })), b, go);
      }));
    return d;
  }));
}
$('file').onchange = async e => {
  const files = [...e.target.files]; let out = [];
  for (const f of files) {
    $('imp').textContent = `Leyendo ${f.name}…`; await wait(50);
    try {
      const got = convertPgn(await f.text()); if (!got.length) throw 0;
      for (const s of got) {
        await putStudy(s);
        out.push(`${title(s)}: ${s.chapters.length} capítulos`);
      }
    } catch (x) { out.push(`${f.name}: no he podido leerlo. Tiene que ser el PGN de un estudio de Lichess.`); }
  }
  e.target.value = ''; $('imp').textContent = 'Listo. ' + out.join('. '); await build(); stale = true; scopes(); rep();
};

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
  $, el, D, L, wait, title, sideOf, treeOf: ch => treeOf(ch), fenOf: (ch, n) => fenOf(ch, n), studies: () => studies, evals: () => evals, cfg: () => cfg, saveCfg: () => saveCfg(), view: v => view(v), flush: () => flush(),
  get stats() { return stats; }, dirty: id => { dirty[id] = stats[id]; }, newExercises() {},
  board: {
    mount(id) { if (owner === id) return; run++; owner = id; canMove = false; onUser = null; $(id).append(B); },
    set(fen, black, last) { flip = !!black; chess = new Chess(fen); arrow(); draw(last); }, play: u => play(u), arrow: u => arrow(u),
    ask(f) { canMove = !!f; onUser = f; if (!f) pick(null); }, flash(s) { mark('bad', s); setTimeout(() => mark('bad'), 700); },
  },
};
X.games = initGames(X); X.exercises = initExercises(X); X.reports = initReports(X);

/* ================= Líneas con valoración ================= */
const DEPTH = 18, HOLE_PLY = 24; let halt = null;
const treeOf = ch => { if (!trees.has(ch.id)) trees.set(ch.id, buildTree(ch)); return trees.get(ch.id); };
const fenOf = (ch, n) => { const us = []; for (let a = n; a.p; a = a.p) us.unshift(a.u); const g = new Chess(ch.fen || START); for (const u of us) g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); return { fen: g.fen(), sans: g.history(), g }; };
const val = (cp, side) => { const e = el('span', { className: 'val', textContent: evalText(cp), title: evalWord(cp) }); const x = cp == null ? 0 : side === 'w' ? cp : -cp; if (x >= 30) e.classList.add('g'); if (x <= -60) e.classList.add('b'); return e; };
function showLines() {
  if (!studies.length) { $('ls').replaceChildren(); $('lc').replaceChildren(el('p', { textContent: 'Todavía no hay estudios. Conecta Lichess en Cuenta.' })); return; }
  const id = studies.some(s => s.id === $('ls').value) ? $('ls').value : cfg.scope.startsWith('s:') && studies.some(s => s.id === cfg.scope.slice(2)) ? cfg.scope.slice(2) : studies[0].id;
  $('ls').replaceChildren(...studies.map(s => el('option', { value: s.id, textContent: title(s) }))); $('ls').value = id;
  const s = studies.find(x => x.id === id), open = new Set([...document.querySelectorAll('#lc details[open]')].map(d => d.dataset.id));
  $('lc').replaceChildren(...s.chapters.map(ch => {
    const side = sideOf(ch), root = treeOf(ch), ends = lineEnds(root, side), got = ends.filter(n => evals.has(n.k)).length, tot = treeValue(root, side, evals);
    const d = el('details'); d.dataset.id = ch.id;
    d.append(el('summary', {}, el('span', {}, ch.name, el('br'), el('span', { className: 'soft', textContent: `${side === 'w' ? 'Blancas' : 'Negras'} · ${ends.length} ${ends.length === 1 ? 'línea' : 'líneas'}${got < ends.length ? ` · ${got} valoradas` : ''}` })), val(tot, side)));
    const fill = () => { if (d.dataset.full) return; d.dataset.full = 1; d.append(...lineRows(s, ch, root, side, ends, tot)); };
    d.addEventListener('toggle', () => d.open && fill()); if (open.has(ch.id)) { fill(); d.open = true; }
    return d;
  }));
}
function common(rows) { let i = 0; if (rows.length > 1) while (rows[0][i] && rows.every(r => r[i] === rows[0][i])) i++; return i; }
function lineRows(s, ch, root, side, ends, tot) {
  const sg = side === 'w' ? 1 : -1, rows = ends.map(n => ({ n, cp: evals.get(n.k)?.cp ?? null, sans: fenOf(ch, n).sans })), c = common(rows.map(r => r.sans));
  rows.sort((a, b) => (a.cp === null) - (b.cp === null) || (a.cp - b.cp) * sg);
  const hs = holes(root, side, evals, HOLE_PLY), out = [];
  if (tot !== null) out.push(el('p', {}, 'Con juego perfecto del rival: ', val(tot, side), ', ' + evalWord(tot) + '.'));
  if (hs.length) out.push(el('p', { className: 'err', textContent: hs.length === 1 ? 'Un hueco: el rival tiene una jugada mejor que no está en tu estudio.' : hs.length + ' huecos: jugadas mejores del rival que no están en tu estudio.' }),
    ...hs.slice(0, 10).map(h => { const f = fenOf(ch, h.n), m = f.g.move({ from: h.best.slice(0, 2), to: h.best.slice(2, 4), promotion: h.best[4] }); return el('div', { className: 'ln' }, val(h.cp, side), el('span', {}, el('b', { textContent: seq([m.san], f.sans.length + plyOf(ch.fen)) }), ` tras ${seq(f.sans.slice(-4), Math.max(0, f.sans.length - 4) + plyOf(ch.fen))}`), el('span')); }));
  if (c) out.push(el('p', { className: 'soft', textContent: 'Todas empiezan por: ' + seq(rows[0].sans.slice(0, c), plyOf(ch.fen)) }));
  out.push(...rows.map(r => el('div', { className: 'ln' }, val(r.cp, side), el('span', { textContent: r.sans.length > c ? seq(r.sans.slice(c), c + plyOf(ch.fen)) : seq(r.sans, plyOf(ch.fen)) }), el('button', { textContent: 'Entrenar', onclick: () => trainLine(ch, r.n, side) }))));
  return out;
}
/* Entrena una línea concreta, entera hasta la profundidad elegida */
function trainLine(ch, end, side) { let n = end; while (n && !(n.t === side && cards.has(side + n.k))) n = n.p; if (!n) { $('em').textContent = 'Este capítulo está desactivado en Repertorio.'; return; } view('train').then(() => start(cards.get(side + n.k), { ch, n })); }
$('ls').onchange = showLines;
async function runEval(kind) {
  const s = studies.find(x => x.id === $('ls').value); if (!s || halt) return;
  const jobs = new Map(); for (const ch of s.chapters) { const side = sideOf(ch), r = treeOf(ch); for (const n of kind === 'ends' ? lineEnds(r, side) : rivalNodes(r, side, HOLE_PLY)) if (!evals.has(n.k)) jobs.set(n.k, { ch, n }); }
  if (kind === 'holes' && s.chapters.some(ch => lineEnds(treeOf(ch), sideOf(ch)).some(n => !evals.has(n.k)))) { $('em').textContent = 'Primero valora los finales de este estudio.'; return; }
  if (!jobs.size) { $('em').textContent = 'Este estudio ya está al día.'; return; }
  halt = { stop: false }; $('ev').disabled = $('ho').disabled = true; $('stop').hidden = false;
  const list = [...jobs].map(([k, j]) => ({ k, fen: fenOf(j.ch, j.n).fen })), t0 = Date.now(); let buf = new Map(), err = '';
  $('em').textContent = `Arrancando el motor: ${list.length} posiciones.`;
  const save = async () => { const b = buf; buf = new Map(); if (b.size) try { await D.saveEvals(b); } catch { err = ' Algunas no se han podido guardar.'; } };
  try {
    await evaluate(list, DEPTH, async (k, r, n) => { evals.set(k, r); buf.set(k, r); if (n % 5 === 0 || n === list.length) { const left = Math.round((Date.now() - t0) / n * (list.length - n) / 60000); $('em').textContent = `Analizadas ${n} de ${list.length}. ${left ? 'Quedan unos ' + left + ' min. ' : ''}No cierres la app.`; } if (buf.size >= 40) await save(); }, () => halt.stop);
    await save(); $('em').textContent = (halt.stop ? 'Parado. Lo analizado queda guardado.' : 'Listo.') + err;
  } catch (e) { await save(); $('em').textContent = e.message || 'El motor ha fallado.'; }
  halt = null; $('ev').disabled = $('ho').disabled = false; $('stop').hidden = true; if (!$('lines').hidden) showLines();
}
$('ev').onclick = () => runEval('ends'); $('ho').onclick = () => runEval('holes'); $('stop').onclick = () => { if (halt) halt.stop = true; };

/* ================= Cuenta y sincronización ================= */
async function putStudy(s) {
  const old = studies.find(x => x.id === s.id); if (old?.alias) s.alias = old.alias;
  await D.saveStudy(s); for (const c of [...(old?.chapters || []), ...s.chapters]) trees.delete(c.id);
  if (old) studies[studies.indexOf(old)] = s; else studies.push(s);
}
function account() {
  const u = L.account(); $('uno').value = cfg.nombre || ''; $('uap').value = cfg.apellido || ''; $('who').textContent = user.email; $('lis').textContent = u ? 'Conectado como ' + u + ' en este dispositivo.' : 'Conecta tu cuenta para traer tus estudios, también los privados. La app solo podrá leerlos.';
  $('lic').textContent = u ? 'Desconectar' : 'Conectar con Lichess'; $('lic').className = u ? '' : 'main'; $('sync').hidden = !u;
}
let syncing = false;
async function sync(quiet) {
  if (syncing || !L.account()) return; syncing = true; $('sync').disabled = true; const say2 = t => { $('syn').textContent = t; if (!quiet && !$('train').hidden) $('ctx').textContent = t; };
  try {
    const mine = (await L.listStudies()).filter(s => !/^\s*(19|20)\d\d\s*$/.test(s.name)), todo = mine.filter(s => { const o = studies.find(x => x.id === s.id); return !o || !(o.remote_updated >= s.updatedAt); }); let i = 0; const bad = [];
    for (const s of todo) { say2(`Descargando ${s.name} (${++i} de ${todo.length})…`); const g = convertPgn(await L.studyPgn(s.id)).find(x => x.id === s.id); if (!g?.chapters.length) { bad.push(s.name); continue; } g.name = s.name; g.remote_updated = s.updatedAt; await putStudy(g); }
    const seen = {}; for (const s of studies) (seen[s.name] ||= []).push(s);
    for (const g of Object.values(seen)) if (g.length > 1) for (const s of g) if (!s.alias) { const b = s.chapters.filter(c => sideOf(c) === 'b').length; s.alias = `${s.name} (${b * 2 > s.chapters.length ? 'negras' : 'blancas'})`; await D.saveStudy(s); }
    say2((todo.length ? `Listo: ${todo.length - bad.length} estudios actualizados.` : 'Todo está al día.') + (bad.length ? ' Sin jugadas que leer: ' + bad.join(', ') + '.' : ''));
    if (todo.length) { studies.sort((a, b) => title(a).localeCompare(title(b))); const was = cards.size; await build(); scopes(); if (!was) start(); else count(); if (!$('lines').hidden) showLines(); X.games.refresh(); }
  } catch (e) { say2(e.message || 'No se ha podido sincronizar.'); }
  syncing = false; $('sync').disabled = false; if (!$('cta').hidden) account();
}
$('sync').onclick = () => sync();
for (const [i, k] of [['uno', 'nombre'], ['uap', 'apellido']]) $(i).onchange = e => { cfg[k] = e.target.value.trim(); saveCfg(); $('unm').textContent = 'Guardado.'; };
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
    if (cards.size) start(); else if (!L.account()) { say1('Aún no hay repertorio'); $('ctx').textContent = 'Conecta tu cuenta de Lichess para traer tus estudios.'; if (!studies.length) view('cta'); } else say1('Trayendo tus estudios de Lichess…');
    if (justLinked) saveCfg(); X.exercises.ready();
    Promise.all([X.games.load(), X.exercises.load(), X.reports.load()]).then(() => { const v = ['tac', 'pla', 'par', 'inf'].find(s => !$(s).hidden); if (v) view(v); }).catch(e => console.error(e)).then(() => sync(cards.size > 0)).then(() => X.games.auto()).then(() => X.games.upgrade()).catch(e => console.error(e));
  } catch (e) { say1('No he podido cargar tus datos.', 'ko'); $('ctx').textContent = 'Comprueba la conexión y vuelve a abrir la app.'; console.error(e); }
}
let linked = false, linkErr = ''; try { linked = await L.finishConnect(); } catch (e) { linkErr = e.message; }
const { data: { session } } = await D.sb.auth.getSession();
if (session) { await enter(session.user, linked || !!linkErr); if (linkErr) $('syn').textContent = linkErr; } else view('login');
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
