// Partidas: carga, análisis en el ordenador, lista, visor y cruce con el repertorio.
import { Chess } from './chess.js';
import { START, answers, keysOf, say, seq, plyOf, evalText, evalWord } from './core.js';
import * as I from './importa.js';
import { analyse, positions, signs, win, SIGN, SIGNW } from './analiza.js';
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
      const r = M.get(ks[i]); if (!r) { if (last && last.i < i - 6) break; continue; } if (!r.mv.size) { last = { t: 'final', ply: i, r }; continue; }
      if (r.mv.has(mv[i])) { last = { t: 'final', ply: i + 1, r }; continue; }
      if (i === 0) return g._d = { t: 'no', ply: 0 };
      return g._d = { t: (i % 2 === 0) === (g.color === 'w') ? 'yo' : 'rival', ply: i, r, u: mv[i], k: ks[i] };
    }
    return g._d = last && last.ply > 1 ? last : { t: 'no' };
  };
  const mvNo = p => Math.floor(p / 2) + 1;
  const devText = d => ({ yo: `Te desviaste en la ${mvNo(d.ply)}`, rival: `Novedad del rival en la ${mvNo(d.ply)}`, final: `Repertorio hasta la ${mvNo(Math.max(0, d.ply - 1))}`, no: 'Fuera del repertorio' })[d.t];

  /* ---- carga ---- */
  pg.sync = async quiet => {
    if (busy) return; busy = true; $('gload').disabled = true; const c = cfg(), G = c.g ||= {}, msg = t => { if (!quiet || games.length === 0) $('gm').textContent = t; }, have = new Map(games.map(g => [g.id, g])); let added = 0; const errs = [];
    const add = async rows => { const nw = rows.filter(r => { const o = have.get(r.id); return !o || o.moves !== r.moves || (o.result !== r.result && r.result); }); if (!nw.length) return; const send = nw.map(r => ({ ...r, status: have.get(r.id)?.moves === r.moves ? have.get(r.id).status : 'pendiente' })); for (let i = 0; i < send.length; i += 100) await D.saveGames(send.slice(i, i + 100)); for (const r of send) { const o = have.get(r.id); if (o) Object.assign(o, r, { _d: undefined }); else { games.push(r); have.set(r.id, r); added++; } } };
    const from = () => { const d = new Date(); d.setMonth(d.getMonth() - (c.gmonths || 3)); return +d; };
    if (L.account()) {
      try { msg('Buscando partidas lentas en tus estudios…'); G.st ||= {}; const min = c.gyear || 2024; for (const s of (await L.listStudies()).filter(s => /^\s*(19|20)\d\d\s*$/.test(s.name) && +s.name >= min && G.st[s.id] !== s.updatedAt)) { msg('Cargando el estudio ' + s.name + '…'); await add(I.fromStudy(await L.studyPgn(s.id, true))); G.st[s.id] = s.updatedAt; } } catch (e) { errs.push('Estudios: ' + e.message); }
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
      if (halt.stop) break; const tag = `${n + 1} de ${todo.length}: ${g.white} – ${g.black}`; $('gm').textContent = 'Analizando ' + tag;
      try {
        const r = await analyse(g, () => halt.stop, f => { $('gm').textContent = `Analizando ${tag} (${Math.round(f * 100)} %)` + (n ? `. Quedan unos ${Math.max(1, Math.round((Date.now() - t0) / n * (todo.length - n) / 60000))} min` : ''); }); if (!r) break;
        await D.dropGameExercises(g.id); if (r.exercises.length) await D.saveExercises(r.exercises); await D.updateGame(g.id, { status: 'analizada', summary: r.summary, errors: r.errors, analysis: r.analysis, analysed_at: new Date().toISOString() });
        Object.assign(g, { status: 'analizada', summary: r.summary, errors: r.errors }); X.newExercises(g.id, r.exercises); ex += r.exercises.length; n++; if (!$('par').hidden && !openG) rows();
      } catch (e) { console.error(e); if (++err > 2) { $('gm').textContent = 'El análisis ha fallado: ' + (e.message || 'error del motor') + '.'; break; } }
    }
    const stop = halt.stop; halt = null; awake(false); $('gan').hidden = false; $('gstop').hidden = true; if (err <= 2) $('gm').textContent = `${stop ? 'Parado. ' : ''}${n} ${n === 1 ? 'partida analizada' : 'partidas analizadas'}, ${ex} ejercicios nuevos.`; if (!$('par').hidden && !openG) pg.show(); if (openG && list?.includes(openG)) open(openG);
  };

  /* ---- lista ---- */
  const F = { k: 'all', s: 'all' };
  const filtered = () => games.filter(g => (F.k === 'all' || g.kind === F.k) && (F.s === 'all' || (F.s === 'yo' || F.s === 'rival' ? pg.deviation(g).t === F.s : F.s === 'err' ? g.summary?.n[2] > 0 : g.status === F.s)));
  const mine = g => g.result === '1/2-1/2' ? '½' : !g.result ? '·' : (g.result === '1-0') === (g.color === 'w') ? '1' : '0';
  const date = g => g.played_at ? new Date(g.played_at).toLocaleDateString('es', { day: 'numeric', month: 'short', year: '2-digit' }) : 'sin fecha';
  function rows() {
    const f = filtered(), pend = games.filter(g => g.status !== 'analizada').length; $('gc').textContent = games.length ? `${games.length} partidas: ${games.length - pend} analizadas, ${pend} pendientes` : 'Todavía no hay partidas';
    $('gan').textContent = `Analizar pendientes (${f.filter(g => g.status !== 'analizada').length})`; if (isPhone) { $('gan').hidden = true; $('gph').hidden = !pend; }
    $('gl').replaceChildren(...f.slice(0, shown).map(g => {
      const d = pg.deviation(g), n = g.summary?.n, r = mine(g), b = el('button', { className: 'gr' }, el('b', { className: 'rs r' + (r === '1' ? 1 : r === '0' ? 0 : 2), textContent: r }), el('span', {}, el('b', { textContent: g.color === 'w' ? `Blancas contra ${g.black}` : `Negras contra ${g.white}` }), el('span', { className: 'soft', textContent: `${(g.color === 'w' ? g.black_elo : g.white_elo) || 's/e'} · ${date(g)} · ${g.kind === 'lenta' ? g.event || 'Lenta' : g.event + ' ' + (g.tc || '')}` }), el('span', { className: 'soft' + (d.t === 'yo' ? ' err' : ''), textContent: devText(d) })), el('span', { className: 'soft num', style: 'text-align:right' }, n ? `${String(g.summary.acc[0]).replace('.', ',')} %` : 'Pendiente', n ? el('span', { className: n[2] ? 'err' : '', textContent: n[2] + n[1] ? `${n[2] + n[1]} ${n[2] + n[1] === 1 ? 'error' : 'errores'}` : 'sin errores' }) : ''));
      b.onclick = () => open(g); return b;
    }), f.length > shown ? el('button', { textContent: `Ver más (${f.length - shown})`, onclick: () => { shown += 60; rows(); } }) : '');
    if (!f.length && games.length) $('gl').append(el('p', { textContent: 'Ninguna partida con este filtro.' }));
  }
  pg.show = () => { openG = null; $('gview').hidden = true; $('glist').hidden = false; $('ccu').value = cfg().ccuser || ''; $('gmon').value = cfg().gmonths || 3; $('gyr').value = cfg().gyear || 2024; $('gfr').value = cfg().gfreq ?? 1; rows(); };
  $('fk').onchange = e => { F.k = e.target.value; shown = 40; rows(); }; $('fs').onchange = e => { F.s = e.target.value; shown = 40; rows(); };
  $('gload').onclick = () => { cfg().ccuser = $('ccu').value.trim(); X.saveCfg(); if (!cfg().ccuser && !L.account()) { $('gm').textContent = 'Escribe tu usuario de chess.com o conecta Lichess en Cuenta.'; $('gset').open = true; return; } pg.sync(); };
  $('ccu').onchange = () => { cfg().ccuser = $('ccu').value.trim(); X.saveCfg(); };
  for (const [i, k] of [['gmon', 'gmonths'], ['gyr', 'gyear'], ['gfr', 'gfreq']]) $(i).onchange = e => { cfg()[k] = +e.target.value; if (k === 'gyear' && cfg().g) cfg().g.st = {}; X.saveCfg(); };
  $('gan').onclick = () => pg.run(); $('gstop').onclick = () => { if (halt) halt.stop = true; }; $('gback').onclick = () => { pg.show(); };

  /* ---- visor ---- */
  let V = null; pg.open = (id, ply) => { const g = games.find(x => x.id === id); if (g) return X.view('par').then(() => open(g, ply)); };
  async function open(g, ply) {
    openG = g; $('glist').hidden = true; $('gview').hidden = false; board.mount('gb');  const P = positions(g); V = { g, P, at: -9, a: null, sg: null, d: pg.deviation(g) };
    $('gt').textContent = `${g.white} – ${g.black}`; $('gi').textContent = [g.result || 'sin resultado', date(g), g.event, g.tc, g.opening].filter(Boolean).join(' · '); $('gu').href = g.url || '#'; $('gu').hidden = !g.url;
    $('gan1').hidden = isPhone; $('gan1').textContent = g.status === 'analizada' ? 'Analizar de nuevo' : 'Analizar'; $('gcol').textContent = g.color === 'w' ? 'Llevabas blancas' : 'Llevabas negras';
    const start = ply ?? (V.d.t === 'yo' || V.d.t === 'rival' ? V.d.ply : 0); go(start); moves();
    if (g.status === 'analizada') { const a = await D.getAnalysis(g.id).catch(() => null); if (openG !== g || !a) return; V.a = a; V.sg = signs(a.e, P.info); moves(); graph(); { const i = V.at; V.at = -9; go(i); } }
    else $('gg').replaceChildren(el('p', { className: 'soft', textContent: isPhone ? 'Pendiente de analizar desde el ordenador.' : 'Pendiente de analizar.' }));
  }
  function moves() {
    $('gmv').replaceChildren(...V.P.info.map((m, i) => { const s = V.sg?.[i].g, b = el('button', { textContent: (i % 2 === 0 ? mvNo(i) + '. ' : '') + say(m.san) + (s ? SIGN[s] : ''), onclick: () => go(i + 1) }); b.className = (s === 4 || s === 2 ? 'x' : s === 6 ? 'd' : s ? 'v' : '') + ((V.d.t === 'yo' || V.d.t === 'rival') && V.d.ply === i ? ' dv' : ''); b.dataset.i = i + 1; return b; }));
  }
  function graph() {
    const e = V.a.e, n = e.length - 1, y = i => (100 - win(e[i][0])) * .8, pts = e.map((_, i) => `${i / n * 300},${y(i).toFixed(1)}`).join(' ');
    $('gg').innerHTML = `<svg viewBox="0 0 300 80" preserveAspectRatio="none" role="img" aria-label="Valoración a lo largo de la partida"><rect width="300" height="80" fill="var(--gk)"/><polygon points="0,80 ${pts} 300,80" fill="var(--gw)"/><line x1="0" x2="300" y1="40" y2="40" stroke="var(--soft)" stroke-width=".5"/>${V.sg.map((s, i) => s.g === 4 || s.g === 2 ? `<rect x="${(i + 1) / n * 300 - 1.2}" y="0" width="2.4" height="80" fill="var(--hit)" opacity="${V.P.info[i].t === V.g.color ? .9 : .25}"/>` : '').join('')}<line id="gc1" y1="0" y2="80" stroke="var(--ok)" stroke-width="1.6"/></svg>`;
    $('gg').firstChild.onclick = ev => { const r = ev.currentTarget.getBoundingClientRect(); go(Math.round((ev.clientX - r.left) / r.width * n)); };
  }
  const line = (fen, us) => { const c = new Chess(fen), o = []; try { for (const u of us) o.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch {} return seq(o, plyOf(fen)); };
  function go(i) {
    const { P, a, sg, g, d } = V, n = P.info.length; i = Math.max(0, Math.min(n, i)); const step = i === V.at + 1; V.at = i;
    if (step) board.play(P.info[i - 1].u); else board.set(P.fens[i], g.color === 'b', i ? P.info[i - 1].u : null);
    const m = P.info[i - 1], s = m && sg?.[i - 1], out = [];
    $('gev').textContent = a ? `${evalText(a.e[i][0])}, ${evalWord(a.e[i][0])}` : m ? seq([m.san], i - 1) : 'Posición inicial';
    if (s?.g) out.push(el('p', {}, el('b', { className: [2, 4, 6].includes(s.g) ? 'err' : 'good', textContent: SIGNW[s.g] + ': ' + seq([m.san], i - 1) + SIGN[s.g] }), [2, 4, 6].includes(s.g) ? `. Pasa de ${evalText(a.e[i - 1][0])} a ${evalText(a.e[i][0])}. Mejor: ${line(P.fens[i - 1], (a.pv[i - 1] || a.e[i - 1][1]).split(' ').slice(0, 6))}.` : s.g === 7 ? '. Era la única que mantenía la posición.' : '.'));
    if ([2, 4, 6].includes(s?.g) && a.pv[i]) out.push(el('p', { textContent: 'Ahora el castigo es: ' + line(P.fens[i], a.pv[i].split(' ').slice(0, 5)) + '.' }));
    if (a?.notes?.[i - 1]) out.push(el('p', { className: 'coach', textContent: a.notes[i - 1] }));
    if ((d.t === 'yo' || d.t === 'rival') && (i === d.ply || i === d.ply + 1)) { const w = [...(d.t === 'yo' ? d.r.main : d.r.mv)].slice(0, 5).map(u => line(P.fens[d.ply], [u])).join(' o '); out.push(el('p', { className: 'dvb' }, d.t === 'yo' ? `Aquí te sales de tu repertorio: jugaste ${seq([P.info[d.ply].san], d.ply)} y tenías ${w}.` : `Tu rival juega ${seq([P.info[d.ply].san], d.ply)}, que no está en tu repertorio. Tienes preparado ${w}.`, ' ', el('span', { className: 'soft', textContent: `${X.title(d.r.s)} · ${d.r.ch.name}` }))); }
    if (d.t === 'final' && i === d.ply) out.push(el('p', { className: 'dvb', textContent: 'Hasta aquí llega tu repertorio.' }));
    $('gn').replaceChildren(...out); const nb = a && i < n ? P.info[i] : null; board.arrow(nb && [2, 4, 6].includes(sg[i].g) && nb.t === g.color ? a.e[i][1] : null);
    $('gmv').querySelectorAll('.on').forEach(x => x.classList.remove('on')); const b = $('gmv').querySelector(`[data-i="${i}"]`); if (b) { b.classList.add('on'); const M = $('gsc'); M.scrollTop = out.length ? 0 : Math.max(0, $('gmv').offsetTop + b.offsetTop - 50); }
    const c1 = document.getElementById('gc1'); if (c1) c1.setAttribute('x1', i / n * 300), c1.setAttribute('x2', i / n * 300); $('gp').disabled = !i; $('gx').disabled = i === n;
  }
  $('gp').onclick = () => go(V.at - 1); $('gx').onclick = () => go(V.at + 1); $('ge').onclick = () => { if (!V.sg) return; const l = V.sg.map((s, i) => (s.g === 4 || s.g === 2) && V.P.info[i].t === V.g.color ? i : -1).filter(i => i >= 0); if (!l.length) { $('gev').textContent = 'No hay errores tuyos en esta partida.'; return; } go(l.find(i => i > V.at) ?? l[0]); };
  $('gan1').onclick = () => pg.run([openG]); $('gcol').onclick = async () => { const g = openG; g.color = g.color === 'w' ? 'b' : 'w'; delete g._d; const u = { color: g.color }; if (g.status === 'analizada') { g.status = u.status = 'pendiente'; g.summary = g.errors = u.summary = u.errors = null; } await D.updateGame(g.id, u); open(g, 0); };
  document.addEventListener('keydown', e => { if ($('par').hidden || !openG || e.target.closest?.('select,input')) return; if (e.key === 'ArrowLeft') go(V.at - 1); if (e.key === 'ArrowRight') go(V.at + 1); });
  return pg;
}
