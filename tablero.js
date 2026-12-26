// Tablero de análisis: motor en directo, variantes, comentarios, flechas, árbol y tus partidas en cada posición.
import { Chess } from './chess.js?v=15';
import { START, buildTree, toMt, toPgn, addMove, mv, pathTo, rootOf, walk, say, seq, plyOf, evalText, evalWord, NAG, keysOf, CRIT, NOCRIT, isCrit, setCrit, answers } from './core.js?v=15';
import { Live } from './engine.js?v=15';
import { el, menu, form, confirmar, toast, copy, sheet } from './ui.js?v=15';
import { isPhone } from './partidas.js?v=15';

export function initBoard(X) {
  const { $, D, board } = X, ab = {}; let S = null, live = new Live(), onEng = false, tab = 'arbol', drawing = false, saveT = null, idle = null, back = null, setup = null;
  /* S: {kind: cap|game|libre, root, cur, fen0, side, title, study, ch, g, fold:Set, notes, black} */
  const fenAt = n => { const c = new Chess(S.fen0 || START); for (const a of pathTo(n)) c.move(mv(a.u)); return c; };
  const num = (n, first) => { const p = plyOf(S.fen0) + n.ply - 1; return p % 2 === 0 ? (p >> 1) + 1 + '. ' : first ? (p >> 1) + 1 + '... ' : ''; };
  const val = (cp, side = S.side) => { const x = side === 'w' ? cp : -cp; return el('span', { className: 'vl ' + (x > 20 ? 'vg' : x < -20 ? 'vb' : 'v0'), textContent: Math.abs(cp) === 10000 ? 'mate' : evalText(cp) }); };

  /* ---- abrir y cerrar ---- */
  async function open(o, at) {
    await flushSave(); if (!S) back = X.current(); S = { fold: new Set(), notes: {}, side: 'w', ...o }; S.black = S.side === 'b'; S.cur = at || S.root; setup = null; drawing = false; let big = 0; walk(S.root, () => big++);
    if (big > 250) walk(S.root, n => { if (depthOf(n) >= 3 && n.p.ch[0] !== n) S.fold.add(n); });
    label(); await X.view('ana'); board.mount('nb'); if (S.kind === 'libre' && o.tab) tab = o.tab; else if (S.kind !== 'libre') tab = 'arbol'; $('nsaved').textContent = ''; go(S.cur);
  }
  const depthOf = n => { let d = 0; for (let a = n; a.p; a = a.p) if (a.p.ch[0] !== a) d++; return d; };
  const label = () => { $('ntit').textContent = S.title; };
  ab.chapter = (study, ch, leafKeys) => { const root = X.treeOf(ch); let at = root; for (const u of leafKeys || []) { const x = at.ch.find(c => c.u === u); if (!x) break; at = x; } return open({ kind: 'cap', root, fen0: ch.fen || null, side: X.sideOf(ch), study, ch, title: `${X.title(study)} · ${ch.name}` }, at); };
  ab.game = async (g, ply, notes) => {
    const mt = await D.getMt(g.id).catch(() => null), base = { fen: g.fen || '', mt: g.moves }, root = buildTree(base); let n = root; while (n.ch[0]) { n = n.ch[0]; n.g = true; }
    if (mt) { const r = buildTree({ fen: g.fen || '', mt }); mergeKeep(root, r); }
    let at = root; for (let i = 0; i < (ply || 0) && at.ch[0]; i++) at = at.ch[0]; return open({ kind: 'game', root, fen0: g.fen || null, side: g.color, g, notes: notes || {}, title: X.games.names(g) }, at);
  };
  /* Suma las variantes guardadas sin mover la línea de la partida */
  function mergeKeep(a, b) { if (b.c) a.c = b.c; if (b.n) a.n = b.n; if (b.s) a.s = b.s; for (const y of b.ch) { let x = a.ch.find(c => c.u === y.u); if (!x) { y.p = a; a.ch.push(y); } else mergeKeep(x, y); } }
  ab.free = (o = {}) => { const ch = { fen: o.fen && o.fen !== START ? o.fen : '', mt: (o.moves || []).join(' ') }, root = buildTree(ch); let at = root; while (at.ch[0]) at = at.ch[0]; return open({ kind: 'libre', root, fen0: ch.fen || null, side: o.side || (ch.fen ? ch.fen.split(' ')[1] : 'w'), title: o.title || 'Análisis libre', tab: o.tab }, at); };
  ab.close = async () => { stopEngine(); await flushSave(); const b = back; S = null; back = null; if (b === 'ana' || !b) return X.view('train'); await X.view(b); if (b === 'par') X.games.remount(); };
  ab.isOpen = () => !!S; ab.leave = () => { stopEngine(); flushSave(); S = null; back = null; }; ab.state = () => S;
  ab.toggleLib = t => { tab = t; draw(); };

  /* ---- guardar ---- */
  function changed() {
    if (S.kind === 'libre') return; $('nsaved').textContent = 'Guardando…'; S.dirty = true; clearTimeout(saveT); saveT = setTimeout(flushSave, 900);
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
    S.cur = n; for (let a = n; a; a = a.p) if (S.fold.delete(a) && S.named) names(a); const c = fenAt(n); S.c = c;
    if (step && n.p) board.play(n.u); else board.set(c.fen(), S.black, n.u || null);
    board.shapes(n.s || []); board.ask(c.isGameOver() ? null : onMove); draw(); look();
  }
  ab.refresh = () => S && go(S.cur);
  async function onMove(f, t, drop) {
    const opts = S.c.moves({ verbose: true }).filter(m => m.from === f && m.to === t); let p = ''; if (!opts.length) return;
    if (opts[0].promotion) { p = await menu('Coronar', [['Dama', 'q'], ['Torre', 'r'], ['Alfil', 'b'], ['Caballo', 'n']]); if (!p) { go(S.cur); return; } }
    play(f + t + p);
  }
  function play(u) { const was = S.cur.ch.some(c => c.u === u), n = addMove(S.cur, u, S.fen0 || ''); go(n, true); if (!was) changed(); }
  const step = { first: () => go(S.root), prev: () => S.cur.p && go(S.cur.p), next: () => S.cur.ch[0] && go(S.cur.ch[0], true), last: () => { let n = S.cur; while (n.ch[0]) n = n.ch[0]; go(n); } };

  /* ---- pintar ---- */
  function draw() {
    if (!S) return; $('nfirst').disabled = $('nprev').disabled = !S.cur.p; $('nnext').disabled = $('nlast').disabled = !S.cur.ch.length;
    document.querySelectorAll('#ntabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === tab)); $('nmot').setAttribute('aria-pressed', onEng); $('nfl').setAttribute('aria-pressed', drawing);
    comment(); if (tab === 'arbol') tree(); else explorer();
  }
  const noteOf = n => S.kind === 'game' && n.g ? S.notes[n.ply - 1] : null;
  function comment() {
    const n = S.cur, o = []; if (n.n) for (const x of n.n) if (NAG[x]) o.push(el('b', { textContent: say(sanOf(n)) + NAG[x] + ' ' })); if (n.c) o.push(n.c); const cl = noteOf(n);
    $('nc').replaceChildren(...(o.length ? [el('p', { className: 'mine' }, ...o)] : []), ...(cl ? [el('p', { className: 'cla' }, el('b', { textContent: 'Claude: ' }), cl)] : [])); $('nc').hidden = !o.length && !cl;
  }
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
      if (!n.san) sanOf(n); const nag = (n.n || []).map(x => NAG[x] || '').join(''), b = el('button', { className: 'mvb' + (n === cur ? ' on' : '') + (n.g ? ' gm' : '') + (/\?/.test(nag) && !/!/.test(nag) ? ' bad' : ''), textContent: num(n, first) + say(n.san) + nag, onclick: () => go(n) }); if (seen.get(n.k) > 1) { b.title = 'A esta posición se llega por otro camino'; b.append(el('i', { className: 'tr2', textContent: '⇄' })); }
      const o = [b]; if (n.n?.includes(CRIT)) o.push(el('span', { className: 'cr', textContent: '★', title: 'Línea crítica' })); if (n.c && !S.short) o.push(el('span', { className: 'cmt', textContent: n.c })); const cl = noteOf(n); if (cl) o.push(el('span', { className: 'cmt cl', textContent: cl })); return { o, br: !!(n.c || cl) };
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
  /* Tus partidas en esta posición */
  function explorer() {
    const r = X.games.explore(S.cur.k), T = $('nt'); if (!r.n) { T.replaceChildren(el('p', { className: 'soft', textContent: X.games.list().length ? 'Ninguna partida tuya' + (r.filtered ? ' de las que tienes filtradas' : '') + ' pasa por esta posición.' : 'Aún no hay partidas cargadas.' })); return; }
    const pc = x => Math.round(x * 100) + ' %', c = S.c;
    T.replaceChildren(el('div', { className: 'xh' }, el('span', {}, el('b', { textContent: `${r.n} ${r.n === 1 ? 'partida' : 'partidas'}` }), r.res ? `, ${pc(r.pts / r.res)} de los puntos` : '', r.filtered ? el('span', { className: 'soft', textContent: ' (con tus filtros)' }) : ''), el('button', { textContent: 'Ver partidas', onclick: () => { const k = S.cur.k, tx = seq(pathTo(S.cur).slice(-3).map(n => sanOf(n)), plyOf(S.fen0) + Math.max(0, S.cur.ply - 3)) || 'posición'; ab.leave(); X.games.byPos(k, tx); } })),
      ...r.next.map(x => { let s; try { s = new Chess(c.fen()).move(mv(x.u)).san; } catch { return ''; } const i = el('i'), p = x.res ? x.pts / x.res : 0; i.style.width = p * 100 + '%'; i.className = p >= .55 ? 'ag' : p >= .45 ? 'ay' : 'ar'; return el('button', { className: 'xr', onclick: () => play(x.u) }, el('b', { textContent: num({ ply: S.cur.ply + 1 }, true) + say(s) }), el('span', { textContent: x.n }), el('span', { className: 'ab' }, i), el('span', { className: 'num', textContent: x.res ? pc(p) : '–' })); }));
  }

  /* ---- motor ---- */
  function look() {
    clearTimeout(idle); if (!onEng) return; const n = S.cur, fen = S.c.fen(); if (S.c.isGameOver()) { live.stop(); $('neng').replaceChildren(el('p', { className: 'soft', textContent: S.c.isCheckmate() ? 'Jaque mate.' : 'Tablas.' })); bar(S.c.isCheckmate() ? (S.c.turn() === 'w' ? -10000 : 10000) : 0); return; }
    live.look(fen, (L, d, end) => {
      if (!S || S.cur !== n || !onEng) return; bar(L[0].cp); const p0 = plyOf(fen);
      $('neng').replaceChildren(...L.map((x, i) => { const c = new Chess(fen), s = []; try { for (const u of x.pv.slice(0, 10)) s.push(c.move(mv(u)).san); } catch {} return el('div', { className: 'el1' }, el('button', { className: 'ep', onclick: () => play(x.pv[0]) }, val(x.cp), el('span', { textContent: seq(s, p0) })), el('button', { className: 'ea', textContent: '+', title: 'Añadir esta línea', ariaLabel: 'Añadir esta línea', onclick: () => { let a = n, k = 0; for (const u of x.pv.slice(0, 10)) { if (!a.ch.some(c => c.u === u)) k++; a = addMove(a, u, S.fen0 || ''); } if (k) changed(); go(n); toast(k ? 'Línea añadida' : 'Ya la tenías'); } })); }));
      $('nd').textContent = 'prof. ' + d; if (d >= 16 && (end || d >= 20)) { const old = X.evals().get(n.k); if (!old || old.d < d) { const e = { cp: L[0].cp, d, best: L[0].pv[0] }; X.evals().set(n.k, e); if (end || !old) D.saveEvals(new Map([[n.k, e]])).catch(() => {}); } }
    }, isPhone ? 20 : 24).catch(e => { $('neng').textContent = e.message; });
    idle = setTimeout(() => { if (onEng) toggle(false); }, isPhone ? 12e4 : 9e5);
  }
  function bar(cp) { const w = cp > 9000 ? 100 : cp < -9000 ? 0 : 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1); $('nbar').firstElementChild.style.width = w + '%'; }
  function toggle(v) { onEng = v; $('nmw').hidden = !v; $('nmot').setAttribute('aria-pressed', v); if (v) { $('neng').replaceChildren(el('p', { className: 'soft', textContent: 'Pensando…' })); look(); } else { live.stop(); clearTimeout(idle); } }
  const stopEngine = () => { if (onEng) toggle(false); };
  document.addEventListener('visibilitychange', () => { if (document.hidden && S) { if (isPhone) stopEngine(); flushSave(); } });

  /* ---- comentar ---- */
  async function edit() {
    const n = S.cur, marks = new Set((n.n || []).filter(x => NAG[x])), ta = el('textarea', { rows: 5, value: n.c || '', placeholder: 'Escribe tu comentario' }), nb = n.p ? el('div', { className: 'ngs' }, ...[3, 1, 5, 6, 2, 4].map(x => { const b = el('button', { type: 'button', textContent: NAG[x], onclick: () => { const h = marks.has(x); marks.clear(); if (!h) marks.add(x); nb.querySelectorAll('button').forEach(z => z.setAttribute('aria-pressed', z.textContent === NAG[[...marks][0]])); } }); b.setAttribute('aria-pressed', marks.has(x)); return b; })) : null;
    const r = await sheet(n.p ? 'Comentar ' + num(n, true) + say(sanOf(n)) : 'Comentario inicial', [nb, ta], [['Cancelar', null], ['Guardar', () => ({ t: ta.value.trim() }), 'main']]); if (!r) return;
    n.c = r.t; n.n = [...(n.n || []).filter(x => !NAG[x]), ...marks]; if (!n.n.length) n.n = null; changed(); draw();
  }
  function arrows(v) { drawing = v; $('nfl').setAttribute('aria-pressed', v); board.draw(v ? shape : null); if (v) toast('Arrastra para dibujar una flecha, toca para marcar una casilla'); }
  function shape(f, t) { const n = S.cur, c = f === t ? 'G' + f : 'G' + f + t; n.s = n.s?.includes(c) ? n.s.filter(x => x !== c) : [...(n.s || []), c]; board.shapes(n.s); changed(); }
  board.onRight((f, t) => { if (S && !$('ana').hidden) shape(f, t); });

  /* ---- acciones ---- */
  async function more() {
    const n = S.cur, cap = S.kind === 'cap', main = n.p && n.p.ch[0] === n, v = await menu(n.p ? num(n, true) + say(sanOf(n)) : 'Posición inicial', [
      n.p && !main && !S.cur.p.ch[0].g && ['Hacer línea principal', 'main'], n.p && !main && ['Subir variante', 'up'], cap && n.p && [isCrit(S.ch, tip(n)) ? 'Quitar de críticas' : 'Marcar línea como crítica', 'crit'],
      S.kind !== 'cap' && n.p && ['Añadir al repertorio', 'rep'], tab !== 'partidas' && ['Buscar esta posición en mis partidas', 'pos'], S.kind === 'libre' && ['Colocar piezas', 'set'], S.kind === 'libre' && ['Pegar FEN', 'fen'], S.kind === 'libre' && n.p && ['Empezar de cero', 'zero'],
      ['Copiar PGN con variantes', 'pgn'], ['Copiar FEN', 'cfen'], cap && ['Entrenar este capítulo', 'train'], n.p && !n.g && ['Borrar desde aquí', 'del', 'err']]);
    if (!v) return;
    if (v === 'main') { for (let a = n; a.p && !a.p.ch[0].g; a = a.p) a.p.ch = [a, ...a.p.ch.filter(x => x !== a)]; changed(); draw(); }
    if (v === 'up') { let a = n; while (a.p && a.p.ch[0] === a) a = a.p; if (a.p) { const L = a.p.ch, i = L.indexOf(a); if (i > (L[0].g ? 1 : 0)) { [L[i - 1], L[i]] = [L[i], L[i - 1]]; changed(); draw(); } } }
    if (v === 'crit') { const l = tip(n), on = !isCrit(S.ch, l); setCrit(S.ch, l, on); changed(); draw(); toast(on ? 'Línea marcada como crítica' : 'Ya no es crítica'); }
    if (v === 'rep') X.book.addLine(pathTo(n).map(a => a.u), S.fen0, S.side, n.k);
    if (v === 'pos') { tab = 'partidas'; draw(); } if (v === 'pgn') copy(toPgn(S.root, S.fen0, S.kind === 'game' ? X.games.tags(S.g) : { Event: S.title }), 'PGN copiado'); if (v === 'cfen') copy(S.c.fen(), 'FEN copiado');
    if (v === 'zero') ab.restart(); if (v === 'fen') { const r = await form('Pegar una posición', [{ k: 'f', t: 'FEN', req: true }], 'Ver'); if (r) try { let f = r.f; if (f.split(' ').length < 6) f = [f.split(' ')[0], f.split(' ')[1] || 'w', f.split(' ')[2] || '-', '-', '0', '1'].join(' '); new Chess(f); const b = back; await ab.free({ fen: f, tab }); back = b; } catch { toast('Ese FEN no es válido'); } }
    if (v === 'set') place(); if (v === 'train') { const id = S.ch.id; await flushSave(); ab.leave(); X.trainScope('c:' + id); }
    if (v === 'del') { let k = 0; walk(n, () => k++); if (k > 3 && !await confirmar('Borrar variante', `Se borran ${k} jugadas desde ${num(n, true)}${say(sanOf(n))}.`, 'Borrar')) return; const p = n.p; p.ch = p.ch.filter(x => x !== n); changed(); go(p); }
  }
  const tip = n => { while (n.ch.length) n = n.t === S.side ? answers(n).main || n.ch[0] : n.ch[0]; return n; };
  ab.restart = () => { const b = back; ab.free({ tab }).then(() => { back = b; }); };

  /* ---- colocar piezas ---- */
  function place() {
    const map = {}; for (const r of S.c.board()) for (const p of r) if (p) map[p.square] = p.color === 'w' ? p.type.toUpperCase() : p.type; setup = { map, pick: 'P', turn: S.c.turn() };
    live.stop(); const fen = () => { let o = ''; for (let r = 8; r; r--) { let e = 0; for (const f of 'abcdefgh') { const p = map[f + r]; if (p) { if (e) o += e; e = 0; o += p; } else e++; } if (e) o += e; if (r > 1) o += '/'; } const K = map.e1 === 'K', k = map.e8 === 'k', cs = (K && map.h1 === 'R' ? 'K' : '') + (K && map.a1 === 'R' ? 'Q' : '') + (k && map.h8 === 'r' ? 'k' : '') + (k && map.a8 === 'r' ? 'q' : ''); return `${o} ${setup.turn} ${cs || '-'} - 0 1`; };
    const paint = () => board.raw(map, S.black), pal = el('div', { className: 'pal' }), sync = () => pal.replaceChildren(...[...'KQRBNPkqrbnp', 'x'].map(p => { const b = el('button', { type: 'button', ariaLabel: p === 'x' ? 'Borrar' : p, onclick: () => { setup.pick = p; sync(); } }); if (p === 'x') b.textContent = '×'; else b.innerHTML = board.icon(p); b.setAttribute('aria-pressed', setup.pick === p); return b; }));
    sync(); paint(); board.tap(s => { if (setup.pick === 'x' || map[s] === setup.pick) delete map[s]; else map[s] = setup.pick; paint(); });
    const tsel = el('select', { ariaLabel: 'Turno', onchange: e => { setup.turn = e.target.value; } }, el('option', { value: 'w', textContent: 'Juegan blancas' }), el('option', { value: 'b', textContent: 'Juegan negras' })); tsel.value = setup.turn; const err = el('p', { className: 'err' });
    $('nc').hidden = true; $('nt').replaceChildren(pal, el('div', { className: 'act' }, tsel, el('button', { textContent: 'Vaciar', onclick: () => { for (const k in map) delete map[k]; paint(); } }), el('button', { textContent: 'Listo', className: 'main', onclick: async () => { const f = fen(); try { new Chess(f); } catch { err.textContent = 'Falta algún rey o hay peones en la primera o última fila.'; return; } const b = back; setup = null; board.tap(null); await ab.free({ fen: f, tab }); back = b; } }), el('button', { textContent: 'Cancelar', onclick: () => { setup = null; board.tap(null); go(S.cur); } })), err);
  }

  for (const k in step) $('n' + k).onclick = () => S && !setup && step[k]();
  $('nback').onclick = () => { board.tap(null); ab.close(); }; $('nmot').onclick = () => toggle(!onEng); $('ncom').onclick = edit; $('nfl').onclick = () => arrows(!drawing); $('nmore').onclick = more; $('nflip').onclick = () => { S.black = !S.black; go(S.cur); };
  document.querySelectorAll('#ntabs button').forEach(b => b.onclick = () => { tab = b.dataset.t; draw(); });
  document.addEventListener('keydown', e => { if (!S || $('ana').hidden || setup || document.querySelector('dialog[open]') || e.target.closest?.('input,textarea,select')) return; const f = { ArrowLeft: 'prev', ArrowRight: 'next', Home: 'first', End: 'last' }[e.key]; if (f) { e.preventDefault(); step[f](); } if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const p = S.cur.p; if (p && p.ch.length > 1) { e.preventDefault(); const i = p.ch.indexOf(S.cur) + (e.key === 'ArrowDown' ? 1 : -1); go(p.ch[(i + p.ch.length) % p.ch.length]); } } });
  return ab;
}
