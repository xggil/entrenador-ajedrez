// Errores y Táctica. Los errores salen de tus partidas; los problemas, de tus partidas, de internet o de Claude.
import { Live } from './engine.js?v=34';
import { Chess } from './chess.js?v=34';
import { evaluate } from './engine.js?v=34';
import { win } from './analiza.js?v=34';
import { say, seq, plyOf, evalText, grade, weakness, mv } from './core.js?v=34';
import { sheet, form, menu, toast } from './ui.js?v=34';
import { state, tally, picker, strip, table, pickList, poor } from './entrena.js?v=34';
import { okko } from './graficos.js?v=34';
import { loadBank } from './banco.js?v=34';
import { positions } from './analiza.js?v=34';
import { errData, errBlocks, delta } from './ficha.js?v=34';
/* Temas: los mismos nombres que los tipos de error de Táctica. Cada uno junta sus motivos de Lichess */
const TH = {
  sin: ['Sin defensa', 'hangingPiece capturingDefender'], dob: ['Ataque doble', 'fork'], cla: ['Clavada', 'pin skewer xRayAttack'], des: ['Descubierta', 'discoveredAttack discoveredCheck doubleCheck'], atr: ['Atrapada', 'trappedPiece'], dev: ['Desviación', 'deflection attraction interference clearance'], int: ['Intermedia', 'intermezzo'], mat: ['Mate', 'mate mateIn1 mateIn2 mateIn3 mateIn4 mateIn5 backRankMate smotheredMate'],
  sac: ['Sacrificio', 'sacrifice'], rey: ['Ataque al rey', 'exposedKing kingsideAttack queensideAttack attackingF2F7'], def: ['Defensa', 'defensiveMove equality'], tra: ['Jugada tranquila', 'quietMove zugzwang'], pas: ['Peón pasado', 'advancedPawn promotion underPromotion'],
  fto: ['Final: torres', 'rookEndgame queenRookEndgame'], fpe: ['Final: peones', 'pawnEndgame'], fda: ['Final: damas', 'queenEndgame'], fme: ['Final: menores', 'bishopEndgame knightEndgame'],
}, THEMES = Object.fromEntries(Object.entries(TH).map(([k, v]) => [k, v[0]])), KEY = Object.fromEntries(Object.entries(TH).flatMap(([k, v]) => [[k, k], ...v[1].split(' ').map(x => [x, k])])), thk = a => [...new Set((a || []).map(x => KEY[x]).filter(Boolean))], FIN = new Set(['fto', 'fpe', 'fda', 'fme']);
/* Los que se piden a Lichess, sin finales salvo que se elijan */
const ASK = { sin: ['hangingPiece', 'capturingDefender'], dob: ['fork'], cla: ['pin', 'skewer'], des: ['discoveredAttack', 'doubleCheck'], atr: ['trappedPiece'], dev: ['deflection', 'attraction', 'interference', 'clearance'], int: ['intermezzo'], mat: ['mateIn2', 'mateIn3', 'mateIn4'], sac: ['sacrifice'], rey: ['exposedKing', 'kingsideAttack'], def: ['defensiveMove'], tra: ['quietMove', 'zugzwang'], pas: ['advancedPawn'], fto: ['rookEndgame'], fpe: ['pawnEndgame'], fda: ['queenEndgame'], fme: ['bishopEndgame', 'knightEndgame'] };
const LEV = { '': ['Todos', 0, 9999], m: ['Medio y alto (1700 o más)', 1700, 9999], a: ['Alto (2000 o más)', 2000, 9999], f: ['Hasta 1900', 0, 1900] };
const CP = t => t[0].toUpperCase() + t.slice(1), nf = n => n.toLocaleString('es', { useGrouping: 'always' });

