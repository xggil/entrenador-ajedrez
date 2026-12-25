// Partidas: carga, análisis en el ordenador, lista, visor y cruce con el repertorio.
import { Chess } from './chess.js';
import { START, answers, keysOf, say, seq, plyOf, evalText } from './core.js';
import * as I from './importa.js';
import { analyse, positions, signs, summarize, win, SIGN, SIGNW } from './analiza.js';
import { explain } from './causas.js';
export const isPhone = matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 700;

export function initGames(X) {
  const { $, el, D, L, board } = X, pg = {}; let games = [], halt = null, shown = 40, openG = null, book = null, busy = false;
  const cfg = () => X.cfg(); pg.list = () => games;
  pg.load = async () => { games = (await D.loadGames()).sort((a, b) => (b.played_at || '').localeCompare(a.played_at || '')); };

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
    if (busy) return; busy = true; $('gload').disabled = true; const c = cfg(), G = c.g ||= {}, msg = t => { if (!quiet || games.length === 0) $('gm').textContent = t; }, have = new Map(games.map(g => [g.id, g])); let added = 0; const errs = [];
    const add = async rows => { const nw = rows.filter(r => { const o = have.get(r.id); return !o || o.moves !== r.moves || (o.result !== r.result && r.result); }); if (!nw.length) return; const send = nw.map(r => ({ ...r, status: have.get(r.id)?.moves === r.moves ? have.get(r.id).status : 'pendiente' })); for (let i = 0; i < send.length; i += 100) await D.saveGames(send.slice(i, i + 100)); for (const r of send) { const o = have.get(r.id); if (o) Object.assign(o, r, { _d: undefined }); else { games.push(r); have.set(r.id, r); added++; } } };
    const from = () => { const d = new Date(); d.setMonth(d.getMonth() - (c.gmonths || 3)); return +d; };
    if (L.account()) {
      try { msg('Buscando partidas presenciales en tus estudios…'); G.st ||= {}; const min = c.gyear || 2024; for (const s of (await L.listStudies()).filter(s => /^\s*(19|20)\d\d\s*$/.test(s.name) && +s.name >= min && G.st[s.id] !== s.updatedAt)) { msg('Cargando el estudio ' + s.name + '…'); await add(I.fromStudy(await L.studyPgn(s.id, true))); G.st[s.id] = s.updatedAt; } } catch (e) { errs.push('Estudios: ' + e.message); }
      if (c.gli !== 0) try { msg('Cargando partidas de Lichess…'); const t0 = G.li && G.lim === c.gmonths ? G.li : from(), t = Date.now(); await I.getLichess(L.account(), t0, add); G.li = t - 36e5; } catch (e) { errs.push('Lichess: ' + e.message); }
    }
    if (c.ccuser) try { msg('Cargando partidas de chess.com…'); const t0 = G.cc && G.ccm === c.gmonths && G.ccu === c.ccuser ? G.cc : from(), t = Date.now(); await I.getChesscom(c.ccuser, t0, async (r, m) => { msg('chess.com ' + m + '…'); await add(r); }); G.cc = t - 36e5; G.ccu = c.ccuser; G.ccm = c.gmonths; } catch (e) { errs.push('chess.com: ' + e.message); }
    G.lim = c.gmonths; G.at = Date.now(); X.saveCfg(); games.sort((a, b) => (b.played_at || '').localeCompare(a.played_at || ''));
    busy = false; $('gload').disabled = false; const p = games.filter(g => g.status !== 'analizada').length;
    if (!quiet || added || errs.length) $('gm').textContent = (added ? `${added} partidas nuevas. ` : 'No hay partidas nuevas. ') + (p ? `${p} pendientes de analizar.` : '') + (errs.length ? ' ' + errs.join(' ') : '');
    if (!$('par').hidden && !openG) pg.show();
  };
  /* al abrir la app: según la frecuencia elegida */
  pg.auto = () => { const d = cfg().gfreq ?? 1; if (d && (L.account() || cfg().ccuser) && Date.now() - (cfg().g?.at || 0) > d * 864e5) pg.sync(true); };

  /* Chrome frena las pestañas tapadas; un tono inaudible mientras se analiza lo evita (sale el icono del altavoz) */
  let ac = null; const awake = on => { try { if (on) { ac = new AudioContext(); const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 25; g.gain.value = .004; o.connect(g).connect(ac.destination); o.start(); ac.resume(); } else { ac?.close(); ac = null; } } catch {} };
  /* ---- análisis ---- */
  pg.run = async list => {
    if (halt) return; const todo = list || filtered().filter(g => g.status !== 'analizada').sort((a, b) => (a.kind === 'online') - (b.kind === 'online') || (b.played_at || '').localeCompare(a.played_at || ''));
    if (!todo.length) { $('gm').textContent = 'No hay partidas pendientes con este filtro.'; return; }
    halt = { stop: false }; awake(true); $('gan').hidden = true; $('gstop').hidden = false; const t0 = Date.now(); let n = 0, err = 0, ex = 0;
    for (const g of todo) {
      if (halt.stop) break; const tag = `${n + 1} de ${todo.length}: ${pg.names(g)}`; $('gm').textContent = 'Analizando ' + tag;
      try {
        const r = await analyse(g, () => halt.stop, f => { $('gm').textContent = `Analizando ${tag} (${Math.round(f * 100)} %)` + (n ? `. Quedan unos ${Math.max(1, Math.round((Date.now() - t0) / n * (todo.length - n) / 60000))} min` : ''); }); if (!r) break;
        await D.dropGameExercises(g.id); if (r.exercises.length) await D.saveExercises(r.exercises); await D.updateGame(g.id, { status: 'analizada', summary: r.summary, errors: r.errors, analysis: r.analysis, analysed_at: new Date().toISOString() });
        Object.assign(g, { status: 'analizada', summary: r.summary, errors: r.errors, cps: r.analysis.e.map(x => x[0]) }); X.newExercises(g.id, r.exercises); ex += r.exercises.length; n++; if (!$('par').hidden && !openG) rows();
      } catch (e) { console.error(e); if (++err > 2) { $('gm').textContent = 'El análisis ha fallado: ' + (e.message || 'error del motor') + '.'; break; } }
    }
    const stop = halt.stop; halt = null; awake(false); $('gan').hidden = false; $('gstop').hidden = true; if (err <= 2) $('gm').textContent = `${stop ? 'Parado. ' : ''}${n} ${n === 1 ? 'partida analizada' : 'partidas analizadas'}, ${ex} ejercicios nuevos.`; if (!$('par').hidden && !openG) pg.show(); if (openG && list?.includes(openG)) open(openG);
  };

  /* ---- lista ---- */
  const F = { k: 'all', s: 'all' };
  const filtered = () => games.filter(g => (F.k === 'all' || g.kind === F.k) && (F.s === 'all' || (DEV[F.s] ? pg.deviation(g).t === F.s : F.s === 'err' ? g.summary?.n[2] > 0 : g.status === F.s)));
  const mine = g => !g.result ? 2 : g.result === '1/2-1/2' || (g.result === '1-0') === (g.color === 'w') ? 1 : 0;
  const date = g => g.played_at ? new Date(g.played_at).toLocaleDateString('es', { day: 'numeric', month: 'short', year: '2-digit' }) : 'sin fecha';
  function rows() {
    const f = filtered(), pend = games.filter(g => g.status !== 'analizada').length; $('gc').textContent = games.length ? `${games.length} partidas: ${games.length - pend} analizadas, ${pend} pendientes` : 'Todavía no hay partidas';
    $('gan').textContent = `Analizar pendientes (${f.filter(g => g.status !== 'analizada').length})`; if (isPhone) { $('gan').hidden = true; $('gph').hidden = !pend; }
    $('gl').replaceChildren(...f.slice(0, shown).map(g => {
      const meta = el('span', { className: 'soft mt' }, icon(g), ` ${date(g)} · ${g.kind === 'lenta' ? (/^\d{4}$/.test(g.event || '') ? '' : g.event) || 'Presencial' : g.event + ' ' + (g.tc || '')}`), b = el('div', { className: 'gr', role: 'button', tabIndex: 0 },
        el('b', { className: 'rs r' + mine(g) + (g.result === '1/2-1/2' ? ' ta' : ''), textContent: g.result || '–', title: g.result ? '' : 'Sin resultado' }), nameLine(g), meta, devLabel(g) || el('span', { className: 'dev' }), g.summary ? chips(g) : el('span', { className: 'chips soft', textContent: 'Pendiente' }), g.summary?.acc[0] != null ? accBar(g) : el('span', { className: 'acc' }));
      b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(g); } };
      b.onclick = () => open(g); return b;
    }), f.length > shown ? el('button', { textContent: `Ver más (${f.length - shown})`, onclick: () => { shown += 60; rows(); } }) : '');
    fit($('gl')); if (!f.length && games.length) $('gl').append(el('p', { textContent: 'Ninguna partida con este filtro.' }));
  }
  pg.show = () => { openG = null; $('gview').hidden = true; $('glist').hidden = false; $('ccu').value = cfg().ccuser || ''; $('gmon').value = cfg().gmonths || 3; $('gyr').value = cfg().gyear || 2024; $('gfr').value = cfg().gfreq ?? 1; rows(); };
  $('fk').onchange = e => { F.k = e.target.value; shown = 40; rows(); }; $('fs').onchange = e => { F.s = e.target.value; shown = 40; rows(); };
  $('gload').onclick = () => { cfg().ccuser = $('ccu').value.trim(); X.saveCfg(); if (!cfg().ccuser && !L.account()) { $('gm').textContent = 'Escribe tu usuario de chess.com o conecta Lichess en Cuenta.'; $('gset').open = true; return; } pg.sync(); };
  $('ccu').onchange = () => { cfg().ccuser = $('ccu').value.trim(); X.saveCfg(); };
  for (const [i, k] of [['gmon', 'gmonths'], ['gyr', 'gyear'], ['gfr', 'gfreq']]) $(i).onchange = e => { cfg()[k] = +e.target.value; if (k === 'gyear' && cfg().g) cfg().g.st = {}; X.saveCfg(); };
  $('gan').onclick = () => pg.run(); $('gstop').onclick = () => { if (halt) halt.stop = true; }; $('gback').onclick = () => { pg.show(); };

  /* ---- visor ---- */
  let V = null; pg.open = (id, ply) => { const g = games.find(x => x.id === id); if (g) return X.view('par').then(() => open(g, ply)); };
  const BADS = [2, 4, 6];
  async function open(g, ply) {
    openG = g; $('glist').hidden = true; $('gview').hidden = false; board.mount('gb'); const P = positions(g); V = { g, P, at: -9, a: null, sg: null, d: pg.deviation(g), er: [], k: -1 };
    $('gt').replaceChildren(nameLine(g)); fit($('gt')); $('gi').textContent = [g.result || 'sin resultado', date(g), g.event, g.tc, g.opening].filter(Boolean).join(' · '); $('gu').href = g.url || '#'; $('gu').hidden = !g.url;
    $('gan1').hidden = isPhone; $('gan1').textContent = g.status === 'analizada' ? 'Analizar de nuevo' : 'Analizar'; $('gcol').textContent = g.color === 'w' ? 'Llevabas blancas' : 'Llevabas negras';
    $('gsum').replaceChildren(); $('gg').replaceChildren(); $('gcur').textContent = ''; $('gn').replaceChildren(); $('ge').disabled = $('gep').disabled = true; rep();
    if (g.status !== 'analizada') { go(ply ?? 0); moves(); $('gn').replaceChildren(el('p', { textContent: isPhone ? 'Pendiente de analizar desde el ordenador.' : 'Pendiente de analizar.' })); return; }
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
  $('gan1').onclick = () => pg.run([openG]); $('gcol').onclick = async () => { const g = openG; g.color = g.color === 'w' ? 'b' : 'w'; delete g._d; const u = { color: g.color }; if (g.status === 'analizada') { g.status = u.status = 'pendiente'; g.summary = g.errors = u.summary = u.errors = null; g.cps = null; } await D.updateGame(g.id, u); open(g, 0); };
  document.addEventListener('keydown', e => { if ($('par').hidden || !openG || e.target.closest?.('select,input')) return; if (e.key === 'ArrowLeft') go(V.at - 1); if (e.key === 'ArrowRight') go(V.at + 1); });
  return pg;
}
