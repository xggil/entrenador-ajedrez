// Partidas: carga, análisis en el ordenador, lista, visor y cruce con el repertorio.
import { Chess } from './chess.js?v=14';
import { START, answers, keysOf, say, seq, plyOf, evalText, buildTree, toMt, toPgn, mergeTree } from './core.js?v=14';
import * as I from './importa.js?v=14';
import { analyse, positions, signs, summarize, win, SIGN, SIGNW } from './analiza.js?v=14';
import { explain } from './causas.js?v=14';
import { menu, form, confirmar, sheet, toast } from './ui.js?v=14';
export const isPhone = matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 700;

export function initGames(X) {
  const { $, el, D, L, board } = X, pg = {}; let games = [], halt = null, shown = 40, openG = null, book = null, busy = false;
  const cfg = () => X.cfg(); pg.list = () => games;
  pg.load = async () => { games = (await D.loadGames()).sort((a, b) => (b.played_at || '').localeCompare(a.played_at || '')); const n = await D.notedIds().catch(() => new Set()); for (const g of games) g.noted = n.has(g.id); IX = null; };

  /* ---- tus partidas en cada posición ---- */
  let IX = null; const posIndex = () => { if (IX) return IX; IX = new Map(); for (const g of games) { const ks = keysOf(g.fen, g.moves.split(' ')), seen = new Set(); ks.forEach((k, i) => { if (seen.has(k)) return; seen.add(k); const a = IX.get(k); if (a) a.push([g, i]); else IX.set(k, [[g, i]]); }); } return IX; };
  pg.count = k => posIndex().get(k)?.length || 0;
  pg.explore = k => { const all = posIndex().get(k) || [], on = active(true), S = on ? new Set(filtered(true)) : null, a = S ? all.filter(([g]) => S.has(g)) : all, nx = new Map(), o = { n: a.length, res: 0, pts: 0, filtered: on }; for (const [g, i] of a) { const u = g.moves.split(' ')[i], x = u && (nx.get(u) || { u, n: 0, res: 0, pts: 0 }), v = !g.result ? null : g.result === '1/2-1/2' ? .5 : (g.result === '1-0') === (g.color === 'w') ? 1 : 0; if (x) { x.n++; nx.set(u, x); } if (v !== null) { o.res++; o.pts += v; if (x) { x.res++; x.pts += v; } } } o.next = [...nx.values()].sort((a, b) => b.n - a.n); return o; };
  pg.byPos = (k, t) => { F.pos = { k, t }; shown = 40; openG = null; X.view('par'); };

  /* ---- cruce con el repertorio ---- */
  function index() {
    if (book) return book; book = { w: new Map(), b: new Map() };
    for (const s of X.studies()) for (const ch of s.chapters) {
      if (cfg().off[ch.id] || ch.fen) continue; const side = X.sideOf(ch), M = book[side], st = [X.treeOf(ch)];
      while (st.length) { const n = st.pop(); let r = M.get(n.k); if (!r) M.set(n.k, r = { mv: new Set(), main: new Set(), s, ch, n }); if (n.t === side) { const a = answers(n); if (a.main) { r.main.add(a.main.u); for (const x of [a.main, ...a.alts]) r.mv.add(x.u); } } else for (const x of n.ch) r.mv.add(x.u); st.push(...n.ch); }
    }
    return book;
  }
  pg.bookChanged = () => { book = null; for (const g of games) delete g._d; };
  /* t: yo | rival | final | no. ply = jugada en la que se sale */
  pg.deviation = g => {
    if (g._d) return g._d; if (g.fen) return g._d = { t: 'no' };
    const M = index()[g.color], mv = g.moves.split(' '), ks = keysOf(null, mv.slice(0, 60)); let last = null;
    for (let i = 0; i < ks.length - 1; i++) {
      const r = M.get(ks[i]); if (!r) { if (last) break; continue; } if (!r.mv.size) { last = { t: 'final', ply: i, r }; continue; }
      if (r.mv.has(mv[i])) { last = { t: 'final', ply: i + 1, r }; continue; }
      if (i === 0) return g._d = { t: 'no', ply: 0 };
      return g._d = { t: (i % 2 === 0) === (g.color === 'w') ? 'yo' : 'rival', ply: i, r, u: mv[i], k: ks[i] };
    }
    return g._d = last && last.ply > 1 ? last : { t: 'no' };
  };
  const mvNo = p => Math.floor(p / 2) + 1, tight = (san, p) => mvNo(p) + (p % 2 ? '...' : '.') + say(san);
  const DEV = { yo: ['Desvío', 'dy'], rival: ['Novedad', 'dr'], final: ['Repertorio', 'df'] };
  /* Etiqueta de repertorio: palabra, jugada y valoración tras jugarla */
  function devLabel(g) {
    const d = pg.deviation(g); if (!DEV[d.t]) return null; const p = d.t === 'final' ? d.ply - 1 : d.ply, c = new Chess(); let m; g.moves.split(' ').slice(0, p + 1).forEach(u => { m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); });
    const cp = g.cps?.[p + 1]; return el('span', { className: 'dev' }, el('b', { className: DEV[d.t][1], textContent: DEV[d.t][0] }), ' ' + tight(m.san, p), cp == null ? '' : ' (', cp == null ? '' : val(cp, g.color), cp == null ? '' : ')');
  }
  /* Verde a tu favor, rojo en contra, gris si está igualado */
  const val = (cp, color) => { const x = color === 'w' ? cp : -cp; return el('span', { className: 'vl ' + (x > 20 ? 'vg' : x < -20 ? 'vb' : 'v0'), textContent: Math.abs(cp) === 10000 ? 'mate' : evalText(cp) }); };

  /* ---- nombres ---- */
  const norm = s => { const m = (s || '').replace(/\s+/g, ' ').trim().match(/^([^,]+),\s*(.+)$/); return m ? m[2] + ' ' + m[1] : (s || '').trim(); };
  const own = () => [cfg().nombre, cfg().apellido].filter(Boolean).join(' ').trim(), short = s => { const w = s.split(' '); return w.length > 1 ? w[0][0] + '. ' + w.slice(1).join(' ') : s; };
  pg.player = (g, c) => (c === g.color && own()) || norm(c === 'w' ? g.white : g.black) || 'Rival';
  pg.names = g => pg.player(g, 'w') + ' - ' + pg.player(g, 'b');
  function nameLine(g) {
    const one = c => { const n = pg.player(g, c), e = c === 'w' ? g.white_elo : g.black_elo; return el('span', { className: c === g.color ? 'me' : 'ri' }, el('span', { className: 'nm', textContent: n }), e ? el('span', { className: 'el', textContent: ` (${e})` }) : ''); };
    return el('span', { className: 'nl', title: pg.names(g) }, one('w'), el('span', { className: 'gu', textContent: ' - ' }), one('b'));
  }
  /* En una sola línea: si no cabe, inicial del nombre; si aún no cabe, se recorta el rival */
  function fit(root) { const L = [...root.querySelectorAll('.nl')], over = L.filter(l => [...l.querySelectorAll('.nm')].some(x => x.scrollWidth > x.clientWidth + 1) || l.scrollWidth > l.clientWidth + 1); for (const l of over) for (const n of l.querySelectorAll('.nm')) n.textContent = short(n.textContent); }

  /* ---- recuento y precisión ---- */
  const KIND = [['cg', 'buena', 'buenas'], ['cd', 'dudosa', 'dudosas'], ['cm', 'mala', 'malas'], ['cx', 'muy mala', 'muy malas']];
  function chips(g) {
    const v = [g.summary.good ?? 0, ...g.summary.n], b = el('span', { className: 'chips' });
    v.forEach((n, i) => { const t = `${n} ${KIND[i][n === 1 ? 1 : 2]}`, c = el('span', { className: 'chip ' + KIND[i][0] + (n ? '' : ' z'), textContent: n, title: t, ariaLabel: t }); c.onclick = ev => { ev.stopPropagation(); tip(c, t); }; b.append(c); }); return b;
  }
  let tipT; function tip(at, t) { document.querySelector('.tip')?.remove(); clearTimeout(tipT); const r = at.getBoundingClientRect(), e = el('div', { className: 'tip', textContent: t }); document.body.append(e); e.style.left = Math.max(6, Math.min(innerWidth - e.offsetWidth - 6, r.x + r.width / 2 - e.offsetWidth / 2)) + 'px'; e.style.top = r.y - e.offsetHeight - 6 + 'px'; tipT = setTimeout(() => e.remove(), 1800); }
  pg.accClass = a => a >= 90 ? 'ag' : a >= 80 ? 'ay' : 'ar';
  function accBar(g) { const a = g.summary.acc[0], i = el('i', { className: pg.accClass(a) }); i.style.width = a + '%'; return el('span', { className: 'acc', title: 'Precisión' }, el('span', { className: 'ab' }, i), el('span', { className: 'num', textContent: Math.round(a) + ' %' })); }
  const ICON = { lenta: ['Presencial', '<svg viewBox="0 0 16 16"><rect x="1" y="1" width="14" height="14" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M1.5 1.5H8V8H1.5zM8 8h6.5v6.5H8z" fill="currentColor"/></svg>'], online: ['Online', '<svg viewBox="0 0 16 16"><path d="M9.5 0L2.5 9.2h4.3L5.9 16l7.6-9.8H9z" fill="currentColor"/></svg>'] };
  const icon = g => { const e = el('span', { className: 'ic ' + g.kind, title: ICON[g.kind][0], ariaLabel: ICON[g.kind][0] }); e.innerHTML = ICON[g.kind][1]; return e; };
  /* Partidas analizadas con el recuento antiguo: se recalculan una vez, sin motor */
  pg.upgrade = async () => {
    const old = games.filter(g => g.status === 'analizada' && g.summary?.v !== 2); if (!old.length) return; let n = 0;
    for (let i = 0; i < old.length; i += 25) {
      const part = old.slice(i, i + 25), A = new Map((await D.getAnalyses(part.map(g => g.id))).map(r => [r.id, r.analysis])), send = [];
      for (const g of part) { const a = A.get(g.id); if (!a) continue; const r = summarize(g, a.e, positions(g)); g.summary = r.summary; g.errors = r.errors; send.push(D.updateGame(g.id, { summary: r.summary, errors: r.errors })); n++; await X.wait(0); }
      await Promise.all(send); if (!$('par').hidden && !openG) { rows(); $('gm').textContent = `Actualizando el recuento: ${n} de ${old.length}.`; }
    }
    if (!$('par').hidden && !openG) $('gm').textContent = '';
  };
  pg.refresh = () => { if (!$('par').hidden && !openG) rows(); };

  /* ---- carga ---- */
  pg.sync = async quiet => {
    if (busy) return; busy = true; const c = cfg(), G = c.g ||= {}, msg = t => { if (!quiet || games.length === 0) $('gm').textContent = t; }, have = new Map(games.map(g => [g.id, g])); let added = 0; const errs = [];
    const add = async rows => { const nw = rows.filter(r => { const o = have.get(r.id); return !o || o.moves !== r.moves || (o.result !== r.result && r.result); }); if (!nw.length) return; const send = nw.map(r => ({ ...r, status: have.get(r.id)?.moves === r.moves ? have.get(r.id).status : 'pendiente' })); for (let i = 0; i < send.length; i += 100) await D.saveGames(send.slice(i, i + 100)); for (const r of send) { const o = have.get(r.id); if (o) Object.assign(o, r, { _d: undefined }); else { games.push(r); have.set(r.id, r); added++; } } };
    const from = () => { const d = new Date(); d.setMonth(d.getMonth() - (c.gmonths || 3)); return +d; };
    if (L.account()) {
      if (c.gli !== 0) try { msg('Cargando partidas de Lichess…'); const t0 = G.li && G.lim === c.gmonths ? G.li : from(), t = Date.now(); await I.getLichess(L.account(), t0, add); G.li = t - 36e5; } catch (e) { errs.push('Lichess: ' + e.message); }
    }
    if (c.ccuser) try { msg('Cargando partidas de chess.com…'); const t0 = G.cc && G.ccm === c.gmonths && G.ccu === c.ccuser ? G.cc : from(), t = Date.now(); await I.getChesscom(c.ccuser, t0, async (r, m) => { msg('chess.com ' + m + '…'); await add(r); }); G.cc = t - 36e5; G.ccu = c.ccuser; G.ccm = c.gmonths; } catch (e) { errs.push('chess.com: ' + e.message); }
    G.lim = c.gmonths; G.at = Date.now(); X.saveCfg(); games.sort((a, b) => (b.played_at || '').localeCompare(a.played_at || ''));
    busy = false; IX = null; const p = games.filter(g => g.status !== 'analizada').length;
    if (!quiet || added || errs.length) $('gm').textContent = (added ? `${added} partidas nuevas. ` : 'No hay partidas nuevas. ') + (p ? `${p} pendientes de analizar.` : '') + (errs.length ? ' ' + errs.join(' ') : '');
    if (!$('par').hidden && !openG) pg.show();
  };
  /* Partidas de un estudio de Lichess. sumar: lo que falte; sustituir: manda Lichess */
  pg.importRows = async (rs, mode, quiet) => {
    const have = new Map(games.map(g => [g.id, g])), send = []; let n = 0; const MT = rs.some(r => have.has(r.id)) ? await D.allMt() : new Map();
    for (const r of rs) {
      const o = have.get(r.id); if (!o) { send.push({ ...r, status: 'pendiente' }); n++; continue; } const same = o.moves === r.moves; let mt = r.mt;
      if (mode !== 'sustituir' && MT.get(r.id) && same) { const t = buildTree({ fen: r.fen || '', mt: MT.get(r.id) }); if (r.mt) mergeTree(t, buildTree({ fen: r.fen || '', mt: r.mt })); mt = toMt(t); }
      if (mode === 'sustituir') send.push({ ...r, mt, color: o.color, status: same ? o.status : 'pendiente' }); else if (same) { const d = {}; if ((mt || null) !== (MT.get(r.id) || null)) d.mt = mt; for (const k of ['played_at', 'white_elo', 'black_elo', 'result', 'opening']) if (o[k] == null && r[k] != null) d[k] = r[k]; if (Object.keys(d).length) { await D.updateGame(o.id, d); Object.assign(o, d); o.noted = !!(mt || MT.get(r.id)); delete o.mt; } }
    }
    for (let i = 0; i < send.length; i += 100) await D.saveGames(send.slice(i, i + 100)); for (const r of send) { const o = have.get(r.id), x = { ...r, noted: !!r.mt }; delete x.mt; if (o) Object.assign(o, x, { _d: undefined }); else games.push(x); }
    order(); if (!quiet && !$('par').hidden && !openG) pg.show(); return n;
  };
  const order = () => { games.sort((a, b) => (b.played_at || '').localeCompare(a.played_at || '')); IX = null; };
  /* Partida metida a mano o desde una planilla */
  pg.add = async g => { await D.saveGames([g]); const o = games.find(x => x.id === g.id), x = { ...g }; delete x.mt; if (o) Object.assign(o, x, { _d: undefined }); else games.push(x); order(); };
  pg.touched = g => { delete g._d; delete g._h; IX = null; };
  pg.lastElo = () => { const g = games.find(g => g.kind === 'lenta' && (g.color === 'w' ? g.white_elo : g.black_elo)); return g && (g.color === 'w' ? g.white_elo : g.black_elo); };
  pg.tags = g => ({ Event: g.event || '?', Date: g.played_at ? g.played_at.slice(0, 10).replace(/-/g, '.') : '????.??.??', White: pg.player(g, 'w'), Black: pg.player(g, 'b'), Result: g.result || '*', WhiteElo: g.white_elo, BlackElo: g.black_elo, TimeControl: g.tc });
  pg.allPgn = async () => { const M = await D.allMt(), o = []; for (const g of games) { o.push(toPgn(buildTree({ fen: g.fen || '', mt: M.get(g.id) || g.moves }), g.fen, pg.tags(g))); if (o.length % 40 === 0) await X.wait(0); } return o.join('\n'); };
  /* al abrir la app: según la frecuencia elegida */
  pg.auto = () => { const d = cfg().gfreq ?? 1; if (d && (L.account() || cfg().ccuser) && Date.now() - (cfg().g?.at || 0) > d * 864e5) pg.sync(true); };

  /* Chrome frena las pestañas tapadas; un tono inaudible mientras se analiza lo evita (sale el icono del altavoz) */
  let ac = null, wl = null; const awake = async on => { try { if (on) wl = await navigator.wakeLock?.request('screen'); else { wl?.release(); wl = null; } } catch {} if (isPhone) return; try { if (on) { ac = new AudioContext(); const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 25; g.gain.value = .004; o.connect(g).connect(ac.destination); o.start(); ac.resume(); } else { ac?.close(); ac = null; } } catch {} };
  document.addEventListener('visibilitychange', () => { if (document.hidden && isPhone && halt) halt.stop = true; }); // en el móvil el sistema congela la app: mejor parar y dejarla pendiente
  /* ---- análisis ---- */
  pg.run = async list => {
    if (halt) return; const todo = list || filtered().filter(g => g.status !== 'analizada').sort((a, b) => (a.kind === 'online') - (b.kind === 'online') || (b.played_at || '').localeCompare(a.played_at || ''));
    if (!todo.length) { $('gm').textContent = 'No hay partidas pendientes con este filtro.'; return; }
    halt = { stop: false }; awake(true); $('gstop').hidden = false; const one = list?.length === 1 && openG === list[0], tell = t => { if (one && openG === list[0]) { $('gn').replaceChildren(el('p', {}, el('b', { textContent: t })), el('p', { className: 'soft', textContent: isPhone ? 'No cambies de app ni bloquees el móvil hasta que termine.' : 'Puedes seguir viendo la partida.' }), el('button', { textContent: 'Parar', onclick: () => { if (halt) halt.stop = true; } })); } else $('gm').textContent = t; }; if (one) $('gan1').disabled = true; const t0 = Date.now(); let n = 0, err = 0, ex = 0;
    for (const g of todo) {
      if (halt.stop) break; const tag = `${n + 1} de ${todo.length}: ${pg.names(g)}`; tell(one ? 'Analizando… 0 %' : 'Analizando ' + tag);
      try {
        const r = await analyse(g, () => halt.stop, f => { tell(one ? `Analizando… ${Math.round(f * 100)} %` : `Analizando ${tag} (${Math.round(f * 100)} %)` + (n ? `. Quedan unos ${Math.max(1, Math.round((Date.now() - t0) / n * (todo.length - n) / 60000))} min` : '')); }); if (!r) break;
        await D.dropGameExercises(g.id); if (r.exercises.length) await D.saveExercises(r.exercises); await D.updateGame(g.id, { status: 'analizada', summary: r.summary, errors: r.errors, analysis: r.analysis, analysed_at: new Date().toISOString() });
        Object.assign(g, { status: 'analizada', summary: r.summary, errors: r.errors, cps: r.analysis.e.map(x => x[0]) }); X.newExercises(g.id, r.exercises); ex += r.exercises.length; n++; if (!$('par').hidden && !openG) rows();
      } catch (e) { console.error(e); if (++err > 2) { $('gm').textContent = 'El análisis ha fallado: ' + (e.message || 'error del motor') + '.'; break; } }
    }
    const stop = halt.stop; halt = null; awake(false); $('gan1').disabled = false; $('gstop').hidden = true; if (err <= 2) $('gm').textContent = `${stop ? 'Parado. ' : ''}${n} ${n === 1 ? 'partida analizada' : 'partidas analizadas'}, ${ex} ejercicios nuevos.`; if (!$('par').hidden && !openG) pg.show(); if (openG && list?.includes(openG)) { open(openG); if (stop) toast('Parado. La partida sigue pendiente.'); }
  };

  /* ---- lista ---- */
  const F0 = { k: 'all', q: '', ev: '', pl: '', col: '', res: '', from: '', to: '', s: '', pos: null }, F = { ...F0 };
  const flat = x => (x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), rival = g => pg.player(g, g.color === 'w' ? 'b' : 'w'), evName = g => g.kind === 'lenta' && !/^\d{4}$/.test(g.event || '') ? (g.event || '').trim() : '';
  const active = noPos => F.k !== 'all' || !!(F.q || F.ev || F.pl || F.col || F.res || F.from || F.to || F.s || (!noPos && F.pos));
  const RES = { g: 'Ganadas', t: 'Tablas', p: 'Perdidas', n: 'Sin resultado' }, out = g => !g.result ? 'n' : g.result === '1/2-1/2' ? 't' : (g.result === '1-0') === (g.color === 'w') ? 'g' : 'p';
  function filtered(noPos) {
    const qs = flat(F.q).split(/\s+/).filter(Boolean), P = !noPos && F.pos ? new Set((posIndex().get(F.pos.k) || []).map(x => x[0])) : null;
    return games.filter(g => (F.k === 'all' || (F.k === 'pend' ? g.status !== 'analizada' : g.kind === F.k)) && (!P || P.has(g)) && (!F.ev || evName(g) === F.ev) && (!F.pl || rival(g) === F.pl) && (!F.col || g.color === F.col) && (!F.res || out(g) === F.res) && (!F.from || (g.played_at || '') >= F.from) && (!F.to || (g.played_at || '9').slice(0, 10) <= F.to) && (!F.s || (DEV[F.s] ? pg.deviation(g).t === F.s : F.s === 'err' ? g.summary?.n[2] > 0 : F.s === 'nota' ? g.noted : true)) && (!qs.length || (h => qs.every(q => h.includes(q)))(g._h ||= flat(`${g.white} ${g.black} ${evName(g)} ${g.event} ${g.opening || ''} ${pg.OP(g)}`))));
  }
  /* Nombres en español de las aperturas más buscadas, para que la lupa las encuentre */
  const ES = [['Sicilian', 'siciliana'], ['French', 'francesa'], ['Queens? Gambit|Queen.s Gambit', 'gambito de dama'], ['Slav', 'eslava'], ['Kings Indian|King.s Indian', 'india de rey'], ['Queens Indian|Queen.s Indian', 'india de dama'], ['Nimzo', 'nimzoindia'], ['English', 'inglesa'], ['Italian', 'italiana'], ['Ruy Lopez|Spanish', 'española'], ['Scandinavian', 'escandinava'], ['Dutch', 'holandesa'], ['Scotch', 'escocesa'], ['Vienna', 'vienesa'], ['Kings? Gambit|King.s Gambit', 'gambito de rey'], ['Philidor', 'philidor'], ['Russian|Petrov', 'petrov rusa'], ['Catalan', 'catalana'], ['London', 'londres'], ['Alekhine', 'alekhine'], ['Pirc', 'pirc'], ['Benoni', 'benoni'], ['Modern', 'moderna'], ['Four Knights', 'cuatro caballos'], ['Bishops Opening|Bishop.s Opening', 'apertura de alfil']].map(([a, b]) => [new RegExp(a, 'i'), b]);
  pg.OP = g => ES.filter(([r]) => r.test(g.opening || '')).map(x => x[1]).join(' ');
  const mine = g => !g.result ? 2 : g.result === '1/2-1/2' || (g.result === '1-0') === (g.color === 'w') ? 1 : 0;
  const date = g => g.played_at ? new Date(g.played_at).toLocaleDateString('es', { day: 'numeric', month: 'short', year: '2-digit' }) : 'sin fecha';
  function rows() {
    const f = filtered(), P = games.filter(g => g.status !== 'analizada'), pk = k => P.filter(g => g.kind === k).length, tile = (k, n, t, ic, sub) => el('button', { className: 'gt1 ' + k + (n ? '' : ' z'), onclick: () => { F.k = F.k === k ? 'all' : k; shown = 40; rows(); }, ariaLabel: `${n} ${t}` }, el('span', { className: 'gn0' }, ic || '', el('b', { textContent: n.toLocaleString('es') })), el('span', { textContent: t }), sub ? el('span', { className: 'soft', textContent: sub }) : '');
    const T = [tile('lenta', games.filter(g => g.kind === 'lenta').length, 'Presenciales', icon({ kind: 'lenta' })), tile('online', games.filter(g => g.kind === 'online').length, 'Online', icon({ kind: 'online' })), tile('pend', P.length, 'Por analizar', '', P.length ? [pk('lenta') && `${pk('lenta')} presenciales`, pk('online') && `${pk('online')} online`].filter(Boolean).join(', ') : 'Todo al día')]; T.forEach((t, i) => t.setAttribute('aria-pressed', F.k === ['lenta', 'online', 'pend'][i])); $('gtiles').replaceChildren(...T);
    $('gph').hidden = !(isPhone && P.length && F.k === 'pend'); chipsRow(f.length);
    $('gl').replaceChildren(...f.slice(0, shown).map(g => {
      const meta = el('span', { className: 'soft mt' }, icon(g), ` ${date(g)} · ${g.kind === 'lenta' ? (/^\d{4}$/.test(g.event || '') ? '' : g.event) || 'Presencial' : g.event + ' ' + (g.tc || '')}`), b = el('div', { className: 'gr', role: 'button', tabIndex: 0 },
        el('b', { className: 'rs r' + mine(g) + (g.result === '1/2-1/2' ? ' ta' : ''), textContent: g.result || '–', title: g.result ? '' : 'Sin resultado' }), nameLine(g), meta, devLabel(g) || el('span', { className: 'dev' }), g.summary ? chips(g) : el('span', { className: 'chips soft', textContent: 'Pendiente' }), g.summary?.acc[0] != null ? accBar(g) : el('span', { className: 'acc' }));
      b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(g); } };
      b.onclick = () => open(g); return b;
    }), f.length > shown ? el('button', { textContent: `Ver más (${f.length - shown})`, onclick: () => { shown += 60; rows(); } }) : '');
    fit($('gl')); if (!f.length && games.length) $('gl').replaceChildren(el('p', { textContent: 'Ninguna partida con estos filtros.' }));
  }
  const SN = { err: 'Con muy malas', yo: 'Desvío', rival: 'Novedad', final: 'Repertorio', nota: 'Con mis notas' }, day = d => new Date(d + 'T12:00').toLocaleDateString('es', { day: 'numeric', month: 'short', year: '2-digit' });
  function chipsRow(n) {
    const o = [], add = (t, k, v = '') => o.push(el('button', { className: 'fc', onclick: () => { F[k] = v; if (k === 'q') $('gq').value = ''; shown = 40; rows(); }, ariaLabel: 'Quitar filtro ' + t }, t, el('span', { textContent: ' ×' })));
    if (F.pos) add('Posición: ' + F.pos.t, 'pos', null); if (F.ev) add(F.ev, 'ev'); if (F.pl) add(F.pl, 'pl'); if (F.col) add(F.col === 'w' ? 'Con blancas' : 'Con negras', 'col'); if (F.res) add(RES[F.res], 'res'); if (F.from) add('Desde ' + day(F.from), 'from'); if (F.to) add('Hasta ' + day(F.to), 'to'); if (F.s) add(SN[F.s], 's');
    const on = active(); $('gact').hidden = !on; $('gact').replaceChildren(el('span', { className: 'num', textContent: `${n.toLocaleString('es')} ${n === 1 ? 'partida' : 'partidas'}` }), ...o, o.length > 1 ? el('button', { className: 'fc all', textContent: 'Quitar todo', onclick: () => { Object.assign(F, F0); $('gq').value = ''; rows(); } }) : ''); $('gfb').setAttribute('aria-pressed', !!(F.col || F.res || F.from || F.to || F.s));
  }
  function suggest() {
    const q = flat(F.q).trim(), B = $('gsug'); if (q.length < 2) { B.hidden = true; return; } const E = new Map(), L2 = new Map(), base = games.filter(g => F.k === 'all' || (F.k === 'pend' ? g.status !== 'analizada' : g.kind === F.k)); for (const g of base) { const e = evName(g), r = rival(g); if (e && flat(e).includes(q)) E.set(e, (E.get(e) || 0) + 1); if (flat(r).includes(q)) L2.set(r, (L2.get(r) || 0) + 1); }
    const top = (M, k, t) => [...M].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([n, c]) => el('button', { onclick: () => { F[k] = n; F.q = ''; $('gq').value = ''; B.hidden = true; shown = 40; rows(); } }, el('span', { className: 'soft', textContent: t }), ' ' + n, el('span', { className: 'soft', textContent: ` (${c})` }))); const o = [...top(E, 'ev', 'Torneo'), ...top(L2, 'pl', 'Rival')]; B.hidden = !o.length; B.replaceChildren(...o);
  }
  let qT; $('gq').oninput = e => { F.q = e.target.value; clearTimeout(qT); qT = setTimeout(() => { shown = 40; rows(); suggest(); }, 160); }; $('gq').onfocus = suggest; $('gq').onblur = () => setTimeout(() => { $('gsug').hidden = true; }, 200);
  $('gpos').onclick = () => X.go('pos');
  $('gfb').onclick = async () => { const r = await form('Filtros', [{ k: 'col', t: 'Color', opts: [['', 'Los dos'], ['w', 'Con blancas'], ['b', 'Con negras']], v: F.col }, { k: 'res', t: 'Resultado', opts: [['', 'Todos'], ...Object.entries(RES)], v: F.res }, { k: 's', t: 'Mostrar', opts: [['', 'Todas'], ...Object.entries(SN)], v: F.s }, { k: 'from', t: 'Desde', type: 'date', v: F.from }, { k: 'to', t: 'Hasta', type: 'date', v: F.to }], 'Aplicar'); if (r) { Object.assign(F, r); shown = 40; rows(); } };
  pg.home = () => { openG = null; }; pg.remount = () => { if (openG) open(openG, V?.at || 0); };
  pg.show = () => { if (openG) return; $('gview').hidden = true; $('glist').hidden = false; rows(); };
  /* Ventana de carga */
  pg.loadMenu = async () => {
    const c = cfg(), I2 = {}, sel = (k, o, v) => { I2[k] = el('select', {}, ...o.map(([a, b]) => el('option', { value: a, textContent: b }))); I2[k].value = v; return I2[k]; }; I2.cc = el('input', { type: 'text', value: c.ccuser || '', autocapitalize: 'off', spellcheck: false }); const err = el('p', { className: 'err' }), go = v => e => e.target.closest('dialog').end(v);
    const v = await sheet('Cargar partidas', [el('h3', { textContent: 'Online' }), el('label', { className: 'fld' }, 'Usuario de chess.com', I2.cc), el('p', { className: 'soft', textContent: L.account() ? `Lichess: ${L.account()}.` : 'Para Lichess, conecta tu cuenta en Cuenta.' }), el('div', { className: 'set' }, el('label', { className: 'fld' }, 'Desde hace', sel('m', [[1, '1 mes'], [3, '3 meses'], [6, '6 meses'], [12, '1 año'], [36, '3 años']], c.gmonths || 3)), el('label', { className: 'fld' }, 'Cargar solas', sel('f', [[1, 'Cada día'], [7, 'Cada semana'], [0, 'Solo a mano']], c.gfreq ?? 1))), err, el('button', { className: 'main wd', textContent: 'Cargar', onclick: e => { const u = I2.cc.value.trim(); if (!u && !L.account()) { err.textContent = 'Escribe tu usuario de chess.com o conecta Lichess en Cuenta.'; return; } Object.assign(c, { ccuser: u, gmonths: +I2.m.value, gfreq: +I2.f.value }); X.saveCfg(); go('sync')(e); } }), el('h3', { textContent: 'Presenciales' }), ...[['Foto de una planilla', 'foto'], ['Meterla a mano en el tablero', 'mano'], ['Pegar un PGN', 'pgn'], ['Importar de un estudio de Lichess', 'li']].map(([t, k]) => el('button', { className: 'mi', textContent: t, onclick: go(k) }))]);
    if (v === 'sync') pg.sync(); if (v === 'foto' || v === 'mano') X.sheet.open('', v); if (v === 'li') X.book.importLichess(); if (v === 'pgn') { const r = await form('Pegar un PGN', [{ k: 't', t: 'PGN de la partida', type: 'area', req: true }], 'Seguir'); if (r) X.sheet.open(r.t, 'pgn'); }
  };
  $('gstop').onclick = () => { if (halt) halt.stop = true; }; $('gback').onclick = () => { openG = null; pg.show(); };
  /* Datos y borrado */
  $('gmenu').onclick = async () => {
    const g = openG, ph = g.kind === 'lenta', v = await menu(pg.names(g), [['Variantes y notas', 'ana'], ['Buscar esta posición en mis partidas', 'pos'], ['Añadir al repertorio', 'rep'], [g.status === 'analizada' ? 'Analizar de nuevo' : 'Analizar', 'run'], ph && ['Corregir datos', 'data'], ph && ['Corregir jugadas', 'mov'], ['Cambiar mi color', 'col'], g.url && ['Abrir el original', 'url'], ['Borrar partida', 'del', 'err']]), us = g.moves.split(' ').slice(0, V.at);
    if (v === 'ana') X.ana.game(g, V.at, V.a?.notes); if (v === 'pos') { pg.byPos(keysOf(g.fen, us).at(-1), us.length ? seq(V.P.info.slice(Math.max(0, V.at - 3), V.at).map(i => i.san), Math.max(0, V.at - 3)) : 'inicial'); } if (v === 'rep') { if (!us.length) return toast('Avanza hasta la jugada que quieras guardar.'); X.book.addLine(us, g.fen, g.color); } if (v === 'run') pg.run([g]); if (v === 'url') window.open(g.url, '_blank', 'noopener'); if (v === 'mov') X.sheet.edit(g);
    if (v === 'col') { const c2 = g.color === 'w' ? 'b' : 'w', d = { color: c2 }; if (V.a) { g.color = c2; const r = summarize(g, V.a.e, V.P); d.summary = r.summary; d.errors = r.errors; D.dropGameExercises(g.id).then(() => X.newExercises(g.id, [])).catch(() => {}); } await D.updateGame(g.id, d).then(() => { Object.assign(g, d); delete g._d; open(g); }).catch(() => toast('No se ha podido guardar.')); }
    if (v === 'data') { const r = await form('Datos de la partida', [{ k: 'white', t: 'Blancas', v: g.white }, { k: 'white_elo', t: 'Elo blancas', type: 'number', v: g.white_elo || '' }, { k: 'black', t: 'Negras', v: g.black }, { k: 'black_elo', t: 'Elo negras', type: 'number', v: g.black_elo || '' }, { k: 'result', t: 'Resultado', opts: [['', 'Sin resultado'], ['1-0', '1-0'], ['0-1', '0-1'], ['1/2-1/2', 'Tablas']], v: g.result || '' }, { k: 'event', t: 'Torneo', v: evName(g) }, { k: 'd', t: 'Fecha', type: 'date', v: (g.played_at || '').slice(0, 10) }]); if (r) { const d = { white: r.white || 'Rival', black: r.black || 'Rival', white_elo: +r.white_elo || null, black_elo: +r.black_elo || null, result: r.result || null, event: r.event || null, played_at: r.d ? r.d + 'T12:00:00Z' : null }; await D.updateGame(g.id, d).then(() => { Object.assign(g, d); delete g._h; order(); open(g); }).catch(() => toast('No se ha podido guardar.')); } }
    if (v === 'del' && await confirmar('Borrar partida', `Se borra ${pg.names(g)} con su análisis, tus notas y sus ejercicios. No se puede deshacer.`, 'Borrar')) await D.deleteGame(g.id).then(() => { games = games.filter(x => x !== g); IX = null; X.newExercises(g.id, []); openG = null; pg.show(); }).catch(() => toast('No se ha podido borrar.'));
  };
  $('gvar').onclick = () => X.ana.game(openG, V.at, V.a?.notes);

  /* ---- visor ---- */
  let V = null; pg.open = (id, ply) => { const g = games.find(x => x.id === id); if (g) { openG = null; return X.view('par').then(() => open(g, ply)); } };
  const BADS = [2, 4, 6];
  async function open(g, ply) {
    openG = g; $('glist').hidden = true; $('gview').hidden = false; board.mount('gb'); const P = positions(g); V = { g, P, at: -9, a: null, sg: null, d: pg.deviation(g), er: [], k: -1 };
    $('gt').replaceChildren(nameLine(g)); fit($('gt')); $('gi').textContent = [g.result || 'sin resultado', date(g), g.event, g.tc, g.opening].filter(Boolean).join(' · '); $('gan1').hidden = g.status === 'analizada'; $('gvar').textContent = g.noted ? 'Variantes y notas ●' : 'Variantes y notas';
    $('gsum').replaceChildren(); $('gg').replaceChildren(); $('gcur').textContent = ''; $('gn').replaceChildren(); $('ge').disabled = $('gep').disabled = true; $('gec').textContent = ''; rep();
    if (g.status !== 'analizada') { go(ply ?? 0); moves(); $('gn').replaceChildren(el('p', { textContent: isPhone ? 'Pendiente de analizar. Puedes hacerlo aquí: tarda un poco y la pantalla se queda encendida.' : 'Pendiente de analizar.' })); return; }
    const a = await D.getAnalysis(g.id).catch(() => null); if (openG !== g) return; if (!a) { go(ply ?? 0); moves(); $('gn').replaceChildren(el('p', { textContent: 'No se ha podido cargar el análisis. Comprueba la conexión.' })); return; }
    V.a = a; V.sg = signs(a.e, P.info); V.er = V.sg.map((s, i) => BADS.includes(s.g) && P.info[i].t === g.color ? i : -1).filter(i => i >= 0); resume(); moves(); graph();
    if (ply != null) { const k = V.er.indexOf(ply); if (k >= 0) error(k); else { comment(V.er.length ? 0 : -1); go(ply); } } else if (V.er.length) error(0); else { comment(-1); go(0); }
  }
  /* Tu mejor y tu peor momento, el recuento y la precisión */
  function resume() {
    const { g, a } = V, s = g.color === 'w' ? 1 : -1; let hi = 1, lo = 1; for (let i = 1; i < a.e.length; i++) { if (a.e[i][0] * s > a.e[hi][0] * s) hi = i; if (a.e[i][0] * s < a.e[lo][0] * s) lo = i; }
    const b = (t, i) => el('button', { onclick: () => go(i) }, t + ': ', val(a.e[i][0], g.color), el('span', { className: 'soft', textContent: `(jugada ${mvNo(i - 1)})` })); $('gsum').replaceChildren(b('Mejor', hi), b('Peor', lo), g.summary ? chips(g) : '', g.summary?.acc[0] != null ? accBar(g) : '');
  }
  function rep() {
    const { g, d, P } = V, o = []; const l = devLabel(g); if (l) { o.push(l); if (d.t !== 'final') { const w = [...(d.t === 'yo' ? d.r.main : d.r.mv)].slice(0, 5).map(u => line(P.fens[d.ply], [u])).join(' o '); o.push(`. ${d.t === 'yo' ? 'Tenías' : 'Tienes preparado'} ${w}`); } o.push(el('span', { className: 'soft', textContent: `. ${X.title(d.r.s)}, ${d.r.ch.name}.` })); }
    $('gr').replaceChildren(...o); $('gr').hidden = !o.length; $('gr').onclick = () => go(d.t === 'final' ? d.ply : d.ply + 1);
  }
  function moves() {
    $('gmv').replaceChildren(...V.P.info.map((m, i) => { const s = V.sg?.[i].g, b = el('button', { textContent: (i % 2 === 0 ? mvNo(i) + '. ' : '') + say(m.san) + (s ? SIGN[s] : ''), onclick: () => go(i + 1) }); b.className = (s === 4 ? 'xx' : s === 2 ? 'x' : s === 6 ? 'd' : s ? 'v' : '') + ((V.d.t === 'yo' || V.d.t === 'rival') && V.d.ply === i ? ' dv' : ''); b.dataset.i = i + 1; return b; }));
  }
  function graph() {
    const e = V.a.e, n = e.length - 1, y = i => (100 - win(e[i][0])) * .8, pts = e.map((_, i) => `${i / n * 300},${y(i).toFixed(1)}`).join(' '), tk = []; for (let k = 5; 2 * k <= n; k += 5) tk.push(k);
    $('gg').innerHTML = `<svg viewBox="0 0 300 80" preserveAspectRatio="none" role="img" aria-label="Valoración a lo largo de la partida"><rect width="300" height="80" fill="var(--gk)"/><polygon points="0,80 ${pts} 300,80" fill="var(--gw)"/><line x1="0" x2="300" y1="40" y2="40" stroke="var(--soft)" stroke-width="1" vector-effect="non-scaling-stroke"/>${V.sg.map((s, i) => BADS.includes(s.g) && V.P.info[i].t === V.g.color ? `<line x1="${(i + 1) / n * 300}" x2="${(i + 1) / n * 300}" y1="0" y2="80" stroke="${s.g === 6 ? '#d98200' : 'var(--hit)'}" stroke-width="${s.g === 4 ? 3 : 2}" vector-effect="non-scaling-stroke"/>` : '').join('')}<line id="gc1" y1="0" y2="80" stroke="#2f7de1" stroke-width="2" vector-effect="non-scaling-stroke"/></svg><div class="tk">${tk.map(k => `<i class="${k % 10 ? '' : 'm'}" style="left:${2 * k / n * 100}%">${k % 10 ? '' : k}</i>`).join('')}</div>`;
    $('gg').firstChild.onclick = ev => { const r = ev.currentTarget.getBoundingClientRect(); go(Math.round((ev.clientX - r.left) / r.width * n)); };
  }
  const line = (fen, us) => { const c = new Chess(fen), o = []; try { for (const u of us) o.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch {} return seq(o, plyOf(fen)); };
  function error(k) { go(V.er[k] + 1); if (V.k !== k) comment(k); }
  /* Ventana de comentarios: siempre a la vista, con el error elegido */
  function comment(k) {
    const { P, a, sg, g, er } = V; V.k = k; $('gep').disabled = k <= 0; $('ge').disabled = !er.length || k >= er.length - 1; $('gec').textContent = er.length ? `Error ${k + 1} de ${er.length}` : 'Sin errores';
    if (k < 0) { $('gn').replaceChildren(el('p', { textContent: 'No tienes jugadas dudosas ni malas en esta partida.' })); return; }
    const i = er[k], q = sg[i].g, A = a.e[i][0], B = a.e[i + 1][0], best = (a.pv[i] || a.e[i][1]).split(' ').filter(Boolean), ref = (a.pv[i + 1] || a.e[i + 1][1] || '').split(' ').filter(Boolean), mate = Math.abs(A) > 9000 || Math.abs(B) > 9000;
    let txt = a.notes?.[i]; if (!txt) try { const r = explain({ fen: P.fens[i], u: P.info[i].u, best, ref, a: A, b: B, missed: i && sg[i - 1].d >= 10 }); txt = r.txt; } catch (e) { console.error(e); }
    $('gn').replaceChildren(el('p', { className: 'ch' }, el('button', { className: 'q' + q, textContent: `${seq([P.info[i].san], i)}${SIGN[q]}`, onclick: () => go(i + 1) }), el('b', {}, mate ? '' : `Pierdo ${(Math.abs(A - B) / 100).toFixed(2).replace('.', ',')} `, '(', val(A, g.color), ' a ', val(B, g.color), ')')),
      txt ? el('p', { textContent: txt }) : '', el('p', {}, el('b', { textContent: 'Mejor: ' }), line(P.fens[i], best.slice(0, 6))), ref.length ? el('p', { className: 'soft' }, 'Castigo: ' + line(P.fens[i + 1], ref.slice(0, 5))) : ''); $('gn').scrollTop = 0;
  }
  function go(i) {
    const { P, a, sg, g, er } = V, n = P.info.length; i = Math.max(0, Math.min(n, i)); const step = i === V.at + 1; V.at = i;
    if (step) board.play(P.info[i - 1].u); else board.set(P.fens[i], g.color === 'b', i ? P.info[i - 1].u : null);
    if (a) { $('gcur').replaceChildren(i ? tight(P.info[i - 1].san, i - 1) + ' ' : 'Inicio ', val(a.e[i][0], g.color)); const k = er.indexOf(i - 1); if (k >= 0 && k !== V.k) comment(k); board.arrow(k >= 0 ? null : er.includes(i) ? a.e[i][1] : null); }
    $('gmv').querySelectorAll('.on').forEach(x => x.classList.remove('on')); const b = $('gmv').querySelector(`[data-i="${i}"]`); if (b) { b.classList.add('on'); const M = $('gsc'), y = b.offsetTop + $('gmv').offsetTop; if (y < M.scrollTop || y > M.scrollTop + M.clientHeight - 36) M.scrollTop = Math.max(0, y - M.clientHeight / 2 + 16); }
    const c1 = document.getElementById('gc1'); if (c1) c1.setAttribute('x1', i / n * 300), c1.setAttribute('x2', i / n * 300); $('gp').disabled = !i; $('gx').disabled = i === n;
  }
  $('gp').onclick = () => go(V.at - 1); $('gx').onclick = () => go(V.at + 1); $('ge').onclick = () => { if (V.k < V.er.length - 1) error(V.k + 1); }; $('gep').onclick = () => { if (V.k > 0) error(V.k - 1); };
  $('gan1').onclick = () => pg.run([openG]);
  document.addEventListener('keydown', e => { if ($('par').hidden || !openG || e.target.closest?.('select,input')) return; if (document.querySelector('dialog[open]')) return; if (e.key === 'ArrowLeft') go(V.at - 1); if (e.key === 'ArrowRight') go(V.at + 1); });
  return pg;
}
