// Tablero de análisis: motor en directo, variantes, comentarios, flechas, árbol y tus partidas en cada posición.
import { Chess } from './chess.js?v=27';
import { START, buildTree, toMt, toPgn, addMove, mv, pathTo, rootOf, walk, say, seq, plyOf, evalText, evalWord, NAG, EVS, keysOf, CRIT, NOCRIT, isCrit, setCrit, answers } from './core.js?v=27';
import { Live } from './engine.js?v=27';
import { el, menu, confirmar, toast, copy, sheet, download } from './ui.js?v=27';
import { positions, signs, win, summarize, SIGN, longer } from './analiza.js?v=27';
import { typeAll } from './errores.js?v=27';
import { evaluate } from './engine.js?v=27';
import { errData, errBlocks, evTag, delta, line } from './ficha.js?v=27';
import { isPhone } from './partidas.js?v=27';

export function initBoard(X) {
  const { $, D, board } = X, ab = {}; let S = null, U = [], live = new Live(), onEng = false, tab = 'arbol', saveT = null, idle = null, back = null;
  /* S: {kind: cap|game|libre, root, cur, fen0, side, title, study, ch, g, fold:Set, notes, black} */
  const fenAt = n => { const c = new Chess(S.fen0 || START); for (const a of pathTo(n)) c.move(mv(a.u)); return c; };
  const num = (n, first) => { const p = plyOf(S.fen0) + n.ply - 1; return p % 2 === 0 ? (p >> 1) + 1 + '. ' : first ? (p >> 1) + 1 + '... ' : ''; };
  const val = (cp, side = S.side) => { const x = side === 'w' ? cp : -cp; return el('span', { className: 'vl ' + (x > 20 ? 'vg' : x < -20 ? 'vb' : 'v0'), textContent: Math.abs(cp) === 10000 ? 'mate' : evalText(cp) }); };

  /* ---- abrir y cerrar ---- */
  async function open(o, at) {
    await flushSave(); if (!S) { back = X.current(); if (back === 'ent') back = 'par'; } if (!o.keep) U = []; S = { alt: 0, fold: new Set(), notes: {}, side: 'w', ed: new Map(), ...o }; S.black = S.side === 'b'; S.cur = at || S.root; let big = 0; walk(S.root, () => big++);
    if (big > 250) walk(S.root, n => { if (depthOf(n) >= 3 && n.p.ch[0] !== n) S.fold.add(n); });
    await X.view('ana'); label(); board.mount('nb'); tab = o.tab || 'arbol'; $('nsaved').textContent = ''; go(S.cur, false, o.em); if (S.kind === 'cap') leafEvals(); if (S.a && !S.a.lg) lengthen();
  }
  const depthOf = n => { let d = 0; for (let a = n; a.p; a = a.p) if (a.p.ch[0] !== a) d++; return d; };
  const label = () => {
    const g = S.g; $('ana').classList.toggle('isg', !!g); $('ntit').disabled = !g; $('ntit').title = g ? 'Corregir datos, analizar de nuevo o borrar' : ''; if (g) { $('ntit').replaceChildren(X.games.head(g)); X.games.fit($('ntit')); } else $('ntit').textContent = S.title; $('nback').textContent = S.ret ? (isPhone ? '‹ Partida' : '‹ Volver a la partida') : '‹ Volver';
    $('ntabs').hidden = S.kind === 'arbol'; $('ntabs').querySelector('[data-t=arbol]').textContent = g ? 'Partida' : 'Variantes'; resume();
  };
  /* Recuento, precisión y repertorio arriba */
  function resume() { const { g, a } = S, dv = g && X.games.devLabel(g); if (dv) dv.onclick = () => toBook(); $('nsum').replaceChildren(...(g?.summary && a ? [X.games.chips(g), g.summary.acc[0] != null ? X.games.accSq(g.summary.acc[0]) : ''] : []), dv || ''); $('gsum').hidden = true; }
  /* Del visor al repertorio, a la posición de antes de salirte, y vuelta */
  async function toBook() {
    const g = S.g, d = X.games.deviation(g), ret = { g, ply: d.t === 'final' ? d.mark + 1 : d.ply + 1 }; if (d.r?.ch) return ab.chapter(d.r.s, d.r.ch, pathTo(d.r.n).map(a => a.u), ret);
    if (await confirmar('Sin nada en tu repertorio', `No tienes ningún capítulo de ${X.games.opName(g)} con ${g.color === 'w' ? 'blancas' : 'negras'}. ¿Creas uno con las jugadas de esta partida?`, 'Crear capítulo')) addBook(nodeAt(Math.min(ret.ply + 1, pathTo(lastG()).length)));
  }
  const lastG = () => { let n = S.root; while (n.ch[0]?.g) n = n.ch[0]; return n; };
  /* Lleva al repertorio las jugadas hasta n, con tus comentarios y signos */
  async function addBook(n) { if (!n.p) return toast('Avanza hasta la jugada que quieras guardar.'); const s = S; await flushSave(); X.book.addLine(pathTo(n), S.fen0, S.side, { done: () => { if (S === s) { resume(); draw(); } }, open: (st, ch, us) => ab.chapter(st, ch, us, s.g ? { g: s.g, ply: n.g ? n.ply : 0 } : null) }); }
  const nodeAt = i => { let n = S.root; while (i-- > 0 && n.ch[0]) n = n.ch[0]; return n; };
  ab.chapter = (study, ch, leafKeys, ret) => { const root = X.treeOf(ch); let at = root; for (const u of leafKeys || []) { const x = at.ch.find(c => c.u === u); if (!x) break; at = x; } return open({ kind: 'cap', root, fen0: ch.fen || null, side: X.sideOf(ch), study, ch, title: X.chName(ch), ret }, at); };
  const BADS = [2, 4, 6];
  const mkRoot = (g, mt) => { const root = buildTree({ fen: g.fen || '', mt: g.moves }); let n = root; while (n.ch[0]) { n = n.ch[0]; n.g = true; } if (mt) mergeKeep(root, buildTree({ fen: g.fen || '', mt })); return root; };
  ab.game = async (g, ply, t, keep) => {
    if (!S) top0 = $('par').scrollTop; const [mt, a] = await Promise.all([D.getMt(g.id).catch(() => null), g.status === 'analizada' ? D.getAnalysis(g.id).catch(() => null) : null]), root = mkRoot(g, mt);
    const P = positions(g), sg = a ? signs(a.e, P.info) : null, er = sg ? sg.map((s, i) => BADS.includes(s.g) && P.info[i].t === g.color ? i : -1).filter(i => i >= 0) : [];
    const em = t === 'errores' && er.includes(ply) ? { i: ply, ln: 'ref' } : null, n = ply == null ? 0 : ply + (t === 'errores' && !em ? 1 : 0); let at = root; for (let i = 0; i < n && at.ch[0]; i++) at = at.ch[0]; return open({ kind: 'game', root, fen0: g.fen || null, side: g.color, g, a, P, sg, er, em, notes: a?.notes || {}, title: X.games.names(g), tab: t === 'partidas' ? t : 'arbol', lost: g.status === 'analizada' && !a, keep }, at);
  };
  let top0 = 0;
  /* Suma las variantes guardadas sin mover la línea de la partida */
  function mergeKeep(a, b) { if (b.c) a.c = b.c; if (b.n) a.n = b.n; if (b.s) a.s = b.s; for (const y of b.ch) { let x = a.ch.find(c => c.u === y.u); if (!x) { y.p = a; a.ch.push(y); } else mergeKeep(x, y); } }
  ab.free = (o = {}) => { const ch = { fen: o.fen && o.fen !== START ? o.fen : '', mt: (o.moves || []).join(' ') }, root = buildTree(ch); let at = root; while (at.ch[0]) at = at.ch[0]; return open({ kind: 'libre', root, fen0: ch.fen || null, side: o.side || (ch.fen ? ch.fen.split(' ')[1] : 'w'), title: o.title || 'Análisis libre', tab: o.tab }, at); };
  /* Árbol de tus partidas con un color */
  ab.tree = async (o = {}) => { const root = buildTree({ fen: '', mt: (o.moves || []).join(' ') }); let at = root; const op = new Set([root]); while (at.ch[0]) { at = at.ch[0]; op.add(at); } const col = o.col || X.cfg().acol || 'w'; return open({ kind: 'arbol', root, fen0: null, side: col, knd: o.knd ?? X.cfg().aknd ?? '', open: op, more: new Set(), title: 'Árbol de tus partidas' }, at); };
  /* Al cerrar un capítulo editado, lo que sea de otra subapertura pasa a la suya */
  const settle = async s => { if (s?.kind !== 'cap' || !s.edited) return; const r = await X.book.tidy([s.ch]).catch(() => null), n = (r || []).filter(x => x.en.ch !== s.ch); if (n.length) toast(`Líneas de otra subapertura: han pasado a ${[...new Set(n.map(x => `${x.a.f}: ${x.a.v}`))].slice(0, 2).join(' y ')}`); };
  ab.close = async () => { stopEngine(); await flushSave(); await settle(S); const b = back; S = null; back = null; if (b === 'ana' || !b) return X.view('train'); await X.view(b); if (b === 'par') $('par').scrollTop = top0; };
  ab.isOpen = () => !!S; ab.leave = () => { stopEngine(); const s = S; flushSave().then(() => settle(s)); S = null; back = null; }; ab.state = () => S;
  ab.toggleLib = t => { tab = t; draw(); };

  /* ---- deshacer ---- */
  const place0 = () => pathTo(S.cur).map(a => a.u);
  function snap(what) { if (S.kind === 'arbol') return; if (what && U.at(-1)?.what === what) return; U.push({ mt: toMt(S.root), at: place0(), what }); if (U.length > 60) U.shift(); undoBtn(); }
  const undoBtn = () => { $('nundo').hidden = !S || S.kind === 'arbol'; $('nundo').disabled = !U.length; };
  async function undo() {
    if (!S || !U.length) return; clearTimeout(noteT); const u = U.pop(), s = S; undoBtn(); document.querySelector('.toast')?.remove(); if (u.f) { await u.f(); if (S === s) { label(); draw(); } return; }
    if (u.g) { const g = s.g; s.dirty = false; clearTimeout(saveT); try { await D.updateGame(g.id, { ...u.g.d, mt: u.mt }); } catch { U.push(u); undoBtn(); return toast('No se ha podido deshacer.'); } X.games.replaced(g, u.g.d); if (u.g.ex.length) { await D.saveExercises(u.g.ex).catch(() => {}); X.newExercises(g.id, u.g.ex); } await ab.game(g, u.at.length, 'arbol', true); toast('Deshecho'); return; }
    const r = S.kind === 'game' ? mkRoot(S.g, u.mt) : buildTree({ fen: S.fen0 || '', mt: u.mt }); Object.assign(S.root, { ch: r.ch, c: r.c, n: r.n, s: r.s }); for (const x of S.root.ch) x.p = S.root; S.named = false; S.fold.clear(); let at = S.root; for (const m of u.at) { const x = at.ch.find(c => c.u === m); if (!x) break; at = x; } shown = null; changed(); go(at); toast('Deshecho');
  }
  ab.pushUndo = f => { U.push({ f }); undoBtn(); };

  /* ---- guardar ---- */
  function changed() {
    if (S.kind === 'libre' || S.kind === 'arbol') return; $('nsaved').textContent = 'Guardando…'; S.dirty = S.edited = true; clearTimeout(saveT); saveT = setTimeout(flushSave, 900);
  }
  async function flushSave() {
    clearTimeout(saveT); const s = S; if (!s?.dirty) return; s.dirty = false; const mt = toMt(s.root);
    try { if (s.kind === 'cap') { s.ch.mt = mt; await X.book.save(s.study, s.ch); } else { const own = hasNotes(s.root); await D.updateGame(s.g.id, { mt: own ? mt : null }); s.g.noted = own; } if (S === s) $('nsaved').textContent = 'Guardado'; }
    catch (e) { console.error(e); s.dirty = true; if (S === s) { $('nsaved').textContent = 'Sin guardar: reintento'; saveT = setTimeout(flushSave, 8000); } }
  }
  ab.flush = flushSave;
  const hasNotes = r => { let k = !!(r.c || r.s || r.ch.length > 1); walk(r, n => { if (!n.p) return; if (!n.g || n.c || n.n || n.s?.length) k = true; }); return k; };

  /* ---- moverse ---- */
  /* em: {i, ln}: posición de antes del error i, sobre la línea del castigo (ref) o la mejor (best) */
  function go(n, step, em) {
    S.cur = n; S.alt = 0; S.pv = null; S.em = em || null; S.wr = false; for (let a = n; a; a = a.p) if (S.fold.delete(a) && S.named) names(a); const c = fenAt(n); S.c = c;
    if (step && n.p) board.play(n.u); else board.set(c.fen(), S.black, n.u || null);
    board.shapes([...auto(n), ...(n.s || [])]); board.ask(c.isGameOver() ? null : onMove); draw(); look();
  }
  const onMain = n => n.g || !n.p, mineBad = i => !!S.sg && i >= 0 && BADS.includes(S.sg[i].g) && S.P.info[i].t === S.g.color;
  const goErr = (i, ln = 'ref') => go(nodeAt(i), false, { i, ln });
  /* El error que se está mirando: el elegido con las flechas o el de la jugada actual */
  const errAt = () => S.em ? S.em.i : S.pv ? S.pv.err ?? -1 : S.sg && S.cur.g && BADS.includes(S.sg[S.cur.ply - 1].g) ? S.cur.ply - 1 : -1;
  const data = i => { let d = S.ed.get(i); if (!d) { d = errData(S.g, S.a, S.P, i, i && S.sg[i - 1].d >= 10); d.g = S.sg[i].g; S.ed.set(i, d); } return d; };
  /* En rojo lo que se jugó, en verde lo mejor */
  const auto = n => { const i = S.em ? S.em.i : S.sg && n.g ? n.ply - 1 : -1; return mineBad(i) ? ['R' + S.P.info[i].u.slice(0, 4), ...(S.a.e[i][1] ? ['G' + S.a.e[i][1].slice(0, 4)] : [])] : []; };
  /* ¿La partida siguió igual que el castigo? Entonces no hay nada que enseñar aparte */
  const played = d => { const m = S.g.moves.split(' ').slice(d.i, d.i + d.ref.length); return m.length === d.ref.length && m.every((u, k) => u === d.ref[k]); };
  const viewOf = (i, ln) => { const d = data(i); return { id: i + ln, ln, err: i, fen: d.fen, us: ln === 'ref' ? d.ref : d.best, at: i }; };
  ab.refresh = () => S && go(S.cur);
  async function onMove(f, t, drop) {
    const opts = S.c.moves({ verbose: true }).filter(m => m.from === f && m.to === t); let p = ''; if (!opts.length) return;
    if (opts[0].promotion) { p = await menu('Coronar', [['Dama', 'q'], ['Torre', 'r'], ['Alfil', 'b'], ['Caballo', 'n']]); if (!p) { go(S.cur); return; } }
    play(f + t + p);
  }
  function play(u) { const was = S.cur.ch.some(c => c.u === u); if (!was) snap(); const n = addMove(S.cur, u, S.fen0 || ''); go(n, true); if (!was) changed(); }
  const step = {
    first: () => go(S.root), prev: () => S.pv ? preview(S.pv, S.pv.i - 1) : S.cur.p && go(S.cur.p), last: () => { if (S.pv) return preview(S.pv, S.pv.us.length - 1); let n = S.cur; while (n.ch[0]) n = n.ch[0]; go(n); },
    next: () => { if (S.pv) return preview(S.pv, S.pv.i + 1); if (S.em) { const { i, ln } = S.em; if (ln === 'ref' && played(data(i))) return go(nodeAt(i + 1), true); return preview(viewOf(i, ln), 0); } if (S.cur.ch[S.alt]) go(S.cur.ch[S.alt], true); },
  };
  /* Abajo y arriba: en un error, pasan del castigo a la línea mejor y al revés. Si no, eligen entre las continuaciones o cambian de línea */
  function other(d) { const n = S.cur, e = errAt(); if ((S.em || S.pv) && e >= 0) { const ln = S.pv?.ln || S.em.ln; if (d > 0 ? ln === 'ref' : ln === 'best') goErr(e, d > 0 ? 'best' : 'ref'); return; } if (S.pv) return; if (n.ch.length > 1) { S.alt = (S.alt + d + n.ch.length) % n.ch.length; under(); return; } const L = n.p?.ch; if (L?.length > 1) return go(L[(L.indexOf(n) + d + L.length) % L.length]); if (mineBad(e)) goErr(e, d > 0 ? 'best' : 'ref'); }
  /* Enseña en el tablero una línea que no está en la partida: la mejor o el castigo */
  function preview(v, i) {
    if (v.err != null) { const n = nodeAt(v.err); if (S.cur !== n || !S.em) { S.cur = n; S.c = fenAt(n); } S.em = { i: v.err, ln: v.ln }; }
    if (i < 0) return go(S.cur, false, S.em); if (i >= v.us.length) return; S.pv = v; v.i = i; const c = new Chess(v.fen); for (const u of v.us.slice(0, i + 1)) c.move(mv(u)); board.set(c.fen(), S.black, v.us[i]); board.shapes([]); board.ask(null); live.stop(); draw(); barFor(c, null);
  }
  const paintPv = () => { let last = null; document.querySelectorAll('#ana .pvm').forEach(b => { const on = !!S?.pv && b.dataset.l === S.pv.id && +b.dataset.i === S.pv.i; b.classList.toggle('on', on); if (on && b.closest('#nt')) last = b; }); if (last) seeIn($('nt'), last); };
  const seeIn = (T, on) => { const y = on.getBoundingClientRect().top - T.getBoundingClientRect().top + T.scrollTop; if (y < T.scrollTop || y > T.scrollTop + T.clientHeight - 34) T.scrollTop = Math.max(0, y - T.clientHeight / 2); };

  /* ---- pintar ---- */
  function draw() {
    if (!S) return; $('nfirst').disabled = $('nprev').disabled = !S.cur.p && !S.pv; $('nnext').disabled = $('nlast').disabled = !S.cur.ch.length; undoBtn();
    document.querySelectorAll('#ntabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === tab)); $('nmot').setAttribute('aria-pressed', onEng); $('ana').classList.toggle('gp', tab === 'partidas' && S.kind !== 'arbol');
    if (S.pv) $('nnext').disabled = S.pv.i >= S.pv.us.length - 1; else if (S.em) $('nnext').disabled = false; if (S.kind === 'arbol') games(); else if (tab === 'arbol') tree(); else explorer(); under(); actions(); const G = $('ngr'); G.hidden = !S.a || S.kind !== 'game'; if (!G.hidden) graph(G);
  }
  const noteOf = n => S.kind === 'game' && n.g ? S.notes[n.ply - 1] : null;
  /* ---- debajo del tablero: jugada, valoración, error, mejor, comentario y símbolos ---- */
  let shown = null, noteT = null;
  const evs = n => (n.n || []).map(x => EVS[x]).filter(Boolean).join(' '), signOf = n => (n.n || []).map(x => NAG[x] || '').join('') || (n.g && S.sg ? SIGN[S.sg[n.ply - 1].g] || '' : ''), full = n => num(n, true) + say(sanOf(n)) + signOf(n);
  /* La jugada N, O o T de la partida */
  const devOf = () => { if (S.kind !== 'game') return null; const d = X.games.deviation(S.g), T = X.games.DEV[d.t]; return T ? { ...d, at: d.t === 'final' ? d.mark : d.ply, l: T[2] } : null; };
  /* Marco del tablero: color del error si la última jugada es un error tuyo; amarillo si es la N, O o T; azul si hay varias continuaciones */
  function frame() {
    const n = S.cur, i = S.pv ? (S.pv.ln === 'ref' && !S.pv.i ? S.pv.err : -1) : !S.em && n.g ? n.ply - 1 : -1, d = !S.pv && !S.em && n.g ? devOf() : null, B = $('nb').classList;
    const c = mineBad(i) ? 'fr' + S.sg[i].g : d && d.at === n.ply - 1 ? 'frY' : n.ch.length > 1 && S.kind !== 'arbol' && !S.pv && !S.em ? 'frB' : ''; for (const x of ['fr2', 'fr4', 'fr6', 'frY', 'frB']) B.toggle(x, x === c);
  }
  function under() {
    const n = S.cur, B = $('nu'), kids = n.ch.length > 1; frame(); B.hidden = S.kind === 'arbol'; if (B.hidden) return; const L = S.em ? [] : kids ? n.ch : n.p?.ch.length > 1 ? n.p.ch : [], alts = $('nalt'); alts.hidden = !L.length || !!S.pv; alts.className = kids ? 'kids' : ''; const pv = $('npv'), own9 = !!S.pv && S.pv.err != null && mineBad(S.pv.err); pv.hidden = !S.pv || own9;
    if (S.pv) pv.replaceChildren(el('span', { textContent: S.pv.ln === 'best' ? 'Viendo lo mejor' : S.pv.ln === 'ref' ? 'Viendo el error' : 'Viendo la línea' }), el('button', { textContent: 'Guardar como variante', onclick: keepPv }), el('button', { className: 'main', textContent: 'Volver', onclick: () => go(S.cur, false, S.em) }));
    if (L.length) alts.replaceChildren(el('span', { className: 'soft', textContent: kids ? 'Sigue' : 'O bien' }), ...L.map((x, i) => { const b = el('button', { textContent: full(x), onclick: () => go(x, x.p === S.cur) }); b.setAttribute('aria-pressed', kids ? i === S.alt : x === n); return b; }));
    const e = errAt(); headLine(n, e); comment(n); const o = info(n, e); $('nau').replaceChildren(...o); $('nau').hidden = !o.length; typeLine(e); paintPv(); const sel = $('nau').querySelector('.fb.sel'), C = $('nsc').scrollHeight > $('nsc').clientHeight + 4 ? $('nsc') : $('nu'); if (sel && C.scrollHeight > C.clientHeight + 4) { const y = sel.getBoundingClientRect().top - C.getBoundingClientRect().top + C.scrollTop; C.scrollTop = Math.max(0, sel.offsetHeight > C.clientHeight || y < C.scrollTop || y + sel.offsetHeight > C.scrollTop + C.clientHeight ? y - 4 : C.scrollTop); }
  }
  /* Error 1/10 · 21. Df3?! · tipo · origen · −0,78 (+1,27 a +0,49) */
  function headLine(n, e) {
    const o = []; if (S.er?.length) { const T = S.er.length, at = S.er.indexOf(e), pl = S.em ? S.em.i + 1 : onMain(n) ? n.ply : pathTo(n).filter(a => a.g).length, nx = S.er.findIndex(i => i + 1 > pl), pr = S.er.findLastIndex(i => i + 1 < pl), b = (t, k, l) => el('button', { textContent: t, disabled: k < 0, ariaLabel: l, title: l, onclick: () => goErr(S.er[k]) }); o.push(el('span', { className: 'nerr' }, b('‹', pr, 'Error anterior'), el('span', { className: 'num', title: 'Tus errores en esta partida', textContent: `Error ${at < 0 ? '–' : at + 1}/${T}` }), b('›', nx, 'Error siguiente'))); }
    if (mineBad(e)) { const d = data(e), x = S.g.errors?.find(z => z.p === e); o.push(el('b', { className: 'nmv ebx s' + d.g, textContent: seq([d.san], plyOf(S.fen0) + e) + SIGN[d.g] }), ...(x ? tyBtns(x) : []), delta(d, X.games.val, S.g.color)); }
    else { const i = n.ply - 1, main = S.sg && n.g; o.push(el('b', { className: 'nmv', textContent: n.p ? full(n) : 'Inicio' }), evs(n) ? el('span', { className: 'nev1', textContent: evs(n) }) : ''); if (main) o.push(BADS.includes(S.sg[i].g) ? delta(data(i), X.games.val, S.g.color) : el('span', { className: 'nab' }, X.games.val(S.a.e[i + 1][0], S.g.color))); }
    $('nhd').replaceChildren(...o);
  }
  const EVW = { 10: 'Igualdad', 13: 'Posición poco clara', 14: 'Ligera ventaja blanca', 15: 'Ligera ventaja negra', 16: 'Ventaja blanca', 17: 'Ventaja negra', 18: 'Ventaja decisiva blanca', 19: 'Ventaja decisiva negra' };
  const NAGW = { 1: 'Buena', 2: 'Mala', 3: 'Muy buena', 4: 'Muy mala', 5: 'Interesante', 6: 'Dudosa' };
  /* Signos y opciones de una jugada: botón derecho, pulsación larga o el icono */
  async function annot(n) {
    if (!n?.p) return toast('Elige una jugada.'); if (S.kind === 'arbol') return; const s = S, box = el('div', { className: 'ano' }), row = (L, M, W) => el('div', { className: 'nsr' }, ...L.map(x => { const on = !!n.n?.includes(x), b = el('button', { type: 'button', textContent: M[x], title: W[x], ariaLabel: W[x], className: 'ng' + x, onclick: () => { snap(); n.n = [...(n.n || []).filter(z => !M[z]), ...(on ? [] : [x])]; if (!n.n.length) n.n = null; changed(); draw(); paint(); } }); b.setAttribute('aria-pressed', on); return b; })), paint = () => box.replaceChildren(row([3, 1, 5, 6, 2, 4], NAG, NAGW), row([10, 13, 14, 15, 16, 17, 18, 19], EVS, EVW)); paint();
    const v = await sheet(num(n, true) + say(sanOf(n)), [box, ...opts(n).map(([t, f, c]) => el('button', { type: 'button', className: 'mi ' + (c || ''), textContent: t, onclick: e => e.target.closest('dialog').end(f) }))], [], 'anod'); if (S === s && typeof v === 'function') v();
  }
  /* Comentario: se ve si lo hay; se escribe con el icono o la tecla C */
  function comment(n) { const T = $('ntx'), V = $('nct'); if (shown !== n) { endNote(); shown = n; T.value = n.c || ''; $('nsc').scrollTop = 0; } T.hidden = !S.wr; V.hidden = S.wr || !n.c || errAt() >= 0 && !!S.em; V.textContent = n.c || ''; $('ncom').setAttribute('aria-pressed', !!n.c); if (S.wr) grow(); }
  function write() { if (S.kind === 'arbol') return; const e = errAt(); if (S.em && mineBad(e)) { const t = $('nty').querySelector('textarea'); if (t) { t.focus(); return; } } S.wr = !S.wr; comment(S.cur); if (S.wr) { const T = $('ntx'); T.focus(); T.setSelectionRange(T.value.length, T.value.length); } }
  $('nct').onclick = () => { S.wr = false; write(); };
  const grow = () => { const t = $('ntx'); t.style.height = 'auto'; t.style.height = Math.min(130, t.scrollHeight + 2) + 'px'; };
  const endNote = () => { if (U.at(-1)?.what === 'c') U.at(-1).what = null; };
  $('ntx').oninput = e => { const n = shown; if (!S || !n) return; snap('c'); n.c = e.target.value.replace(/[{}]/g, ''); grow(); changed(); clearTimeout(noteT); noteT = setTimeout(() => { if (S && tab === 'arbol') tree(); }, 500); };
  $('ntx').onblur = () => { endNote(); setTimeout(() => { if (S?.wr && document.activeElement !== $('ntx')) { S.wr = false; comment(S.cur); if (tab === 'arbol') tree(); } }, 150); }; $('ntx').onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); e.target.blur(); } };
  function keepPv() { const v = S.pv; snap(); let a = v.at != null ? nodeAt(v.at) : S.cur; for (const u of v.us.slice(0, v.i + 1)) a = addMove(a, u, S.fen0 || ''); S.named = false; changed(); tab = 'arbol'; go(a); toast('Guardada como variante'); }
  /* Lo que dicen el análisis o Claude de la jugada actual */
  function info(n, e) {
    if (S.kind === 'game' && !S.a) return S.run || S.lost ? [el('p', { textContent: S.run || 'No se ha podido cargar el análisis. Comprueba la conexión.' }), S.run ? el('button', { textContent: 'Parar', onclick: X.games.halt }) : '', S.run && isPhone ? el('p', { className: 'soft', textContent: 'No cambies de app ni bloquees el móvil hasta que termine.' }) : ''] : [];
    const i = e, cl = noteOf(n); if (i < 0) return cl ? [el('p', { className: 'nwhy' }, cl)] : [];
    const d = data(i), me = mineBad(i), B = errBlocks(d, S.g, (ln, k) => preview(viewOf(i, ln), k), i); if (me) { const cur = S.pv?.ln || S.em?.ln; B.forEach((b, k) => { if (!b) return; const ln = k ? 'best' : 'ref', h = b.firstChild; b.classList.toggle('sel', cur === ln); h.replaceChildren(el('button', { textContent: k ? 'Lo mejor' : 'El error', title: 'Ver desde antes del error', onclick: () => goErr(i, ln) }), S.pv && cur === ln ? el('button', { className: 'fbg', textContent: 'Guardar como variante', onclick: keepPv }) : ''); }); return B; }
    return [el('p', { className: 'nln' }, el('b', { textContent: 'Fallo del rival: ' }), line(i + 'ref', d.fen, d.ref.slice(0, 7), k => preview(viewOf(i, 'ref'), k), SIGN[d.g]).box), el('p', { className: 'nln' }, el('b', { textContent: 'Mejor: ' }), line(i + 'best', d.fen, d.best.slice(0, 7), k => preview(viewOf(i, 'best'), k)).box)];
  }
  /* Tipo y origen, que se cambian al tocarlos, y tu comentario del error */
  function tyBtns(x) {
    const g = S.g, Y = X.types, t = Y.of(x);
    return [el('button', { className: 'tyb', title: `${Y.get(t).d} (${Y.who(x)})`, onclick: async () => { const s = S, v = await Y.choose('¿Qué tipo de error es?', t); if (!v || v === t) return S === s && draw(); const was = [x.y, x.by]; if (await Y.set([[g, x]], v)) { ab.pushUndo(async () => { [x.y, x.by] = was; if (!x.by) delete x.by; await Y.store(g); }); toast('Cambiado a ' + Y.name(v)); } if (S === s) draw(); } }, el('span', { className: 'soft', textContent: 'Tipo ' }), Y.name(t), el('span', { textContent: ' ▾' })),
      el('button', { className: 'tyb', title: 'Origen: ' + Y.orig[Y.org(x)][1], onclick: async () => { const s = S, was = [x.o, x.oj], v = await Y.chooseOrg(Y.org(x)); if (v && v !== Y.org(x) && await Y.setOrg(g, x, v)) { ab.pushUndo(async () => { [x.o, x.oj] = was; if (!x.oj) delete x.oj; await Y.store(g); }); toast('Origen cambiado'); } if (S === s) draw(); } }, el('span', { className: 'soft', textContent: 'Origen ' }), Y.orig[Y.org(x)][0], el('span', { textContent: ' ▾' }))];
  }
  let tyFor = null;
  function typeLine(e) {
    const B = $('nty'), x = mineBad(e) ? S.g.errors?.find(z => z.p === e) : null; B.hidden = !x; if (!x) { tyFor = null; return B.replaceChildren(); } if (tyFor === x && B.contains(document.activeElement)) return; tyFor = x; const g = S.g, Y = X.types;
    const ta = el('textarea', { rows: 1, value: x.nt || '', placeholder: 'Tu comentario: qué pensaste, por qué no lo viste', ariaLabel: 'Tu comentario' }); let tm; const fit2 = () => { ta.style.height = 'auto'; ta.style.height = Math.min(110, ta.scrollHeight + 2) + 'px'; }, save = () => { clearTimeout(tm); if ((x.nt || '') === ta.value.trim()) return; if (ta.value.trim()) x.nt = ta.value.trim(); else delete x.nt; $('nsaved').textContent = 'Guardando…'; Y.store(g).then(() => { $('nsaved').textContent = 'Guardado'; }).catch(() => { $('nsaved').textContent = 'Sin guardar'; }); if (S?.g === g && tab === 'arbol') tree(); }; ta.oninput = () => { fit2(); clearTimeout(tm); tm = setTimeout(save, 900); }; ta.onblur = save; ta.onkeydown = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); ta.blur(); } };
    B.replaceChildren(ta); requestAnimationFrame(fit2);
  }
  /* Alarga las líneas de los errores de partidas analizadas antes; se guarda una vez */
  async function lengthen() { const s = S; try { if (await longer(s.g, s.a, () => S !== s, s.P)) { await D.updateGame(s.g.id, { analysis: s.a }); if (S === s) { s.ed.clear(); if (!s.pv) draw(); } } } catch (e) { console.error(e); } }
  /* Valora los finales de línea del capítulo que aún no tienen valoración */
  async function leafEvals() {
    const s = S, L = []; walk(s.root, n => { if (n.p && !n.ch.length && !X.evals().has(n.k)) L.push(n); }); if (!L.length) return; const jobs = L.slice(0, isPhone ? 12 : 150).map(n => ({ k: n.k, fen: fenAt(n).fen(), pv: 1 })); let buf = new Map(); const put = () => { const b = buf; buf = new Map(); if (b.size) D.saveEvals(b).catch(() => {}); if (S === s && !s.pv && tab === 'arbol') tree(); };
    try { await evaluate(jobs, 16, (k, r) => { const e = { cp: r.cp, d: 16, best: r.best }; X.evals().set(k, e); buf.set(k, e); if (buf.size >= 20) put(); }, () => S !== s); } catch (e) { console.error(e); } put();
  }
  function graph(G) {
    const e = S.a.e, n = e.length - 1, y = i => (100 - win(e[i][0])) * .8, pts = e.map((_, i) => `${i / n * 300},${y(i).toFixed(1)}`).join(' '), tk = [], at = onMain(S.cur) ? S.cur.ply : -1; for (let k = 5; 2 * k <= n; k += 5) tk.push(k);
    G.innerHTML = `<svg viewBox="0 0 300 80" preserveAspectRatio="none" role="img" aria-label="Valoración a lo largo de la partida"><rect width="300" height="80" fill="var(--gk)"/><polygon points="0,80 ${pts} 300,80" fill="var(--gw)"/><line x1="0" x2="300" y1="40" y2="40" stroke="var(--soft)" stroke-width="1" vector-effect="non-scaling-stroke"/>${S.er.map(i => { const q = S.sg[i].g; return `<line x1="${(i + 1) / n * 300}" x2="${(i + 1) / n * 300}" y1="0" y2="80" stroke="${q === 6 ? '#d98200' : 'var(--hit)'}" stroke-width="${q === 4 ? 3 : 2}" vector-effect="non-scaling-stroke"/>`; }).join('')}${at < 0 ? '' : `<line x1="${at / n * 300}" x2="${at / n * 300}" y1="0" y2="80" stroke="#2f7de1" stroke-width="2" vector-effect="non-scaling-stroke"/>`}</svg><div class="tk">${tk.map(k => `<i class="${k % 10 ? '' : 'm'}" style="left:${2 * k / n * 100}%">${k % 10 ? '' : k}</i>`).join('')}</div>`;
    G.firstChild.onclick = ev => { const r = ev.currentTarget.getBoundingClientRect(); go(nodeAt(Math.round((ev.clientX - r.left) / r.width * n))); };
  }
  async function analizar() { const g = S.g, s = S; tab = 'arbol'; s.run = 'Analizando…'; draw(); const n = await X.games.run([g], t => { if (S !== s) return; s.run = t; const p = $('nau').firstChild; if (p) p.textContent = t; }); s.run = ''; if (S !== s) return; if (n) { await flushSave(); ab.game(g, null).then(() => S.er?.length && goErr(S.er[0])); } else draw(); }
  const sanOf = n => n.san ||= (() => { const c = fenAt(n.p); return c.move(mv(n.u)).san; })();
  /* Da nombre a todas las jugadas de una vez, sin recalcular la partida en cada una */
