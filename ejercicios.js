// Táctica y Planes. Los ejercicios vienen de tus partidas, de Claude y de la base abierta de Lichess.
import { Chess } from './chess.js?v=20';
import { evaluate } from './engine.js?v=20';
import { win } from './analiza.js?v=20';
import { say, seq, plyOf, evalText, evalWord, grade, weakness, lineEnds } from './core.js?v=20';
const GR = [['+−', 'ventaja decisiva blanca'], ['±', 'ventaja blanca'], ['⩲', 'ligera ventaja blanca'], ['=', 'igualdad'], ['⩱', 'ligera ventaja negra'], ['∓', 'ventaja negra'], ['−+', 'ventaja decisiva negra']];
const band = cp => { const a = Math.abs(cp), k = a <= 30 ? 0 : a <= 80 ? 1 : a <= 180 ? 2 : 3; return 3 - (cp > 0 ? k : -k); };
const THEMES = { fork: 'doble', pin: 'clavada', discoveredAttack: 'descubierta', deflection: 'desviación', attraction: 'atracción', intermezzo: 'jugada intermedia', quietMove: 'jugada tranquila', defensiveMove: 'defensa', sacrifice: 'sacrificio', exposedKing: 'rey expuesto', trappedPiece: 'pieza atrapada', zugzwang: 'zugzwang', rookEndgame: 'finales de torre', pawnEndgame: 'finales de peones', middlegame: 'medio juego', endgame: 'finales' };
const mv = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });

