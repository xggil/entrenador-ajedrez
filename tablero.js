// Tablero de análisis: motor en directo, variantes, comentarios, flechas, árbol y tus partidas en cada posición.
import { Chess } from './chess.js?v=35';
import { START, buildTree, toMt, toPgn, addMove, mv, pathTo, rootOf, walk, say, seq, plyOf, evalText, evalWord, NAG, EVS, keysOf, CRIT, NOCRIT, isCrit, setCrit, answers } from './core.js?v=35';
import { Live } from './engine.js?v=35';
import { el, menu, confirmar, toast, copy, sheet, download } from './ui.js?v=35';
import { positions, signs, win, summarize, SIGN, longer } from './analiza.js?v=35';
import { typeAll } from './errores.js?v=35';
import { evaluate } from './engine.js?v=35';
import { errData, evTag } from './ficha.js?v=35';
import { isPhone } from './partidas.js?v=35';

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
    await X.view('ana'); label(); board.mount('nb'); tab = o.tab || 'arbol'; $('nsaved').textContent = ''; graft(); go(S.cur, false, o.fol); if (S.kind === 'cap') leafEvals(); if (S.a && !S.a.lg) lengthen();
  }
  /* ---- líneas del módulo: variantes de la partida que no se guardan (n.e), con su valoración (n.ev) y su comentario (n.ac) ---- */
  const vis = n => S.hid?.size ? n.ch.filter(x => !x.h) : n.ch, mainOf = n => n.ch.find(x => !x.e && !x.h) || null;
  function graft() {
    if (S.kind === 'cap') return graftCap(); if (S.kind !== 'game' || !S.a) return; const add = (from, us, ev) => { let a = from, first = null; for (const u of us) { let x = a.ch.find(c => c.u === u); if (!x) { x = addMove(a, u, S.fen0 || ''); x.e = true; x.ev = ev; } first ||= x; a = x; } return first; };
    for (const [i, t] of Object.entries(S.notes)) { const n = nodeAt(+i + 1); if (n.ply === +i + 1 && n.g) n.ac = t; }
    for (const i of S.er) { const d = data(i), P = nodeAt(i), E = nodeAt(i + 1); E.ac = d.why; add(E, d.ref.slice(1), d.b); const b = add(P, d.best, d.a); if (b) { b.ac = d.whyB; b.bst = true; } } S.named = false;
  }
  /* Capítulos: lo que el módulo jugaría distinto, las respuestas del rival que faltan y cómo seguir al final de cada línea */
  function graftCap() {
    if (S.hid) { const H = new Map(); walk(S.root, n => { if (n.p) delete n.h; }); for (const k of S.hid) { let n = S.root; for (const u of k.split(' ')) { n = n.ch.find(c => c.u === u); if (!n) break; } if (n) n.h = true; } }
    const ev = X.evals(), me = S.side, sg = me === 'w' ? 1 : -1, L = []; walk(S.root, n => { if (!n.e) L.push(n); }); if (!L.includes(S.root)) L.unshift(S.root);
    for (const n of L) {
      const e = ev.get(n.k), K = n.ch.filter(x => !x.e); if (!e?.best || n.h || n.ply < 2 || Math.abs(e.cp) > 9000) continue; if (n.ch.some(x => x.u === e.best)) continue; let t = '';
      if (!K.length) t = n.t === me ? 'Para seguir, el módulo propone esta.' : 'El rival seguiría así.'; else { const v = K.map(x => ev.get(x.k)?.cp).filter(x => x != null); if (v.length < K.length) continue; const d = n.t === me ? win(e.cp * sg) - win(Math.max(...v.map(x => x * sg))) : win(Math.min(...v.map(x => x * sg))) - win(e.cp * sg); if (d < (n.t === me ? 5 : 3)) continue; t = n.t === me ? `El módulo la prefiere: ${evalText(e.cp)}; con la tuya, ${evalText(sg * Math.max(...v.map(x => x * sg)))}.` : 'Hueco: es mejor para el rival y no tienes respuesta.'; }
      try { const x = addMove(n, e.best, S.fen0 || ''); x.e = true; x.ev = e.cp; x.ac = t; if (K.length) x.bst = n.t === me; } catch {}
    } S.named = false;
  }
  const prune = () => walk(S.root, n => { if (n.ch.some(x => x.e)) n.ch = n.ch.filter(x => !x.e); });
  /* Al escribir en una línea del módulo, o seguirla con otra jugada, pasa a ser tuya */
  const adopt = n => { for (let a = n; a?.e; a = a.p) delete a.e; };
  const depthOf = n => { let d = 0; for (let a = n; a.p; a = a.p) if (a.p.ch[0] !== a) d++; return d; };
  const label = () => {
    const g = S.g; $('ana').classList.toggle('isg', !!g); $('ntit').disabled = !g; $('ntit').title = g ? 'Corregir datos, analizar de nuevo o borrar' : ''; if (g) { $('ntit').replaceChildren(X.games.head(g)); X.games.fit($('ntit')); } else $('ntit').textContent = S.title; $('nback').textContent = S.ret ? (isPhone ? '‹ Partida' : '‹ Volver a la partida') : '‹ Volver';
    $('ntabs').hidden = S.kind === 'arbol'; $('ntabs').querySelector('[data-t=arbol]').textContent = g ? 'Partida' : 'Variantes'; resume();
  };
  /* Sobre el tablero, precisión y total de errores; sobre la anotación, el detalle y el repertorio */
  function resume() {
    const { g, a } = S; $('nev2').replaceChildren(...($('ntit').querySelector('.gmt')?.cloneNode(true).childNodes || [])); fitH(); const dv = g && X.games.devLabel(g), ok = g?.summary && a; if (dv) dv.onclick = () => toBook(); $('nsum').replaceChildren(ok ? X.games.chips(g) : '', dv || ''); if (!ok) return $('nsq').replaceChildren();
    const t = g.summary.n.reduce((x, y) => x + y, 0), E = X.games.errSq(t, `${t} ${t === 1 ? 'error' : 'errores'}. Toca para ir al siguiente`, g.summary.acc[0]); if (S.er?.length) { E.classList.add('lnk2'); E.onclick = () => nextErr(1, true); } $('nsq').replaceChildren(g.summary.acc[0] != null ? X.games.accSq(g.summary.acc[0]) : '', E);
  }
  /* Con el tablero estrecho, los nombres van uno encima del otro y el torneo pasa a la derecha */
  const fitH = () => { if (S) { const A = $('ana').classList, low = innerWidth >= 860 && innerHeight <= 900, ch = low !== A.contains('low'); A.toggle('nar', innerWidth >= 860 && $('nh1').clientWidth < 600); A.toggle('low', low); A.toggle('xnar', innerWidth >= 860 && $('nh1').clientWidth < 345); if (ch && S.cur && S.c) under(); if (S.g) X.games.fit($('ntit')); } }; new ResizeObserver(fitH).observe($('nh1'));
  /* Del visor al repertorio, a la posición de antes de salirte, y vuelta */
  async function toBook() {
    const g = S.g, d = X.games.deviation(g), ret = { g, ply: d.t === 'final' ? d.mark + 1 : d.ply + 1 }; if (d.r?.ch) return ab.chapter(d.r.s, d.r.ch, pathTo(d.r.n).map(a => a.u), ret);
    if (await confirmar('Sin nada en tu repertorio', `No tienes ningún capítulo de ${X.games.opName(g)} con ${g.color === 'w' ? 'blancas' : 'negras'}. ¿Creas uno con las jugadas de esta partida?`, 'Crear capítulo')) addBook(nodeAt(Math.min(ret.ply + 1, lastG().ply)));
  }
  const lastG = () => { let n = S.root; for (let x; (x = mainOf(n))?.g;) n = x; return n; };
  /* Lleva al repertorio las jugadas hasta n, con tus comentarios y signos */
  async function addBook(n) { if (!n.p) return toast('Avanza hasta la jugada que quieras guardar.'); const s = S; await flushSave(); X.book.addLine(pathTo(n), S.fen0, S.side, { done: () => { if (S === s) { resume(); draw(); } }, open: (st, ch, us) => ab.chapter(st, ch, us, s.g ? { g: s.g, ply: n.g ? n.ply : 0 } : null) }); }
  const nodeAt = i => { let n = S.root; for (let x; i-- > 0 && (x = mainOf(n));) n = x; return n; };
  /* only: se ve solo esa línea; lo demás del capítulo queda oculto, no se pierde */
  const others = (root, us) => { const H = new Set(), P = []; let n = root; for (const u of us) { for (const c of n.ch) if (c.u !== u && !c.e) H.add([...P, c.u].join(' ')); const x = n.ch.find(c => c.u === u); if (!x) break; P.push(u); n = x; } return H; };
  ab.chapter = (study, ch, leafKeys, ret, only) => { const root = buildTree(ch); let at = root; for (const u of leafKeys || []) { const x = at.ch.find(c => c.u === u); if (!x) break; at = x; } return open({ kind: 'cap', root, fen0: ch.fen || null, side: X.sideOf(ch), study, ch, title: X.chName(ch), ret, hid: only ? others(root, leafKeys) : null }, at); };
  /* Ver solo la línea en la que estás, o el capítulo entero */
  function solo() { const at = place0(); if (S.hid) S.hid = null; else { let n = S.cur; while (mainOf(n)) n = mainOf(n); while (n.e) n = n.p; S.hid = others(S.root, pathTo(n).map(a => a.u)); } prune(); walk(S.root, n => { delete n.h; }); graft(); let n = S.root; for (const u of at) n = n.ch.find(x => x.u === u) || n; go(n); }
  /* Analiza con el módulo las posiciones que se ven, y deja puestas sus propuestas */
  async function grow9() {
    const s = S; if (s.run) { s.halt = true; return; } const L = []; walk(s.root, n => { let h = false; for (let a = n; a; a = a.p) h ||= a.h; if (n.p && !n.e && !h) L.push(n); }); const jobs = [...new Map(L.filter(n => !X.evals().get(n.k)?.best || (X.evals().get(n.k).d || 0) < 16).map(n => [n.k, { k: n.k, fen: fenAt(n).fen(), pv: 1 }])).values()].filter(j => !new Chess(j.fen).isGameOver());
    const redo = () => { if (S !== s || s.cur.e) return; const at = place0(); prune(); graft(); let n = s.root; for (const u of at) n = n.ch.find(x => x.u === u) || n; s.cur = n; draw(); }; if (!jobs.length) { redo(); return toast('Ya está analizado.'); }
    s.run = `0 de ${jobs.length}`; s.halt = false; draw(); let buf = new Map(), k = 0; const t0 = Date.now(), put = () => { const b = buf; buf = new Map(); if (b.size) D.saveEvals(b).catch(() => {}); };
    try { await evaluate(jobs, 18, (key, r) => { const e = { cp: r.cp, d: 18, best: r.best }; X.evals().set(key, e); buf.set(key, e); k++; const left = Math.round((Date.now() - t0) / k * (jobs.length - k) / 1000); s.run = `${k} de ${jobs.length}${left > 50 ? `, quedan ${Math.ceil(left / 60)} min` : ''}`; if (S === s) { const b = $('nact').querySelector('.gr9'); if (b) b.textContent = 'Parar · ' + s.run; } if (buf.size >= 10) { put(); redo(); } }, () => S !== s || s.halt); } catch (e) { console.error(e); if (S === s) toast('El módulo ha fallado.'); } put(); const st = s.halt; s.run = ''; redo(); if (S === s) { draw(); toast(st ? 'Parado. Lo analizado queda guardado.' : 'Analizado'); }
  }
  const BADS = [2, 4, 6];
  const mkRoot = (g, mt) => { const root = buildTree({ fen: g.fen || '', mt: g.moves }); let n = root; while (n.ch[0]) { n = n.ch[0]; n.g = true; } if (mt) mergeKeep(root, buildTree({ fen: g.fen || '', mt })); return root; };
  ab.game = async (g, ply, t, keep) => {
    if (!S) top0 = $('par').scrollTop; const [mt, a] = await Promise.all([D.getMt(g.id).catch(() => null), g.status === 'analizada' ? D.getAnalysis(g.id).catch(() => null) : null]), root = mkRoot(g, mt);
    const P = positions(g), sg = a ? signs(a.e, P.info) : null, er = sg ? sg.map((s, i) => BADS.includes(s.g) && P.info[i].t === g.color ? i : -1).filter(i => i >= 0) : [];
    const fol = t === 'errores' && er.includes(ply), n = ply == null ? 0 : ply + (t === 'errores' && !fol ? 1 : 0); let at = root; for (let i = 0; i < n && at.ch[0]; i++) at = at.ch[0]; return open({ kind: 'game', root, fen0: g.fen || null, side: g.color, g, a, P, sg, er, fol, notes: a?.notes || {}, title: X.games.names(g), tab: t === 'partidas' ? t : 'arbol', lost: g.status === 'analizada' && !a, keep }, at);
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
  /* q: qué se hace, para decirlo en el botón Deshacer */
  const at9 = n => n?.p ? ` en ${num(n, true)}${say(sanOf(n))}` : '';
  function snap(what, q = 'jugada añadida') { if (S.kind === 'arbol') return; if (what && U.at(-1)?.what === what) return; U.push({ mt: toMt(S.root), at: place0(), what, q }); if (U.length > 60) U.shift(); undoBtn(); }
  const undoBtn = () => { const b = $('nundo'), q = U.at(-1)?.q; b.style.visibility = S && S.kind !== 'arbol' && U.length ? '' : 'hidden'; b.dataset.n = b.ariaLabel = 'Deshacer' + (q ? ': ' + q : ''); };
  async function undo() {
    if (!S || !U.length) return; clearTimeout(noteT); const u = U.pop(), s = S; undoBtn(); document.querySelector('.toast')?.remove(); if (u.f) { await u.f(); if (S === s) { label(); draw(); } return; }
    if (u.g) { const g = s.g; s.dirty = false; clearTimeout(saveT); try { await D.updateGame(g.id, { ...u.g.d, mt: u.mt }); } catch { U.push(u); undoBtn(); return toast('No se ha podido deshacer.'); } X.games.replaced(g, u.g.d); if (u.g.ex.length) { await D.saveExercises(u.g.ex).catch(() => {}); X.newExercises(g.id, u.g.ex); } await ab.game(g, u.at.length, 'arbol', true); toast('Deshecho'); return; }
    const r = S.kind === 'game' ? mkRoot(S.g, u.mt) : buildTree({ fen: S.fen0 || '', mt: u.mt }); Object.assign(S.root, { ch: r.ch, c: r.c, n: r.n, s: r.s }); for (const x of S.root.ch) x.p = S.root; graft(); S.named = false; S.fold.clear(); let at = S.root; for (const m of u.at) { const x = at.ch.find(c => c.u === m); if (!x) break; at = x; } shown = null; changed(); go(at); toast('Deshecho');
  }
  ab.pushUndo = (f, q) => { U.push({ f, q }); undoBtn(); };

  /* ---- guardar ---- */
  function changed() {
    if (S.kind === 'libre' || S.kind === 'arbol') return; $('nsaved').textContent = 'Guardando…'; S.dirty = S.edited = true; clearTimeout(saveT); saveT = setTimeout(flushSave, 900);
  }
  async function flushSave() {
    clearTimeout(saveT); const s = S; if (!s?.dirty) return; s.dirty = false; const mt = toMt(s.root);
    try { if (s.kind === 'cap') { s.ch.mt = mt; X.dropTree(s.ch.id); await X.book.save(s.study, s.ch); } else { const own = hasNotes(s.root); await D.updateGame(s.g.id, { mt: own ? mt : null }); s.g.noted = own; } if (S === s) $('nsaved').textContent = 'Guardado'; }
    catch (e) { console.error(e); s.dirty = true; if (S === s) { $('nsaved').textContent = 'Sin guardar: reintento'; saveT = setTimeout(flushSave, 8000); } }
  }
  ab.flush = flushSave;
  const hasNotes = r => { let k = !!(r.c || r.s || r.ch.filter(x => !x.e).length > 1); walk(r, n => { if (!n.p || n.e) return; if (!n.g || n.c || n.n || n.s?.length) k = true; }); return k; };

  /* ---- moverse ---- */
  /* fol: se ha saltado a un error; al jugarlo, la flecha sigue por la línea que lo castiga */
  function go(n, step, fol) {
    S.cur = n; S.fol = !!fol; const L = ks(n); S.alt = S.fol && mineBad(n.ply - 1) && n.g ? Math.max(0, L.findIndex(x => x.e)) : 0; for (let a = n; a; a = a.p) if (S.fold.delete(a) && S.named) names(a); const c = fenAt(n); S.c = c;
    if (step && n.p) board.play(n.u); else board.set(c.fen(), S.black, n.u || null);
    board.shapes([...auto(n), ...(n.s || [])]); board.ask(c.isGameOver() ? null : onMove); draw(); look();
  }
  const onMain = n => n.g || !n.p, mineBad = i => !!S.sg && i >= 0 && i < S.sg.length && BADS.includes(S.sg[i].g) && S.P.info[i].t === S.g.color;
  /* ¿La posición es la de antes de un error tuyo? */
  const before = n => onMain(n) && mineBad(n.ply);
  const goErr = i => go(nodeAt(i), false, true);
  /* Error siguiente o anterior al sitio en el que estás. Con loop, vuelve al primero */
  function nextErr(d, loop) { const E = S?.er; if (!E?.length) return; let a = S.cur; while (!onMain(a)) a = a.p; const at = a.ply, i = d > 0 ? E.find(x => x > at || (x === at && !before(S.cur))) : E.findLast(x => x < at - (before(S.cur) || at === 0 ? 0 : 1)); if (i != null) goErr(i); else if (loop) goErr(E[0]); }
  /* Continuaciones en orden: la jugada de la partida, la mejor si era un error, y el resto */
  const ks = n => before(n) ? [...n.ch.filter(x => x.g), ...n.ch.filter(x => x.bst), ...n.ch.filter(x => !x.g && !x.bst)] : vis(n);
  const data = i => { let d = S.ed.get(i); if (!d) { d = errData(S.g, S.a, S.P, i, i && S.sg[i - 1].d >= 10); d.g = S.sg[i].g; S.ed.set(i, d); } return d; };
  /* Antes de un error: en rojo lo que se jugó, en verde lo mejor */
  const auto = n => before(n) ? ['R' + S.P.info[n.ply].u.slice(0, 4), ...(S.a.e[n.ply][1] ? ['G' + S.a.e[n.ply][1].slice(0, 4)] : [])] : [];
  ab.refresh = () => S && go(S.cur);
  async function onMove(f, t, drop) {
    const opts = S.c.moves({ verbose: true }).filter(m => m.from === f && m.to === t); let p = ''; if (!opts.length) return;
    if (opts[0].promotion) { p = await menu('Coronar', [['Dama', 'q'], ['Torre', 'r'], ['Alfil', 'b'], ['Caballo', 'n']]); if (!p) { go(S.cur); return; } }
    play(f + t + p);
  }
  function play(u) { const was = S.cur.ch.some(c => c.u === u); if (!was) { snap(); adopt(S.cur); } const n = addMove(S.cur, u, S.fen0 || ''); go(n, true); if (!was) changed(); }
  const step = { first: () => go(S.root), prev: () => S.cur.p && go(S.cur.p, false, S.fol), last: () => { let n = S.cur; for (let x; (x = n.e ? n.ch[0] : mainOf(n));) n = x; go(n); }, next: () => { const x = ks(S.cur)[S.alt]; if (x) go(x, true, S.fol); } };
  /* Abajo y arriba: eligen entre las continuaciones; si no hay varias, cambian a la otra línea que salía de la jugada anterior */
  function other(d) { const n = S.cur, K = ks(n); if (K.length > 1) { S.alt = (S.alt + d + K.length) % K.length; under(); return; } const L = n.p ? ks(n.p) : []; if (L.length > 1) go(L[(L.indexOf(n) + d + L.length) % L.length], false, S.fol); }
  const seeIn = (T, on) => { const y = on.getBoundingClientRect().top - T.getBoundingClientRect().top + T.scrollTop; if (y < T.scrollTop || y > T.scrollTop + T.clientHeight - 34) T.scrollTop = Math.max(0, y - T.clientHeight / 2); };

  /* ---- pintar ---- */
  function draw() {
    if (!S) return; $('nfirst').disabled = $('nprev').disabled = !S.cur.p; $('nnext').disabled = $('nlast').disabled = !S.cur.ch.length; undoBtn();
    document.querySelectorAll('#ntabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === tab)); $('nmot').setAttribute('aria-pressed', onEng); $('ana').classList.toggle('gp', tab === 'partidas' && S.kind !== 'arbol');
    if (S.kind === 'arbol') games(); else if (tab === 'arbol') tree(); else explorer(); under(); actions(); const G = $('ngr'); G.hidden = !S.a || S.kind !== 'game'; if (!G.hidden) graph(G); else if (S.kind === 'cap') graphCap(G);
  }
  /* ---- debajo del tablero: última jugada, opciones, línea y comentarios ---- */
  let shown = null, noteT = null;
  const evs = n => (n.n || []).map(x => EVS[x]).filter(Boolean).join(' '), signOf = n => (n.n || []).map(x => NAG[x] || '').join('') || (n.g && S.sg ? SIGN[S.sg[n.ply - 1].g] || '' : ''), full = n => num(n, true) + say(sanOf(n)) + signOf(n);
  /* La jugada N, O o T de la partida */
  const devOf = () => { if (S.kind !== 'game') return null; const d = X.games.deviation(S.g), T = X.games.DEV[d.t]; return T ? { ...d, at: d.t === 'final' ? d.mark : d.ply, l: T[2] } : null; };
  /* Marco del tablero: color del error si la última jugada es un error tuyo; amarillo si es la N, O o T; azul si hay varias continuaciones */
  function frame() { const n = S.cur, d = n.g ? devOf() : null, B = $('nb').classList, c = n.g && mineBad(n.ply - 1) ? 'fr' + S.sg[n.ply - 1].g : d && d.at === n.ply - 1 ? 'frY' : vis(n).length > 1 && S.kind !== 'arbol' ? 'frB' : ''; for (const x of ['fr2', 'fr4', 'fr6', 'frY', 'frB']) B.toggle(x, x === c); }
  const evOf = n => n.ev ?? (n.g && S.a ? S.a.e[n.ply]?.[0] : null) ?? X.evals().get(n.k)?.cp, sevOf = n => n.g && mineBad(n.ply - 1) ? S.sg[n.ply - 1].g : 0;
  /* La jugada a la que se refieren la línea y los comentarios: antes de un error, la opción elegida; si no, la última */
  const target = () => before(S.cur) ? ks(S.cur)[S.alt] || S.cur : S.cur;
  function under() {
    const n = S.cur, B = $('nu'), K = ks(n), sel = K[S.alt]; frame(); B.hidden = S.kind === 'arbol'; if (B.hidden) return; const sv = sevOf(n);
    $('nlast1').replaceChildren(el('b', { className: sv ? 'ebx s' + sv : n.bst ? 'bst' : '', textContent: n.p ? full(n) : 'Inicio' }), evs(n) ? el('span', { textContent: evs(n) }) : '');
    $('nops').replaceChildren(...(K.length ? K.map((x, i) => { const q = sevOf(x), cp = evOf(x), b = el('button', { onclick: () => go(x, true, S.fol) }, el('span', { className: q ? 'ot' + q : x.bst ? 'bst' : '', textContent: full(x) }), cp == null ? '' : evTag(cp, S.side)); b.setAttribute('aria-pressed', i === S.alt); return b; }) : [el('span', { className: 'soft', textContent: n.p ? 'Fin de la línea' : '' })])); $('nops').querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
    const e = before(n) ? n.ply : sv ? n.ply - 1 : -1, H = $('nhd'); H.hidden = e < 0; if (e >= 0) errRow(e); const L = sel && (sel.e || before(n) || !sel.g && S.kind === 'game') ? lineOf(sel) : null; $('nln').hidden = !L; if (L) $('nln').replaceChildren(...L); const low = $('ana').classList.contains('low');
    const T = target(), o = info(S.kind === 'cap' && sel?.e ? sel : T), x = low && e >= 0 && S.g.errors?.find(z => z.p === e); if (x) o.push(el('div', { className: 'tyl' }, ...tyBtns(x))); $('nau').replaceChildren(...o); $('nau').hidden = !o.length; comment(T);
  }
  /* La línea de la opción elegida, con jugadas que se pueden tocar y su valoración al final */
  function lineOf(sel) { const o = [], q = sevOf(sel); let n = sel, last = sel; for (let k = 0; n && k < 24; k++) { const x = n; o.push(el('button', { className: 'pvm', textContent: num(x, !k) + say(sanOf(x)) + (k ? '' : signOf(x)), onclick: () => go(x, false, true) }), ' '); last = n; n = q && n === sel ? n.ch.find(y => y.e) || mainOf(n) : n.ch[0]; if (last.g && last !== sel && k > 8) break; } const cp = q ? data(sel.ply - 1).b : evOf(last); if (cp != null) o.push(evTag(cp, S.side)); return o; }
  /* ‹ Error 1/10 › · tipo · origen · −0,78 */
  function errRow(e) {
    const T = S.er.length, at = S.er.indexOf(e), d = data(e), x = S.g.errors?.find(z => z.p === e), b = (t, k, l) => el('button', { textContent: t, disabled: at + k < 0 || at + k >= T, ariaLabel: l, title: l, onclick: () => goErr(S.er[at + k]) }), mate = Math.abs(d.a) > 9000 || Math.abs(d.b) > 9000;
    $('nhd').replaceChildren(el('span', { className: 'nerr' }, b('‹', -1, 'Error anterior'), el('span', { className: 'num', title: `Error ${at + 1} de ${T}` }, el('span', { className: 'erw', textContent: 'Error ' }), `${at + 1}/${T}`), b('›', 1, 'Error siguiente')), ...(x && !$('ana').classList.contains('low') ? tyBtns(x) : []), el('span', { className: 'num nlo', textContent: mate ? 'mate' : '−' + (Math.abs(d.a - d.b) / 100).toFixed(2).replace('.', ','), title: `De ${evalText(d.a)} a ${evalText(d.b)}` }));
  }
  const EVW = { 10: 'Igualdad', 13: 'Posición poco clara', 14: 'Ligera ventaja blanca', 15: 'Ligera ventaja negra', 16: 'Ventaja blanca', 17: 'Ventaja negra', 18: 'Ventaja decisiva blanca', 19: 'Ventaja decisiva negra' };
  const NAGW = { 1: 'Buena', 2: 'Mala', 3: 'Muy buena', 4: 'Muy mala', 5: 'Interesante', 6: 'Dudosa' };
  /* Signos de una jugada: botón derecho, pulsación larga o el icono */
  async function annot(n) {
    if (!n?.p) return toast('Elige una jugada.'); if (S.kind === 'arbol') return; const s = S, box = el('div', { className: 'ano' }), row = (L, M, W) => el('div', { className: 'nsr' }, ...L.map(x => { const on = !!n.n?.includes(x), b = el('button', { type: 'button', textContent: M[x], title: W[x], ariaLabel: W[x], className: 'ng' + x, onclick: () => { snap(null, 'signo' + at9(n)); adopt(n); n.n = [...(n.n || []).filter(z => !M[z]), ...(on ? [] : [x])]; if (!n.n.length) n.n = null; changed(); draw(); paint(); } }); b.setAttribute('aria-pressed', on); return b; })), paint = () => box.replaceChildren(row([3, 1, 5, 6, 2, 4], NAG, NAGW), row([10, 13, 14, 15, 16, 17, 18, 19], EVS, EVW)); paint();
    const cr = S.kind === 'cap' && isCrit(S.ch, tip(n)), v = await sheet(num(n, true) + say(sanOf(n)), [box, S.kind === 'cap' ? el('button', { type: 'button', className: 'mi', textContent: cr ? 'Quitar de líneas críticas' : 'Marcar la línea como crítica', onclick: e => e.target.closest('dialog').end('crit') }) : ''], [], 'anod'); if (S === s && v === 'crit') critic(n);
  }
  function critic(n) { const l = tip(n), c = isCrit(S.ch, l); snap(null, 'línea crítica'); setCrit(S.ch, l, !c); changed(); draw(); toast(c ? 'Ya no es crítica' : 'Línea marcada como crítica'); }
  /* Variantes: hacer principal, subir y cortar, en un solo icono */
  function promo(n) { if (!n.p || n.g || S.kind === 'arbol') return {}; let t = n; while (t.p && !t.p.g && t.p.p && t.p.ch[0] === t) t = t.p; const L = t.p.ch.filter(x => !x.e || x === t), i = L.indexOf(t), min = L[0].g ? 1 : 0; return { t, up: i > min, top: i > min }; }
  async function variant() {
    const n = S.cur, s = S, { t, up } = promo(n), c = canCut(n), it = (tx, v, on, why) => { const b = el('button', { type: 'button', className: 'mi', disabled: !on, title: on ? '' : why, onclick: e => e.currentTarget.closest('dialog').end(v) }, tx, on ? '' : el('span', { className: 'soft sb', textContent: why })); return b; }, w = !n.p || n.g ? 'Estás en la línea de la partida' : 'Ya es la primera';
    const v = await sheet(n.p ? num(n, true) + say(sanOf(n)) : 'Variantes', [it('Hacer principal', 'top', up, S.kind === 'cap' && !n.p ? 'Ve a una variante' : w), it('Subir la variante', 'up', up, w), it('Cortar desde aquí', 'cut', c, n.e ? 'Es una línea del módulo' : 'Ve a la jugada desde la que quieres cortar')]); if (S !== s || !v) return; if (v === 'cut') return cutHere();
    snap(null, v === 'top' ? 'hacer principal' : 'subir la variante'); adopt(t); const move = (a, to) => { const K = a.p.ch.filter(x => x !== a); K.splice(to, 0, a); a.p.ch = K; }, P = t.p; if (v === 'up') move(t, P.ch.indexOf(t) - 1); else for (let a = t; a.p; a = a.p) { if (a.p.ch[0].g) { if (!a.g) move(a, 1); break; } move(a, 0); } changed(); go(n); toast(v === 'top' ? 'Ahora es la principal' : 'Variante subida');
  }
  /* Tu comentario, siempre a mano debajo del tablero */
  function comment(T) { const t = $('ntx'); if (shown !== T) { endNote(); shown = T; t.value = T.c || ''; $('nsc').scrollTop = 0; } t.placeholder = 'Tu comentario' + (before(S.cur) && T.p ? ` a ${full(T)}` : ''); $('nano').setAttribute('aria-pressed', !!(T.c || S.cur.n?.some(x => NAG[x] || EVS[x]))); grow(); }
  function write() { if (S.kind === 'arbol') return; const T = $('ntx'); T.focus(); T.setSelectionRange(T.value.length, T.value.length); }
  const grow = () => { const t = $('ntx'); t.style.height = 'auto'; t.style.height = Math.min(130, t.scrollHeight + 2) + 'px'; };
  const endNote = () => { if (U.at(-1)?.what === 'c') U.at(-1).what = null; };
  $('ntx').oninput = e => { const n = shown; if (!S || !n) return; snap('c', 'comentario' + at9(n)); adopt(n); n.c = e.target.value.replace(/[{}]/g, ''); grow(); changed(); clearTimeout(noteT); noteT = setTimeout(() => { if (S && tab === 'arbol') tree(); }, 500); };
  $('ntx').onblur = () => { endNote(); if (S && tab === 'arbol') tree(); }; $('ntx').onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); e.target.blur(); } };
  /* Lo que dicen el análisis o Claude de la jugada actual */
  function info(n) {
    if (S.kind === 'game' && !S.a) return S.run || S.lost ? [el('p', { textContent: S.run || 'No se ha podido cargar el análisis. Comprueba la conexión.' }), S.run ? el('button', { textContent: 'Parar', onclick: X.games.halt }) : '', S.run && isPhone ? el('p', { className: 'soft', textContent: 'No cambies de app ni bloquees el móvil hasta que termine.' }) : ''] : [];
    return n.ac ? [el('p', { className: 'nwhy', textContent: n.ac })] : [];
  }
  /* Tipo y origen, que se cambian al tocarlos, y tu comentario del error */
  function tyBtns(x) {
    const g = S.g, Y = X.types, t = Y.of(x);
    return [el('button', { className: 'tyb', title: `Tipo: ${Y.get(t).d} (${Y.who(x)})`, onclick: async () => { const s = S, v = await Y.choose('¿Qué tipo de error es?', t); if (!v || v === t) return S === s && draw(); const was = [x.y, x.by]; if (await Y.set([[g, x]], v)) { ab.pushUndo(async () => { [x.y, x.by] = was; if (!x.by) delete x.by; await Y.store(g); }, 'tipo del error'); toast('Cambiado a ' + Y.name(v)); } if (S === s) draw(); } }, Y.name(t), el('span', { textContent: ' ▾' })),
      el('button', { className: 'tyb', title: 'Origen: ' + Y.orig[Y.org(x)][1], onclick: async () => { const s = S, was = [x.o, x.oj], v = await Y.chooseOrg(Y.org(x)); if (v && v !== Y.org(x) && await Y.setOrg(g, x, v)) { ab.pushUndo(async () => { [x.o, x.oj] = was; if (!x.oj) delete x.oj; await Y.store(g); }, 'origen del error'); toast('Origen cambiado'); } if (S === s) draw(); } }, Y.orig[Y.org(x)][0], el('span', { textContent: ' ▾' }))];
  }
  /* Alarga las líneas de los errores de partidas analizadas antes; se guarda una vez */
  async function lengthen() { const s = S; try { if (await longer(s.g, s.a, () => S !== s, s.P)) { await D.updateGame(s.g.id, { analysis: s.a }); if (S === s && !s.cur.e) { const at = place0(); s.ed.clear(); prune(); graft(); let n = s.root; for (const u of at) n = n.ch.find(x => x.u === u) || n; s.cur = n; draw(); } } } catch (e) { console.error(e); } }
  /* Valora los finales de línea del capítulo que aún no tienen valoración */
  async function leafEvals() {
    const s = S, L = []; walk(s.root, n => { if (n.p && !n.ch.length && !X.evals().has(n.k)) L.push(n); }); if (!L.length) return; const jobs = L.slice(0, isPhone ? 12 : 150).map(n => ({ k: n.k, fen: fenAt(n).fen(), pv: 1 })); let buf = new Map(); const put = () => { const b = buf; buf = new Map(); if (b.size) D.saveEvals(b).catch(() => {}); if (S === s && tab === 'arbol') tree(); };
    try { await evaluate(jobs, 16, (k, r) => { const e = { cp: r.cp, d: 16, best: r.best }; X.evals().set(k, e); buf.set(k, e); if (buf.size >= 20) put(); }, () => S !== s); } catch (e) { console.error(e); } put();
  }
  /* Valoración a lo largo de la línea en la que estás */
  function graphCap(G) {
    let z = S.cur; for (let x; (x = z.e ? z.ch[0] : mainOf(z));) z = x; const L = [S.root, ...pathTo(z)], v = L.map(n => n.ev ?? X.evals().get(n.k)?.cp ?? null); if (v.filter(x => x != null).length < 4 || L.length < 6) { G.hidden = true; return; } G.hidden = false; let l = v.find(x => x != null); const f = v.map(x => l = x ?? l), n = L.length - 1, at = L.indexOf(S.cur);
    G.innerHTML = `<svg viewBox="0 0 300 80" preserveAspectRatio="none" role="img" aria-label="Valoración a lo largo de la línea"><rect width="300" height="80" fill="var(--gk)"/><polygon points="0,80 ${f.map((c, i) => `${i / n * 300},${((100 - win(c)) * .8).toFixed(1)}`).join(' ')} 300,80" fill="var(--gw)"/><line x1="0" x2="300" y1="40" y2="40" stroke="var(--soft)" stroke-width="1" vector-effect="non-scaling-stroke"/>${at < 0 ? '' : `<line x1="${at / n * 300}" x2="${at / n * 300}" y1="0" y2="80" stroke="#2f7de1" stroke-width="2" vector-effect="non-scaling-stroke"/>`}</svg><div class="tk"></div>`; G.firstChild.onclick = e => { const r = e.currentTarget.getBoundingClientRect(); go(L[Math.round((e.clientX - r.left) / r.width * n)]); };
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
    if (!S.named) names(); const T = $('nt'), seen = new Map(), cur = S.cur, dv = devOf(), lim = X.games.lim(), y0 = T.scrollTop; walk(S.root, n => { if (n.p && !n.e) seen.set(n.k, (seen.get(n.k) || 0) + 1); });
    const tok = (n, first) => {
      if (!n.san) sanOf(n); const q = n.g && S.sg ? S.sg[n.ply - 1].g : 0, nag = signOf(n), own = !!nag && !q && ({ '!': 1, '!!': 1, '?': 2, '??': 4, '?!': 6 })[nag] || 0, c9 = q || own, riv = S.kind === 'game' && n.g ? S.P?.info[n.ply - 1].t !== S.g.color : !!own && n.t === S.side, ev9 = evs(n), b = el('button', { className: 'mvb' + (n === cur ? ' on' : '') + (n.g ? ' gm' : '') + (S.kind !== 'cap' && n.ply <= lim && (!dv || !n.g || n.ply - 1 <= dv.last) && X.games.inBook(S.side, n.p.k, n.u) ? ' rp' : '') + (c9 ? ` s${c9}${riv ? ' rv' : ''}` : ''), textContent: num(n, first) + say(n.san) + nag + (ev9 ? ' ' + ev9 : ''), onclick: () => go(n) }); NB.set(b, n); if (!n.e && seen.get(n.k) > 1) { b.title = 'A esta posición se llega por otro camino'; b.append(el('i', { className: 'tr2', textContent: '⇄' })); }
      const o = [b]; if (dv && n.g && dv.at === n.ply - 1) { const t = dv.t === 'yo' ? `Olvido: tenías ${X.games.had(S.g)}` : dv.t === 'rival' ? 'Novedad: no está en tu repertorio' : 'Teórico: hasta aquí sigues tu repertorio'; o[0] = el('span', { className: 'dvb' }, b, el('button', { className: 'dvl d' + dv.l, textContent: dv.l, title: t + '. Toca para ir al repertorio', ariaLabel: t, onclick: toBook })); }
      if (n.n?.includes(CRIT)) o.push(el('span', { className: 'cr', textContent: '★', title: 'Línea crítica' })); if (n.c) o.push(el('span', { className: 'cmt', textContent: n.c })); if (n.ac) o.push(el('span', { className: 'cmt cl', textContent: n.ac })); if (!n.ch.length) { const m = (n.n || []).some(x => EVS[x]), cp = n.ev ?? (n.g && S.a ? S.a.e.at(-1)?.[0] : X.evals().get(n.k)?.cp); if (cp != null && Math.abs(cp) !== 10000) o.push(m ? el('span', { className: 'evt', textContent: Math.abs(cp) > 9000 ? '' : evalText(cp) }) : evTag(cp, S.side)); } return { o, br: !!(n.c || n.ac) };
    };
    const run = (n, box, first) => {
      for (;;) {
        const V = vis(n); if (!V.length) return; let [a, ...r] = V; if (a.e && !n.e) { r = V; a = null; } else { const t = tok(a, first); box.append(...t.o); first = t.br; }
        for (const x of r) {
          if (x.e) { const w = el('div', { className: 'vr eng' }), t = tok(x, true); w.append(...t.o); run(x, w, t.br); box.append(w); first = true; continue; }
          const f = S.fold.has(x), v = el('div', { className: 'vr' }), h = el('div', { className: 'vh' }, el('button', { className: 'fo', textContent: f ? '+' : '−', ariaLabel: f ? 'Desplegar' : 'Plegar', onclick: () => { if (f) { S.fold.delete(x); names(x); } else S.fold.add(x); tree(); } })), tx = tok(x, true);
          if (f) { let k = 0; walk(x, () => k++); h.append(tx.o[0], el('span', { className: 'soft', textContent: k > 1 ? `… ${k - 1} ${k === 2 ? "jugada" : "jugadas"} más ` : ' ' }), badge(x)); v.append(h); } else { h.append(badge(x)); v.append(h); const l = el('div', { className: 'vl2' }); l.append(...tx.o); run(x, l, tx.br); v.append(l); }
          box.append(v); first = true;
        }
        if (!a) return; n = a;
      }
    };
    const box = el('div', { className: 'tree' }); if (S.root.c) box.append(el('p', { className: 'cmt', textContent: S.root.c })); run(S.root, box, true);
    if (!S.root.ch.length) box.append(el('p', { className: 'soft', textContent: 'Mueve las piezas en el tablero para añadir jugadas.' })); T.replaceChildren(box);
    T.scrollTop = y0; const on = T.querySelector('.mvb.on'); if (on) seeIn(T, on); else T.scrollTop = 0;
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
    if (S.kind === 'arbol') return; const over = c.isGameOver(), fen = c.fen(), kn = over ? (c.isCheckmate() ? (c.turn() === 'w' ? -10000 : 10000) : 0) : n?.ev != null ? n.ev : n && S.a && n.ply === pathTo(n).filter(a => a.g).length ? S.a.e[n.ply]?.[0] : (n && X.evals().get(n.k)?.cp) ?? EV0.get(fen); if (kn != null) { evb(kn); return true; } evb(null); if (onEng && n) return false; live.look(fen, (L, d, end) => { if (!S || (onEng && n)) return; if (d >= 10 || end) evb(L[0].cp); if (end) { if (EV0.size > 500) EV0.clear(); EV0.set(fen, L[0].cp); } }, isPhone ? 12 : 14).catch(() => {}); return false;
  }
  function evb(cp) { const E = $('nev'), w = cp == null ? 50 : cp > 9000 ? 100 : cp < -9000 ? 0 : win(cp), t = cp == null ? '' : Math.abs(cp) > 9000 ? evalText(cp).replace(/mate en /, 'M').replace('mate', '#') : Math.abs(cp) >= 1000 ? String(Math.round(Math.abs(cp) / 100)) : (Math.abs(cp) / 100).toFixed(1).replace('.', ','); E.className = (S.black ? 'blk' : '') + (cp == null ? ' na' : cp >= 0 ? ' ww' : ' bb'); E.firstElementChild.style.height = w + '%'; E.lastElementChild.textContent = t; E.title = cp == null ? 'Calculando' : `${evalText(cp)}, ${evalWord(cp)}`; }
  function look() {
    clearTimeout(idle); if (S.kind !== 'arbol') { live.stop(); barFor(S.c, S.cur); } if (!onEng) return; const n = S.cur, fen = S.c.fen(); if (S.c.isGameOver()) { live.stop(); $('neng').replaceChildren(el('p', { className: 'soft', textContent: S.c.isCheckmate() ? 'Jaque mate.' : 'Tablas.' })); bar(S.c.isCheckmate() ? (S.c.turn() === 'w' ? -10000 : 10000) : 0); return; }
    live.look(fen, (L, d, end) => {
      if (!S || S.cur !== n || !onEng) return; bar(L[0].cp); if (d >= 8) evb(L[0].cp); const p0 = plyOf(fen);
      $('neng').replaceChildren(...L.map((x, i) => { const c = new Chess(fen), s = []; try { for (const u of x.pv.slice(0, 10)) s.push(c.move(mv(u)).san); } catch {} return el('div', { className: 'el1' }, el('button', { className: 'ep', onclick: () => play(x.pv[0]) }, val(x.cp), el('span', { textContent: seq(s, p0) })), el('button', { className: 'ea', textContent: '+', title: 'Añadir esta línea', ariaLabel: 'Añadir esta línea', onclick: () => { snap(null, 'línea añadida'); adopt(n); let a = n, k = 0; for (const u of x.pv.slice(0, 10)) { const h = a.ch.find(c => c.u === u); if (!h || h.e) k++; a = addMove(a, u, S.fen0 || ''); delete a.e; } if (k) changed(); go(n); toast(k ? 'Línea añadida' : 'Ya la tenías'); } })); }));
      $('nd').textContent = 'prof. ' + d; if (d >= 16 && (end || d >= 20)) { const old = X.evals().get(n.k); if (!old || old.d < d) { const e = { cp: L[0].cp, d, best: L[0].pv[0] }; X.evals().set(n.k, e); if (end || !old) D.saveEvals(new Map([[n.k, e]])).catch(() => {}); } }
    }, isPhone ? 20 : 24).catch(e => { $('neng').textContent = e.message; });
    idle = setTimeout(() => { if (onEng) toggle(false); }, isPhone ? 12e4 : 9e5);
  }
  function bar(cp) { const w = cp > 9000 ? 100 : cp < -9000 ? 0 : 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1); $('nbar').firstElementChild.style.width = w + '%'; }
  function toggle(v) { onEng = v; $('nmw').hidden = !v; $('nmot').setAttribute('aria-pressed', v); if (v) { $('neng').replaceChildren(el('p', { className: 'soft', textContent: 'Pensando…' })); look(); } else { live.stop(); clearTimeout(idle); if (S && S.c) barFor(S.c, S.cur); } }
  const stopEngine = () => { if (onEng) toggle(false); live.stop(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden && S) { if (isPhone) stopEngine(); flushSave(); } });

  function shape(f, t) { snap(null, 'flecha'); const n = S.cur; adopt(n); const c = f === t ? 'G' + f : 'G' + f + t; n.s = n.s?.includes(c) ? n.s.filter(x => x !== c) : [...(n.s || []), c]; board.shapes([...auto(n), ...n.s]); if (S.kind === 'arbol' || S.kind === 'libre') return; changed(); }
  board.onRight((f, t) => { if (S && !$('ana').hidden) shape(f, t); });

  /* ---- acciones, siempre a la vista ---- */
  const canCut = n => !!n.p && !n.e && S.kind !== 'arbol' && (!n.g || S.kind === 'game' && n.ply > 1), cutHere = () => S.cur.g ? cutGame() : del();
  function actions() {
    const n = S.cur, k = S.kind, B = (t, f, c = '') => el('button', { textContent: t, className: c, onclick: f }), o = [];
    if (k === 'game' && S.g.status !== 'analizada' && !S.run) o.push(B('Analizar', analizar, 'main')); if (k === 'cap') o.push(B(S.run ? 'Parar · ' + S.run : S.hid ? 'Analizar la línea' : 'Analizar el capítulo', grow9, 'gr9'), B(S.hid ? 'Ver el capítulo entero' : 'Solo esta línea', solo)); if (k === 'cap') o.push(B('Entrenar', async () => { const id = S.ch.id; await flushSave(); ab.leave(); X.trainScope('c:' + id); }));
    if (k === 'arbol' || k === 'libre') { if ((k === 'arbol' && (n.p || S.fen0)) || (k === 'libre' && n.p)) o.push(B(k === 'arbol' ? 'Al principio' : 'Empezar de cero', () => { if (k === 'arbol' && !S.fen0) return go(S.root); const b = back; (k === 'arbol' ? ab.tree({ col: S.side }) : ab.free()).then(() => { back = b; }); })); }
    if (k === 'cap' && n.p) o.push(B(isCrit(S.ch, tip(n)) ? '★ Crítica' : '☆ Crítica', () => critic(n)));
    $('nact').hidden = !o.length; $('nact').replaceChildren(...o); for (const b of ['nano', 'nexp', 'nvar', 'nanot']) $(b).hidden = k === 'arbol'; $('nrep').hidden = k === 'cap'; $('nano').disabled = !n.p; $('nmore').hidden = !isPhone || k === 'arbol'; notas();
  }
  /* Enseñar u ocultar la anotación. Se recuerda en cada dispositivo; los iconos y el motor pasan debajo del panel */
  let sinA = null; const LSA = 'sin-anotacion'; try { sinA = localStorage.getItem(LSA) === '1'; } catch {}
  function notas() { const h = !!sinA && S.kind !== 'arbol', A = $('ana').classList, nv = document.querySelector('#ana .nv'), b = $('nanot'); b.setAttribute('aria-pressed', !h); b.dataset.n = b.ariaLabel = h ? 'Mostrar la anotación' : 'Ocultar la anotación'; if (A.contains('sina') === h && nv.dataset.ok) return; nv.dataset.ok = 1; A.toggle('sina', h); if (h) $('nl').append(nv, $('nmw')); else { $('nact').before(nv); nv.before($('nmw')); } if (S.g) X.games.fit($('ntit')); }
  async function pgn() { const t = toPgn(buildTree({ fen: S.fen0 || '', mt: toMt(S.root) }), S.fen0, S.g ? X.games.tags(S.g) : { Event: S.title }), nm = (S.title || 'partida').replace(/[^\p{L}\d ._-]+/gu, ' ').trim() + '.pgn', f = new File([t], nm, { type: 'application/x-chess-pgn' }), sh = navigator.canShare?.({ files: [f] }) ? { files: [f] } : navigator.share ? { title: S.title, text: t } : null, v = await menu('Exportar PGN', [['Copiar', 'c'], ['Descargar archivo', 'd'], sh && ['Compartir', 's']]); if (v === 'c') copy(t, 'PGN copiado'); if (v === 'd') download(nm, t); if (v === 's') navigator.share(sh).catch(() => {}); }
  async function del() { const n = S.cur, s = S; let k = 0; walk(n, () => k++); if (!await confirmar('Cortar la variante', `${k === 1 ? 'Se quita la jugada' : `Se quitan ${k} jugadas desde`} ${num(n, true)}${say(sanOf(n))}. Se puede deshacer.`, 'Cortar') || S !== s) return; snap(null, 'cortar la variante'); const p = n.p; p.ch = p.ch.filter(x => x !== n); changed(); go(p); toast('Variante cortada', ['Deshacer', undo]); }
  /* Quita del final de la partida las jugadas desde la actual. El análisis se recorta sin repetirlo y lo cortado queda guardado */
  async function cutGame() {
    const s = S, n = S.cur, g = S.g, k = n.ply - 1, tot = g.moves.split(' ').length; if (!await confirmar('Cortar la partida', `Se quitan ${tot - k} ${tot - k === 1 ? 'jugada' : 'jugadas'} de la partida, desde ${num(n, true)}${say(sanOf(n))}, con sus variantes y comentarios. Se puede deshacer ahora, o más tarde con «Recuperar lo cortado» al tocar los nombres.`, 'Cortar', 'main') || S !== s) return;
    const { cut: _c, ...an0 } = S.a || {}, old = { moves: g.moves, clocks: g.clocks || null, status: g.status, summary: g.summary || null, errors: g.errors || null, analysis: S.a || null }, ex = X.exercises.list().filter(e => e.game_id === g.id), mt0 = toMt(S.root), at = place0(), keepC = { ...old, analysis: S.a ? an0 : null, mt: hasNotes(S.root) ? mt0 : null };
    const d = { moves: g.moves.split(' ').slice(0, k).join(' '), clocks: g.clocks?.slice(0, k) || null, status: g.status, summary: null, errors: null, analysis: { cut: keepC } }; if (S.a) { const h = { ...g, ...d }, P = positions(h), e = S.a.e.slice(0, k + 1), keepK = o => Object.fromEntries(Object.entries(o || {}).filter(([i]) => parseInt(i.replace('b', ''), 10) < k)), pv = keepK(S.a.pv), r = summarize(h, e, P); d.analysis = { ...S.a, e, pv, notes: keepK(S.a.notes), cut: keepC }; d.summary = r.summary; d.errors = typeAll(h, P, r.errors, e, pv, g.errors); }
    const p = n.p; p.ch = p.ch.filter(x => x !== n); clearTimeout(saveT); S.dirty = false; const mt = hasNotes(S.root) ? toMt(S.root) : null; try { await D.updateGame(g.id, { ...d, mt }); } catch { toast('No se ha podido guardar.'); return ab.game(g, k + 1, tab, true); }
    U.push({ mt: mt0, at, g: { d: old, ex }, q: 'cortar la partida' }); X.games.replaced(g, S.a ? d : { ...d, analysis: undefined }); const left = ex.filter(e => (+e.id.match(/:(\d+)r?$/)?.[1] || 0) < k); if (left.length !== ex.length) { await D.dropGameExercises(g.id).catch(() => {}); const auto = left.filter(e => e.source === 'auto'); if (auto.length) await D.saveExercises(auto).catch(() => {}); X.newExercises(g.id, auto); } await ab.game(g, k, 'arbol', true); toast('Partida cortada', ['Deshacer', undo]);
  }
  /* Vuelve a poner lo último que se cortó de esta partida */
  async function recover() { const g = S.g, a = S.a || await D.getAnalysis(g.id).catch(() => null), c = a?.cut; if (!c) return; const { mt, ...d } = c; S.dirty = false; clearTimeout(saveT); try { await D.updateGame(g.id, { ...d, mt: mt || null }); } catch { return toast('No se ha podido guardar.'); } const at = S.cur.ply; X.games.replaced(g, d); g.noted = !!mt; await ab.game(g, at, 'arbol', true); toast('Recuperado lo que cortaste'); }
  const tip = n => { while (n.ch.length) n = n.t === S.side ? answers(n).main || n.ch[0] : n.ch[0]; return n; };

  for (const k in step) $('n' + k).onclick = () => S && step[k]();
  $('nback').onclick = async () => { const r = S?.ret; if (r) { await flushSave(); await settle(S); return ab.game(r.g, r.ply, 'arbol'); } ab.close(); };
  $('nano').onclick = () => annot(S.cur); $('nexp').onclick = pgn; $('nvar').onclick = variant; $('nrep').onclick = () => addBook(S.cur); $('nanot').onclick = () => { sinA = !sinA; try { localStorage.setItem(LSA, sinA ? '1' : '0'); } catch {} notas(); draw(); };
  $('nmore').onclick = async () => { const v = await menu('Más acciones', [['Exportar', 'e'], ['Girar el tablero', 'g']]); if (v === 'e') pgn(); if (v === 'g') $('nflip').click(); };
  /* Al mantener pulsado un icono en el móvil sale su nombre */
  { let t = 0, held = false; const R9 = document.querySelector('#ana .nv'); R9.addEventListener('pointerdown', e => { const b = e.target.closest('[data-n]'); held = false; clearTimeout(t); if (b && e.pointerType === 'touch') t = setTimeout(() => { held = true; X.games.tip(b, b.dataset.n); }, 450); }); for (const k of ['pointerup', 'pointercancel']) R9.addEventListener(k, () => clearTimeout(t)); R9.addEventListener('contextmenu', e => e.preventDefault()); R9.addEventListener('click', e => { if (held) { held = false; e.stopPropagation(); e.preventDefault(); } }, true); } $('nmot').onclick = () => toggle(!onEng); $('nundo').onclick = undo; $('ntit').onclick = async () => { const g = S?.g; if (!g) return; await flushSave(); const an = S.a || (g.kind === 'lenta' ? await D.getAnalysis(g.id).catch(() => null) : null), v = await X.games.edit(g, an); if (v === 'rec') return recover(); if (v === 'gone') { S.dirty = false; ab.close(); } if (v?.undo) { ab.pushUndo(v.undo, 'datos de la partida'); label(); draw(); } if (v === 'open') ab.game(g, onMain(S.cur) ? S.cur.ply : 0, tab); if (v === 'run') { S.a = null; S.sg = null; S.er = []; analizar(); } }; $('nflip').onclick = () => { S.black = !S.black; go(S.cur); };
  document.querySelectorAll('#ntabs button').forEach(b => b.onclick = () => { tab = b.dataset.t; go(S.cur); });
  document.addEventListener('keydown', e => { if (S?.er?.length && !$('ana').hidden && e.key.toLowerCase() === 'e' && !e.ctrlKey && !e.metaKey && !e.altKey && !document.querySelector('dialog[open]') && !e.target.closest?.('input,textarea,select')) { e.preventDefault(); return nextErr(e.shiftKey ? -1 : 1, !e.shiftKey); } if (S && !$('ana').hidden && e.key.toLowerCase() === 'c' && !e.ctrlKey && !e.metaKey && !e.altKey && !document.querySelector('dialog[open]') && !e.target.closest?.('input,textarea,select')) { e.preventDefault(); return write(); } if (!S || $('ana').hidden || document.querySelector('dialog[open]') || e.target.closest?.('input,textarea,select')) return; if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); return undo(); } const f = { ArrowLeft: 'prev', ArrowRight: 'next', Home: 'first', End: 'last' }[e.key]; if (f) { e.preventDefault(); step[f](); } if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && S.kind !== 'arbol') { e.preventDefault(); other(e.key === 'ArrowDown' ? 1 : -1); } });
  return ab;
}