export function initExercises(X) {
  const { $, el, D, board } = X, ex = {}, PK = { tactica: picker(), error: picker() }, ON = { tactica: false, error: false }; let list = [], bank = [], cur = null, tok = 0, filling = false;
  const c0 = () => X.cfg(), st = id => X.stats['x:' + id], months = () => c0().mrev || 3, games = () => X.games.list(); ex.list = () => list;
  ex.load = async () => { list = await D.loadExercises(); }; ex.ready = () => {}; ex.stop = () => { tok++; };
  X.newExercises = (gid, rows) => { list = list.filter(x => x.game_id !== gid || x.source !== 'auto').concat(rows); EC = null; };
  const plyIn = e => +e.id.match(/:(\d+)r?$/)?.[1] || 0, fenOf = (g, p) => { const c = new Chess(g.fen || undefined); g.moves.split(' ').slice(0, p).forEach(u => c.move(mv(u))); return c.fen(); };

  /* ---- errores: cada uno es un ejercicio ---- */
  let EC = null; const eKind = () => c0().ekind || 'lenta', errors = () => { const k = eKind(), key = k + games().length + games().reduce((a, g) => a + (g.errors?.length || 0), 0); if (EC?.key === key) return EC.L; const L = []; for (const g of games()) if (g.errors && (k === 'all' || g.kind === k)) for (const x of g.errors) if (!x.q && !x.z && x.b) L.push({ id: `e:${g.id}:${x.p}`, g, x }); EC = { key, L }; return L; };
  const inOrg = e => !c0().eorg || X.types.org(e.x) === c0().eorg, inType = (e, v) => !v || (v[0] === '#' ? X.types.get(X.types.of(e.x)).f === v.slice(1) : X.types.of(e.x) === v);
  const eSt = e => state(st(e.id), months(), e.x.g === 4), eW = e => (e.x.g === 4 ? 2 : 1) * (poor(st(e.id)) ? 3 : 1);
  ex.byType = id => { if (id[0] === '@') { c0().eorg = id.slice(1); id = ''; } else c0().eorg = ''; ON.error = true; c0().etip = id; const d = new Date().toISOString().slice(0, 10); (c0().ent ||= {})[id] = [d, (c0().ent[id]?.[1] || 0) + 1]; X.saveCfg(); PK.error.reset(); return X.view('pla', 'pla'); };
  function typeSel() {
    const S = $('pty'), o = (v, t) => el('option', { value: v, textContent: t }), A = errors(), T = X.types, N = new Map(), add = (k, e) => { const s = eSt(e), x = N.get(k) || [0, 0]; if (s === 'ok' || s === 'ko') x[0]++; x[1]++; N.set(k, x); }; for (const e of A) { if (!inOrg(e)) continue; const k = T.of(e.x); add('', e); add('#' + T.get(k).f, e); add(k, e); } const lab = (v, t) => `${t} (${(N.get(v) || [0, 0]).map(nf).join('/')})`;
    S.replaceChildren(...(ON.error ? [] : [o('-', 'Elige qué entrenar')]), o('', lab('', 'Todos los errores')), ...Object.entries(T.fam).map(([f, n]) => { const L = T.list().filter(t => t.f === f && N.has(t.id)); if (!L.length) return ''; const g = el('optgroup', { label: n }); g.append(...(L.length > 1 ? [o('#' + f, lab('#' + f, n + ', todo'))] : []), ...L.map(t => o(t.id, lab(t.id, T.name(t.id))))); return g; })); S.value = ON.error ? c0().etip || '' : '-'; if (!S.value && c0().etip) { S.value = c0().etip = ''; }
    const Q = $('por'), C = {}; for (const e of A) if (inType(e, c0().etip || '')) C[T.org(e.x)] = (C[T.org(e.x)] || 0) + 1; Q.replaceChildren(o('', 'Todos los orígenes'), ...Object.entries(T.orig).map(([k, v]) => o(k, `${v[0]} (${nf(C[k] || 0)})`))); Q.value = c0().eorg || '';
  }

  /* ---- táctica ---- */
  let TC = null; const tac = () => { const key = list.length + ':' + bank.length + ':' + (c0().tdel?.length || 0); if (TC?.key === key && TC.l === list) return TC.L; const own = list.filter(x => x.kind === 'tactica'), ids = new Set([...own.map(x => x.id), ...(c0().tdel || [])]); TC = { key, l: list, L: [...own, ...bank.filter(x => !ids.has(x.id))] }; return TC.L; }, mine = x => !!x.game_id, srcOf = x => mine(x) ? 'mio' : x.id.startsWith('c:') ? 'mae' : 'li'; const SRC = [['mio', 'De mis partidas'], ['mae', 'De maestros'], ['li', 'De Lichess']];
  const lev = x => { const L = LEV[c0().tniv ?? 'm'] || LEV['']; return mine(x) || !x.data.r || (x.data.r >= L[1] && x.data.r <= L[2]); };
  const themesOf = x => { if (x._t) return x._t; const o = thk(x.data.th); if (x.game_id) { const e = games().find(g => g.id === x.game_id)?.errors?.find(z => z.p === plyIn(x)), k = e && X.types.similar(X.types.of(e)); if (KEY[k] && !o.includes(KEY[k])) o.push(KEY[k]); } return x._t = o; };
  const inTac = (x, src = c0().tsrc || '', th = c0().tema || '') => (!src || src === srcOf(x)) && (!th || themesOf(x).includes(th)) && lev(x), tSt = x => state(st(x.id), months(), false), tW = x => (poor(st(x.id)) ? 3 : 1) * (!c0().tema && themesOf(x).some(k => FIN.has(k)) ? .25 : 1);
  ex.byTheme = k => { ON.tactica = true; c0().tema = KEY[k] || ''; c0().tsrc = ''; X.saveCfg(); PK.tactica.reset(); return X.view('tac', 'tac'); };
  function tacSel() {
    if (c0().tsrc === 'otro') c0().tsrc = ''; const o = (v, t) => el('option', { value: v, textContent: t }), src = c0().tsrc || ''; if (c0().tema && !THEMES[c0().tema]) c0().tema = KEY[c0().tema] || '';
    const N = new Map(), add = (k, d) => { const x = N.get(k) || [0, 0]; x[0] += d; x[1]++; N.set(k, x); }; for (const x of tac()) { if (!lev(x)) continue; const z = tSt(x), d = z === 'ok' || z === 'ko' ? 1 : 0, w = srcOf(x); add('s', d); add('s' + w, d); if (!src || src === w) { add('t', d); for (const k of themesOf(x)) add('t' + k, d); } } const n = k => `(${(N.get(k) || [0, 0]).map(nf).join('/')})`;
    $('ts').replaceChildren(...[['', 'Todos los problemas'], ...SRC].map(([v, t]) => o(v, `${t} ${n('s' + v)}`))); $('ts').value = src;
    $('tth').replaceChildren(...(ON.tactica ? [] : [o('-', 'Elige qué entrenar')]), o('', `Todos los temas ${n('t')}`), ...Object.entries(THEMES).map(([k, t]) => o(k, `${t} ${n('t' + k)}`))); $('tth').value = ON.tactica ? c0().tema || '' : '-';
  }
  const conv = p => { try { const c = new Chess(); let l; for (const s of p.game.pgn.split(' ')) l = c.move(s); const q = p.puzzle, t = new Chess(c.fen()); for (const u of q.solution) t.move(mv(u)); return { id: 'l:' + q.id, kind: 'tactica', fen: c.fen(), source: 'lichess', data: { sol: q.solution, last: l.from + l.to, th: thk(q.themes), r: q.rating } }; } catch { return null; } };
  ex._conv = conv;
  /* Trae problemas de internet y los guarda en la memoria de la app */
  async function fetchTac(theme, want) {
    const have = new Set([...list, ...bank].map(x => x.id)), gone = new Set(c0().tdel || []), out = [], ks = theme ? ASK[theme] : Object.entries(ASK).filter(([k]) => !FIN.has(k)).flatMap(x => x[1]); let empty = 0;
    for (let i = 0; i < 14 && out.length < want && empty < 3; i++) { const k = ks[Math.floor(Math.random() * ks.length)], r = await fetch(`https://lichess.org/api/puzzle/batch/${k}?difficulty=${i % 2 ? 'harder' : 'hardest'}&nb=${theme ? Math.min(50, want) : 10}`); if (!r.ok) { if (out.length) break; throw new Error(r.status === 429 ? 'Lichess pide esperar un minuto.' : 'Lichess no responde.'); } let n = 0; for (const p of (await r.json()).puzzles.map(conv)) if (p && !have.has(p.id) && !gone.has(p.id) && out.length < want) { have.add(p.id); out.push(p); n++; } if (!n) empty++; else empty = 0; await X.wait(250); }
    if (out.length) { await D.saveExercises(out.map(e => ({ id: e.id, kind: e.kind, fen: e.fen, data: e.data, source: 'lichess', priority: 0 }))); list.push(...out); } return out.length;
  }
  /* De tus partidas: errores de táctica y cambios que aún no son un problema */
  async function mineTac() {
    const have = new Set(list.filter(x => x.kind === 'tactica').map(x => x.id.replace(/^m:/, 'g:'))), out = []; for (const g of games()) for (const x of g.errors || []) { if (x.q || !x.b || x.g === 6 || !['T', 'C'].includes(X.types.get(X.types.of(x)).f) || have.has(`g:${g.id}:${x.p}`)) continue; const ms = g.moves.split(' '); out.push({ id: `m:${g.id}:${x.p}`, kind: 'tactica', fen: fenOf(g, x.p), data: { sol: [x.b], bad: x.u, cp: x.a, free: true, last: x.p ? ms[x.p - 1] : '' }, source: 'auto', game_id: g.id, priority: g.kind === 'lenta' ? 2 : 1 }); if (out.length % 40 === 0) await X.wait(0); }
    if (out.length) { await D.saveExercises(out); list.push(...out); } return out.length;
  }
  async function load() {
    const c = tally(tac().filter(x => !mine(x)), tSt), v = await menu('Cargar más problemas', [['De internet', 'net'], ['De mis partidas', 'mio'], ['Pedírselos a Claude', 'ia']]); if (!v) return; const themes = [['', 'Todos los temas'], ...Object.entries(THEMES)];
    if (v === 'net') { const r = await form('Problemas de internet', [{ k: 'th', t: 'Tema', opts: themes, v: c0().tema || '' }, { k: 'n', t: 'Cuántos', opts: [[25, '25'], [50, '50'], [100, '100'], [200, '200']], v: 50 }], 'Cargar', `Vienen de la base abierta de Lichess. Tienes ${nf(c.pend)} de internet sin hacer.`); if (!r) return; toast('Cargando problemas…'); try { const n = await fetchTac(r.th, +r.n); toast(n ? `${n} problemas nuevos` : 'No hay problemas nuevos de ese tema por ahora.'); } catch (e) { toast(e.message); } }
    if (v === 'mio') { toast('Buscando en tus partidas…'); try { const n = await mineTac(); toast(n ? `${nf(n)} problemas nuevos de tus partidas` : 'Ya tienes todos los de tus partidas analizadas.'); } catch { toast('No se han podido guardar.'); } }
    if (v === 'ia') { const r = await form('Pedírselos a Claude', [{ k: 'th', t: 'Tema', opts: themes, v: c0().tema || '' }, { k: 'n', t: 'Cuántos', opts: [[10, '10'], [20, '20'], [40, '40']], v: 20 }, { k: 'x', t: 'Algo más', type: 'area', ph: 'Por ejemplo: parecidos a mis errores de este año' }], 'Dejar pedido', 'La app no puede llamar a Claude con tu plan. La petición queda guardada y Claude los carga cuando se lo pidas en el chat del proyecto Ajedrez.'); if (!r) return; (c0().pide ||= []).push({ at: new Date().toISOString(), t: `Prepara ${r.n} problemas de táctica${r.th ? ' de ' + THEMES[r.th] : ''}. ${r.x || ''}`.trim(), n: +r.n }); X.saveCfg(); toast('Pedido guardado'); }
    if (!$('tac').hidden) { tacSel(); totals('tactica'); if (!cur || cur.e.kind !== 'tactica' || cur.done) ex.show('tactica'); }
  }
  /* Que nunca falten: si quedan pocos sin hacer en lo elegido, se traen solos */
  async function topUp() { const src = c0().tsrc || '', th = c0().tema || ''; if (filling || !ON.tactica || src === 'mio' || src === 'mae' || tally(tac().filter(x => inTac(x, 'li', th)), tSt).pend >= (th ? 10 : 30)) return 0; filling = true; try { return await fetchTac(th, th ? 25 : 50); } catch { return 0; } finally { filling = false; if (!$('tac').hidden) { tacSel(); totals('tactica'); } } }

  /* ---- común ---- */
  const items = k => !ON[k] ? (k === 'error' ? errors() : tac().filter(lev)) : k === 'error' ? errors().filter(e => inOrg(e) && inType(e, c0().etip || '')) : tac().filter(x => inTac(x)), S = k => k === 'error' ? eSt : tSt, W = k => k === 'error' ? eW : tW, P = k => k === 'error' ? 'p' : 't';
  const label = e => { const g = e.g || games().find(z => z.id === e.game_id); return [g ? X.games.names(g) : themesOf(e).map(k => THEMES[k]).join(', ') || 'Problema', e.x ? `${X.types.name(X.types.of(e.x))}, jugada ${(e.x.p >> 1) + 1}` : g ? about(g) : e.data.ref || (e.data.r ? 'Dificultad ' + e.data.r : '')]; };
  function totals(k) { const A = items(k); strip($(P(k) + 'ls'), tally(A, S(k)), k === 'error' ? 'Errores' : 'Problemas', () => pickList(k === 'error' ? 'Errores KO' : 'Problemas KO', A.filter(e => S(k)(e) === 'ko').slice(0, 80).map(e => [...label(e), () => ex.show(k, e.id)]))); }
  const about = (g, p) => [g.result || 'Sin resultado', g.kind === 'lenta' ? (/^\d{4}$/.test(g.event || '') ? 'Presencial' : g.event || 'Presencial') : [g.event, g.tc].filter(Boolean).join(' '), g.round ? 'Ronda ' + g.round : '', g.played_at ? new Date(g.played_at).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' }) : '', p != null ? 'Jugada ' + ((p >> 1) + 1) : ''].filter(Boolean).join(' · ');
  /* Ficha completa del error: se ve al acertar y también al primer fallo */
  let FA = null; const anOf = async g => { if (FA?.id !== g.id) FA = { id: g.id, a: await D.getAnalysis(g.id), P: positions(g) }; return FA; };
  async function card() {
    const { e, me, p } = cur, g = e.g, i = e.x.p, x = e.x, Y = X.types; if (!g || cur.card) return; cur.card = true; let A; try { A = await anOf(g); } catch {} if (me !== tok || !A?.a) return; const d = errData(g, A.a, A.P, i, false); d.g = x.g; if (e.data.txt) d.whyB = e.data.txt;
    let at = null; const tap = (ln, k) => { const us = ln === 'ref' ? d.refUs : d.bestUs; if (k < 0) { at = null; board.set(d.fen, cur.side === 'b', e.data.last); board.shapes(['R' + d.u.slice(0, 4), 'G' + d.best[0].slice(0, 4)]); if (cur.lab) { cur.take([], 0); } else if (!cur.done) board.ask(tryMove); return mark(); } if (k >= us.length) return; at = [ln, k]; const c = new Chess(d.fen); for (const u of us.slice(0, k + 1)) c.move(mv(u)); board.set(c.fen(), cur.side === 'b', us[k]); board.shapes([]); if (cur.done && cur.take) cur.take(us.slice(0, k + 1), k + 1); else board.ask(null); mark(); };
    const mark = () => { $('pf').querySelectorAll('.pvm').forEach(b => b.classList.toggle('on', !!at && b.dataset.l === at[0] && +b.dataset.i === at[1])); $('pf').querySelectorAll('.fb').forEach((b, k) => b.classList.toggle('sel', !!at && (at[0] === 'best') === !!k)); const F2 = $('pf'), z = F2.querySelector('.fb.sel'); if (z && F2.scrollHeight > F2.clientHeight + 4) F2.scrollTop += z.getBoundingClientRect().top - F2.getBoundingClientRect().top - 4; };
    cur.unmark = () => { at = null; mark(); }; cur.step = q => { if (q === 'up' || q === 'down') return tap(q === 'up' ? 'ref' : 'best', 0); const k = at ? at[1] : -1; if (!at && q < 0) return; tap(at?.[0] || 'ref', k + q); };
    const SG = { 6: '?!', 2: '?', 4: '??' }, ta = el('textarea', { rows: 1, value: '', placeholder: 'Tu comentario', ariaLabel: 'Tu comentario' }); let was = ''; X.games.note(g, i).then(c => { if (!ta.value) ta.value = was = c; }).catch(() => {}); ta.onkeydown = z => z.stopPropagation(); ta.onblur = () => { const v = ta.value.trim(); if (v === was) return; X.games.note(g, i, v).then(() => { was = v; toast('Comentario guardado'); }).catch(() => toast('No se ha podido guardar.')); };
    const same = cur.bad?.slice(0, 4) === x.u.slice(0, 4), b = (t, q, l) => el('button', { textContent: t, ariaLabel: l, title: l, onclick: () => cur.step(q) }), txt = (l, v) => el('span', { className: 'soft' }, l + ' ', el('b', { textContent: v }));
    $('pf').replaceChildren(...(same ? [el('p', { className: 'rpt', textContent: 'Has repetido el error.' })] : []), el('div', { className: 'fhd' }, el('b', { className: 'nmv ebx s' + x.g, textContent: seq([d.san], plyOf(g.fen) + i) + SG[x.g] }), txt('Tipo', Y.name(Y.of(x))), txt('Origen', Y.orig[Y.org(x)][0]), delta(d, X.games.val, g.color)), ...errBlocks(d, g, tap), ta);
    $('pn').replaceChildren(); if (cur.done) tap('ref', -1); $(p + 'n').hidden = false;
  }
  document.addEventListener('keydown', e => { if ($(cur?.p === 't' ? 'tac' : 'pla').hidden || !cur?.step || document.querySelector('dialog[open]') || e.target.closest?.('input,textarea,select')) return; const q = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: 'up', ArrowDown: 'down' }[e.key]; if (q) { e.preventDefault(); cur.step(q); } });
  /* Al terminar se analiza en el mismo tablero: flechas, piezas libres y módulo */
  const live = new Live(); let engOn = false; const phone = matchMedia('(pointer:coarse)').matches;
  function lab() {
    const { e, p, side, me } = cur, B = $(p + 'lab'), L = {}; let ln = 'sol', at = 0; L.sol = e.data.sol; L.mia = [];
    const fenAt = () => { const c = new Chess(e.fen); for (const u of L[ln].slice(0, at)) c.move({ ...mv(u), promotion: u[4] || 'q' }); return c; };
    const row = (k, t) => L[k].length ? el('p', { className: 'nln' }, el('b', { textContent: t + ' ' }), ...sans(L[k]).map((x, i) => { const b = el('button', { className: 'pvm' + (ln === k && at === i + 1 ? ' on' : ''), textContent: x, onclick: () => go(k, i + 1) }); return [b, ' ']; }).flat()) : '';
    const sans = us => { const c = new Chess(e.fen), P = plyOf(e.fen); return us.map((u, i) => { const m = c.move({ ...mv(u), promotion: u[4] || 'q' }), n = P + i; return (n % 2 ? (i ? '' : (n + 1 >> 1) + '... ') : (n >> 1) + 1 + '. ') + say(m.san); }); };
    const go = (k, n, anim) => { ln = k; at = Math.max(0, Math.min(n, L[k].length)); const c = fenAt(), u = at ? L[ln][at - 1] : e.data.last || null; if (anim && at) board.play(u); else board.set(c.fen(), side === 'b', u); board.shapes([]); board.ask(c.isGameOver() ? null : free); if (cur.unmark) cur.unmark(); paint(); look(c); };
    const free = (f, t) => { const c = fenAt(); let m; try { m = c.move({ from: f, to: t, promotion: 'q' }); } catch { return; } const u = f + t + (m.promotion || ''); if (L[ln][at] === u) return go(ln, at + 1, true); L.mia = [...L[ln].slice(0, at), u]; go('mia', at + 1, true); };
    cur.take = (us, n) => { ln = 'mia'; L.mia = us; at = n; board.ask(free); look(fenAt()); paint(); };
    const T = el('div', { className: 'labb' }), W = el('div', { className: 'labl' }), E = el('div', { className: 'labe' }), b = (t, l, f) => el('button', { textContent: t, title: l, ariaLabel: l, onclick: f }), mb = el('button', { title: 'Motor', ariaLabel: 'Motor', innerHTML: $('nmot').innerHTML, onclick: () => { engOn = !engOn; if (!engOn) live.stop(); look(fenAt()); paint(); } });
    const err = e.kind === 'error', st = q => err && cur.step ? cur.step(q) : go(ln, at + q, q > 0);
    T.append(b('«', 'Al principio', () => go(ln, 0)), b('‹', 'Atrás', () => st(-1)), b('›', 'Adelante', () => st(1)), b('»', 'Al final', () => err ? go(ln, 99) : go(ln, 99)), mb);
    const paint = () => { mb.setAttribute('aria-pressed', engOn); E.hidden = !engOn; W.replaceChildren(err ? '' : row('sol', 'Solución'), row('mia', 'Tu línea')); };
    const look = c => { if (!engOn) return; const fen = c.fen(); if (c.isGameOver()) { live.stop(); E.textContent = c.isCheckmate() ? 'Jaque mate.' : 'Tablas.'; return; } live.look(fen, (Q, d) => { if (me !== tok) return live.stop(); E.replaceChildren(...Q.slice(0, 3).map(x => { const k = new Chess(fen), o = []; try { for (const u of x.pv.slice(0, 8)) o.push(k.move({ ...mv(u), promotion: u[4] || 'q' }).san); } catch {} return el('button', { className: 'labx', onclick: () => free(x.pv[0].slice(0, 2), x.pv[0].slice(2, 4)) }, X.games.val(x.cp, side), ' ' + seq(o, plyOf(fen))); })); }, phone ? 18 : 22).catch(z => { E.textContent = z.message; }); };
    cur.lab = { go, look, free }; B.replaceChildren(T, W, E); B.hidden = false; at = cur.other || err ? 0 : L.sol.length; if (!err) { cur.step = q => q === 'up' || q === 'down' ? go(q === 'up' ? 'sol' : L.mia.length ? 'mia' : 'sol', at) : go(ln, at + q, q > 0); go('sol', at); } else { board.ask(free); paint(); look(fenAt()); }
  }
  ex.halt = () => { live.stop(); };
  function origin() { const { e, p } = cur, g = e.game_id && games().find(g => g.id === e.game_id); $(p + 'x').replaceChildren(...(g ? [X.games.nameLine(g), el('div', { textContent: about(g, plyIn(e)) })] : [])); if (g) X.games.fit($(p + 'x')); }
  const q = (t, c = '') => { $(cur.p + 'q').textContent = t; $(cur.p + 'q').className = 'q ' + c; };
  const btn = (p, sol, next) => { $(p + 'sol').hidden = !sol; $(p + 'more').hidden = !next; };
  const who = () => cur.side === 'w' ? 'Juegan blancas' : 'Juegan negras';
  let bk = null; const bankIn = () => bk ||= loadBank().then(L => { bank = L; TC = null; }).catch(() => { bk = null; });
  ex.show = async (kind, id) => {
    if (id) ON[kind] = true;
    const p = P(kind), me = ++tok; board.mount(p + 'b'); board.ask(null); if (kind === 'error') { $('po').hidden = true; typeSel(); } else tacSel(); totals(kind); $(p + 'n').replaceChildren(); $(p + 'x').replaceChildren(); if (p === 'p') $('pf').replaceChildren(); btn(p, 0, 0); live.stop(); $(p + 'lab').hidden = true; $(p + 'q').className = 'q'; $(p + 'q').textContent = ''; $(p + 'flag').hidden = $(p + 'game').hidden = false;
    const empty = (t, d) => { cur = null; board.set(new Chess().fen(), false, null); $(p + 'q').textContent = t; $(p + 'x').textContent = d; };
    if (kind === 'tactica' && !bank.length) { $('tq').textContent = 'Cargando problemas…'; await bankIn(); if (me !== tok) return; tacSel(); totals(kind); $('tq').textContent = ''; }
    if (!ON[kind]) return empty('Elige qué entrenar', kind === 'error' ? 'Un tipo de error, un grupo o todos, en el desplegable de arriba.' : 'Un tema o todos, en el desplegable de arriba.');
    let A = items(kind); if (kind === 'tactica') { if (!A.length && !id) { $('tq').textContent = 'Cargando problemas…'; const n = await topUp(); if (me !== tok) return; A = items(kind); if (n) totals(kind); } else topUp(); }
    let e = id ? (kind === 'error' ? errors() : tac()).find(x => x.id === id) : PK[kind].next(A, S(kind), W(kind)); if (!e) return kind === 'error' ? empty('No hay errores aquí', 'Salen de tus partidas analizadas. Elige otro tipo arriba.') : empty('No hay problemas aquí', 'Elige otro origen o tema, o pulsa «Cargar más».');
    if (kind === 'error') { const { g, x } = e, fen = fenOf(g, x.p), c = list.find(z => z.kind === 'plan' && z.source === 'claude' && z.game_id === g.id && z.fen === fen), a = list.find(z => z.id === `g:${g.id}:${x.p}` && z.kind === 'plan'); e = { id: e.id, kind: 'error', fen, game_id: g.id, x, g, data: { sol: [x.b], ok: c?.data.ok || a?.data.ok, opts: c?.data.opts, txt: c?.data.txt, bad: x.u, cp: x.a, free: true, last: x.p ? g.moves.split(' ')[x.p - 1] : '' } }; }
    const c = new Chess(e.fen); cur = { e, c, i: 0, t0: Date.now(), ok: true, side: c.turn(), p, me, bad: '' }; board.set(e.fen, cur.side === 'b', e.data.last); origin(); $(p + 'game').hidden = !e.game_id; e.data.opts ? askPlan() : askMove();
  };

  /* ---- resolver ---- */
  function askMove() { q(cur.i ? 'Bien. ¿Y ahora?' : who() + '. ¿Qué juegas?'); btn(cur.p, 1, 0); board.ask(tryMove); }
  async function tryMove(f, t) {
    const me = cur.me, sol = cur.e.data.sol, want = sol[cur.i], c = new Chess(cur.c.fen()); let m; try { m = c.move({ from: f, to: t, promotion: want.slice(0, 4) === f + t ? want[4] : 'q' }); } catch { return; }
    const good = !cur.i && cur.e.data.ok?.some(u => u.slice(0, 4) === f + t);
    if (good && want.slice(0, 4) !== f + t) { board.ask(null); board.play(f + t + (m.promotion || '')); cur.c = c; cur.other = say(m.san); return end(); }
    if (want.slice(0, 4) !== f + t && !c.isCheckmate()) {
      if (cur.e.data.free && f + t !== cur.e.data.bad?.slice(0, 4)) { // puede haber otra buena: lo decide el motor
        q('Comprobando ' + say(m.san) + '…'); board.ask(null); let r = null; try { await evaluate([{ k: 0, fen: c.fen(), pv: 1 }], 14, (_, z) => { r = z; }, () => me !== tok); } catch {} if (me !== tok) return; const s = cur.side === 'w' ? 1 : -1;
        if (r && win(cur.e.data.cp * s) - win(r.cp * s) < 5) { board.play(f + t + (m.promotion || '')); cur.c = c; cur.other = say(m.san); return end(); } board.ask(tryMove);
      } if (cur.ok) { cur.ok = false; cur.bad = f + t; } board.flash(t); if (cur.e.kind === 'error') { board.ask(null); return end(); } q('No es ' + say(m.san) + '. Prueba otra vez.', 'ko'); return; }
    board.ask(null); board.play(f + t + (m.promotion || '')); cur.c = c; cur.i++;
    if (cur.i >= sol.length || c.isCheckmate()) return end(); await X.wait(450); if (me !== tok) return; cur.c.move(mv(sol[cur.i])); board.play(sol[cur.i]); cur.i++; if (cur.i >= sol.length) return end(); askMove();
  }
  async function reveal() { const me = cur.me; cur.ok = false; if (cur.e.kind === 'error') { board.ask(null); $('po').hidden = true; return end(); } board.ask(null); $('po').hidden = true; btn(cur.p, 0, 0); const sol = cur.e.data.sol; while (cur.i < sol.length) { cur.c.move(mv(sol[cur.i])); board.play(sol[cur.i++]); await X.wait(700); if (me !== tok) return; } end(); }
  function askPlan() {
    q('¿Cuál es el plan de las ' + (cur.side === 'w' ? 'blancas' : 'negras') + '?'); $('po').hidden = false; const o = cur.e.data.opts.map(x => ({ ...x })).sort(() => Math.random() - .5);
    $('po').replaceChildren(...o.map(x => { const b = el('button', { textContent: x.t }); b.onclick = () => { if (!x.ok) { cur.ok = false; cur.bad ||= x.t; b.className = 'no'; b.disabled = true; $('pn').replaceChildren(el('p', {}, el('b', { className: 'err', textContent: 'No. ' }), x.why)); return; } $('po').querySelectorAll('button').forEach(z => z.disabled = true); b.className = 'yes'; $('po').hidden = true; $('pn').replaceChildren(el('p', {}, el('b', { className: 'good', textContent: x.t + '. ' }), x.why)); cur.e.data.ok?.length ? askMove() : askMove(); }; return b; }));
  }
  function end() {
    const { e, ok, p } = cur, sans = lineOf(e.fen, e.data.sol), x = e.x || (e.game_id && games().find(g => g.id === e.game_id)?.errors?.find(z => z.p === plyIn(e) && !/r$/.test(e.id))); cur.done = true; q(ok ? 'OK' : 'KO', ok ? 'ok' : 'ko'); const n = [el('p', { textContent: cur.other ? `${cur.other} también vale. El motor prefiere otra.` : '' })];
    if (e.kind === 'error') { q(ok ? 'OK' : cur.bad ? `KO: ${lineOf(e.fen, [cur.bad])} no vale` : 'KO', ok ? 'ok' : 'ko'); n.length = 0; if (cur.other) n.push(el('p', { textContent: `${cur.other} también vale.` })); if (!ok) n.push(el('p', { className: 'soft', textContent: 'Queda pendiente: volverá a salir dentro de unos errores.' })); } else if (e.data.bad) n.push(el('p', { textContent: `En la partida jugaste ${lineOf(e.fen, [e.data.bad])}${x ? ` (${evalText(x.a)} a ${evalText(x.c)})` : ''}.` })); if (e.kind !== 'error' && e.data.txt) n.push(el('p', { className: 'coach', textContent: e.data.txt }));
    if (x && e.kind !== 'error') { n.push(el('p', { className: 'soft', textContent: `Tipo: ${X.types.name(X.types.of(x))}. Origen: ${X.types.orig[X.types.org(x)][0].toLowerCase()}.` })); if (!e.data.txt) D.getAnalysis(e.game_id).then(a => { const t = a?.notes?.[x.p]; if (t && cur?.e.id === e.id) $(p + 'n').append(el('p', { className: 'coach', textContent: t })); }).catch(() => {}); }
    const th = e.kind === 'tactica' ? themesOf(e).map(k => THEMES[k]) : []; if (th.length) n.push(el('p', { className: 'soft', textContent: 'Tema: ' + th.join(', ') + (e.data.r ? `. Dificultad ${e.data.r}.` : '.') + (e.data.ref ? ` De la partida ${e.data.ref}.` : '') })); if (!ok && e.kind !== 'error') n.push(el('p', { className: 'soft', textContent: 'Volverá a salir dentro de unos ejercicios.' })); $(p + 'n').replaceChildren(...n); if (e.kind === 'error') { const keep = n; card().then(() => { if (cur?.e === e) $('pn').replaceChildren(...keep); }); }
    const id = 'x:' + e.id; X.stats[id] = grade(X.stats[id], ok, Date.now(), cur.bad.slice(0, 5)); X.dirty(id); X.flush(); PK[e.kind].done(e.id, ok); X.attempt({ exercise: e.id, kind: e.kind, score: ok ? 1 : 0, ms: Math.min(36e5, Date.now() - cur.t0), answer: { error: cur.bad || null } }); btn(p, 0, 1); lab(); totals(e.kind); e.kind === 'error' ? typeSel() : tacSel();
  }
  const lineOf = (fen, us) => { const c = new Chess(fen), o = []; try { for (const u of us) o.push(c.move({ ...mv(u), promotion: u[4] || 'q' }).san); } catch {} return seq(o, plyOf(fen)); };
  /* Quitar un ejercicio de la memoria */
  async function drop() {
    const { e } = cur, k = e.kind; try { if (k === 'error') { e.x.z = 1; await X.types.store(e.g); EC = null; } else { if (!e.game_id) (c0().tdel ||= []).push(e.id); if (!e.bank) { await D.flagExercise(e.id); list = list.filter(x => x.id !== e.id); } } } catch { return toast('No se ha podido eliminar.'); } X.saveCfg();
    const t = el('button', { textContent: 'Deshacer', onclick: async () => { try { if (k === 'error') { delete e.x.z; await X.types.store(e.g); EC = null; } else { if (!e.bank) { await D.flagExercise(e.id, false); list.push(e); } if (c0().tdel) c0().tdel = c0().tdel.filter(x => x !== e.id); X.saveCfg(); } toast('Recuperado'); ex.show(k, e.id); } catch { toast('No se ha podido recuperar.'); } } }); await ex.show(k); toast('Eliminado'); document.querySelector('.toast')?.append(' ', t);
  }

  /* ---- informe ---- */
  const opP = new Set();
  ex.panel = kind => {
    if (kind === 'tactica' && !bank.length && !ex._try) { ex._try = 1; bankIn().then(() => { if (!$('exd').hidden) ex.panel(kind); }); }
    const err = kind === 'error', A = err ? errors() : tac(), s = S(kind), H = e => st(e.id), redo = () => ex.panel(kind), box = el('div', { className: 'stbx' }), nm = err ? 'Errores' : 'Problemas'; strip(box, tally(A, s), nm, () => pickList(nm + ' KO', A.filter(e => s(e) === 'ko').slice(0, 80).map(e => [...label(e), async () => { await X.view(err ? 'pla' : 'tac', err ? 'pla' : 'tac'); ex.show(kind, e.id); }])));
    const o = [box, ...okko({ rows: X.attempts(err ? ['error', 'plan'] : ['tactica']), name: kind, X, unit: err ? 'errores' : 'problemas', redo })];
    if (err) { const T = X.types, G = Object.entries(T.fam).map(([f, n]) => { const L = A.filter(e => T.get(T.of(e.x)).f === f), M = new Map(); for (const e of L) { const k = T.of(e.x); M.has(k) ? M.get(k).push(e) : M.set(k, [e]); } return { n, items: L, go: () => ex.byType(f === 'X' ? 'x' : '#' + f), sub: [...M].map(([k, v]) => ({ n: T.name(k), items: v, go: () => ex.byType(k) })).sort((a, b) => b.items.length - a.items.length) }; }).filter(r => r.items.length).sort((a, b) => b.items.length - a.items.length); o.push(el('h2', { textContent: 'Por tipo de error' }), table('Tipo', G, s, H, opP, redo), el('h2', { textContent: 'Por origen' }), table('Origen', Object.entries(T.orig).map(([k, v]) => ({ n: v[0], items: A.filter(e => T.org(e.x) === k), go: () => ex.byType('@' + k) })).filter(r => r.items.length), s, H, opP, redo)); }
    else { const go = (src, th) => () => { ON.tactica = true; c0().tsrc = src; c0().tema = th; X.saveCfg(); X.view('tac', 'tac'); }; o.push(el('h2', { textContent: 'Por origen' }), table('Origen', SRC.map(([v, n]) => ({ n, items: A.filter(x => inTac(x, v, '')), go: go(v, '') })).filter(r => r.items.length), s, H, opP, redo), el('h2', { textContent: 'Por tema' }), table('Tema', Object.entries(THEMES).map(([k, n]) => ({ n, items: A.filter(x => inTac(x, '', k)), go: go('', k) })).filter(r => r.items.length).sort((a, b) => b.items.length - a.items.length), s, H, opP, redo)); }
    $('exb').replaceChildren(...o);
  };

  /* ---- botones ---- */
  for (const [p, k] of [['t', 'tactica'], ['p', 'error']]) {
    $(p + 'next').onclick = () => ex.show(k); $(p + 'sol').onclick = reveal; $(p + 'flag').onclick = drop;
    $(p + 'game').onclick = () => X.games.open(cur.e.game_id, plyIn(cur.e), 'errores');
    $(p + 'cfg').onclick = async () => { const r = await form('Ajustes del entrenamiento', [{ k: 'mrev', t: 'Volver a pedir lo que hiciste bien', opts: [[1, 'Al mes'], [2, 'A los 2 meses'], [3, 'A los 3 meses'], [6, 'A los 6 meses'], [12, 'Al año'], [600, 'Nunca']], v: months() }, ...(k === 'error' ? [{ k: 'ekind', t: 'Errores de', opts: [['lenta', 'Partidas presenciales'], ['online', 'Partidas online'], ['all', 'Todas las partidas']], v: eKind() }] : [{ k: 'tniv', t: 'Dificultad de los problemas', opts: Object.entries(LEV).map(([k, v]) => [k, v[0]]), v: c0().tniv ?? 'm' }])], 'Guardar', 'Vale para Aperturas, Errores y Táctica. Lo que más fallas vuelve en un tercio de ese tiempo.'); if (!r) return; c0().mrev = +r.mrev; if (r.ekind) c0().ekind = r.ekind; if (r.tniv != null) c0().tniv = r.tniv; X.saveCfg(); EC = null; ex.show(k); };
  }
  $('pty').onchange = e => { if (e.target.value === '-') return; ON.error = true; c0().etip = e.target.value; X.saveCfg(); PK.error.reset(); ex.show('error'); }; $('por').onchange = e => { c0().eorg = e.target.value; X.saveCfg(); PK.error.reset(); ex.show('error'); }; $('ts').onchange = e => { c0().tsrc = e.target.value; X.saveCfg(); PK.tactica.reset(); ex.show('tactica'); }; $('tth').onchange = e => { if (e.target.value === '-') return; ON.tactica = true; c0().tema = e.target.value; X.saveCfg(); PK.tactica.reset(); ex.show('tactica'); }; $('tload').onclick = load;
  return ex;
}