export function initExercises(X) {
  const { $, el, D, board } = X, ex = {}; let list = [], cur = null, tok = 0, queue = [], recent = []; const M = { tactica: '', plan: '' };
  const st = id => X.stats['x:' + id], now = () => Date.now(); ex.list = () => list;
  ex.load = async () => { list = await D.loadExercises(); };
  X.newExercises = (gid, rows) => { list = list.filter(x => x.game_id !== gid || x.source !== 'auto').concat(rows); };
  const own = k => list.filter(x => x.kind === k && x.source !== 'lichess');
  const pickOwn = a => { const f = a.filter(x => !recent.includes(x.id)); const due = f.filter(x => st(x.id) && st(x.id)[1] <= now()).sort((p, q) => weakness(st(q.id)) - weakness(st(p.id)))[0]; if (due) return due; const nw = f.filter(x => !st(x.id)).sort((p, q) => q.priority - p.priority || (q.created_at || '9').localeCompare(p.created_at || '9')); return nw[Math.floor(Math.random() * Math.min(4, nw.length))]; };
  const counts = k => { const a = k === 'tactica' ? list.filter(x => x.kind === k) : own(k); return `${a.filter(x => st(x.id) && st(x.id)[1] <= now()).length} por repasar, ${a.filter(x => !st(x.id)).length} sin hacer`; };

  ex.mode = (k, m) => { M[k] = m; if (m === 'tipo') Q = null; };
  const isBad = x => { const s = st(x.id); return s && s[3] > 0 && s[0] < 3; };
  const failed = k => { const a = list.filter(x => x.kind === k && isBad(x)).sort((p, q) => weakness(st(q.id)) - weakness(st(p.id))), f = a.filter(x => !recent.includes(x.id)); return f[0] || a[0]; };
  /* ---- entrenar un tipo de error: tus posiciones, con repaso, y cada tres una parecida de Lichess ---- */
  let Q = null; // {id, items, n, li}
  ex.byType = async (id, items) => { Q = { id, items, n: 0, li: [] }; const c = X.cfg(), d = new Date(); (c.ent ||= {})[id] = [d.toISOString().slice(0, 10), (c.ent[id]?.[1] || 0) + 1]; X.saveCfg(); M.tactica = 'tipo'; return X.view('tac', 'tac:tipo'); };
  const fenOf = (g, p) => { const c = new Chess(g.fen || undefined); g.moves.split(' ').slice(0, p).forEach(u => c.move(mv(u))); return c.fen(); };
  async function byType() {
    if (!Q) { const gs = X.games.list(), pre = gs.filter(g => g.kind === 'lenta' && g.errors), id = X.types.worst(pre.length > 9 ? pre : gs)[0]; if (!id) return null; Q = { id, items: X.types.items(id, gs), n: 0, li: [] }; }
    const th = X.types.similar(Q.id); Q.n++;
    if (th && Q.n % 3 === 0) try { if (!Q.li.length) { const r = await fetch(`https://lichess.org/api/puzzle/batch/${th}?difficulty=harder&nb=6`); if (r.ok) Q.li = (await r.json()).puzzles.map(conv).filter(p => p && !st(p.id)); } if (Q.li.length) return Q.li.shift(); } catch {}
    const A = Q.items.filter(([, x]) => !x.q).map(([g, x]) => { const id = `g:${g.id}:${x.p}`, e = list.find(z => z.id === id && z.kind === 'tactica'); return { id: e ? id : 'e:' + id.slice(2), g, x, e }; }), f = A.filter(a => !recent.includes(a.id)), w = a => (a.g.kind === 'lenta' ? 3 : 1) * (a.x.g === 4 ? 3 : a.x.g === 2 ? 2 : 1);
    const due = f.filter(a => st(a.id) && st(a.id)[1] <= now()).sort((a, b) => weakness(st(b.id)) - weakness(st(a.id)))[0], nw = f.filter(a => !st(a.id)).sort((a, b) => w(b) - w(a) || (b.g.played_at || '').localeCompare(a.g.played_at || '')), a = due || nw[Math.floor(Math.random() * Math.min(5, nw.length))] || f.sort((a, b) => (st(a.id)?.[1] || 0) - (st(b.id)?.[1] || 0))[0] || A[0]; if (!a) return null;
    return a.e || { id: a.id, kind: 'tactica', fen: fenOf(a.g, a.x.p), game_id: a.g.id, source: 'err', data: { sol: [a.x.b], bad: a.x.u, cp: a.x.a, free: true, last: a.x.p ? a.g.moves.split(' ')[a.x.p - 1] : '' } };
  }
  const typeBar = () => { const on = M.tactica === 'tipo', B = $('ttb'); B.hidden = !on; if (!on) return; const L = new Map(); for (const g of X.games.list()) for (const x of g.errors || []) { const k = X.types.of(x); if (k !== 'x') L.set(k, (L.get(k) || 0) + 1); } B.replaceChildren(...[...L].sort((a, b) => b[1] - a[1]).map(([k, n]) => el('option', { value: k, textContent: `${X.types.name(k)} (${n})` }))); if (Q) B.value = Q.id; };
  /* Pantallas de Temas y Datos */
  ex.panel = (kind, what) => {
    const B = $('exb'), T = X.cfg().th || {}, pc = (a, b) => a + b ? Math.round(100 * a / (a + b)) + ' %' : '–';
    if (what === 'temas') { const pick = k => { if (k) X.cfg().tema = k; else delete X.cfg().tema; queue = []; X.saveCfg(); X.go('tac'); }, on = X.cfg().tema; B.replaceChildren(el('h2', { textContent: 'Elige qué practicar' }), el('p', { className: 'soft', textContent: 'Problemas de Lichess del tema que elijas. El porcentaje es tu acierto a la primera.' }), el('div', { className: 'tms' }, el('button', { onclick: () => pick(''), ariaPressed: !on }, el('b', { textContent: 'Todo mezclado' }), el('span', { className: 'soft', textContent: 'Más de lo que más fallas' })), ...Object.entries(THEMES).sort((a, b) => a[1].localeCompare(b[1])).map(([k, t]) => { const [o, f] = T[k] || [0, 0]; return el('button', { onclick: () => pick(k), ariaPressed: on === k }, el('b', { textContent: t[0].toUpperCase() + t.slice(1) }), el('span', { className: 'soft', textContent: o + f ? `${pc(o, f)} de ${o + f}` : 'sin hacer' })); }))); return; }
    const a = list.filter(x => x.kind === kind), done = a.filter(x => st(x.id)), sum = i => done.reduce((s, x) => s + st(x.id)[i], 0), ok = sum(2), ko = sum(3), all = Object.values(T).reduce((s, [o, f]) => [s[0] + o, s[1] + f], [0, 0]);
    const o = [el('div', { className: 'tiles num' }, ...[[done.length, `hechos de ${a.length}`], [pc(ok, ko), 'de acierto'], [a.filter(x => st(x.id) && st(x.id)[1] <= now()).length, 'por repasar'], [a.filter(isBad).length, 'fallados sin dominar']].map(([n, t]) => el('div', {}, el('b', { textContent: n }), t)))];
    const src = [['auto', 'De tus partidas'], ['claude', 'Preparados por Claude'], ['lichess', 'De Lichess, los que fallaste']]; o.push(el('h2', { textContent: 'Por origen' }), ...src.map(([k, t]) => { const q = a.filter(x => x.source === k); if (!q.length) return ''; const d = q.filter(x => st(x.id)), x = d.reduce((s, z) => s + st(z.id)[2], 0), y = d.reduce((s, z) => s + st(z.id)[3], 0); return row(t, x + y ? x / (x + y) : 0, x + y ? `${pc(x, y)} · ${d.length} de ${q.length}` : `sin hacer, ${q.length}`); }));
    if (kind === 'tactica') { const th = Object.entries(T).filter(([k, [p, q]]) => THEMES[k] && p + q >= 3).sort((p, q) => p[1][0] / (p[1][0] + p[1][1]) - q[1][0] / (q[1][0] + q[1][1])); o.push(el('h2', { textContent: 'Por tema' }), ...(th.length ? th.map(([k, [p, q]]) => row(THEMES[k], p / (p + q), `${pc(p, q)} de ${p + q}`)) : [el('p', { textContent: 'Aparecerán cuando hayas hecho varios problemas de Lichess.' })])); }
    B.replaceChildren(...o);
  };
  const row = (t, r, x) => { const i = el('i', { className: r < .5 ? 'k' : 'o' }); i.style.width = Math.max(1, r * 100) + '%'; return el('div', { className: 'br' }, el('span', { textContent: t }), el('div', {}, i), el('span', { className: 'num', textContent: x })); };

  /* problemas de Lichess: más de los temas que más fallas */
  async function external() {
    if (!queue.length) {
      const T = X.cfg().th ||= {}, ks = Object.keys(THEMES), w = ks.map(k => { const t = T[k] || [0, 0]; return (t[1] + 1) / (t[0] + t[1] + 2.5); }); let r = Math.random() * w.reduce((a, b) => a + b, 0), k = ks[0]; for (let i = 0; i < ks.length; i++) if ((r -= w[i]) <= 0) { k = ks[i]; break; } if (THEMES[X.cfg().tema]) k = X.cfg().tema;
      const res = await fetch(`https://lichess.org/api/puzzle/batch/${k}?difficulty=${X.cfg().pdif || 'hardest'}&nb=8`); if (!res.ok) throw new Error(res.status === 429 ? 'Lichess pide esperar un minuto.' : 'Lichess no responde.');
      queue = (await res.json()).puzzles.map(conv).filter(p => p && !st(p.id));
    }
    return queue.shift();
  }
  const conv = p => { try { const c = new Chess(); let l; for (const s of p.game.pgn.split(' ')) l = c.move(s); const q = p.puzzle, t = new Chess(c.fen()); for (const u of q.solution) t.move(mv(u)); return { id: 'l:' + q.id, kind: 'tactica', fen: c.fen(), source: 'lichess', data: { sol: q.solution, last: l.from + l.to, th: q.themes.filter(x => THEMES[x]), r: q.rating } }; } catch { return null; } };
  ex._conv = conv;
  /* finales de línea del repertorio ya valorados: solo valorar */
  function fromBook() { const o = []; for (const s of X.studies()) for (const ch of s.chapters) if (!X.cfg().off[ch.id]) o.push(ch); for (let i = 0; i < 40 && o.length; i++) { const ch = o[Math.floor(Math.random() * o.length)], es = lineEnds(X.treeOf(ch), X.sideOf(ch)), n = es[Math.floor(Math.random() * es.length)], e = n && X.evals().get(n.k); if (!e || n.ply < 16 || Math.abs(e.cp) > 900 || recent.includes('r:' + n.k)) continue; return { id: 'r:' + n.k, kind: 'plan', fen: X.fenOf(ch, n).fen, source: 'rep', data: { cp: e.cp, best: e.best, last: n.u, txt: `Final de una línea tuya: ${ch.name}.` } }; } }

  const P = k => k === 'tactica' ? 't' : 'p';
  ex.show = async (kind, id) => {
    const p = P(kind), me = ++tok; board.mount(p + 'b'); board.ask(null); $(p + 'c').textContent = counts(kind); $(p + 'n').replaceChildren(); btn(p, 0, 0, 0); $(p + 'q').textContent = 'Buscando ejercicio…'; $(p + 'q').className = 'q'; $(p + 'x').textContent = ''; if (kind === 'plan') $('pv').hidden = $('po').hidden = true;
    let e = id && list.find(x => x.id === id), src = $(p + 's').value;
    const bad = !id && M[kind] === 'fallo', tipo = !id && kind === 'tactica' && M[kind] === 'tipo', tema = kind === 'tactica' && !bad && !tipo && X.cfg().tema; $(p + 's').hidden = bad || tipo || !!tema; if (kind === 'tactica') { $('tdif').hidden = bad || tipo; $('ttb').hidden = !tipo; }
    if (bad) e = failed(kind); if (tipo) { e = await byType(); if (me !== tok) return; typeBar(); }
    try {
      if (!e && tema) e = await external();
      if (!e && !bad && !tipo && kind === 'tactica') { e = src !== 'li' && pickOwn(own(kind)); if (!e && src !== 'mio') e = pickOwn(list.filter(x => x.kind === kind && x.source === 'lichess' && st(x.id) && st(x.id)[1] <= now())) || await external(); if (src === 'mix' && e?.source !== 'lichess' && Math.random() < .4) { const z = await external().catch(() => null); if (z) e = z; } }
      if (!e && !bad && !tipo && kind === 'plan') { e = src !== 'rep' && pickOwn(own(kind)); if (!e || (src === 'mix' && Math.random() < .3)) e = (src !== 'mio' && fromBook()) || e; }
    } catch (x) { if (me === tok) { $(p + 'q').textContent = 'No he podido traer el problema.'; $(p + 'x').textContent = x.message; btn(p, 0, 1, 0); } return; }
    if (me !== tok) return;
    if (!e && bad) { board.set(new Chess().fen(), false, null); $(p + 'q').textContent = 'No tienes ejercicios fallados'; $(p + 'x').textContent = 'Cuando falles alguno, lo repites aquí hasta dominarlo.'; return; }
    if (!e && tipo) { board.set(new Chess().fen(), false, null); $(p + 'q').textContent = 'No hay errores de este tipo'; $(p + 'x').textContent = 'Salen de tus partidas analizadas.'; return; }
    if (!e) { board.set(new Chess().fen(), false, null); $(p + 'q').textContent = 'No quedan ejercicios aquí por ahora'; $(p + 'x').textContent = kind === 'plan' ? 'Salen al analizar partidas lentas, de lo que cargue Claude y de las líneas del repertorio ya valoradas.' : 'Salen de los errores de tus partidas analizadas. Mientras tanto, elige los de Lichess.'; return; }
    recent = [e.id, ...recent].slice(0, 12); const c = new Chess(e.fen); cur = { e, c, i: 0, t0: now(), ok: true, side: c.turn(), p, me, val: null, bad: '' }; board.set(e.fen, cur.side === 'b', e.data.last); origin(); kind === 'plan' ? askValue() : askMove();
  };
  function origin() { const { e, p } = cur, g = e.game_id && X.games.list().find(g => g.id === e.game_id); $(p + 'x').textContent = e.source === 'lichess' ? 'Problema de Lichess' + (THEMES[X.cfg().tema] && !M.tactica ? ': ' + THEMES[X.cfg().tema] : '') : e.source === 'claude' ? 'Preparado por Claude' : e.source === 'rep' ? 'De tu repertorio' : g ? `De tu partida ${X.games.names(g)}` : 'De tus partidas'; }
  const q = (t, c = '') => { $(cur.p + 'q').textContent = t; $(cur.p + 'q').className = 'q ' + c; };
  const btn = (p, sol, next, more) => { $(p + 'sol').hidden = !sol; $(p + 'more').hidden = !next; $(p + 'an').hidden = !more; if (!more) $(p + 'game').hidden = $(p + 'flag').hidden = true; };
  const who = () => cur.side === 'w' ? 'Juegan blancas' : 'Juegan negras';

  /* ---- táctica ---- */
  function askMove() { q(cur.i ? 'Bien. ¿Y ahora?' : who() + '. ¿Qué juegas?'); btn(cur.p, 1, 0, 0); board.ask(tryMove); }
  async function tryMove(f, t) {
    const me = cur.me, sol = cur.e.data.sol, want = sol[cur.i], c = new Chess(cur.c.fen()); let m; try { m = c.move({ from: f, to: t, promotion: want.slice(0, 4) === f + t ? want[4] : 'q' }); } catch { return; }
    if (want.slice(0, 4) !== f + t && !c.isCheckmate()) {
      if (cur.e.data.free && f + t !== cur.e.data.bad?.slice(0, 4)) { // puede haber otra buena: lo decide el motor
        q('Comprobando ' + say(m.san) + '…'); board.ask(null); let r = null; try { await evaluate([{ k: 0, fen: c.fen(), pv: 1 }], 14, (_, z) => { r = z; }, () => me !== tok); } catch {} if (me !== tok) return; const s = cur.side === 'w' ? 1 : -1;
        if (r && win(cur.e.data.cp * s) - win(r.cp * s) < 4) { board.play(f + t + (m.promotion || '')); cur.c = c; cur.other = say(m.san); return end(); } board.ask(tryMove);
      } if (cur.ok) { cur.ok = false; cur.bad = f + t; } board.flash(t); q('No es ' + say(m.san) + '. Prueba otra vez.', 'ko'); return; }
    board.ask(null); board.play(f + t + (m.promotion || '')); cur.c = c; cur.i++;
    if (cur.i >= sol.length || c.isCheckmate()) return end(); await X.wait(450); if (me !== tok) return; cur.c.move(mv(sol[cur.i])); board.play(sol[cur.i]); cur.i++; if (cur.i >= sol.length) return end(); askMove();
  }
  async function reveal() { const me = cur.me; cur.ok = false; board.ask(null); btn(cur.p, 0, 0, 0); if (cur.e.kind === 'plan') return planDone(false, ''); const sol = cur.e.data.sol; while (cur.i < sol.length) { cur.c.move(mv(sol[cur.i])); board.play(sol[cur.i++]); await X.wait(700); if (me !== tok) return; } end(); }
  function end() {
    const { e, ok } = cur, sans = lineOf(e.fen, e.data.sol); q(ok ? 'Resuelto a la primera' : 'Solución', ok ? 'ok' : ''); if (cur.other) $(cur.p + 'n').textContent = ''; const n = [el('p', { textContent: cur.other ? `${cur.other} también vale. El motor prefiere ${sans}.` : sans })];
    if (e.data.bad) n.push(el('p', { textContent: `En la partida jugaste ${lineOf(e.fen, [e.data.bad])}.` })); if (e.source === 'err') { const id = e.id, gm = X.games.list().find(g => g.id === e.game_id); D.getAnalysis(gm.id).then(a => { const t = a?.notes?.[+id.split(':').at(-1)]; if (t && cur?.e.id === id) $(cur.p + 'n').append(el('p', { className: 'coach', textContent: t })); }).catch(() => {}); } if (e.data.txt) n.push(el('p', { className: 'coach', textContent: e.data.txt }));
    if (e.game_id) { const x = X.games.list().find(g => g.id === e.game_id)?.errors?.find(z => z.p === +e.id.match(/:(\d+)r?$/)?.[1]); if (x?.nt) n.push(el('p', { className: 'mine' }, el('b', { textContent: 'Qué pensaste: ' }), x.nt)); }
    const th = (e.data.th || []).map(x => THEMES[x] || x); if (th.length) n.push(el('p', { className: 'soft', textContent: 'Temas: ' + th.join(', ') + (e.data.r ? `. Dificultad ${e.data.r}.` : '.') })); $(cur.p + 'n').replaceChildren(...n); finish(ok ? 1 : 0);
    if (e.source === 'lichess') { const T = X.cfg().th ||= {}; for (const k of e.data.th) { T[k] ||= [0, 0]; T[k][ok ? 0 : 1]++; } X.saveCfg(); if (!ok && !list.some(x => x.id === e.id)) { list.push(e); D.saveExercises([{ id: e.id, kind: e.kind, fen: e.fen, data: e.data, source: 'lichess', priority: 0 }]).catch(() => {}); } }
  }

  /* ---- planes ---- */
  function askValue() {
    q('¿Cómo valoras esta posición?'); $('pv').hidden = false; $('po').hidden = true; btn('p', 0, 0, 0); $('pn').replaceChildren(el('p', { className: 'soft', textContent: who() + '.' }));
    $('pv').replaceChildren(...GR.map(([s, t], i) => el('button', { textContent: s, title: t, ariaLabel: t, onclick: () => { const r = band(cur.e.data.cp), d = Math.abs(r - i); cur.val = i; cur.vs = d === 0 ? 1 : d === 1 ? .5 : 0; $('pv').querySelectorAll('button').forEach((b, k) => { b.disabled = true; if (k === r) b.className = 'yes'; else if (k === i) b.className = 'no'; }); $('pn').replaceChildren(el('p', {}, el('b', { className: d === 0 ? 'good' : d > 1 ? 'err' : '', textContent: d === 0 ? 'Exacto' : d === 1 ? 'Cerca' : 'No' }), `: ${evalText(cur.e.data.cp)}, ${evalWord(cur.e.data.cp)}.`)); $('pv').hidden = true; cur.e.data.opts ? askPlan() : cur.e.data.ok ? askGood() : planDone(cur.vs > 0, null); } })));
  }
  function askPlan() {
    q('¿Cuál es el plan de las ' + (cur.side === 'w' ? 'blancas' : 'negras') + '?'); $('po').hidden = false; const o = cur.e.data.opts.map(x => ({ ...x })).sort(() => Math.random() - .5);
    $('po').replaceChildren(...o.map(x => { const b = el('button', { textContent: x.t }); b.onclick = () => { if (!x.ok) { cur.ok = false; cur.bad ||= x.t; b.className = 'no'; b.disabled = true; $('pn').replaceChildren(el('p', {}, el('b', { className: 'err', textContent: 'No. ' }), x.why)); return; } $('po').querySelectorAll('button').forEach(z => z.disabled = true); b.className = 'yes'; $('po').hidden = true; $('pn').replaceChildren(el('p', {}, el('b', { className: 'good', textContent: x.t + '. ' }), x.why)); cur.e.data.ok?.length ? askGood() : planDone(cur.ok, null); }; return b; }));
  }
  function askGood() {
    q(cur.e.data.opts ? 'Empieza el plan: ¿qué juegas?' : who() + '. Busca una buena jugada'); btn('p', 1, 0, 0);
    board.ask((f, t) => { const u = cur.e.data.ok.find(x => x.slice(0, 4) === f + t), c = new Chess(cur.e.fen); let m; try { m = c.move({ from: f, to: t, promotion: u?.[4] || 'q' }); } catch { return; } if (!u) { cur.ok = false; cur.bad ||= f + t; board.flash(t); q('No es ' + say(m.san) + '. Prueba otra vez.', 'ko'); return; } board.ask(null); board.play(u); planDone(cur.ok, u); });
  }
  function planDone(ok, u) {
    const d = cur.e.data, out = []; $('pv').hidden = $('po').hidden = true; q(ok && cur.vs === 1 ? 'Muy bien' : ok ? 'Bien' : 'Repasa esta posición', ok ? 'ok' : '');
    if (d.ok) out.push(el('p', { textContent: `${d.ok.length > 1 ? 'Jugadas buenas' : 'La buena'}: ${d.ok.map(x => lineOf(cur.e.fen, [x])).join(', ')}.` })); else if (d.best) out.push(el('p', { textContent: `El motor sigue con ${lineOf(cur.e.fen, [d.best])}.` }));
    if (d.bad) out.push(el('p', { textContent: `En la partida jugaste ${lineOf(cur.e.fen, [d.bad])}.` })); if (d.pv?.length) out.push(el('p', { textContent: 'Continuación: ' + lineOf(cur.e.fen, d.pv.slice(0, 7)) + '.' })); if (d.txt) out.push(el('p', { className: 'coach', textContent: d.txt }));
    $('pn').append(...out); if (!u && d.ok) board.arrow(d.ok[0]); btn('p', 0, 0, 0); finish((cur.vs ?? 0) * .4 + (ok ? .6 : 0), ok && cur.vs > 0);
  }
  function finish(score, pass = score >= .6) {
    const { e, p } = cur, id = 'x:' + e.id; X.stats[id] = grade(X.stats[id], pass, now(), cur.bad.slice(0, 5)); X.dirty(id); X.flush(); D.saveAttempt({ exercise: e.id, kind: e.kind, score, ms: Math.min(36e5, now() - cur.t0), answer: { valoracion: cur.val, error: cur.bad || null } }).catch(() => {});
    btn(p, 0, 1, 1); $(p + 'game').hidden = !e.game_id || !X.games.list().some(g => g.id === e.game_id); $(p + 'flag').hidden = e.source === 'rep' || e.source === 'err' || e.source === 'lichess'; $(p + 'c').textContent = counts(e.kind);
  }
  const lineOf = (fen, us) => { const c = new Chess(fen), o = []; try { for (const u of us) o.push(c.move({ ...mv(u), promotion: u[4] || 'q' }).san); } catch {} return seq(o, plyOf(fen)); };
  for (const [p, k] of [['t', 'tactica'], ['p', 'plan']]) {
    $(p + 'next').onclick = () => ex.show(k); $(p + 'sol').onclick = reveal; $(p + 's').onchange = () => ex.show(k);
    $(p + 'an').onclick = () => { const { e, side } = cur; X.ana.free({ fen: e.fen, side, moves: (e.data.sol || e.data.pv || []).slice(0, 8), title: 'Ejercicio' }); };
    $(p + 'game').onclick = () => X.games.open(cur.e.game_id, +cur.e.id.match(/:(\d+)r?$/)?.[1] || 0);
    $(p + 'flag').onclick = async () => { const id = cur.e.id; try { await D.flagExercise(id); list = list.filter(x => x.id !== id); $(p + 'x').textContent = 'Marcado como dudoso. No volverá a salir.'; $(p + 'flag').hidden = true; } catch { $(p + 'x').textContent = 'No se ha podido marcar.'; } };
  }
  $('ttb').onchange = e => ex.byType(e.target.value, X.types.items(e.target.value, X.games.list()));
  $('tdif').onchange = e => { X.cfg().pdif = e.target.value; queue = []; X.saveCfg(); }; ex.stop = () => { tok++; }; ex.ready = () => { $('tdif').value = X.cfg().pdif || 'hardest'; };
  return ex;
}