function names(from) { const c = from ? fenAt(from) : new Chess(S.fen0 || START), run = n => { for (const x of n.ch) { if (x.san && S.fold.has(x)) continue; const m = c.move(mv(x.u)); x.san = m.san; if (!S.fold.has(x)) run(x); c.undo(); } }; run(from || S.root); S.named = true; }
  const NB = new WeakMap();
  { const T = $('nt'); let lp = 0, hit = 0; T.addEventListener('contextmenu', e => { const n = NB.get(e.target.closest('.mvb')); if (!n) return; e.preventDefault(); if (Date.now() - hit > 800) { hit = Date.now(); go(n); annot(n); } }); T.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; const n = NB.get(e.target.closest('.mvb')); if (!n) return; const y = T.scrollTop; clearTimeout(lp); lp = setTimeout(() => { if (Math.abs(T.scrollTop - y) > 6) return; hit = Date.now(); navigator.vibrate?.(15); go(n); annot(n); }, 480); }); for (const t of ['pointerup', 'pointercancel', 'scroll']) T.addEventListener(t, () => clearTimeout(lp)); T.addEventListener('click', e => { if (Date.now() - hit < 500) { e.stopPropagation(); e.preventDefault(); } }, true); }
  const badge = n => {
    const o = [], e = X.evals().get(n.k); let last = n; while (last.ch.length === 1) last = last.ch[0]; if (S.fold.has(n)) { const le = e || X.evals().get(last.k); if (le) o.push(val(le.cp)); } const g = X.games.count(n.k); if (g) o.push(el('span', { className: 'soft', textContent: g + (g === 1 ? ' partida' : ' partidas') }));
    if (S.kind === 'cap') { let a = n; while (a && a.t !== S.side) a = a.ch[0]; const st = a && X.stats[S.side + a.k]; if (st) o.push(el('span', { className: st[0] >= 3 ? 'good' : st[3] ? 'err' : 'soft', textContent: st[0] >= 3 ? 'la sabes' : st[3] ? 'la fallas' : 'aprendiendo' })); }
    return o.length ? el('span', { className: 'bg' }, ...o.flatMap((x, i) => i ? [' · ', x] : [x])) : '';
  };
  function tree() {
    if (!S.named) names(); const T = $('nt'), seen = new Map(), cur = S.pv ? null : S.cur, dv = devOf(), lim = X.games.lim(), y0 = T.scrollTop; walk(S.root, n => { if (n.p) seen.set(n.k, (seen.get(n.k) || 0) + 1); });
    const tok = (n, first) => {
      if (!n.san) sanOf(n); const q = n.g && S.sg ? S.sg[n.ply - 1].g : 0, nag = signOf(n), own = !!nag && !q && ({ '!': 1, '!!': 1, '?': 2, '??': 4, '?!': 6 })[nag] || 0, c9 = q || own, riv = S.kind === 'game' && n.g ? S.P?.info[n.ply - 1].t !== S.g.color : !!own && n.t === S.side, ev9 = evs(n), b = el('button', { className: 'mvb' + (n === cur ? ' on' : '') + (n.g ? ' gm' : '') + (S.kind !== 'cap' && n.ply <= lim && (!dv || !n.g || n.ply - 1 <= dv.last) && X.games.inBook(S.side, n.p.k, n.u) ? ' rp' : '') + (c9 ? ` s${c9}${riv ? ' rv' : ''}` : ''), textContent: num(n, first) + say(n.san) + nag + (ev9 ? ' ' + ev9 : ''), onclick: () => go(n) }); NB.set(b, n); if (seen.get(n.k) > 1) { b.title = 'A esta posición se llega por otro camino'; b.append(el('i', { className: 'tr2', textContent: '⇄' })); }
      const o = [b]; if (dv && n.g && dv.at === n.ply - 1) { const t = dv.t === 'yo' ? `Olvido: tenías ${X.games.had(S.g)}` : dv.t === 'rival' ? 'Novedad: no está en tu repertorio' : 'Teórico: hasta aquí sigues tu repertorio'; o[0] = el('span', { className: 'dvb' }, b, el('button', { className: 'dvl d' + dv.l, textContent: dv.l, title: t + '. Toca para ir al repertorio', ariaLabel: t, onclick: toBook })); }
      if (n.n?.includes(CRIT)) o.push(el('span', { className: 'cr', textContent: '★', title: 'Línea crítica' })); if (n.c) o.push(el('span', { className: 'cmt', textContent: n.c })); const i9 = n.g ? n.ply - 1 : -1; if (mineBad(i9)) { const d = data(i9), nt = S.g.errors?.find(z => z.p === i9)?.nt, tap = ln => k => preview(viewOf(i9, ln), k), w = el('div', { className: 'vr eng' }); if (d.why) o.push(el('span', { className: 'cmt cl', textContent: d.why })); if (nt) o.push(el('span', { className: 'cmt nt', textContent: nt })); if (!played(d) && d.ref.length > 1) w.append(el('div', {}, line(i9 + 'ref', d.fen, d.ref, tap('ref'), SIGN[d.g]).box, evTag(d.b, S.g.color))); if (d.best.length) w.append(el('div', {}, line(i9 + 'best', d.fen, d.best, tap('best')).box, evTag(d.a, S.g.color), d.whyB ? el('span', { className: 'cmt cl', textContent: d.whyB }) : '')); o.push(w); return { o, br: true }; }
      const cl = noteOf(n); if (cl) o.push(el('span', { className: 'cmt cl', textContent: cl })); if (!n.ch.length) { const m = (n.n || []).some(x => EVS[x]), cp = n.g && S.a ? S.a.e.at(-1)?.[0] : X.evals().get(n.k)?.cp; if (cp != null && Math.abs(cp) !== 10000) o.push(m ? el('span', { className: 'evt', textContent: Math.abs(cp) > 9000 ? '' : evalText(cp) }) : evTag(cp, S.side)); } return { o, br: !!(n.c || cl) };
    };
    const run = (n, box, first) => {
      for (;;) {
        if (!n.ch.length) return; const [a, ...r] = n.ch; let t = tok(a, first); box.append(...t.o); first = t.br;
        for (const x of r) {
          const f = S.fold.has(x), v = el('div', { className: 'vr' }), h = el('div', { className: 'vh' }, el('button', { className: 'fo', textContent: f ? '+' : '−', ariaLabel: f ? 'Desplegar' : 'Plegar', onclick: () => { if (f) { S.fold.delete(x); names(x); } else S.fold.add(x); tree(); } })), tx = tok(x, true);
          if (f) { let k = 0; walk(x, () => k++); h.append(tx.o[0], el('span', { className: 'soft', textContent: k > 1 ? `… ${k - 1} ${k === 2 ? "jugada" : "jugadas"} más ` : ' ' }), badge(x)); v.append(h); } else { h.append(badge(x)); v.append(h); const l = el('div', { className: 'vl2' }); l.append(...tx.o); run(x, l, tx.br); v.append(l); }
          box.append(v); first = true;
        }
        n = a;
      }
    };
    const box = el('div', { className: 'tree' }); if (S.root.c) box.append(el('p', { className: 'cmt', textContent: S.root.c })); run(S.root, box, true);
    if (!S.root.ch.length) box.append(el('p', { className: 'soft', textContent: 'Mueve las piezas en el tablero para añadir jugadas.' })); T.replaceChildren(box);
    T.scrollTop = y0; paintPv(); const on = T.querySelector('.mvb.on'); if (on) seeIn(T, on); else if (!S.pv) T.scrollTop = 0;
  }
  const ptBox = p => el('span', { className: 'num ac ' + X.games.ptsClass(p * 100), textContent: Math.round(p * 100) + ' %', title: 'Puntos' });
  /* Tus partidas en esta posición */
  function explorer() {
    const col = S.side, how = col === 'w' ? 'con blancas' : 'con negras', r = X.games.explore(S.cur.k, { col }), T = $('nt'); if (!r.n) { T.replaceChildren(el('p', { className: 'soft', textContent: X.games.list().length ? `Ninguna partida tuya ${how} pasa por esta posición.` : 'Aún no hay partidas cargadas.' })); return; }
    const c = S.c;
    T.replaceChildren(el('div', { className: 'xh' }, el('span', {}, el('b', { textContent: `${r.n} ${r.n === 1 ? 'partida' : 'partidas'}` }), ...(r.res ? [' ', ptBox(r.pts / r.res)] : [])), el('span', { className: 'xb' }, el('button', { textContent: 'Ver', title: 'Ver estas partidas en la lista', onclick: () => seeGames(col) }), S.fen0 ? '' : el('button', { textContent: 'Árbol', onclick: () => ab.tree({ col, moves: pathTo(S.cur).map(a => a.u), knd: '' }) }))),
      ...r.next.map(x => { let s; try { s = new Chess(c.fen()).move(mv(x.u)).san; } catch { return ''; } const i = el('i'), p = x.res ? x.pts / x.res : 0; i.style.width = p * 100 + '%'; i.className = X.games.ptsClass(p * 100); return el('button', { className: 'xr', onclick: () => play(x.u) }, el('b', { textContent: num({ ply: S.cur.ply + 1 }, true) + say(s) }), el('span', { textContent: x.n }), el('span', { className: 'ab' }, i), x.res ? ptBox(p) : el('span', { className: 'num', textContent: '–' })); }));
  }

  const seeGames = (col, kind) => { const k = S.cur.k, tx = seq(pathTo(S.cur).slice(-3).map(n => sanOf(n)), plyOf(S.fen0) + Math.max(0, S.cur.ply - 3)) || 'inicial'; ab.leave(); X.games.byPos(k, tx, { col, kind }); };
  /* Árbol desplegable de tus partidas con un color */
  function games() {
    const T = $('nt'), y0 = T.scrollTop, f = { col: S.side, kind: S.knd }, r = X.games.explore(S.cur.k, f), c2 = c => { const b = el('button', { textContent: c === 'w' ? 'Blancas' : 'Negras', onclick: () => { if (S.side === c) return; S.side = c; S.black = c === 'b'; X.cfg().acol = c; X.saveCfg(); go(S.cur); } }); b.setAttribute('aria-pressed', S.side === c); return b; }, ks = el('select', { ariaLabel: 'Partidas', onchange: e => { S.knd = X.cfg().aknd = e.target.value; X.saveCfg(); games(); } }, ...[['', 'Todas'], ['lenta', 'Presenciales'], ['online', 'Online']].map(([v, t]) => el('option', { value: v, textContent: t }))); ks.value = S.knd;
    const rows = (n, d) => {
      const e = X.games.explore(n.k, f), all = S.more.has(n) || e.next.length <= 9, o = [], c = fenAt(n);
      for (const x of all ? e.next : e.next.slice(0, 8)) {
        let s; try { s = c.move(mv(x.u)).san; c.undo(); } catch { continue; } const k = addMove(n, x.u, S.fen0 || ''); k.san = s; const op = S.open.has(k), p = x.res ? x.pts / x.res : 0, i = el('i', { className: X.games.ptsClass(p * 100) }), ev = X.evals().get(k.k); i.style.width = p * 100 + '%';
        const w = el('div', { className: 'xr ar1' + (k === S.cur ? ' on' : '') }, el('button', { className: 'fo', textContent: op ? '−' : '+', ariaLabel: op ? 'Plegar' : 'Desplegar', onclick: () => { op ? S.open.delete(k) : S.open.add(k); games(); } }), el('button', { className: 'am', onclick: () => { S.open.add(k); go(k, k.p === S.cur); } }, el('b', { textContent: num(k, true) + say(s) }), X.games.inBook(S.side, n.k, x.u) ? el('span', { className: 'bk', textContent: '●', title: 'En tu repertorio' }) : '', ev ? val(ev.cp) : ''), el('span', { className: 'num', textContent: x.n }), el('span', { className: 'ab' }, i), x.res ? ptBox(p) : el('span', { className: 'num', textContent: '–' })); w.style.paddingLeft = Math.min(d, 9) * 11 + 'px'; o.push(w); if (op) o.push(...rows(k, d + 1));
      }
      if (!all) o.push(el('button', { className: 'fc', textContent: `${e.next.length - 8} jugadas más`, onclick: () => { S.more.add(n); games(); } })); return o;
    };
    const L = rows(S.root, 0); T.replaceChildren(el('div', { className: 'ahd' }, el('div', { className: 'atop' }, el('div', { className: 'seg' }, c2('w'), c2('b')), ks), el('div', { className: 'xh' }, el('span', {}, el('b', { textContent: `${r.n.toLocaleString('es', { useGrouping: 'always' })} ${r.n === 1 ? 'partida' : 'partidas'}` }), ...(r.res ? [' ', ptBox(r.pts / r.res)] : [])), r.n ? el('button', { textContent: 'Ver partidas', onclick: () => seeGames(S.side, S.knd) }) : '')), ...(L.length ? [el('div', { className: 'xr ar1 soft' }, el('span'), el('span', { textContent: 'Jugada' }), el('span', { textContent: 'N.º' }), el('span', { textContent: 'Puntos' }), el('span')), ...L] : [el('p', { className: 'soft', textContent: 'Ninguna partida tuya pasa por esta posición.' })]));
    T.scrollTop = y0; const on = T.querySelector('.ar1.on'); if (on && S.cur !== S.seen) { const y = on.offsetTop - T.offsetTop; if (y < T.scrollTop + 90 || y > T.scrollTop + T.clientHeight - 40) T.scrollTop = y - T.clientHeight / 2; } S.seen = S.cur;
  }

  /* ---- motor ---- */
  /* Barra de valoración: la guardada; si no hay, el motor calcula solo esta posición sin enseñar líneas */
  const EV0 = new Map();
  function barFor(c, n) {
    if (S.kind === 'arbol') return; const over = c.isGameOver(), fen = c.fen(), kn = over ? (c.isCheckmate() ? (c.turn() === 'w' ? -10000 : 10000) : 0) : n && S.a && n.ply === pathTo(n).filter(a => a.g).length ? S.a.e[n.ply]?.[0] : (n && X.evals().get(n.k)?.cp) ?? EV0.get(fen); if (kn != null) { evb(kn); return true; } evb(null); if (onEng && n) return false; live.look(fen, (L, d, end) => { if (!S || (onEng && n)) return; if (d >= 10 || end) evb(L[0].cp); if (end) { if (EV0.size > 500) EV0.clear(); EV0.set(fen, L[0].cp); } }, isPhone ? 12 : 14).catch(() => {}); return false;
  }
  function evb(cp) { const E = $('nev'), w = cp == null ? 50 : cp > 9000 ? 100 : cp < -9000 ? 0 : win(cp), t = cp == null ? '' : Math.abs(cp) > 9000 ? evalText(cp).replace(/mate en /, 'M').replace('mate', '#') : Math.abs(cp) >= 1000 ? String(Math.round(Math.abs(cp) / 100)) : (Math.abs(cp) / 100).toFixed(1).replace('.', ','); E.className = (S.black ? 'blk' : '') + (cp == null ? ' na' : cp >= 0 ? ' ww' : ' bb'); E.firstElementChild.style.height = w + '%'; E.lastElementChild.textContent = t; E.title = cp == null ? 'Calculando' : `${evalText(cp)}, ${evalWord(cp)}`; }
  function look() {
    clearTimeout(idle); if (S.pv) return; if (S.kind !== 'arbol') { live.stop(); barFor(S.c, S.cur); } if (!onEng) return; const n = S.cur, fen = S.c.fen(); if (S.c.isGameOver()) { live.stop(); $('neng').replaceChildren(el('p', { className: 'soft', textContent: S.c.isCheckmate() ? 'Jaque mate.' : 'Tablas.' })); bar(S.c.isCheckmate() ? (S.c.turn() === 'w' ? -10000 : 10000) : 0); return; }
    live.look(fen, (L, d, end) => {
      if (!S || S.cur !== n || !onEng) return; bar(L[0].cp); if (d >= 8) evb(L[0].cp); const p0 = plyOf(fen);
      $('neng').replaceChildren(...L.map((x, i) => { const c = new Chess(fen), s = []; try { for (const u of x.pv.slice(0, 10)) s.push(c.move(mv(u)).san); } catch {} return el('div', { className: 'el1' }, el('button', { className: 'ep', onclick: () => play(x.pv[0]) }, val(x.cp), el('span', { textContent: seq(s, p0) })), el('button', { className: 'ea', textContent: '+', title: 'Añadir esta línea', ariaLabel: 'Añadir esta línea', onclick: () => { snap(); let a = n, k = 0; for (const u of x.pv.slice(0, 10)) { if (!a.ch.some(c => c.u === u)) k++; a = addMove(a, u, S.fen0 || ''); } if (k) changed(); go(n); toast(k ? 'Línea añadida' : 'Ya la tenías'); } })); }));
      $('nd').textContent = 'prof. ' + d; if (d >= 16 && (end || d >= 20)) { const old = X.evals().get(n.k); if (!old || old.d < d) { const e = { cp: L[0].cp, d, best: L[0].pv[0] }; X.evals().set(n.k, e); if (end || !old) D.saveEvals(new Map([[n.k, e]])).catch(() => {}); } }
    }, isPhone ? 20 : 24).catch(e => { $('neng').textContent = e.message; });
    idle = setTimeout(() => { if (onEng) toggle(false); }, isPhone ? 12e4 : 9e5);
  }
  function bar(cp) { const w = cp > 9000 ? 100 : cp < -9000 ? 0 : 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1); $('nbar').firstElementChild.style.width = w + '%'; }
  function toggle(v) { onEng = v; $('nmw').hidden = !v; $('nmot').setAttribute('aria-pressed', v); if (v) { $('neng').replaceChildren(el('p', { className: 'soft', textContent: 'Pensando…' })); look(); } else { live.stop(); clearTimeout(idle); if (S && !S.pv && S.c) barFor(S.c, S.cur); } }
  const stopEngine = () => { if (onEng) toggle(false); live.stop(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden && S) { if (isPhone) stopEngine(); flushSave(); } });

  function shape(f, t) { snap(); const n = S.cur, c = f === t ? 'G' + f : 'G' + f + t; n.s = n.s?.includes(c) ? n.s.filter(x => x !== c) : [...(n.s || []), c]; board.shapes([...auto(n), ...n.s]); if (S.kind === 'arbol' || S.kind === 'libre') return; changed(); }
  board.onRight((f, t) => { if (S && !$('ana').hidden) shape(f, t); });

  /* ---- acciones, siempre a la vista ---- */
  function opts(n) {
    const k = S.kind, v = n.p && !n.g, main = v && n.p.ch[0] === n, o = []; if (!n.p) return o; o.push(['Escribir comentario', () => { go(n); S.wr = false; write(); }]);
    if (k === 'cap') { const c = isCrit(S.ch, tip(n)); o.push([c ? 'Quitar de líneas críticas' : 'Marcar la línea como crítica', () => { const l = tip(n); snap(); setCrit(S.ch, l, !c); changed(); draw(); toast(c ? 'Ya no es crítica' : 'Línea marcada como crítica'); }]); }
    if (v && !main && !n.p.ch[0].g) o.push(['Hacer principal', () => { snap(); for (let a = n; a.p && !a.p.ch[0].g; a = a.p) a.p.ch = [a, ...a.p.ch.filter(x => x !== a)]; changed(); draw(); }]); if (v && !main) { const L = n.p.ch, i = L.indexOf(n); if (i > (L[0].g ? 1 : 0)) o.push(['Subir la variante', () => { snap(); [L[i - 1], L[i]] = [L[i], L[i - 1]]; changed(); draw(); }]); }
    if (k !== 'cap') o.push(['Añadir a mi repertorio hasta aquí', () => addBook(n)]); if (canCut(n)) o.push(['Cortar desde aquí', () => { go(n); cutHere(); }, 'err']); return o;
  }
  const canCut = n => !!n.p && S.kind !== 'arbol' && (!n.g || S.kind === 'game' && S.g.kind === 'lenta' && n.ply > 1), cutHere = () => S.cur.g ? cutGame() : del();
  function actions() {
    const n = S.cur, k = S.kind, B = (t, f, c = '') => el('button', { textContent: t, className: c, onclick: f }), o = [];
    if (k === 'game' && S.g.status !== 'analizada' && !S.run) o.push(B('Analizar', analizar, 'main')); if (k === 'cap') o.push(B('Entrenar', async () => { const id = S.ch.id; await flushSave(); ab.leave(); X.trainScope('c:' + id); }));
    if (k === 'arbol' || k === 'libre') { if ((k === 'arbol' && (n.p || S.fen0)) || (k === 'libre' && n.p)) o.push(B(k === 'arbol' ? 'Al principio' : 'Empezar de cero', () => { if (k === 'arbol' && !S.fen0) return go(S.root); const b = back; (k === 'arbol' ? ab.tree({ col: S.side }) : ab.free()).then(() => { back = b; }); })); }
    if (k === 'cap' && n.p) { const c = isCrit(S.ch, tip(n)); o.push(B(c ? '★ Crítica' : '☆ Crítica', () => { const l = tip(n); snap(); setCrit(S.ch, l, !c); changed(); draw(); toast(c ? 'Ya no es crítica' : 'Línea marcada como crítica'); })); }
    if (n.p && !n.g && k !== 'arbol') { const L = opts(n).filter(x => /^(Hacer|Subir)/.test(x[0])); o.push(...L.map(([t, f]) => B(t, f))); }
    $('nact').hidden = !o.length; $('nact').replaceChildren(...o); $('ncut').disabled = !canCut(n); $('ncom').hidden = $('nano').hidden = $('nexp').hidden = $('ncut').hidden = k === 'arbol'; $('nrep').hidden = k === 'cap'; $('nano').disabled = !n.p; if (isPhone) $('nmore').hidden = k === 'arbol';
  }
  async function pgn() { const t = toPgn(S.root, S.fen0, S.g ? X.games.tags(S.g) : { Event: S.title }), nm = (S.title || 'partida').replace(/[^\p{L}\d ._-]+/gu, ' ').trim() + '.pgn', f = new File([t], nm, { type: 'application/x-chess-pgn' }), sh = navigator.canShare?.({ files: [f] }) ? { files: [f] } : navigator.share ? { title: S.title, text: t } : null, v = await menu('Exportar PGN', [['Copiar', 'c'], ['Descargar archivo', 'd'], sh && ['Compartir', 's']]); if (v === 'c') copy(t, 'PGN copiado'); if (v === 'd') download(nm, t); if (v === 's') navigator.share(sh).catch(() => {}); }
  async function del() { const n = S.cur, s = S; let k = 0; walk(n, () => k++); if (!await confirmar('Cortar la variante', `${k === 1 ? 'Se quita la jugada' : `Se quitan ${k} jugadas desde`} ${num(n, true)}${say(sanOf(n))}. Se puede deshacer.`, 'Cortar') || S !== s) return; snap(); const p = n.p; p.ch = p.ch.filter(x => x !== n); changed(); go(p); toast('Variante cortada', ['Deshacer', undo]); }
  /* Quita del final de la partida las jugadas desde la actual. El análisis se recorta sin repetirlo y lo cortado queda guardado */
  async function cutGame() {
    const s = S, n = S.cur, g = S.g, k = n.ply - 1, tot = g.moves.split(' ').length; if (!await confirmar('Cortar la partida', `Se quitan ${tot - k} ${tot - k === 1 ? 'jugada' : 'jugadas'} de la partida, desde ${num(n, true)}${say(sanOf(n))}, con sus variantes y comentarios. Se puede deshacer ahora, o más tarde con «Recuperar lo cortado» al tocar los nombres.`, 'Cortar', 'main') || S !== s) return;
    const { cut: _c, ...an0 } = S.a || {}, old = { moves: g.moves, clocks: g.clocks || null, status: g.status, summary: g.summary || null, errors: g.errors || null, analysis: S.a || null }, ex = X.exercises.list().filter(e => e.game_id === g.id), mt0 = toMt(S.root), at = place0(), keepC = { ...old, analysis: S.a ? an0 : null, mt: hasNotes(S.root) ? mt0 : null };
    const d = { moves: g.moves.split(' ').slice(0, k).join(' '), clocks: g.clocks?.slice(0, k) || null, status: g.status, summary: null, errors: null, analysis: { cut: keepC } }; if (S.a) { const h = { ...g, ...d }, P = positions(h), e = S.a.e.slice(0, k + 1), keepK = o => Object.fromEntries(Object.entries(o || {}).filter(([i]) => parseInt(i.replace('b', ''), 10) < k)), pv = keepK(S.a.pv), r = summarize(h, e, P); d.analysis = { ...S.a, e, pv, notes: keepK(S.a.notes), cut: keepC }; d.summary = r.summary; d.errors = typeAll(h, P, r.errors, e, pv, g.errors); }
    const p = n.p; p.ch = p.ch.filter(x => x !== n); clearTimeout(saveT); S.dirty = false; const mt = hasNotes(S.root) ? toMt(S.root) : null; try { await D.updateGame(g.id, { ...d, mt }); } catch { toast('No se ha podido guardar.'); return ab.game(g, k + 1, tab, true); }
    U.push({ mt: mt0, at, g: { d: old, ex } }); X.games.replaced(g, S.a ? d : { ...d, analysis: undefined }); const left = ex.filter(e => (+e.id.match(/:(\d+)r?$/)?.[1] || 0) < k); if (left.length !== ex.length) { await D.dropGameExercises(g.id).catch(() => {}); const auto = left.filter(e => e.source === 'auto'); if (auto.length) await D.saveExercises(auto).catch(() => {}); X.newExercises(g.id, auto); } await ab.game(g, k, 'arbol', true); toast('Partida cortada', ['Deshacer', undo]);
  }
  /* Vuelve a poner lo último que se cortó de esta partida */
  async function recover() { const g = S.g, a = S.a || await D.getAnalysis(g.id).catch(() => null), c = a?.cut; if (!c) return; const { mt, ...d } = c; S.dirty = false; clearTimeout(saveT); try { await D.updateGame(g.id, { ...d, mt: mt || null }); } catch { return toast('No se ha podido guardar.'); } const at = S.cur.ply; X.games.replaced(g, d); g.noted = !!mt; await ab.game(g, at, 'arbol', true); toast('Recuperado lo que cortaste'); }
  const tip = n => { while (n.ch.length) n = n.t === S.side ? answers(n).main || n.ch[0] : n.ch[0]; return n; };

  for (const k in step) $('n' + k).onclick = () => S && step[k]();
  $('nback').onclick = async () => { const r = S?.ret; if (r) { await flushSave(); await settle(S); return ab.game(r.g, r.ply, 'arbol'); } ab.close(); };
  $('ncom').onmousedown = e => e.preventDefault(); $('ncom').onclick = () => write(); $('nano').onclick = () => annot(S.cur); $('nexp').onclick = pgn; $('ncut').onclick = () => cutHere(); $('nrep').onclick = () => addBook(S.cur);
  $('nmore').onclick = async () => { const v = await menu('Más acciones', [canCut(S.cur) && ['Cortar desde aquí', 'c'], ['Exportar', 'e'], ['Girar el tablero', 'g']]); if (v === 'c') cutHere(); if (v === 'e') pgn(); if (v === 'g') $('nflip').click(); };
  /* Al mantener pulsado un icono en el móvil sale su nombre */
  { let t = 0, held = false; const R9 = document.querySelector('#ana .nv'); R9.addEventListener('pointerdown', e => { const b = e.target.closest('[data-n]'); held = false; clearTimeout(t); if (b && e.pointerType === 'touch') t = setTimeout(() => { held = true; X.games.tip(b, b.dataset.n); }, 450); }); for (const k of ['pointerup', 'pointercancel']) R9.addEventListener(k, () => clearTimeout(t)); R9.addEventListener('contextmenu', e => e.preventDefault()); R9.addEventListener('click', e => { if (held) { held = false; e.stopPropagation(); e.preventDefault(); } }, true); } $('nmot').onclick = () => toggle(!onEng); $('nundo').onclick = undo; $('ntit').onclick = async () => { const g = S?.g; if (!g) return; await flushSave(); const an = S.a || (g.kind === 'lenta' ? await D.getAnalysis(g.id).catch(() => null) : null), v = await X.games.edit(g, an); if (v === 'rec') return recover(); if (v === 'gone') { S.dirty = false; ab.close(); } if (v?.undo) { ab.pushUndo(v.undo); label(); draw(); } if (v === 'open') ab.game(g, onMain(S.cur) ? S.cur.ply : 0, tab); if (v === 'run') { S.a = null; S.sg = null; S.er = []; analizar(); } }; $('nflip').onclick = () => { S.black = !S.black; go(S.cur); };
  document.querySelectorAll('#ntabs button').forEach(b => b.onclick = () => { tab = b.dataset.t; go(S.cur); });
  document.addEventListener('keydown', e => { if (S && !$('ana').hidden && e.key.toLowerCase() === 'c' && !e.ctrlKey && !e.metaKey && !e.altKey && !document.querySelector('dialog[open]') && !e.target.closest?.('input,textarea,select')) { e.preventDefault(); return write(); } if (!S || $('ana').hidden || document.querySelector('dialog[open]') || e.target.closest?.('input,textarea,select')) return; if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); return undo(); } if (e.key === 'Escape' && S.pv) return go(S.cur, false, S.em); const f = { ArrowLeft: 'prev', ArrowRight: 'next', Home: 'first', End: 'last' }[e.key]; if (f) { e.preventDefault(); step[f](); } if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && S.kind !== 'arbol') { e.preventDefault(); other(e.key === 'ArrowDown' ? 1 : -1); } });
  return ab;
}
