// Partidas: carga, análisis en el ordenador, lista, visor y cruce con el repertorio.
import { Chess } from './chess.js?v=23';
import { START, answers, keysOf, say, seq, plyOf, evalText, buildTree, toMt, toPgn, mergeTree, newId } from './core.js?v=23';
import * as I from './importa.js?v=23';
import { analyse, positions, summarize } from './analiza.js?v=23';
import { typeAll } from './errores.js?v=23';
import { menu, form, confirmar, sheet, toast } from './ui.js?v=23';
export const isPhone = matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 700;

export function initGames(X) {
  const { $, el, D, L, board } = X, pg = {}; let games = [], halt = null, shown = 40, book = null, busy = false;
  const cfg = () => X.cfg(); pg.list = () => games;
  pg.load = async () => { games = (await D.loadGames()).sort((a, b) => (b.played_at || '').localeCompare(a.played_at || '')); const n = await D.notedIds().catch(() => new Set()); for (const g of games) g.noted = n.has(g.id); IX = null; };

  /* ---- tus partidas en cada posición ---- */
  let IX = null; const posIndex = () => { if (IX) return IX; IX = new Map(); for (const g of games) { const ks = keysOf(g.fen, g.moves.split(' ')), seen = new Set(); ks.forEach((k, i) => { if (seen.has(k)) return; seen.add(k); const a = IX.get(k); if (a) a.push([g, i]); else IX.set(k, [[g, i]]); }); } return IX; };
  pg.count = k => posIndex().get(k)?.length || 0;
  /* f: {col, kind}. Jugadas que siguieron tus partidas desde la posición k */
  pg.explore = (k, f = {}) => { const a = (posIndex().get(k) || []).filter(([g]) => (!f.col || g.color === f.col) && (!f.kind || g.kind === f.kind)), nx = new Map(), o = { n: a.length, res: 0, pts: 0 }; for (const [g, i] of a) { const u = g.moves.split(' ')[i], x = u && (nx.get(u) || { u, n: 0, res: 0, pts: 0 }), v = !g.result ? null : g.result === '1/2-1/2' ? .5 : (g.result === '1-0') === (g.color === 'w') ? 1 : 0; if (x) { x.n++; nx.set(u, x); } if (v !== null) { o.res++; o.pts += v; if (x) { x.res++; x.pts += v; } } } o.next = [...nx.values()].sort((a, b) => b.n - a.n); return o; };
  pg.byPos = (k, t, f = {}) => { Object.assign(F, F0, { pos: { k, t }, col: f.col || '', k: f.kind || 'all' }); $('gq').value = ''; shown = 40; X.view('par'); };
  /* Partidas de una lista cualquiera, por ejemplo las de un dato de Informes */
  pg.inBook = (col, k, u) => !!index()[col].get(k)?.mv.has(u);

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
  /* Cuadros: precisión con su color y total de errores en gris */
  pg.accSq = a => el('b', { className: 'sq2 ' + (a == null ? 'na' : pg.accClass(a)), textContent: a == null ? '–' : Math.round(a) + ' %', title: a == null ? 'Sin analizar' : `Precisión: ${a.toLocaleString('es', { maximumFractionDigits: 1 })} %` });
  pg.errSq = (n, t) => el('b', { className: 'sq2 er' + (n == null ? ' na' : ''), textContent: n == null ? '–' : typeof n === 'number' ? n.toLocaleString('es', { useGrouping: 'always' }) : n, title: n == null ? 'Sin analizar' : t || `${n} ${n === 1 ? 'error' : 'errores'} en total` });
  const ICON = { lenta: ['Presencial', '<svg viewBox="0 0 16 16"><rect x="1" y="1" width="14" height="14" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M1.5 1.5H8V8H1.5zM8 8h6.5v6.5H8z" fill="currentColor"/></svg>'], online: ['Online', '<svg viewBox="0 0 16 16"><path d="M9.5 0L2.5 9.2h4.3L5.9 16l7.6-9.8H9z" fill="currentColor"/></svg>'] };
  const icon = g => { const e = el('span', { className: 'ic ' + g.kind, title: ICON[g.kind][0], ariaLabel: ICON[g.kind][0] }); e.innerHTML = ICON[g.kind][1]; return e; };
  /* Partidas analizadas con el recuento antiguo: se recalculan una vez, sin motor */
  pg.upgrade = async () => {
    const old = games.filter(g => g.status === 'analizada' && g.summary?.v !== 2); if (!old.length) return; let n = 0;
    for (let i = 0; i < old.length; i += 25) {
      const part = old.slice(i, i + 25), A = new Map((await D.getAnalyses(part.map(g => g.id))).map(r => [r.id, r.analysis])), send = [];
      for (const g of part) { const a = A.get(g.id); if (!a) continue; const P = positions(g), r = summarize(g, a.e, P); g.summary = r.summary; g.errors = typeAll(g, P, r.errors, a.e, a.pv, g.errors); send.push(D.updateGame(g.id, { summary: r.summary, errors: r.errors })); n++; await X.wait(0); }
      await Promise.all(send); if (!$('par').hidden) { rows(); $('gm').textContent = `Actualizando el recuento: ${n} de ${old.length}.`; }
    }
    if (!$('par').hidden) $('gm').textContent = '';
  };
  pg.refresh = () => { if (!$('par').hidden) rows(); };

  /* ---- carga ---- */
  /* Misma partida: mismas jugadas y mismo tipo. En las online manda su identificador */
  const same = r => games.find(g => g.id !== r.id && g.moves === r.moves && (g.fen || null) === (r.fen || null) && (r.kind === 'lenta' || (r.source === 'propia' || g.source === 'propia') && (g.played_at || '').slice(0, 10) === (r.played_at || '').slice(0, 10))); pg.same = same;
  pg.sync = async (quiet, only) => {
    if (busy) return; busy = true; const c = cfg(), G = c.g ||= {}, msg = t => { if (!quiet || games.length === 0) $('gm').textContent = t; }, have = new Map(games.map(g => [g.id, g])), li = c.liuser || (c.gli !== 0 && L.account()); let added = 0, dup = 0; const errs = [];
    const add = async rows => { const nw = rows.filter(r => { const o = have.get(r.id); if (!o) { if (same(r)) { dup++; return false; } return true; } dup++; return o.moves !== r.moves || (o.result !== r.result && r.result); }); if (!nw.length) return; const send = nw.map(r => ({ ...r, status: have.get(r.id)?.moves === r.moves ? have.get(r.id).status : 'pendiente' })); for (let i = 0; i < send.length; i += 100) await D.saveGames(send.slice(i, i + 100)); for (const r of send) { const o = have.get(r.id); if (o) Object.assign(o, r, { _d: undefined }); else { games.push(r); have.set(r.id, r); added++; } } };
    const from = () => { const d = new Date(); d.setMonth(d.getMonth() - (c.gmonths || 3)); return +d; };
    if (li && only !== 'cc') try { msg('Cargando partidas de Lichess…'); const t0 = !only && G.li && G.lim === c.gmonths && (G.liu || li) === li ? G.li : from(), t = Date.now(); await I.getLichess(li, t0, add); G.li = t - 36e5; G.liu = li; G.lim = c.gmonths; } catch (e) { errs.push('Lichess: ' + e.message); }
    if (c.ccuser && only !== 'li') try { msg('Cargando partidas de chess.com…'); const t0 = !only && G.cc && G.ccm === c.gmonths && G.ccu === c.ccuser ? G.cc : from(), t = Date.now(); await I.getChesscom(c.ccuser, t0, async (r, m) => { msg('chess.com ' + m + '…'); await add(r); }); G.cc = t - 36e5; G.ccu = c.ccuser; G.ccm = c.gmonths; } catch (e) { errs.push('chess.com: ' + e.message); }
    if (!only) G.at = Date.now(); X.saveCfg(); games.sort((a, b) => (b.played_at || '').localeCompare(a.played_at || ''));
    busy = false; IX = null; if (!quiet || added || errs.length) $('gm').textContent = (errs.length && !added && !dup ? '' : pg.told(added, quiet ? 0 : dup)) + (errs.length ? ' ' + errs.join(' ') : '');
    if (!$('par').hidden) pg.show();
  };
  /* Partidas de un estudio de Lichess. sumar: lo que falte; sustituir: manda Lichess */
  pg.importRows = async (rs, mode, quiet) => {
    const have = new Map(games.map(g => [g.id, g])), send = [], seen = new Set(); let n = 0; pg.dups = 0; const MT = rs.some(r => have.has(r.id)) ? await D.allMt() : new Map();
    for (const r of rs) {
      const o = have.get(r.id); if (!o) { if (same(r) || seen.has(r.moves)) { pg.dups++; continue; } seen.add(r.moves); send.push({ ...r, status: 'pendiente' }); n++; continue; } pg.dups++; const eq = o.moves === r.moves; let mt = r.mt;
      if (mode !== 'sustituir' && MT.get(r.id) && eq) { const t = buildTree({ fen: r.fen || '', mt: MT.get(r.id) }); if (r.mt) mergeTree(t, buildTree({ fen: r.fen || '', mt: r.mt })); mt = toMt(t); }
      if (mode === 'sustituir') send.push({ ...r, mt, color: o.color, status: eq ? o.status : 'pendiente' }); else if (eq) { const d = {}; if ((mt || null) !== (MT.get(r.id) || null)) d.mt = mt; for (const k of ['played_at', 'white_elo', 'black_elo', 'result', 'opening', 'round']) if (o[k] == null && r[k] != null) d[k] = r[k]; if (Object.keys(d).length) { await D.updateGame(o.id, d); Object.assign(o, d); o.noted = !!(mt || MT.get(r.id)); delete o.mt; } }
    }
    for (let i = 0; i < send.length; i += 100) await D.saveGames(send.slice(i, i + 100)); for (const r of send) { const o = have.get(r.id), x = { ...r, noted: !!r.mt }; delete x.mt; if (o) Object.assign(o, x, { _d: undefined }); else games.push(x); }
    order(); if (!quiet && !$('par').hidden) pg.show(); return n;
  };
  const order = () => { games.sort((a, b) => (b.played_at || '').localeCompare(a.played_at || '')); IX = null; };
  /* Partida metida a mano o desde una planilla */
  pg.add = async g => { await D.saveGames([g]); const o = games.find(x => x.id === g.id), x = { ...g }; delete x.mt; if (o) Object.assign(o, x, { _d: undefined }); else games.push(x); order(); };
  pg.touched = g => { delete g._d; delete g._h; IX = null; };
  pg.lastElo = () => { const g = games.find(g => g.kind === 'lenta' && (g.color === 'w' ? g.white_elo : g.black_elo)); return g && (g.color === 'w' ? g.white_elo : g.black_elo); };
  pg.tags = g => ({ Event: g.event || '?', Round: g.round, Date: g.played_at ? g.played_at.slice(0, 10).replace(/-/g, '.') : '????.??.??', White: pg.player(g, 'w'), Black: pg.player(g, 'b'), Result: g.result || '*', WhiteElo: g.white_elo, BlackElo: g.black_elo, TimeControl: g.tc });
  pg.allPgn = async () => { const M = await D.allMt(), o = []; for (const g of games) { o.push(toPgn(buildTree({ fen: g.fen || '', mt: M.get(g.id) || g.moves }), g.fen, pg.tags(g))); if (o.length % 40 === 0) await X.wait(0); } return o.join('\n'); };
  /* al abrir la app: según la frecuencia elegida */
  pg.auto = () => { const d = cfg().gfreq ?? 1; if (d && (L.account() || cfg().liuser || cfg().ccuser) && Date.now() - (cfg().g?.at || 0) > d * 864e5) pg.sync(true); };

  /* Chrome frena las pestañas tapadas; un tono inaudible mientras se analiza lo evita (sale el icono del altavoz) */
  let ac = null, wl = null; const awake = async on => { try { if (on) wl = await navigator.wakeLock?.request('screen'); else { wl?.release(); wl = null; } } catch {} if (isPhone) return; try { if (on) { ac = new AudioContext(); const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 25; g.gain.value = .004; o.connect(g).connect(ac.destination); o.start(); ac.resume(); } else { ac?.close(); ac = null; } } catch {} };
  document.addEventListener('visibilitychange', () => { if (document.hidden && isPhone && halt) halt.stop = true; }); // en el móvil el sistema congela la app: mejor parar y dejarla pendiente
  /* ---- análisis ---- */
  pg.run = async (list, tellOne) => {
    if (halt) return toast('Ya hay un análisis en marcha.'); const todo = list || filtered().filter(g => g.status !== 'analizada').sort((a, b) => (a.kind === 'online') - (b.kind === 'online') || (b.played_at || '').localeCompare(a.played_at || ''));
    if (!todo.length) { $('gm').textContent = 'No hay partidas pendientes con este filtro.'; return; }
    halt = { stop: false }; awake(true); rows(); const one = list?.length === 1, tell = t => { if (one) tellOne?.(t); else { $('gm').textContent = t; } }; const t0 = Date.now(); let n = 0, err = 0, ex = 0;
    for (const g of todo) {
      if (halt.stop) break; const tag = `${n + 1} de ${todo.length}: ${pg.names(g)}`; tell(one ? 'Analizando… 0 %' : 'Analizando ' + tag);
      try {
        const r = await analyse(g, () => halt.stop, f => { tell(one ? `Analizando… ${Math.round(f * 100)} %` : `Analizando ${tag} (${Math.round(f * 100)} %)` + (n ? `. Quedan unos ${Math.max(1, Math.round((Date.now() - t0) / n * (todo.length - n) / 60000))} min` : '')); }); if (!r) break;
        const lost = (g.errors || []).filter(x => x.nt && !r.errors.some(y => y.p === x.p && y.u === x.u)); if (lost.length) { const t = buildTree({ fen: g.fen || '', mt: (await D.getMt(g.id)) || g.moves }); for (const x of lost) { let n = t; for (let i = 0; i <= x.p && n.ch[0]; i++) n = n.ch[0]; n.c = [n.c, x.nt].filter(Boolean).join('\n'); } await D.updateGame(g.id, { mt: toMt(t) }); g.noted = true; }
        await D.dropGameExercises(g.id); if (r.exercises.length) await D.saveExercises(r.exercises); await D.updateGame(g.id, { status: 'analizada', summary: r.summary, errors: r.errors, analysis: r.analysis, analysed_at: new Date().toISOString() });
        Object.assign(g, { status: 'analizada', summary: r.summary, errors: r.errors, cps: r.analysis.e.map(x => x[0]) }); X.newExercises(g.id, r.exercises); ex += r.exercises.length; n++; if (!$('par').hidden) rows();
      } catch (e) { console.error(e); if (++err > 2) { $('gm').textContent = 'El análisis ha fallado: ' + (e.message || 'error del motor') + '.'; break; } }
    }
    const stop = halt.stop; halt = null; awake(false); if (!one && err <= 2) $('gm').textContent = `${stop ? 'Parado. ' : ''}${n} ${n === 1 ? 'partida analizada' : 'partidas analizadas'}, ${ex} ejercicios nuevos.`; if (!$('par').hidden) pg.show(); if (one && stop) toast('Parado. La partida sigue pendiente.'); return n;
  };

  pg.halt = () => { if (halt) halt.stop = true; }; pg.running = () => !!halt;

  /* ---- lista ---- */
  const F0 = { k: 'all', q: '', ev: '', pl: '', col: '', res: '', from: '', to: '', s: '', pos: null, set: null }, F = { ...F0 };
  const flat = x => (x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), rival = g => pg.player(g, g.color === 'w' ? 'b' : 'w'), evName = g => g.kind === 'lenta' && !/^\d{4}$/.test(g.event || '') ? (g.event || '').trim() : '';
  /* Lista con unas partidas concretas */
  pg.showList = (L, t) => { Object.assign(F, F0, { set: { ids: new Set(L.map(g => g.id)), t } }); $('gq').value = ''; shown = 40; X.view('par'); };
  const active = noPos => F.k !== 'all' || !!(F.q || F.ev || F.pl || F.col || F.res || F.from || F.to || F.s || (!noPos && F.pos) || F.set);
  const RES = { g: 'Ganadas', t: 'Tablas', p: 'Perdidas', n: 'Sin resultado' }, out = g => !g.result ? 'n' : g.result === '1/2-1/2' ? 't' : (g.result === '1-0') === (g.color === 'w') ? 'g' : 'p';
  function filtered(noPos) {
    const qs = flat(F.q).split(/\s+/).filter(Boolean), P = !noPos && F.pos ? new Set((posIndex().get(F.pos.k) || []).map(x => x[0])) : null;
    return games.filter(g => (F.k === 'all' || (F.k === 'pend' ? g.status !== 'analizada' : g.kind === F.k)) && (!P || P.has(g)) && (!F.set || F.set.ids.has(g.id)) && (!F.ev || evName(g) === F.ev) && (!F.pl || rival(g) === F.pl) && (!F.col || g.color === F.col) && (!F.res || out(g) === F.res) && (!F.from || (g.played_at || '') >= F.from) && (!F.to || (g.played_at || '9').slice(0, 10) <= F.to) && (!F.s || (DEV[F.s] ? pg.deviation(g).t === F.s : F.s === 'err' ? g.summary?.n[2] > 0 : F.s === 'nota' ? g.noted : true)) && (!qs.length || (h => qs.every(q => h.includes(q)))(g._h ||= flat(`${g.white} ${g.black} ${evName(g)} ${g.event} ${g.opening || ''} ${pg.OP(g)}`))));
  }
  /* Nombres en español de las aperturas más buscadas, para que la lupa las encuentre */
  const ES = [['Sicilian', 'siciliana'], ['French', 'francesa'], ['Queens? Gambit|Queen.s Gambit', 'gambito de dama'], ['Slav', 'eslava'], ['Kings Indian|King.s Indian', 'india de rey'], ['Queens Indian|Queen.s Indian', 'india de dama'], ['Nimzo', 'nimzoindia'], ['English', 'inglesa'], ['Italian', 'italiana'], ['Ruy Lopez|Spanish', 'española'], ['Scandinavian', 'escandinava'], ['Dutch', 'holandesa'], ['Scotch', 'escocesa'], ['Vienna', 'vienesa'], ['Kings? Gambit|King.s Gambit', 'gambito de rey'], ['Philidor', 'philidor'], ['Russian|Petrov', 'petrov rusa'], ['Catalan', 'catalana'], ['London', 'londres'], ['Alekhine', 'alekhine'], ['Pirc', 'pirc'], ['Benoni', 'benoni'], ['Modern', 'moderna'], ['Four Knights', 'cuatro caballos'], ['Bishops Opening|Bishop.s Opening', 'apertura de alfil']].map(([a, b]) => [new RegExp(a, 'i'), b]);
  pg.OP = g => ES.filter(([r]) => r.test(g.opening || '')).map(x => x[1]).join(' ');
  const FAMS = { "Queen's Gambit": 'Gambito de dama', "King's Gambit": 'Gambito de rey', 'English Opening': 'Inglesa', 'Italian Game': 'Italiana', 'Ruy Lopez': 'Española', 'Ruy Lopez Opening': 'Española', 'Four Knights Game': 'Cuatro caballos', 'Vienna Game': 'Vienesa', 'Scotch Game': 'Escocesa', 'Bishop\'s Opening': 'Apertura de alfil', 'Slav Defense': 'Eslava', 'Semi-Slav Defense': 'Semieslava', 'Sicilian Defense': 'Siciliana', 'French Defense': 'Francesa', 'Caro-Kann Defense': 'Caro-Kann', 'Scandinavian Defense': 'Escandinava', 'Dutch Defense': 'Holandesa', "King's Indian Defense": 'India de rey', "King's Indian Attack": 'Ataque indio de rey', "Queen's Indian Defense": 'India de dama', 'Nimzo-Indian Defense': 'Nimzoindia', 'Nimzo Indian Defense': 'Nimzoindia', 'Indian Defense': 'India', 'Indian Game': 'India', "Petrov's Defense": 'Petrov', 'Russian Game': 'Petrov', 'Pirc Defense': 'Pirc', 'Modern Defense': 'Moderna', "Alekhine's Defense": 'Alekhine', 'Alekhine Defense': 'Alekhine', "Philidor Defense": 'Philidor', "Philidor's Defense": 'Philidor', 'Benoni Defense': 'Benoni', 'London System': 'Londres', 'Catalan Opening': 'Catalana', "Queen's Pawn Game": 'Peón de dama', "Queen's Pawn Opening": 'Peón de dama', "King's Pawn Game": 'Peón de rey', "King's Pawn Opening": 'Peón de rey', "Queen's Gambit Accepted": 'Gambito de dama aceptado', "Queen's Gambit Declined": 'Gambito de dama rehusado', 'Reti Opening': 'Réti', 'Réti Opening': 'Réti', 'Zukertort Opening': 'Zukertort', 'Three Knights Opening': 'Tres caballos', "Bird Opening": 'Bird', 'Englund Gambit': 'Gambito Englund', 'Benko Gambit': 'Gambito Benko', 'Grünfeld Defense': 'Grünfeld', 'Gruenfeld Defense': 'Grünfeld', 'Budapest Defense': 'Budapest', 'Old Indian Defense': 'India antigua', 'Bogo-Indian Defense': 'Bogoindia', 'Tarrasch Defense': 'Tarrasch', 'Trompowsky Attack': 'Trompowsky' };
  pg.openName = n => FAMS[n] || FAMS[n.replace(/’/g, "'")] || n;
  const mine = g => !g.result ? 2 : g.result === '1/2-1/2' || (g.result === '1-0') === (g.color === 'w') ? 1 : 0;
  const date = g => g.played_at ? new Date(g.played_at).toLocaleDateString('es', { day: 'numeric', month: 'short', year: '2-digit' }) : 'sin fecha';
  function rows() {
    const f = filtered(), P = games.filter(g => g.status !== 'analizada'), pk = k => P.filter(g => g.kind === k).length, tile = (k, n, t, ic, sub) => el('button', { className: 'gt1 ' + k + (n ? '' : ' z'), onclick: () => { F.k = F.k === k ? 'all' : k; shown = 40; rows(); }, ariaLabel: `${n} ${t}` }, el('span', { className: 'gn0' }, ic || '', el('b', { textContent: n.toLocaleString('es', { useGrouping: 'always' }) })), el('span', { textContent: t }), sub ? el('span', { className: 'soft', textContent: sub }) : '');
    const T = [tile('lenta', games.filter(g => g.kind === 'lenta').length, 'Presenciales', icon({ kind: 'lenta' })), tile('online', games.filter(g => g.kind === 'online').length, 'Online', icon({ kind: 'online' })), tile('pend', P.length, 'Por analizar', '', P.length ? [pk('lenta') && `${pk('lenta')} presenciales`, pk('online') && `${pk('online')} online`].filter(Boolean).join(', ') : 'Todo al día')]; T.forEach((t, i) => t.setAttribute('aria-pressed', F.k === ['lenta', 'online', 'pend'][i]));
    const pf = f.filter(g => g.status !== 'analizada').length; if (!isPhone && (halt || pf)) T[2] = el('div', { className: 'gpw' }, T[2], el('button', { className: 'gab', textContent: halt ? 'Parar' : pf === P.length ? 'Analizar' : `Analizar estas ${pf}`, onclick: () => halt ? pg.halt() : pg.run() })); $('gtiles').replaceChildren(...T);
    $('gph').hidden = !(isPhone && P.length && F.k === 'pend'); chipsRow(f.length);
    $('gl').replaceChildren(...f.slice(0, shown).map(g => {
      const ev = g.kind === 'lenta' ? evName(g) || 'Presencial' : [g.event, g.tc].filter(Boolean).join(' '), b = el('div', { className: 'gr', role: 'button', tabIndex: 0 },
        el('b', { className: 'rs r' + mine(g) + (g.result === '1/2-1/2' ? ' ta' : ''), textContent: g.result || '–', title: g.result ? '' : 'Sin resultado' }), pg.accSq(g.summary?.acc[0]), pg.errSq(g.summary ? g.summary.n.reduce((a, x) => a + x, 0) : null), nameLine(g), g.summary ? chips(g) : el('span', { className: 'chips soft', textContent: 'Pendiente' }), el('span', { className: 'soft ev', title: ev }, icon(g), ' ' + ev), el('span', { className: 'soft rd num', textContent: g.round ? 'R' + g.round : '', title: g.round ? 'Ronda ' + g.round : '' }), el('span', { className: 'soft gfe num', textContent: date(g) }));
      b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(g); } };
      b.onclick = () => open(g); return b;
    }), f.length > shown ? el('button', { textContent: `Ver más (${f.length - shown})`, onclick: () => { shown += 60; rows(); } }) : '');
    fit($('gl')); if (!f.length && games.length) $('gl').replaceChildren(el('p', { textContent: 'Ninguna partida con estos filtros.' }));
  }
  const SN = { err: 'Con muy malas', yo: 'Desvío', rival: 'Novedad', final: 'Repertorio', nota: 'Con mis notas' }, day = d => new Date(d + 'T12:00').toLocaleDateString('es', { day: 'numeric', month: 'short', year: '2-digit' });
  function chipsRow(n) {
    const o = [], add = (t, k, v = '') => o.push(el('button', { className: 'fc', onclick: () => { F[k] = v; if (k === 'q') $('gq').value = ''; shown = 40; rows(); }, ariaLabel: 'Quitar filtro ' + t }, t, el('span', { textContent: ' ×' })));
    if (F.set) add(F.set.t, 'set', null); if (F.pos) add('Posición: ' + F.pos.t, 'pos', null); if (F.ev) add(F.ev, 'ev'); if (F.pl) add(F.pl, 'pl'); if (F.col) add(F.col === 'w' ? 'Con blancas' : 'Con negras', 'col'); if (F.res) add(RES[F.res], 'res'); if (F.from) add('Desde ' + day(F.from), 'from'); if (F.to) add('Hasta ' + day(F.to), 'to'); if (F.s) add(SN[F.s], 's');
    const on = active(); $('gact').hidden = !on; $('gact').replaceChildren(el('span', { className: 'num', textContent: `${n.toLocaleString('es', { useGrouping: 'always' })} ${n === 1 ? 'partida' : 'partidas'}` }), ...o, o.length > 1 ? el('button', { className: 'fc all', textContent: 'Quitar todo', onclick: () => { Object.assign(F, F0); $('gq').value = ''; rows(); } }) : ''); $('gfb').setAttribute('aria-pressed', !!(F.col || F.res || F.from || F.to || F.s));
  }
  function suggest() {
    const q = flat(F.q).trim(), B = $('gsug'); if (q.length < 2) { B.hidden = true; return; } const E = new Map(), L2 = new Map(), base = games.filter(g => F.k === 'all' || (F.k === 'pend' ? g.status !== 'analizada' : g.kind === F.k)); for (const g of base) { const e = evName(g), r = rival(g); if (e && flat(e).includes(q)) E.set(e, (E.get(e) || 0) + 1); if (flat(r).includes(q)) L2.set(r, (L2.get(r) || 0) + 1); }
    const top = (M, k, t) => [...M].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([n, c]) => el('button', { onclick: () => { F[k] = n; F.q = ''; $('gq').value = ''; B.hidden = true; shown = 40; rows(); } }, el('span', { className: 'soft', textContent: t }), ' ' + n, el('span', { className: 'soft', textContent: ` (${c})` }))); const o = [...top(E, 'ev', 'Torneo'), ...top(L2, 'pl', 'Rival')]; B.hidden = !o.length; B.replaceChildren(...o);
  }
  let qT; $('gq').oninput = e => { F.q = e.target.value; clearTimeout(qT); qT = setTimeout(() => { shown = 40; rows(); suggest(); }, 160); }; $('gq').onfocus = suggest; $('gq').onblur = () => setTimeout(() => { $('gsug').hidden = true; }, 200);
  $('gadd').onclick = () => pg.loadMenu();
  $('gfb').onclick = async () => { const r = await form('Filtros', [{ k: 'col', t: 'Color', opts: [['', 'Los dos'], ['w', 'Con blancas'], ['b', 'Con negras']], v: F.col }, { k: 'res', t: 'Resultado', opts: [['', 'Todos'], ...Object.entries(RES)], v: F.res }, { k: 's', t: 'Mostrar', opts: [['', 'Todas'], ...Object.entries(SN)], v: F.s }, { k: 'from', t: 'Desde', type: 'date', v: F.from }, { k: 'to', t: 'Hasta', type: 'date', v: F.to }], 'Aplicar'); if (r) { Object.assign(F, r); shown = 40; rows(); } };
  pg.home = () => {}; pg.show = () => rows();
  /* ---- añadir partidas ---- */
  const go = v => e => e.target.closest('dialog').end(v), ask = (title, k, note, extra = []) => {
    const c = cfg(), S = {}, sel = (n, o, v) => { S[n] = el('select', {}, ...o.map(([a, b]) => el('option', { value: a, textContent: b }))); S[n].value = v; return S[n]; }, u = el('input', { type: 'text', value: c[k] || (k === 'liuser' ? L.account() : '') || '', autocapitalize: 'off', spellcheck: false }), err = el('p', { className: 'err' });
    return sheet(title, [el('label', { className: 'fld' }, 'Tu usuario', u), el('div', { className: 'set' }, el('label', { className: 'fld' }, 'Desde hace', sel('m', [[1, '1 mes'], [3, '3 meses'], [6, '6 meses'], [12, '1 año'], [36, '3 años']], c.gmonths || 3)), el('label', { className: 'fld' }, 'Cargar solas', sel('f', [[1, 'Cada día'], [7, 'Cada semana'], [0, 'Solo a mano']], c.gfreq ?? 1))), el('p', { className: 'soft', textContent: note }), err, el('button', { className: 'main wd', textContent: 'Cargar', onclick: e => { const x = u.value.trim(); if (!x) { err.textContent = 'Escribe tu usuario.'; return; } Object.assign(c, { [k]: x, gmonths: +S.m.value, gfreq: +S.f.value }); X.saveCfg(); go('sync')(e); } }), ...extra]);
  };
  pg.loadMenu = async () => {
    const v = await menu('Añadir partidas', [['Planilla', 'foto'], ['Manual', 'mano'], ['Importar PGN', 'pgn'], ['Lichess', 'li'], ['Chess.com', 'cc']]);
    if (v === 'foto' || v === 'mano') return X.sheet.open('', v); if (v === 'pgn') return importPgn();
    if (v === 'cc' && await ask('Chess.com', 'ccuser', 'Las que ya tengas no se repiten.') === 'sync') return pg.sync(false, 'cc');
    if (v === 'li') { const r = await ask('Lichess', 'liuser', 'Las que ya tengas no se repiten.', [el('button', { className: 'mi', textContent: 'Importar un estudio', onclick: go('est') })]); if (r === 'sync') return pg.sync(false, 'li'); if (r === 'est') return X.book.importLichess(); }
  };
  async function importPgn() {
    const ta = el('textarea', { rows: 7, placeholder: 'Pega aquí una o varias partidas' }), fi = el('input', { type: 'file', accept: '.pgn,.txt,text/plain,application/x-chess-pgn', hidden: true, onchange: async () => { if (fi.files[0]) ta.value = await fi.files[0].text(); } }), err = el('p', { className: 'err' });
    const t = await sheet('Importar PGN', [ta, el('label', { className: 'btn wd' }, 'Elegir un archivo', fi), err], [['Cancelar', null], ['Seguir', () => { if (ta.value.trim()) return ta.value; err.textContent = 'Pega un PGN o elige un archivo.'; return undefined; }, 'main']]); if (!t) return;
    const gs = I.splitPgn(t); if (gs.length < 2) return X.sheet.open(t, 'pgn');
    const wd = x => flat(x).split(/[^a-z0-9]+/).filter(z => z.length > 2); let mine = new Set([...wd(own()), ...wd(cfg().liuser || L.account() || ''), ...wd(cfg().ccuser || '')]); const hit = x => wd(x).filter(z => mine.has(z)).length, un = () => gs.filter(g => hit(g.h.White) === hit(g.h.Black)).length;
    if (un() > gs.length / 2) { const n = new Map(); for (const g of gs) for (const x of [g.h.White, g.h.Black]) if (x) n.set(x, (n.get(x) || 0) + 1); const top = [...n].sort((a, b) => b[1] - a[1]).slice(0, 12), r = await form('¿Quién eres tú?', [{ k: 'n', t: 'Tu nombre en estas partidas', opts: top.map(([x, c]) => [x, `${x} (${c})`]) }], 'Importar'); if (!r) return; mine = new Set(wd(r.n)); }
    const rs = []; let bad = 0; for (const { h, body } of gs) { try { const m = I.mainline(body, h.FEN); if (m.moves.length < 10) { bad++; continue; } const on = /lichess\.org|chess\.com/i.test(h.Site || ''), d = (h.Date || h.UTCDate || '').match(/^(\d{4})\.(\d\d)\.(\d\d)$/), el0 = x => +x || null; rs.push({ id: newId('p-'), source: 'propia', kind: on ? 'online' : 'lenta', played_at: d ? `${d[1]}-${d[2]}-${d[3]}T12:00:00Z` : null, white: h.White || 'Rival', black: h.Black || 'Rival', white_elo: el0(h.WhiteElo), black_elo: el0(h.BlackElo), color: hit(h.Black) > hit(h.White) ? 'b' : 'w', result: /^(1-0|0-1|1\/2-1\/2)$/.test(h.Result || '') ? h.Result : null, tc: h.TimeControl || null, event: h.Event && h.Event !== '?' ? h.Event : null, round: on ? null : I.roundOf(h.Round), opening: h.Opening && h.Opening !== '?' ? h.Opening : null, url: null, fen: h.FEN || null, moves: m.moves.join(' '), clocks: m.clocks, mt: I.withNotes(body, h.FEN) }); } catch { bad++; } }
    try { const n = await pg.importRows(rs, 'sumar'); toast(pg.told(n, pg.dups, bad)); $('gm').textContent = pg.told(n, pg.dups, bad); } catch (e) { console.error(e); toast('No se han podido guardar.'); }
  }
  pg.told = (n, d, bad) => `${n} ${n === 1 ? 'partida nueva' : 'partidas nuevas'}` + (d ? `, ${d} ya ${d === 1 ? 'estaba' : 'estaban'}` : '') + (bad ? `, ${bad} sin leer` : '') + '.';

  /* ---- una partida ---- */
  pg.open = (id, ply, tab) => { const g = games.find(x => x.id === id); if (g) return X.ana.game(g, ply, tab); };
  /* Cabecera del visor: resultado, jugadores con Elo y, debajo, si es online, torneo y fecha */
  pg.head = g => { const res = el('b', { className: 'rs r' + mine(g) + (g.result === '1/2-1/2' ? ' ta' : ''), textContent: g.result || '–', title: g.result ? '' : 'Sin resultado: toca para ponerlo' }), l = nameLine(g); l.querySelectorAll(':scope > span:not(.gu)').forEach((x, i) => { if (!(i ? g.black_elo : g.white_elo)) x.append(el('span', { className: 'el no', textContent: ' (Elo)' })); }); const ev = g.kind === 'lenta' ? evName(g) || 'Presencial' : ['Online', g.event, g.tc].filter(Boolean).join(' ') ; return el('span', { className: 'ghd' }, res, l, el('span', { className: 'gmt' }, icon(g), ` ${ev}${g.round ? ' · Ronda ' + g.round : ''} · ${date(g)}`, el('span', { className: 'pen', innerHTML: '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M3 13l.7-3L11 2.7l2.3 2.3L6 12.3z"/></svg>' }))); };
  /* La partida ha cambiado de jugadas o de datos */
  pg.replaced = (g, d) => { Object.assign(g, d); if (d.analysis !== undefined) g.cps = d.analysis?.e.map(x => x[0]) || null; delete g.analysis; delete g._d; delete g._h; delete g._b; order(); };
  const open = g => X.ana.game(g); pg.nameLine = nameLine; pg.fit = fit; pg.chips = chips; pg.val = val; pg.devLabel = devLabel; pg.tip = tip;
  pg.about = g => [g.result || 'sin resultado', date(g), g.event, g.tc, g.opening].filter(Boolean).join(' · ');
  /* Corregir, analizar de nuevo o borrar: al tocar los nombres. Devuelve lo que hay que hacer después */
  pg.edit = async g => {
    const ph = g.kind === 'lenta', bad = () => { toast('No se ha podido guardar.'); return null; }, I = {}, uniq = a => [...new Set(a.filter(Boolean))].sort((x, y) => x.localeCompare(y)), dl = (id, a) => el('datalist', { id }, ...a.map(value => el('option', { value }))), f = (k, t, i, v) => { I[k] = i; i.value = v ?? ''; return el('label', { className: 'fld' }, t, i); }, inp = (type = 'text', list) => { const i = el('input', { type }); if (list) i.setAttribute('list', list); if (type === 'number') { i.min = 0; i.max = 3500; } i.autocomplete = 'off'; return i; };
    const res = el('div', { className: 'seg3' }, ...[['1-0', '1-0'], ['1/2-1/2', '½-½'], ['0-1', '0-1'], ['', 'Sin resultado']].map(([r, t]) => { const b = el('button', { type: 'button', textContent: t, onclick: () => { res.v = r; res.querySelectorAll('button').forEach(z => z.setAttribute('aria-pressed', z === b)); } }); b.setAttribute('aria-pressed', (g.result || '') === r); return b; })); res.v = g.result || '';
    const data = ph ? [el('div', { className: 'fld' }, 'Resultado', res), el('div', { className: 'two' }, f('white', 'Blancas', inp('text', 'dlj'), g.white), f('white_elo', 'Elo', inp('number'), g.white_elo)), el('div', { className: 'two' }, f('black', 'Negras', inp('text', 'dlj'), g.black), f('black_elo', 'Elo', inp('number'), g.black_elo)), el('div', { className: 'two' }, f('event', 'Torneo', inp('text', 'dlt'), evName(g)), f('round', 'Ronda', inp('text'), g.round)), f('d', 'Fecha', inp('date'), (g.played_at || '').slice(0, 10)), dl('dlj', uniq(games.filter(x => x.kind === 'lenta').flatMap(x => [x.white, x.black]))), dl('dlt', uniq(games.map(evName)))] : [];
    const more = [ph && ['Corregir jugadas', 'mov'], ['Cambiar mi color', 'col'], g.status === 'analizada' && ['Analizar de nuevo', 'run'], g.url && ['Abrir el original', 'url'], ['Borrar partida', 'del', 'err']].filter(Boolean).map(([t, v, c]) => el('button', { type: 'button', className: 'mi ' + (c || ''), textContent: t, onclick: e => e.target.closest('dialog').end(v) })), v = await sheet(ph ? 'Datos de la partida' : pg.names(g), [...data, ...more], ph ? [['Cancelar', null], ['Guardar', 'data', 'main']] : [], ph ? 'wide' : '');
    if (v === 'run') return 'run'; if (v === 'url') window.open(g.url, '_blank', 'noopener'); if (v === 'mov') { X.sheet.edit(g); return null; }
    if (v === 'col') { const c2 = g.color === 'w' ? 'b' : 'w', d = { color: c2 }, a = g.status === 'analizada' ? await D.getAnalysis(g.id).catch(() => null) : null; if (g.status === 'analizada' && !a) return bad(); if (a) { const h = { ...g, color: c2 }, P = positions(h), r = summarize(h, a.e, P); d.summary = r.summary; d.errors = typeAll(h, P, r.errors, a.e, a.pv); } return D.updateGame(g.id, d).then(() => { if (a) D.dropGameExercises(g.id).then(() => X.newExercises(g.id, [])).catch(() => {}); Object.assign(g, d); delete g._d; IX = null; return 'open'; }).catch(bad); }
    if (v === 'data') { const x = k => I[k].value.trim(), d = { white: x('white') || 'Rival', black: x('black') || 'Rival', white_elo: +x('white_elo') || null, black_elo: +x('black_elo') || null, result: res.v || null, event: x('event') || (evName(g) ? null : g.event), round: x('round') || null, played_at: x('d') ? ((g.played_at || '').slice(0, 10) === x('d') ? g.played_at : x('d') + 'T12:00:00Z') : null }, was = Object.fromEntries(Object.keys(d).map(k => [k, g[k] ?? null])); if (JSON.stringify(d) === JSON.stringify(was)) return null; return D.updateGame(g.id, d).then(() => { pg.replaced(g, d); toast('Guardado'); return { undo: async () => { await D.updateGame(g.id, was); pg.replaced(g, was); toast('Deshecho'); } }; }).catch(bad); }
    if (v === 'del' && await confirmar('Borrar partida', `Se borra ${pg.names(g)} con su análisis, tus notas y sus ejercicios. No se puede deshacer.`, 'Borrar')) return D.deleteGame(g.id).then(() => { games = games.filter(x => x !== g); IX = null; X.newExercises(g.id, []); return 'gone'; }).catch(bad);
    return null;
  };
  return pg;
}
