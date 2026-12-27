// Tablero de análisis: motor en directo, variantes, comentarios, flechas, árbol y tus partidas en cada posición.
import { Chess } from './chess.js?v=24';
import { START, buildTree, toMt, toPgn, addMove, mv, pathTo, rootOf, walk, say, seq, plyOf, evalText, evalWord, NAG, EVS, keysOf, CRIT, NOCRIT, isCrit, setCrit, answers } from './core.js?v=24';
import { Live } from './engine.js?v=24';
import { el, menu, confirmar, toast, copy, sheet, download } from './ui.js?v=24';
import { positions, signs, win, summarize, SIGN } from './analiza.js?v=24';
import { typeAll } from './errores.js?v=24';
import { explain } from './causas.js?v=24';
import { isPhone } from './partidas.js?v=24';

export function initBoard(X) {
  const { $, D, board } = X, ab = {}; let S = null, U = [], live = new Live(), onEng = false, tab = 'arbol', saveT = null, idle = null, back = null;
  /* S: {kind: cap|game|libre, root, cur, fen0, side, title, study, ch, g, fold:Set, notes, black} */
  const fenAt = n => { const c = new Chess(S.fen0 || START); for (const a of pathTo(n)) c.move(mv(a.u)); return c; };
  const num = (n, first) => { const p = plyOf(S.fen0) + n.ply - 1; return p % 2 === 0 ? (p >> 1) + 1 + '. ' : first ? (p >> 1) + 1 + '... ' : ''; };
  const val = (cp, side = S.side) => { const x = side === 'w' ? cp : -cp; return el('span', { className: 'vl ' + (x > 20 ? 'vg' : x < -20 ? 'vb' : 'v0'), textContent: Math.abs(cp) === 10000 ? 'mate' : evalText(cp) }); };

  /* ---- abrir y cerrar ---- */
  async function open(o, at) {
    await flushSave(); if (!S) back = X.current(); if (!o.keep) U = []; S = { alt: 0, fold: new Set(), notes: {}, side: 'w', ...o }; S.black = S.side === 'b'; S.cur = at || S.root; let big = 0; walk(S.root, () => big++);
    if (big > 250) walk(S.root, n => { if (depthOf(n) >= 3 && n.p.ch[0] !== n) S.fold.add(n); });
    await X.view('ana'); label(); board.mount('nb'); tab = o.tab || 'arbol'; $('nsaved').textContent = ''; go(S.cur);
  }
  const depthOf = n => { let d = 0; for (let a = n; a.p; a = a.p) if (a.p.ch[0] !== a) d++; return d; };
  const label = () => {
    const g = S.g; $('ana').classList.toggle('isg', !!g); $('ntit').disabled = !g; $('ntit').title = g ? 'Corregir datos, analizar de nuevo o borrar' : ''; if (g) { $('ntit').replaceChildren(X.games.head(g)); X.games.fit($('ntit')); } else $('ntit').textContent = S.title;
    $('ntabs').hidden = S.kind === 'arbol'; $('ntabs').querySelector('[data-t=arbol]').textContent = g ? 'Partida' : 'Variantes'; resume();
  };
  /* Recuento y precisión arriba; tu mejor y tu peor momento en una línea */
  function resume() {
    const { g, a } = S, B = $('gsum'), H = $('nsum'); H.replaceChildren(...(g?.summary && a ? [X.games.chips(g), g.summary.acc[0] != null ? X.games.accSq(g.summary.acc[0]) : ''] : [])); B.hidden = !(g && a); if (B.hidden) return; const s = g.color === 'w' ? 1 : -1; let hi = 1, lo = 1; for (let i = 1; i < a.e.length; i++) { if (a.e[i][0] * s > a.e[hi][0] * s) hi = i; if (a.e[i][0] * s < a.e[lo][0] * s) lo = i; }
    const b = (t, i) => el('button', { onclick: () => go(nodeAt(i)), title: `Jugada ${((i - 1) >> 1) + 1}` }, t, X.games.val(a.e[i][0], g.color), el('span', { className: 'soft', textContent: `(J-${((i - 1) >> 1) + 1})` })); B.replaceChildren(b('Mejor', hi), b('Peor', lo)); H.append(el('span', { className: 'mp' }, ...[['▲', hi], ['▼', lo]].map(([t, i]) => el('button', { textContent: `${t} ${Math.abs(a.e[i][0]) > 9000 ? evalText(a.e[i][0]).replace('mate en ', 'M') : evalText(a.e[i][0])}`, ariaLabel: `${t === '▲' ? 'Mejor' : 'Peor'} momento, jugada ${((i - 1) >> 1) + 1}`, onclick: () => go(nodeAt(i)) }))));
  }
  const nodeAt = i => { let n = S.root; while (i-- > 0 && n.ch[0]) n = n.ch[0]; return n; };
  ab.chapter = (study, ch, leafKeys) => { const root = X.treeOf(ch); let at = root; for (const u of leafKeys || []) { const x = at.ch.find(c => c.u === u); if (!x) break; at = x; } return open({ kind: 'cap', root, fen0: ch.fen || null, side: X.sideOf(ch), study, ch, title: X.chName(ch) }, at); };
  const BADS = [2, 4, 6];
  const mkRoot = (g, mt) => { const root = buildTree({ fen: g.fen || '', mt: g.moves }); let n = root; while (n.ch[0]) { n = n.ch[0]; n.g = true; } if (mt) mergeKeep(root, buildTree({ fen: g.fen || '', mt })); return root; };
  ab.game = async (g, ply, t, keep) => {
    if (!S) top0 = $('par').scrollTop; const [mt, a] = await Promise.all([D.getMt(g.id).catch(() => null), g.status === 'analizada' ? D.getAnalysis(g.id).catch(() => null) : null]), root = mkRoot(g, mt);
    const P = positions(g), sg = a ? signs(a.e, P.info) : null, er = sg ? sg.map((s, i) => BADS.includes(s.g) && P.info[i].t === g.color ? i : -1).filter(i => i >= 0) : [];
    const n = ply == null ? 0 : ply + (t === 'errores' ? 1 : 0); let at = root; for (let i = 0; i < n && at.ch[0]; i++) at = at.ch[0]; return open({ kind: 'game', root, fen0: g.fen || null, side: g.color, g, a, P, sg, er, notes: a?.notes || {}, title: X.games.names(g), tab: t === 'partidas' ? t : 'arbol', lost: g.status === 'analizada' && !a, keep }, at);
  };
  let top0 = 0;
  /* Suma las variantes guardadas sin mover la línea de la partida */
  function mergeKeep(a, b) { if (b.c) a.c = b.c; if (b.n) a.n = b.n; if (b.s) a.s = b.s; for (const y of b.ch) { let x = a.ch.find(c => c.u === y.u); if (!x) { y.p = a; a.ch.push(y); } else mergeKeep(x, y); } }
  ab.free = (o = {}) => { const ch = { fen: o.fen && o.fen !== START ? o.fen : '', mt: (o.moves || []).join(' ') }, root = buildTree(ch); let at = root; while (at.ch[0]) at = at.ch[0]; return open({ kind: 'libre', root, fen0: ch.fen || null, side: o.side || (ch.fen ? ch.fen.split(' ')[1] : 'w'), title: o.title || 'Análisis libre', tab: o.tab }, at); };
  /* Árbol de tus partidas con un color */
  ab.tree = async (o = {}) => { const root = buildTree({ fen: '', mt: (o.moves || []).join(' ') }); let at = root; const op = new Set([root]); while (at.ch[0]) { at = at.ch[0]; op.add(at); } const col = o.col || X.cfg().acol || 'w'; return open({ kind: 'arbol', root, fen0: null, side: col, knd: o.knd ?? X.cfg().aknd ?? '', open: op, more: new Set(), title: 'Árbol de tus partidas' }, at); };
  ab.close = async () => { stopEngine(); await flushSave(); const b = back; S = null; back = null; if (b === 'ana' || !b) return X.view('train'); await X.view(b); if (b === 'par') $('par').scrollTop = top0; };
  ab.isOpen = () => !!S; ab.leave = () => { stopEngine(); flushSave(); S = null; back = null; }; ab.state = () => S;
  ab.toggleLib = t => { tab = t; draw(); };

  /* ---- deshacer ---- */
  const place0 = () => pathTo(S.cur).map(a => a.u);
  function snap(what) { if (S.kind === 'arbol') return; if (what && U.at(-1)?.what === what) return; U.push({ mt: toMt(S.root), at: place0(), what }); if (U.length > 60) U.shift(); undoBtn(); }
  const undoBtn = () => { $('nundo').hidden = !S || S.kind === 'arbol'; $('nundo').disabled = !U.length; };
  async function undo() {
    if (!S || !U.length) return; clearTimeout(noteT); const u = U.pop(), s = S; undoBtn(); if (u.f) { await u.f(); if (S === s) { label(); draw(); } return; }
    if (u.g) { const g = s.g; s.dirty = false; clearTimeout(saveT); try { await D.updateGame(g.id, { ...u.g.d, mt: u.mt }); } catch { U.push(u); undoBtn(); return toast('No se ha podido deshacer.'); } X.games.replaced(g, u.g.d); if (u.g.ex.length) { await D.saveExercises(u.g.ex).catch(() => {}); X.newExercises(g.id, u.g.ex); } await ab.game(g, u.at.length, 'arbol', true); toast('Deshecho'); return; }
    const r = S.kind === 'game' ? mkRoot(S.g, u.mt) : buildTree({ fen: S.fen0 || '', mt: u.mt }); Object.assign(S.root, { ch: r.ch, c: r.c, n: r.n, s: r.s }); for (const x of S.root.ch) x.p = S.root; S.named = false; S.fold.clear(); let at = S.root; for (const m of u.at) { const x = at.ch.find(c => c.u === m); if (!x) break; at = x; } shown = null; changed(); go(at); toast('Deshecho');
  }
  ab.pushUndo = f => { U.push({ f }); undoBtn(); };

  /* ---- guardar ---- */
  function changed() {
    if (S.kind === 'libre' || S.kind === 'arbol') return; $('nsaved').textContent = 'Guardando…'; S.dirty = true; clearTimeout(saveT); saveT = setTimeout(flushSave, 900);
  }
  async function flushSave() {
    clearTimeout(saveT); const s = S; if (!s?.dirty) return; s.dirty = false; const mt = toMt(s.root);
    try { if (s.kind === 'cap') { s.ch.mt = mt; await X.book.save(s.study, s.ch); } else { const own = hasNotes(s.root); await D.updateGame(s.g.id, { mt: own ? mt : null }); s.g.noted = own; } if (S === s) $('nsaved').textContent = 'Guardado'; }
    catch (e) { console.error(e); s.dirty = true; if (S === s) { $('nsaved').textContent = 'Sin guardar: reintento'; saveT = setTimeout(flushSave, 8000); } }
  }
  ab.flush = flushSave;
  const hasNotes = r => { let k = !!(r.c || r.s || r.ch.length > 1); walk(r, n => { if (!n.p) return; if (!n.g || n.c || n.n || n.s?.length) k = true; }); return k; };

  /* ---- moverse ---- */
  function go(n, step) {
    S.cur = n; S.alt = 0; S.pv = null; for (let a = n; a; a = a.p) if (S.fold.delete(a) && S.named) names(a); const c = fenAt(n); S.c = c;
    if (step && n.p) board.play(n.u); else board.set(c.fen(), S.black, n.u || null);
    board.shapes([...auto(n), ...(n.s || [])]); board.ask(c.isGameOver() ? null : onMove); draw(); look();
  }
  const onMain = n => n.g || !n.p;
  /* Tras un error: en rojo lo que se jugó, en verde lo mejor */
  const auto = n => { if (!S.sg || !n.g) return []; const i = n.ply - 1; return BADS.includes(S.sg[i].g) && S.P.info[i].t === S.g.color ? ['R' + S.P.info[i].u.slice(0, 4), ...(S.a.e[i][1] ? ['G' + S.a.e[i][1].slice(0, 4)] : [])] : []; };
  ab.refresh = () => S && go(S.cur);
  async function onMove(f, t, drop) {
    const opts = S.c.moves({ verbose: true }).filter(m => m.from === f && m.to === t); let p = ''; if (!opts.length) return;
    if (opts[0].promotion) { p = await menu('Coronar', [['Dama', 'q'], ['Torre', 'r'], ['Alfil', 'b'], ['Caballo', 'n']]); if (!p) { go(S.cur); return; } }
    play(f + t + p);
  }
  function play(u) { const was = S.cur.ch.some(c => c.u === u); if (!was) snap(); const n = addMove(S.cur, u, S.fen0 || ''); go(n, true); if (!was) changed(); }
  const step = { first: () => go(S.root), prev: () => S.pv ? preview(S.pv, S.pv.i - 1) : S.cur.p && go(S.cur.p), next: () => S.pv ? preview(S.pv, S.pv.i + 1) : S.cur.ch[S.alt] && go(S.cur.ch[S.alt], true), last: () => { let n = S.cur; while (n.ch[0]) n = n.ch[0]; go(n); } };
  /* Abajo y arriba: elige entre las continuaciones; si no hay varias, pasa a la otra línea que salía de la jugada anterior */
  function other(d) { const n = S.cur; if (S.pv) return; if (n.ch.length > 1) { S.alt = (S.alt + d + n.ch.length) % n.ch.length; under(); return; } const L = n.p?.ch; if (L?.length > 1) go(L[(L.indexOf(n) + d + L.length) % L.length]); }
  /* Enseña en el tablero una línea que no está en la partida: la mejor o el castigo */
  function preview(v, i) {
    if (i < 0) return go(S.cur); if (i >= v.us.length) return; S.pv = v; v.i = i; const c = new Chess(v.fen); for (const u of v.us.slice(0, i + 1)) c.move(mv(u)); board.set(c.fen(), S.black, v.us[i]); board.shapes([]); board.ask(null); live.stop(); paintPv(); under(); barFor(c, null);
  }
  const paintPv = () => document.querySelectorAll('.pvm').forEach(b => b.classList.toggle('on', !!S?.pv && b.dataset.l === S.pv.id && +b.dataset.i === S.pv.i));
  /* Línea con jugadas que se pueden tocar */
  function moves(id, fen, us, at, mark = '') { const c = new Chess(fen), p0 = plyOf(fen), v = { id, fen, us: [], at }, o = el('span', { className: 'pvl' }); for (const u of us) { let m; try { m = c.move(mv(u)); } catch { break; } const i = v.us.length, p = p0 + i, b = el('button', { className: 'pvm', textContent: (p % 2 === 0 ? (p >> 1) + 1 + '. ' : i ? '' : (p >> 1) + 1 + '... ') + say(m.san) + (i ? '' : mark), onclick: () => preview(v, i) }); b.dataset.l = id; b.dataset.i = i; v.us.push(u); o.append(b, ' '); } return o; }

  /* ---- pintar ---- */
  function draw() {
    if (!S) return; $('nfirst').disabled = $('nprev').disabled = !S.cur.p; $('nnext').disabled = $('nlast').disabled = !S.cur.ch.length; undoBtn();
    document.querySelectorAll('#ntabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === tab)); $('nmot').setAttribute('aria-pressed', onEng); $('ana').classList.toggle('gp', tab === 'partidas' && S.kind !== 'arbol');
    under(); actions(); if (S.kind === 'arbol') games(); else if (tab === 'arbol') tree(); else explorer(); const G = $('ngr'); G.hidden = !S.a || S.kind !== 'game'; if (!G.hidden) graph(G);
  }
  const noteOf = n => S.kind === 'game' && n.g ? S.notes[n.ply - 1] : null;
  /* ---- debajo del tablero: jugada, valoración, error, mejor, comentario y símbolos ---- */
  let shown = null, noteT = null, symOpen = false;
  const evs = n => (n.n || []).map(x => EVS[x]).filter(Boolean).join(' '), signOf = n => (n.n || []).map(x => NAG[x] || '').join('') || (n.g && S.sg ? SIGN[S.sg[n.ply - 1].g] || '' : ''), full = n => num(n, true) + say(sanOf(n)) + signOf(n);
  function under() {
    const n = S.cur, B = $('nu'), kids = n.ch.length > 1; $('nb').classList.toggle('multi', kids && S.kind !== 'arbol' && !S.pv); B.hidden = S.kind === 'arbol'; if (B.hidden) { $('nsyb').hidden = true; return; } const L = kids ? n.ch : n.p?.ch.length > 1 ? n.p.ch : [], alts = $('nalt'); alts.hidden = !L.length || !!S.pv; alts.className = kids ? 'kids' : ''; const pv = $('npv'); pv.hidden = !S.pv;
    if (S.pv) pv.replaceChildren(el('span', { textContent: S.pv.id === 'best' ? 'Viendo la línea mejor' : 'Viendo el castigo' }), el('button', { textContent: 'Guardar como variante', onclick: keepPv }), el('button', { className: 'main', textContent: 'Volver', onclick: () => go(S.cur) }));
    if (L.length) alts.replaceChildren(el('span', { className: 'soft', textContent: kids ? 'Sigue' : 'O bien' }), ...L.map((x, i) => { const b = el('button', { textContent: full(x), onclick: () => go(x, x.p === S.cur) }); b.setAttribute('aria-pressed', kids ? i === S.alt : x === n); return b; }));
    headLine(n); symbols(n);
    if (shown !== n) { endNote(); shown = n; $('ntx').value = n.c || ''; grow(); $('nsc').scrollTop = 0; } $('ntx').placeholder = 'Escribe un comentario'; const o = info(n); $('nau').replaceChildren(...o); $('nau').hidden = !o.length; paintPv(); typeLine(n);
  }
  /* 21. Df3?! ±  −0,78 (+1,27 a +0,49)   ‹ (2/6) › */
  function headLine(n) {
    const o = [el('b', { className: 'nmv', textContent: n.p ? full(n) : 'Inicio' }), evs(n) ? el('span', { className: 'nev1', textContent: evs(n) }) : ''], i = n.ply - 1, main = S.sg && n.g;
    if (main) { const A = S.a.e[i][0], B2 = S.a.e[i + 1][0], bad = BADS.includes(S.sg[i].g), me = S.P.info[i].t === S.g.color, mate = Math.abs(A) > 9000 || Math.abs(B2) > 9000; if (bad) o.push(mate ? '' : el('span', { className: 'num ' + (me ? 'nlo' : 'nga'), textContent: (me ? '−' : '+') + (Math.abs(A - B2) / 100).toFixed(2).replace('.', ',') }), el('span', { className: 'nab' }, '(', X.games.val(A, S.g.color), ' a ', X.games.val(B2, S.g.color), ')')); else o.push(el('span', { className: 'nab' }, X.games.val(B2, S.g.color))); }
    o.push(el('span', { className: 'sp' }));
    if (S.er?.length) { const T = S.er.length, at = onMain(n) ? S.er.indexOf(i) : -1, pl = onMain(n) ? n.ply : pathTo(n).filter(a => a.g).length, nx = S.er.findIndex(e => e + 1 > pl), pr = S.er.findLastIndex(e => e + 1 < pl), b = (t, k, l) => el('button', { textContent: t, disabled: k < 0, ariaLabel: l, title: l, onclick: () => go(nodeAt(S.er[k] + 1)) }); o.push(el('span', { className: 'nerr' }, b('‹', pr, 'Error anterior'), el('span', { className: 'num', title: 'Tus errores en esta partida', textContent: `(${at < 0 ? '–' : at + 1}/${T})` }), b('›', nx, 'Error siguiente'))); }
    $('nsyb').hidden = !n.p; $('nsyb').setAttribute('aria-pressed', symOpen); $('nhd').replaceChildren(...o);
  }
  $('nsyb').onclick = () => { symOpen = !symOpen; under(); }; $('nmore').onclick = () => $('nmore').setAttribute('aria-pressed', $('ana').classList.toggle('more'));
  const EVW = { 10: 'Igualdad', 13: 'Posición poco clara', 14: 'Ligera ventaja blanca', 15: 'Ligera ventaja negra', 16: 'Ventaja blanca', 17: 'Ventaja negra', 18: 'Ventaja decisiva blanca', 19: 'Ventaja decisiva negra' };
  function symbols(n) {
    const Y = $('nsy'); Y.hidden = !n.p; Y.classList.toggle('op', symOpen); if (!n.p) return;
    const row = (L, M, W) => el('div', { className: 'nsr' }, ...L.map(x => { const on = !!n.n?.includes(x), b = el('button', { textContent: M[x], title: W[x], ariaLabel: W[x], className: 'ng' + x, onclick: () => { snap(); n.n = [...(n.n || []).filter(z => !M[z]), ...(on ? [] : [x])]; if (!n.n.length) n.n = null; changed(); draw(); } }); b.setAttribute('aria-pressed', on); return b; }));
    Y.replaceChildren(row([3, 1, 5, 6, 2, 4], NAG, NAGW), row([10, 13, 14, 15, 16, 17, 18, 19], EVS, EVW));
  }
  const NAGW = { 1: 'Buena', 2: 'Mala', 3: 'Muy buena', 4: 'Muy mala', 5: 'Interesante', 6: 'Dudosa' };
  const grow = () => { const t = $('ntx'); t.style.height = 'auto'; t.style.height = Math.min(130, t.scrollHeight + 2) + 'px'; };
  const endNote = () => { if (U.at(-1)?.what === 'c') U.at(-1).what = null; };
  $('ntx').oninput = e => { const n = shown; if (!S || !n) return; snap('c'); n.c = e.target.value.replace(/[{}]/g, ''); grow(); changed(); clearTimeout(noteT); noteT = setTimeout(() => { if (S && tab === 'arbol') tree(); }, 500); };
  $('ntx').onblur = endNote; $('ntx').onkeydown = e => { if (e.key === 'Escape') e.target.blur(); };
  function keepPv() { const v = S.pv; snap(); let a = nodeAt(v.at); for (const u of v.us.slice(0, v.i + 1)) a = addMove(a, u, S.fen0 || ''); S.named = false; changed(); tab = 'arbol'; go(a); toast('Guardada como variante'); }
  /* Lo que dicen el análisis o Claude de la jugada actual */
  function info(n) {
    if (S.kind === 'game' && !S.a) return S.run || S.lost ? [el('p', { textContent: S.run || 'No se ha podido cargar el análisis. Comprueba la conexión.' }), S.run ? el('button', { textContent: 'Parar', onclick: X.games.halt }) : '', S.run && isPhone ? el('p', { className: 'soft', textContent: 'No cambies de app ni bloquees el móvil hasta que termine.' }) : ''] : [];
    if (!S.sg || !n.g) return []; const i = n.ply - 1, q = S.sg[i].g, cl = noteOf(n); if (!BADS.includes(q)) return cl ? [el('p', {}, cl)] : [];
    const me = S.P.info[i].t === S.g.color, t = me ? textOf(i) : cl; return [el('p', { className: 'nln' }, el('b', { textContent: me ? 'Error: ' : 'Fallo del rival: ' }), lineAt('ref', i, isPhone ? 5 : 7)), el('p', { className: 'nln' }, el('b', { textContent: 'Mejor: ' }), lineAt('best', i, isPhone ? 5 : 7)), ...(t ? [el('p', { className: 'nwhy' }, t)] : [])];
  }
  /* Tipo de error, entrenarlo y qué pensaste */
  let tyFor = null;
  function typeLine(n) {
    const B = $('nty'), i = n.ply - 1, x = S.sg && n.g ? S.g.errors?.find(z => z.p === i) : null; B.hidden = !x; if (!x) { tyFor = null; return B.replaceChildren(); } const g = S.g, Y = X.types, t = Y.of(x); if (tyFor === x && document.activeElement?.tagName === 'TEXTAREA' && B.contains(document.activeElement)) return; tyFor = x;
    const ta = el('textarea', { rows: 1, value: x.nt || '', placeholder: 'Qué pensaste, por qué no lo viste', ariaLabel: 'Qué pensé' }); let tm; const fit2 = () => { ta.style.height = 'auto'; ta.style.height = Math.min(110, ta.scrollHeight + 2) + 'px'; }, save = () => { clearTimeout(tm); if ((x.nt || '') === ta.value.trim()) return; if (ta.value.trim()) x.nt = ta.value.trim(); else delete x.nt; $('nsaved').textContent = 'Guardando…'; Y.store(g).then(() => { $('nsaved').textContent = 'Guardado'; }).catch(() => { $('nsaved').textContent = 'Sin guardar'; }); }; ta.oninput = () => { fit2(); clearTimeout(tm); tm = setTimeout(save, 900); }; ta.onblur = save; ta.onkeydown = e => { if (e.key === 'Escape') ta.blur(); };
    B.replaceChildren(el('div', { className: 'ety' }, el('span', { className: 'soft', textContent: 'Tipo' }), el('button', { className: 'tyb', title: `${Y.get(t).d} (${Y.who(x)})`, onclick: async () => { const s = S, v = await Y.choose('¿Qué tipo de error es?', t); if (!v || v === t) return S === s && draw(); const was = [x.y, x.by]; if (await Y.set([[g, x]], v)) { ab.pushUndo(async () => { [x.y, x.by] = was; if (!x.by) delete x.by; await Y.store(g); }); toast('Cambiado a ' + Y.name(v)); } if (S === s) draw(); } }, Y.name(t), el('span', { textContent: ' ▾' })), el('button', { className: 'tyb', title: 'Origen: ' + Y.orig[Y.org(x)][1], onclick: async () => { const s = S, was = [x.o, x.oj], v = await Y.chooseOrg(Y.org(x)); if (v && v !== Y.org(x) && await Y.setOrg(g, x, v)) { ab.pushUndo(async () => { [x.o, x.oj] = was; if (!x.oj) delete x.oj; await Y.store(g); }); toast('Origen cambiado'); } if (S === s) draw(); } }, Y.orig[Y.org(x)][0], el('span', { textContent: ' ▾' })), t !== 'x' ? el('button', { className: 'tyb', textContent: 'Entrenar', onclick: () => Y.train(t) }) : ''), ta); requestAnimationFrame(fit2);
  }
  const lineAt = (id, i, k) => moves(id, S.P.fens[i], (id === 'best' ? best(i) : [S.P.info[i].u, ...after(i)]).slice(0, k), i, id === 'ref' ? SIGN[S.sg[i].g] || '' : '');
  const sp = x => (x || '').split(' ').filter(Boolean), best = i => sp(S.a.pv?.[i] || S.a.e[i][1]), after = i => sp(S.a.pv?.[i + 1] || S.a.e[i + 1][1]);
  const line = (fen, us) => { const c = new Chess(fen), o = []; try { for (const u of us) o.push(c.move(mv(u)).san); } catch {} return seq(o, plyOf(fen)); };
  const textOf = i => { if (S.notes[i]) return S.notes[i]; try { return explain({ fen: S.P.fens[i], u: S.P.info[i].u, best: best(i), ref: after(i), a: S.a.e[i][0], b: S.a.e[i + 1][0], missed: i && S.sg[i - 1].d >= 10 }).txt; } catch (e) { console.error(e); return ''; } };
  function graph(G) {
    const e = S.a.e, n = e.length - 1, y = i => (100 - win(e[i][0])) * .8, pts = e.map((_, i) => `${i / n * 300},${y(i).toFixed(1)}`).join(' '), tk = [], at = onMain(S.cur) ? S.cur.ply : -1; for (let k = 5; 2 * k <= n; k += 5) tk.push(k);
    G.innerHTML = `<svg viewBox="0 0 300 80" preserveAspectRatio="none" role="img" aria-label="Valoración a lo largo de la partida"><rect width="300" height="80" fill="var(--gk)"/><polygon points="0,80 ${pts} 300,80" fill="var(--gw)"/><line x1="0" x2="300" y1="40" y2="40" stroke="var(--soft)" stroke-width="1" vector-effect="non-scaling-stroke"/>${S.er.map(i => { const q = S.sg[i].g; return `<line x1="${(i + 1) / n * 300}" x2="${(i + 1) / n * 300}" y1="0" y2="80" stroke="${q === 6 ? '#d98200' : 'var(--hit)'}" stroke-width="${q === 4 ? 3 : 2}" vector-effect="non-scaling-stroke"/>`; }).join('')}${at < 0 ? '' : `<line x1="${at / n * 300}" x2="${at / n * 300}" y1="0" y2="80" stroke="#2f7de1" stroke-width="2" vector-effect="non-scaling-stroke"/>`}</svg><div class="tk">${tk.map(k => `<i class="${k % 10 ? '' : 'm'}" style="left:${2 * k / n * 100}%">${k % 10 ? '' : k}</i>`).join('')}</div>`;
    G.firstChild.onclick = ev => { const r = ev.currentTarget.getBoundingClientRect(); go(nodeAt(Math.round((ev.clientX - r.left) / r.width * n))); };
  }
  async function analizar() { const g = S.g, s = S; tab = 'arbol'; s.run = 'Analizando…'; draw(); const n = await X.games.run([g], t => { if (S !== s) return; s.run = t; const p = $('nau').firstChild; if (p) p.textContent = t; }); s.run = ''; if (S !== s) return; if (n) { await flushSave(); ab.game(g, null).then(() => S.er?.length && go(nodeAt(S.er[0] + 1))); } else draw(); }
  const sanOf = n => n.san ||= (() => { const c = fenAt(n.p); return c.move(mv(n.u)).san; })();
  /* Da nombre a todas las jugadas de una vez, sin recalcular la partida en cada una */
function names(from) { const c = from ? fenAt(from) : new Chess(S.fen0 || START), run = n => { for (const x of n.ch) { if (x.san && S.fold.has(x)) continue; const m = c.move(mv(x.u)); x.san = m.san; if (!S.fold.has(x)) run(x); c.undo(); } }; run(from || S.root); S.named = true; }
  const badge = n => {
    const o = [], e = X.evals().get(n.k); let last = n; while (last.ch.length === 1) last = last.ch[0]; const le = e || X.evals().get(last.k); if (le) o.push(val(le.cp)); const g = X.games.count(n.k); if (g) o.push(el('span', { className: 'soft', textContent: g + (g === 1 ? ' partida' : ' partidas') }));
    if (S.kind === 'cap') { let a = n; while (a && a.t !== S.side) a = a.ch[0]; const st = a && X.stats[S.side + a.k]; if (st) o.push(el('span', { className: st[0] >= 3 ? 'good' : st[3] ? 'err' : 'soft', textContent: st[0] >= 3 ? 'la sabes' : st[3] ? 'la fallas' : 'aprendiendo' })); }
    return o.length ? el('span', { className: 'bg' }, ...o.flatMap((x, i) => i ? [' · ', x] : [x])) : '';
  };
  function tree() {
    if (!S.named) names(); const T = $('nt'), seen = new Map(), cur = S.cur; walk(S.root, n => { if (n.p) seen.set(n.k, (seen.get(n.k) || 0) + 1); });
    const tok = (n, first) => {
      if (!n.san) sanOf(n); const q = n.g && S.sg ? S.sg[n.ply - 1].g : 0, nag = signOf(n), own = !!nag && !q && ({ '!': 1, '!!': 1, '?': 2, '??': 4, '?!': 6 })[nag] || 0, c9 = q || own, riv = S.kind === 'game' && n.g ? S.P?.info[n.ply - 1].t !== S.g.color : !!own && n.t === S.side, ev9 = evs(n), b = el('button', { className: 'mvb' + (n === cur ? ' on' : '') + (n.g ? ' gm' : '') + (S.kind !== 'cap' && X.games.inBook(S.side, n.p.k, n.u) ? ' rp' : '') + (c9 ? ` s${c9}${riv ? ' rv' : ''}` : ''), textContent: num(n, first) + say(n.san) + nag + (ev9 ? ' ' + ev9 : ''), onclick: () => go(n) }); if (seen.get(n.k) > 1) { b.title = 'A esta posición se llega por otro camino'; b.append(el('i', { className: 'tr2', textContent: '⇄' })); }
      const o = [b]; if (n.n?.includes(CRIT)) o.push(el('span', { className: 'cr', textContent: '★', title: 'Línea crítica' })); if (n.c) o.push(el('span', { className: 'cmt', textContent: n.c })); const cl = noteOf(n); if (cl) o.push(el('span', { className: 'cmt cl', textContent: cl })); return { o, br: !!(n.c || cl) };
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
    const on = T.querySelector('.on'); if (on) { const y = on.getBoundingClientRect().top - T.getBoundingClientRect().top + T.scrollTop; if (y < T.scrollTop || y > T.scrollTop + T.clientHeight - 34) T.scrollTop = Math.max(0, y - T.clientHeight / 2); } else T.scrollTop = 0;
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
  function actions() {
    const n = S.cur, k = S.kind, v = n.p && !n.g, main = v && n.p.ch[0] === n, B = (t, f, c = '') => el('button', { textContent: t, className: c, onclick: f }), o = [];
    if (k === 'game' && S.g.status !== 'analizada' && !S.run) o.push(B('Analizar', analizar, 'main')); if (k === 'cap') o.push(B('Entrenar', async () => { const id = S.ch.id; await flushSave(); ab.leave(); X.trainScope('c:' + id); }));
    if (k !== 'cap') o.push(B('Añadir al repertorio', () => n.p ? X.book.addLine(pathTo(n).map(a => a.u), S.fen0, S.side, n.k) : toast('Avanza hasta la jugada que quieras guardar.'))); if (k !== 'arbol') o.push(B('Exportar PGN', pgn));
    if (k === 'arbol' || k === 'libre') { if ((k === 'arbol' && (n.p || S.fen0)) || (k === 'libre' && n.p)) o.push(B(k === 'arbol' ? 'Al principio' : 'Empezar de cero', () => { if (k === 'arbol' && !S.fen0) return go(S.root); const b = back; (k === 'arbol' ? ab.tree({ col: S.side }) : ab.free()).then(() => { back = b; }); })); }
    if (k === 'cap' && n.p) { const c = isCrit(S.ch, tip(n)); o.push(B(c ? '★ Crítica' : '☆ Crítica', () => { const l = tip(n); snap(); setCrit(S.ch, l, !c); changed(); draw(); toast(c ? 'Ya no es crítica' : 'Línea marcada como crítica'); })); }
    if (v && k !== 'arbol') { if (!main && !n.p.ch[0].g) o.push(B('Hacer principal', () => { snap(); for (let a = n; a.p && !a.p.ch[0].g; a = a.p) a.p.ch = [a, ...a.p.ch.filter(x => x !== a)]; changed(); draw(); })); if (!main) o.push(B('Subir', () => { const L = n.p.ch, i = L.indexOf(n); if (i > (L[0].g ? 1 : 0)) { snap(); [L[i - 1], L[i]] = [L[i], L[i - 1]]; changed(); draw(); } })); o.push(B('Cortar desde aquí', del, 'err')); } else if (n.g && k === 'game' && S.g.kind === 'lenta' && n.ply > 1) o.push(B('Cortar desde aquí', cutGame, 'err'));
    $('nact').replaceChildren(...o);
  }
  async function pgn() { const t = toPgn(S.root, S.fen0, S.g ? X.games.tags(S.g) : { Event: S.title }), v = await menu('Exportar PGN', [['Copiar', 'c'], ['Descargar archivo', 'd']]); if (v === 'c') copy(t, 'PGN copiado'); if (v === 'd') download((S.title || 'partida').replace(/[^\p{L}\d ._-]+/gu, ' ').trim() + '.pgn', t); }
  async function del() { const n = S.cur; let k = 0; walk(n, () => k++); if (k > 3 && !await confirmar('Borrar variante', `Se borran ${k} jugadas desde ${num(n, true)}${say(sanOf(n))}.`, 'Borrar')) return; snap(); const p = n.p; p.ch = p.ch.filter(x => x !== n); changed(); go(p); }
  /* Quita del final de la partida las jugadas desde la actual. El análisis se recorta sin repetirlo */
  async function cutGame() {
    const s = S, n = S.cur, g = S.g, k = n.ply - 1, tot = g.moves.split(' ').length; if (!await confirmar('Cortar la partida', `Se quitan ${tot - k} ${tot - k === 1 ? 'jugada' : 'jugadas'} de la partida, desde ${num(n, true)}${say(sanOf(n))}, con sus variantes y comentarios. Puedes deshacerlo mientras tengas la partida abierta.`, 'Cortar', 'main') || S !== s) return;
    const old = { moves: g.moves, clocks: g.clocks || null, status: g.status, summary: g.summary || null, errors: g.errors || null, analysis: S.a || null }, ex = X.exercises.list().filter(e => e.game_id === g.id), mt0 = toMt(S.root), at = place0();
    const d = { moves: g.moves.split(' ').slice(0, k).join(' '), clocks: g.clocks?.slice(0, k) || null, status: g.status, summary: null, errors: null, analysis: null }; if (S.a) { const h = { ...g, ...d }, P = positions(h), e = S.a.e.slice(0, k + 1), keepK = o => Object.fromEntries(Object.entries(o || {}).filter(([i]) => +i < k)), pv = keepK(S.a.pv), r = summarize(h, e, P); d.analysis = { ...S.a, e, pv, notes: keepK(S.a.notes) }; d.summary = r.summary; d.errors = typeAll(h, P, r.errors, e, pv, g.errors); }
    const p = n.p; p.ch = p.ch.filter(x => x !== n); clearTimeout(saveT); S.dirty = false; const mt = hasNotes(S.root) ? toMt(S.root) : null; try { await D.updateGame(g.id, { ...d, mt }); } catch { toast('No se ha podido guardar.'); return ab.game(g, k + 1, tab, true); }
    U.push({ mt: mt0, at, g: { d: old, ex } }); X.games.replaced(g, d); const left = ex.filter(e => (+e.id.match(/:(\d+)r?$/)?.[1] || 0) < k); if (left.length !== ex.length) { await D.dropGameExercises(g.id).catch(() => {}); const auto = left.filter(e => e.source === 'auto'); if (auto.length) await D.saveExercises(auto).catch(() => {}); X.newExercises(g.id, auto); } await ab.game(g, k, 'arbol', true); toast('Partida cortada');
  }
  const tip = n => { while (n.ch.length) n = n.t === S.side ? answers(n).main || n.ch[0] : n.ch[0]; return n; };

  for (const k in step) $('n' + k).onclick = () => S && step[k]();
  $('nback').onclick = () => { ab.close(); }; $('nmot').onclick = () => toggle(!onEng); $('nundo').onclick = undo; $('ntit').onclick = async () => { const g = S?.g; if (!g) return; await flushSave(); const v = await X.games.edit(g); if (v === 'gone') { S.dirty = false; ab.close(); } if (v?.undo) { ab.pushUndo(v.undo); label(); draw(); } if (v === 'open') ab.game(g, onMain(S.cur) ? S.cur.ply : 0, tab); if (v === 'run') { S.a = null; S.sg = null; S.er = []; analizar(); } }; $('nflip').onclick = () => { S.black = !S.black; go(S.cur); };
  document.querySelectorAll('#ntabs button').forEach(b => b.onclick = () => { tab = b.dataset.t; go(S.cur); });
  document.addEventListener('keydown', e => { if (!S || $('ana').hidden || document.querySelector('dialog[open]') || e.target.closest?.('input,textarea,select')) return; if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); return undo(); } if (e.key === 'Escape' && S.pv) return go(S.cur); const f = { ArrowLeft: 'prev', ArrowRight: 'next', Home: 'first', End: 'last' }[e.key]; if (f) { e.preventDefault(); step[f](); } if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && S.kind !== 'arbol') { e.preventDefault(); other(e.key === 'ArrowDown' ? 1 : -1); } });
  return ab;
}
