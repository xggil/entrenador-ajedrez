// Partidas: carga, análisis en el ordenador, lista, visor y cruce con el repertorio.
import { Chess } from './chess.js?v=36';
import { START, answers, keysOf, say, seq, plyOf, evalText, buildTree, toMt, toPgn, mergeTree, newId } from './core.js?v=36';
import * as I from './importa.js?v=36';
import { analyse, positions, summarize, longer } from './analiza.js?v=36';
import { typeAll } from './errores.js?v=36';
import { menu, form, confirmar, sheet, toast } from './ui.js?v=36';
import { openingOf } from './aperturas.js?v=36';
import { fideRead, fideSync } from './fide.js?v=36';
import * as J from './jugadores.js?v=36';
export const isPhone = matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 700;

export function initGames(X) {
  const { $, el, D, L, board } = X, pg = {}; let games = [], halt = null, shown = 40, book = null, busy = false;
  const cfg = () => X.cfg(); pg.list = () => games;
  pg.load = async () => { games = (await D.loadGames()).sort((a, b) => (b.played_at || '').localeCompare(a.played_at || '')); const n = await D.notedIds().catch(() => new Set()); for (const g of games) g.noted = n.has(g.id); IX = null; };

  /* ---- tus partidas en cada posición ---- */
  let IX = null; const posIndex = () => { if (IX) return IX; IX = new Map(); for (const g of games) { const ks = keysOf(g.fen, g.moves.split(' ').slice(0, 60)), seen = new Set(); ks.forEach((k, i) => { if (seen.has(k)) return; seen.add(k); const a = IX.get(k); if (a) a.push([g, i]); else IX.set(k, [[g, i]]); }); } return IX; };
  /* Apertura y subapertura por las posiciones, con el árbol fijo */
  pg.eco = g => g._e ||= openingOf(g.moves.split(' '), g.fen); pg.opName = g => { const n = pg.eco(g); return n.f + (n.v === 'General' ? '' : ': ' + n.v); };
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
      if (ch.fen) continue; const side = X.sideOf(ch), M = book[side], st = [X.treeOf(ch)];
      while (st.length) { const n = st.pop(); let r = M.get(n.k); if (!r) M.set(n.k, r = { mv: new Set(), main: new Set(), s, ch, n }); if (n.t === side) { const a = answers(n); if (a.main) { r.main.add(a.main.u); for (const x of [a.main, ...a.alts]) r.mv.add(x.u); } } else for (const x of n.ch) r.mv.add(x.u); st.push(...n.ch); }
    }
    return book;
  }
  pg.bookChanged = () => { book = null; for (const g of games) { delete g._d; delete g._ds; } };
  /* Hasta qué jugada cuenta el repertorio */
  pg.lim = () => (+cfg().nlim || 15) * 2;
  /* t: rival = Novedad (el repertorio no lo cubre o se acaba) | yo = Olvido (estaba y jugaste otra) | final = Teórico (llegas a la jugada límite, o acaba la partida, sin salirte) | no.
     ply: la jugada que manda (la de la salida, o la última del repertorio). k y r: la posición del repertorio antes de esa jugada */
  pg.deviation = g => {
    if (g._d) return g._d; if (g.fen || !g.moves) return g._d = { t: 'no' }; const M = index()[g.color], mv = g.moves.split(' '), ks = keysOf(null, mv.slice(0, 80)), lim = pg.lim(); if (!M.size) return g._d = { t: 'rival', ply: 0, last: -1, r: null, u: mv[0], k: ks[0] };
    let last = -1; for (let i = 0; i < ks.length - 1; i++) {
      const r = M.get(ks[i]); if (!r) continue; if (r.mv.has(mv[i])) { last = i; continue; }
      /* por otro orden de jugadas puede volver al repertorio */
      let back = 0; for (let j = i + 1; j <= i + 8 && j < ks.length; j++) if (M.get(ks[j])) { back = j; break; } if (back) { i = back - 1; last = i; continue; }
      if (i >= lim) break; return g._d = { t: r.mv.size && (i % 2 === 0) === (g.color === 'w') ? 'yo' : 'rival', ply: i, last, r, u: mv[i], k: ks[i] };
    }
    if (last < 0) return g._d = { t: 'no' }; const p = Math.min(last, lim - 1); return g._d = { t: 'final', ply: last, mark: p, last, r: M.get(ks[p]) || M.get(ks[last]) || null, u: mv[p], k: ks[p] };
  };
  /* Lo que tenías en el repertorio en esa posición */
  pg.had = g => { const d = pg.deviation(g); if (d.t !== 'yo') return ''; const c = new Chess(); g.moves.split(' ').slice(0, d.ply).forEach(u => c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })); return [...d.r.main].map(u => { const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); c.undo(); return tight(m.san, d.ply); }).join(' o '); };
  /* Partidas que pasaron por una línea del repertorio: [{g, deep, d}], primero donde te saliste tú */
  pg.onLine = (path, side, fen) => { const P = new Map(path.map((n, i) => [n.k, i])), M = new Map(), I = posIndex(), min = Math.min(6, Math.ceil(path.length * .4)); for (let i = path.length - 1; i >= min; i--) for (const [g] of I.get(path[i].k) || []) if (g.color === side && !M.has(g)) M.set(g, i); return [...M].map(([g, deep]) => { const d = pg.deviation(g), on = d.k != null && P.has(d.k) && d.t !== 'final'; return { g, deep, d: on ? d : null }; }).sort((a, b) => (b.d?.t === 'yo') - (a.d?.t === 'yo') || b.deep - a.deep || (b.g.played_at || '').localeCompare(a.g.played_at || '')); };
  const mvNo = p => Math.floor(p / 2) + 1, tight = (san, p) => mvNo(p) + (p % 2 ? '...' : '.') + say(san);
  const DEV = { yo: ['Olvido', 'dy', 'O'], rival: ['Novedad', 'dr', 'N'], final: ['Teórico', 'df', 'T'] }; pg.DEV = DEV;
  /* Etiqueta de repertorio: palabra, jugada y valoración tras jugarla */
  const devSan = g => { if (g._ds) return g._ds; const d = pg.deviation(g), p = d.t === 'final' ? d.ply : d.ply, c = new Chess(); let m; g.moves.split(' ').slice(0, p + 1).forEach(u => { m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); }); return g._ds = tight(m.san, p); }; pg.devSan = devSan;
  function devLabel(g, small) {
    const d = pg.deviation(g), T = DEV[d.t]; if (!T) return null; const had = pg.had(g), t = `${T[0]}: ${d.t === 'yo' ? `jugaste ${devSan(g)}, tenías ${had}` : d.t === 'rival' ? `${devSan(g)} no está en tu repertorio` : `sigues tu repertorio hasta ${devSan(g)}`}`;
    return el(small ? 'span' : 'button', { className: 'dev', title: t }, el('b', { className: T[1], textContent: small ? T[2] : T[0] }), ' ' + devSan(g));
  }
  /* Verde a tu favor, rojo en contra, gris si está igualado */
  const val = (cp, color) => { const x = color === 'w' ? cp : -cp; return el('span', { className: 'vl ' + (x > 20 ? 'vg' : x < -20 ? 'vb' : 'v0'), textContent: Math.abs(cp) === 10000 ? 'mate' : evalText(cp) }); };

  /* ---- nombres ---- */
  const norm = s => { const m = (s || '').replace(/\s+/g, ' ').trim().match(/^([^,]+),\s*(.+)$/); return m ? m[2] + ' ' + m[1] : (s || '').trim(); };
  const own = () => [cfg().nombre, cfg().apellido].filter(Boolean).join(' ').trim(), short = s => { const w = s.split(' '); return w.length > 1 ? w[0][0] + '. ' + w.slice(1).join(' ') : s; };
  pg.player = (g, c) => { const w = norm(c === 'w' ? g.white : g.black); return (c === g.color && own() && (g.kind === 'online' || !w || /^yo$/i.test(w) || isMe(w) || !isMe(norm(c === 'w' ? g.black : g.white))) ? own() : w) || 'Rival'; };
  pg.names = g => pg.player(g, 'w') + ' - ' + pg.player(g, 'b');
  /* ID FIDE de cada jugador; el tuyo, el de Cuenta. Sale al pasar por encima del nombre */
  pg.fid = (g, c) => g.kind !== 'lenta' ? null : (c === 'w' ? g.white_fid : g.black_fid) || (c === g.color && +cfg().fide) || null;
  { let on = null; document.addEventListener('mouseover', e => { const x = e.target.closest?.('.nm'); if (x === on) return; if (on) document.querySelector('.tip')?.remove(); on = x; if (x?.ariaDescription) tip(x, x.ariaDescription, 6e4); }); }
  function nameLine(g) {
    const one = c => { const n = pg.player(g, c), e = c === 'w' ? g.white_elo : g.black_elo; return el('span', { className: c === g.color ? 'me' : 'ri' }, el('span', { className: 'nm', textContent: n, ...(pg.fid(g, c) ? { ariaDescription: 'FIDE ID ' + pg.fid(g, c) } : {}) }), e ? el('span', { className: 'el', textContent: ` (${e})` }) : ''); };
    return el('span', { className: 'nl' }, one('w'), el('span', { className: 'gu', textContent: ' - ' }), one('b'));
  }
  /* En una sola línea: si no cabe, inicial del nombre; si aún no cabe, se recorta el rival */
  function fit(root) { const L = [...root.querySelectorAll('.nl')], over = L.filter(l => [...l.querySelectorAll('.nm')].some(x => x.scrollWidth > x.clientWidth + 1) || l.scrollWidth > l.clientWidth + 1); for (const l of over) for (const n of l.querySelectorAll('.nm')) n.textContent = short(n.textContent); }

  /* ---- recuento y precisión ---- */
  const KIND = [['cg', 'buena', 'buenas'], ['cd', 'dudosa', 'dudosas'], ['cm', 'mala', 'malas'], ['cx', 'muy mala', 'muy malas']];
  function chips(g) {
    const v = [g.summary.good ?? 0, ...g.summary.n], b = el('span', { className: 'chips' });
    v.forEach((n, i) => { const t = `${n} ${KIND[i][n === 1 ? 1 : 2]}`, c = el('span', { className: 'chip ' + KIND[i][0] + (n ? '' : ' z'), textContent: n, title: t, ariaLabel: t }); c.onclick = ev => { ev.stopPropagation(); tip(c, t); }; b.append(c); }); return b;
  }
  let tipT; function tip(at, t, ms = 1800) { document.querySelector('.tip')?.remove(); clearTimeout(tipT); const r = at.getBoundingClientRect(), e = el('div', { className: 'tip', textContent: t }); document.body.append(e); e.style.left = Math.max(6, Math.min(innerWidth - e.offsetWidth - 6, r.x + r.width / 2 - e.offsetWidth / 2)) + 'px'; e.style.top = r.y - e.offsetHeight - 6 + 'px'; tipT = setTimeout(() => e.remove(), ms); }
  pg.accClass = a => a >= 90 ? 'ag' : a >= 80 ? 'ay' : 'ar';
  /* Cuadros: precisión con su color y total de errores en gris */
  /* Puntos: rojo por debajo del 50 %, verde por encima del 55 %, sin redondear */
  pg.ptsClass = v => v < 50 ? 'ar' : v > 55 ? 'ag' : 'ay';
  pg.accSq = a => el('b', { className: 'sq2 ' + (a == null ? 'na' : pg.accClass(a)), textContent: a == null ? '–' : Math.round(a) + ' %', title: a == null ? 'Sin analizar' : `Precisión: ${a.toLocaleString('es', { maximumFractionDigits: 1 })} %` });
  pg.errSq = (n, t, a) => el('b', { className: 'sq2 er' + (n == null ? ' na' : a == null ? '' : ' erc ' + pg.accClass(a)), textContent: n == null ? '–' : typeof n === 'number' ? n.toLocaleString('es', { useGrouping: 'always' }) : n, title: n == null ? 'Sin analizar' : t || `${n} ${n === 1 ? 'error' : 'errores'} en total` });
  const ICON = { lenta: ['Presencial', '<svg viewBox="0 0 16 16"><rect x="1" y="1" width="14" height="14" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M1.5 1.5H8V8H1.5zM8 8h6.5v6.5H8z" fill="currentColor"/></svg>'], online: ['Online', '<svg viewBox="0 0 16 16"><path d="M9.5 0L2.5 9.2h4.3L5.9 16l7.6-9.8H9z" fill="currentColor"/></svg>'] };
  const icon = g => { const e = el('span', { className: 'ic ' + g.kind, title: ICON[g.kind][0], ariaLabel: ICON[g.kind][0] }); e.innerHTML = ICON[g.kind][1]; return e; };
  /* Partidas analizadas con el recuento antiguo: se recalculan una vez, sin motor */
  pg.upgrade = async () => {
    await oldNotes().catch(e => console.error(e));
    const old = games.filter(g => g.status === 'analizada' && g.summary?.v !== 2); if (!old.length) return; let n = 0;
    for (let i = 0; i < old.length; i += 25) {
      const part = old.slice(i, i + 25), A = new Map((await D.getAnalyses(part.map(g => g.id))).map(r => [r.id, r.analysis])), send = [];
      for (const g of part) { const a = A.get(g.id); if (!a) continue; const P = positions(g), r = summarize(g, a.e, P); g.summary = r.summary; g.errors = typeAll(g, P, r.errors, a.e, a.pv, g.errors); send.push(D.updateGame(g.id, { summary: r.summary, errors: r.errors })); n++; await X.wait(0); }
      await Promise.all(send); if (!$('par').hidden) { rows(); $('gm').textContent = `Actualizando el recuento: ${n} de ${old.length}.`; }
    }
    if (!$('par').hidden) $('gm').textContent = '';
  };
  /* Comentario de Javier en la jugada p de la partida. Sin texto, lo lee; con texto, lo guarda */
  pg.note = async (g, p, text) => { const mt = await D.getMt(g.id), t = buildTree({ fen: g.fen || '', mt: mt || g.moves }); let n = t; for (let i = 0; i <= p && n.ch[0]; i++) n = n.ch[0]; if (text === undefined) return n.c || ''; n.c = text.replace(/[{}]/g, '').trim(); await D.updateGame(g.id, { mt: toMt(t) }); g.noted = true; return n.c; };
  /* Lo escrito antes en «Qué pensaste» pasa a ser el comentario de esa jugada */
  const oldNotes = async () => { for (const g of games.filter(g => g.errors?.some(x => x.nt))) { for (const x of g.errors) if (x.nt) { const c = await pg.note(g, x.p); if (!c.includes(x.nt)) await pg.note(g, x.p, [c, x.nt].filter(Boolean).join('\n')); delete x.nt; } await D.updateGame(g.id, { errors: g.errors }); } };
  pg.refresh = () => { if (!$('par').hidden) rows(); };

  /* ---- carga ---- */
  /* Misma partida: mismas jugadas y mismo tipo. En las online manda su identificador */
  let PROP = null; const same = r => (r.kind === 'online' && r.source !== 'propia' ? PROP ||= games.filter(g => g.source === 'propia') : games).find(g => g.id !== r.id && g.moves === r.moves && (g.fen || null) === (r.fen || null) && (r.kind === 'lenta' || (r.source === 'propia' || g.source === 'propia') && (g.played_at || '').slice(0, 10) === (r.played_at || '').slice(0, 10))); pg.same = same;
  /* Cuentas de juego: una o más en cada web */
  const accs = () => { const c = cfg(); if (!c.ccs) c.ccs = c.ccuser ? [c.ccuser] : []; if (!c.lis) { const u = c.liuser || (c.gli !== 0 && L.account()); c.lis = u ? [u] : []; } return [...c.ccs.map(u => ['cc', u]), ...c.lis.map(u => ['li', u])]; };
  const speed = tc => { const m = (tc || '').match(/^([\d.]+)\+(\d+)$/); if (!m) return 'otra'; const s = m[1] * 60 + 40 * m[2]; return s < 180 ? 'bala' : s < 600 ? 'blitz' : 'rapida'; };
  let quit = false;
  /* o: {who: [[web, usuario]], since, sp, ask}. Sin o, la carga automática: solo lo nuevo de cada cuenta */
  pg.sync = async (quiet, o) => {
    if (busy) return; busy = true; quit = false; PROP = null; const c = cfg(), G = c.g ||= {}, at = G.acc ||= {}, stop = el('button', { className: 'fc', textContent: 'Parar', onclick: () => { quit = true; } }), msg = t => { if (!quiet || !games.length) $('gm').replaceChildren(t + ' ', o ? stop : ''); }, have = new Map(games.map(g => [g.id, g])); let added = 0, dup = 0, hold = []; const errs = [];
    if (G.cc && G.ccu) { at['cc:' + G.ccu] ||= G.cc; delete G.cc; } if (G.li && G.liu) { at['li:' + G.liu] ||= G.li; delete G.li; }
    const pick = rows => rows.filter(r => { if (o?.sp && speed(r.tc) !== o.sp) return false; const h = have.get(r.id); if (!h) { if (same(r) || hold.some(x => x.id === r.id)) { dup++; return false; } return true; } dup++; if (r.moves.startsWith(h.moves + ' ') && (h.result || null) === (r.result || null)) return false; return h.moves !== r.moves || (h.result !== r.result && r.result); });
    const save = async nw => { const send = nw.map(r => ({ ...r, status: have.get(r.id)?.moves === r.moves ? have.get(r.id).status : 'pendiente' })); for (let i = 0; i < send.length; i += 100) { if (send.length > 300) msg(`Guardando ${i} de ${send.length}…`); await D.saveGames(send.slice(i, i + 100)); } for (const r of send) { const h = have.get(r.id); if (h) Object.assign(h, r, { _d: undefined, _ds: undefined, _e: undefined }); else { games.push(r); have.set(r.id, r); added++; } } };
    const add = async rows => { const nw = pick(rows); if (!nw.length) return; if (o?.ask) { hold.push(...nw); return; } await save(nw); };
    const def = () => { const d = new Date(); d.setMonth(d.getMonth() - 3); return +d; };
    for (const [w, u] of o?.who || accs()) { if (quit) break; const k = w + ':' + u, t = Date.now(), t0 = o ? o.since : at[k] || def(), nm = w === 'cc' ? 'chess.com' : 'Lichess'; try { msg(`Mirando ${nm}, ${u}…`); await (w === 'cc' ? I.getChesscom : I.getLichess)(u, t0, async (r, m) => { await add(r); msg(`${nm}, ${u}: ${m}. ${hold.length + added} nuevas.`); }, () => quit); if (!quit && !o?.sp) at[k] = t - 36e5; } catch (e) { errs.push(`${nm}, ${u}: ${e.message}`); } }
    if (hold.length) { const days = hold.map(g => g.played_at).sort(); if (hold.length < 200 || await confirmar(`${hold.length.toLocaleString('es', { useGrouping: 'always' })} partidas nuevas`, `Van de ${new Date(days[0]).toLocaleDateString('es', { month: 'long', year: 'numeric' })} a ${new Date(days.at(-1)).toLocaleDateString('es', { month: 'long', year: 'numeric' })}. Se cargan sin analizar; el ordenador las analiza de la más reciente a la más antigua cuando quieras.`, 'Cargar')) try { await save(hold); } catch { errs.push('No se han podido guardar todas.'); } }
    if (!o) G.at = Date.now(); X.saveCfg(); order(); busy = false; if (!quiet || added || errs.length) $('gm').textContent = (errs.length && !added && !dup ? '' : pg.told(added, quiet ? 0 : dup)) + (quit ? ' Parado: puedes seguir otro día, no se repiten.' : '') + (errs.length ? ' ' + errs.join(' ') : ''); if (!$('par').hidden) pg.show();
  };
  /* Cuentas y número FIDE, en Cuenta */
  pg.accounts = () => {
    const c = cfg(); accs(); for (const [w, k] of [['cc', 'ccs'], ['li', 'lis']]) { const i = el('input', { type: 'text', placeholder: 'Usuario', ariaLabel: 'Usuario de ' + (w === 'cc' ? 'chess.com' : 'Lichess'), autocapitalize: 'off', spellcheck: false, name: 'ajedrez-' + w, autocomplete: 'off' }), b = el('button', { textContent: 'Añadir', onclick: async () => { const u = i.value.trim().replace(/^@/, ''); if (!u || u.includes('@')) return; if (c[k].some(x => x.toLowerCase() === u.toLowerCase())) { $('ucm').textContent = 'Esa cuenta ya está.'; return; } b.disabled = true; try { const n = await I.userExists(w, u); if (!n) { $('ucm').textContent = `No existe ${u} en ${w === 'cc' ? 'chess.com' : 'Lichess'}.`; return; } c[k] = [...c[k], n]; X.saveCfg(); $('ucm').textContent = `Añadida ${n}. Carga sus partidas en Partidas, con el botón +.`; pg.accounts(); } catch (e) { $('ucm').textContent = e.message; } finally { b.disabled = false; } } }); i.onkeydown = e => { if (e.key === 'Enter') b.click(); };
      $('acc-' + w).replaceChildren(...c[k].map(u => el('div', { className: 'acr' }, el('b', { textContent: u }), el('button', { className: 'fc', textContent: 'Quitar', onclick: async () => { if (!await confirmar('Quitar ' + u, 'Deja de cargar partidas nuevas de esta cuenta. Las que ya tienes no se borran.', 'Quitar')) return; c[k] = c[k].filter(x => x !== u); X.saveCfg(); pg.accounts(); } }))), el('div', { className: 'acr' }, i, b)); }
    if (document.activeElement !== $('ufi')) $('ufi').value = c.fide || ''; $('ufm').textContent = c.fide ? `${c.fideN || 'Ficha ' + c.fide}${c.elo?.length ? `. Elo estándar: ${c.elo.at(-1)[1]}` : ''}` : '';
    $('ufb').onclick = async () => { const id = $('ufi').value.replace(/\D/g, ''); if (!id) { delete c.fide; delete c.fideN; X.saveCfg(); $('ufm').textContent = 'Quitado.'; return; } $('ufm').textContent = 'Buscando la ficha…'; try { const r = await fideRead(id); if (!r.name) { $('ufm').textContent = 'No encuentro esa ficha.'; return; } if (id !== c.fide && !await confirmar('¿Eres tú?', `${r.name}${r.fed ? `, ${r.fed}` : ''}${r.now ? `. Elo estándar ${r.now}` : ''}`, 'Sí')) { $('ufm').textContent = ''; return; } if (id !== c.fide && c.fide) c.elo = []; Object.assign(c, { fide: id, fideN: r.name }); X.saveCfg(); await fideSync(X, true); pg.accounts(); } catch (e) { c.fide = id; X.saveCfg(); $('ufm').textContent = `${e.message} Guardado: la app lo intentará otro día.`; } };
  };
  /* Partidas de un estudio de Lichess. sumar: lo que falte; sustituir: manda Lichess */
  pg.importRows = async (rs, mode, quiet) => {
    const have = new Map(games.map(g => [g.id, g])), send = [], seen = new Set(); let n = 0; pg.dups = 0; const MT = rs.some(r => have.has(r.id)) ? await D.allMt() : new Map();
    for (const r of rs) {
      const o = have.get(r.id); if (!o) { if (same(r) || seen.has(r.moves)) { pg.dups++; continue; } seen.add(r.moves); send.push({ ...r, status: 'pendiente' }); n++; continue; } pg.dups++; const eq = o.moves === r.moves; let mt = r.mt;
      if (mode !== 'sustituir' && MT.get(r.id) && eq) { const t = buildTree({ fen: r.fen || '', mt: MT.get(r.id) }); if (r.mt) mergeTree(t, buildTree({ fen: r.fen || '', mt: r.mt })); mt = toMt(t); }
      if (mode === 'sustituir') send.push({ ...r, mt, color: o.color, status: eq ? o.status : 'pendiente' }); else if (eq) { const d = {}; if ((mt || null) !== (MT.get(r.id) || null)) d.mt = mt; for (const k of ['played_at', 'white_elo', 'black_elo', 'result', 'opening', 'round']) if (o[k] == null && r[k] != null) d[k] = r[k]; if (Object.keys(d).length) { await D.updateGame(o.id, d); Object.assign(o, d); o.noted = !!(mt || MT.get(r.id)); delete o.mt; } }
    }
    for (let i = 0; i < send.length; i += 100) await D.saveGames(send.slice(i, i + 100)); for (const r of send) { const o = have.get(r.id), x = { ...r, noted: !!r.mt, _new: 1 }; delete x.mt; if (o) Object.assign(o, x, { _d: undefined, _ds: undefined }); else games.push(x); }
    order(); if (!quiet && !$('par').hidden) pg.show(); if (send.some(r => r.kind === 'lenta')) pg.idents().catch(() => {}); return n;
  };
  const order = () => { PROP = null; games.sort((a, b) => (b.played_at || '').localeCompare(a.played_at || '')); IX = null; };
  /* Partida metida a mano o desde una planilla */
  pg.add = async g => { await D.saveGames([g]); const o = games.find(x => x.id === g.id), x = { ...g }; delete x.mt; if (o) Object.assign(o, x, { _d: undefined, _ds: undefined }); else games.push(x); order(); };
  pg.touched = g => { delete g._e; delete g._d; delete g._ds; delete g._h; IX = null; };
  pg.lastElo = () => { const g = games.find(g => g.kind === 'lenta' && (g.color === 'w' ? g.white_elo : g.black_elo)); return g && (g.color === 'w' ? g.white_elo : g.black_elo); };
  pg.tags = g => ({ Event: g.event || '?', Round: g.round, Date: g.played_at ? g.played_at.slice(0, 10).replace(/-/g, '.') : '????.??.??', White: pg.player(g, 'w'), Black: pg.player(g, 'b'), Result: g.result || '*', WhiteElo: g.white_elo, BlackElo: g.black_elo, TimeControl: g.tc });
  pg.allPgn = async () => { const M = await D.allMt(), o = []; for (const g of games) { o.push(toPgn(buildTree({ fen: g.fen || '', mt: M.get(g.id) || g.moves }), g.fen, pg.tags(g))); if (o.length % 40 === 0) await X.wait(0); } return o.join('\n'); };
  /* al abrir la app: según la frecuencia elegida */
  pg.auto = () => { const d = cfg().gfreq ?? 1; if (d && accs().length && Date.now() - (cfg().g?.at || 0) > d * 864e5) pg.sync(true); };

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
        { const cut = (await D.getAnalysis(g.id).catch(() => null))?.cut; if (cut) r.analysis.cut = cut; } await D.dropGameExercises(g.id); if (r.exercises.length) await D.saveExercises(r.exercises); await D.updateGame(g.id, { status: 'analizada', summary: r.summary, errors: r.errors, analysis: r.analysis, analysed_at: new Date().toISOString() });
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
    return games.filter(g => (F.k === 'all' || (F.k === 'pend' ? g.status !== 'analizada' : g.kind === F.k)) && (!P || P.has(g)) && (!F.set || F.set.ids.has(g.id)) && (!F.ev || evName(g) === F.ev) && (!F.pl || rival(g) === F.pl) && (!F.col || g.color === F.col) && (!F.res || out(g) === F.res) && (!F.from || (g.played_at || '') >= F.from) && (!F.to || (g.played_at || '9').slice(0, 10) <= F.to) && (!F.s || (DEV[F.s] ? pg.deviation(g).t === F.s : F.s === 'err' ? g.summary?.n[2] > 0 : F.s === 'nota' ? g.noted : true)) && (!qs.length || (h => qs.every(q => h.includes(q)))(g._h ||= flat(`${g.white} ${g.black} ${evName(g)} ${g.event} ${g.opening || ''} ${pg.opName(g)}`))));
  }
  const mine = g => !g.result ? 2 : g.result === '1/2-1/2' || (g.result === '1-0') === (g.color === 'w') ? 1 : 0;
  const date = g => g.played_at ? new Date(g.played_at).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' }) : 'sin fecha';
  function rows() {
    const f = filtered(), P = games.filter(g => g.status !== 'analizada'), pk = k => P.filter(g => g.kind === k).length, tile = (k, n, t, ic, sub) => el('button', { className: 'gt1 ' + k + (n ? '' : ' z'), onclick: () => { F.k = F.k === k ? 'all' : k; shown = 40; rows(); }, ariaLabel: `${n} ${t}` }, el('span', { className: 'gn0' }, ic || '', el('b', { textContent: n.toLocaleString('es', { useGrouping: 'always' }) })), el('span', { textContent: t }), sub ? el('span', { className: 'soft', textContent: sub }) : '');
    const T = [tile('lenta', games.filter(g => g.kind === 'lenta').length, 'Presenciales', icon({ kind: 'lenta' })), tile('online', games.filter(g => g.kind === 'online').length, 'Online', icon({ kind: 'online' })), tile('pend', P.length, 'Por analizar', '', P.length ? [pk('lenta') && `${pk('lenta')} presenciales`, pk('online') && `${pk('online')} online`].filter(Boolean).join(', ') : 'Todo al día')]; T.forEach((t, i) => t.setAttribute('aria-pressed', F.k === ['lenta', 'online', 'pend'][i]));
    const pf = f.filter(g => g.status !== 'analizada').length; if (!isPhone && (halt || pf)) T[2] = el('div', { className: 'gpw' }, T[2], el('button', { className: 'gab', textContent: halt ? 'Parar' : pf === P.length ? 'Analizar' : `Analizar estas ${pf}`, onclick: () => halt ? pg.halt() : pg.run() })); $('gtiles').replaceChildren(...T);
    $('gph').hidden = !(isPhone && P.length && F.k === 'pend'); chipsRow(f.length);
    const hd = el('div', { className: 'gr grh', ariaHidden: 'true' }, ...[['rs', 'Resultado', 'Res.'], ['sq2h', 'Precisión', 'Prec.'], ['erh', 'Errores', 'Err.'], ['nlh', 'Partida'], ['ev', 'Torneo'], ['rd', 'Ronda', 'R.'], ['gfe', 'Fecha'], ['dev', 'Repertorio', 'Rep.']].map(([c, t, m]) => el('span', { className: c }, el('span', { className: 'tL', textContent: t }), el('span', { className: 'tS', textContent: m || t }))));
    $('gl').replaceChildren(f.length ? hd : '', ...f.slice(0, shown).map(g => {
      const ev = g.kind === 'lenta' ? evName(g) || 'Presencial' : [g.event, g.tc].filter(Boolean).join(' '), b = el('div', { className: 'gr', role: 'button', tabIndex: 0 },
        el('b', { className: 'rs r' + mine(g) + (g.result === '1/2-1/2' ? ' ta' : ''), textContent: g.result || '–', title: g.result ? '' : 'Sin resultado' }), pg.accSq(g.summary?.acc[0]), pg.errSq(g.summary ? g.summary.n.reduce((a, x) => a + x, 0) : null, null, g.summary?.acc[0]), nameLine(g), g.summary ? chips(g) : el('span', { className: 'chips soft', textContent: 'Pendiente' }), el('span', { className: 'soft ev', title: ev }, icon(g), ' ' + ev), el('span', { className: 'soft rd num', textContent: g.round ? 'R' + g.round : '', title: g.round ? 'Ronda ' + g.round : '' }), el('span', { className: 'soft gfe num', textContent: date(g) }), devLabel(g, true) || el('span', { className: 'dev' }));
      b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(g); } };
      b.onclick = () => open(g); return b;
    }), f.length > shown ? el('button', { textContent: `Ver más (${f.length - shown})`, onclick: () => { shown += 60; rows(); } }) : '');
    fit($('gl')); if (!f.length && games.length) $('gl').replaceChildren(el('p', { textContent: 'Ninguna partida con estos filtros.' }));
  }
  const SN = { err: 'Con muy malas', final: 'Teórico', rival: 'Novedad', yo: 'Olvido', nota: 'Con mis notas' }, day = d => new Date(d + 'T12:00').toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });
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
  async function online() {
    const A = accs(); if (!A.length) { if (await confirmar('Partidas online', 'Primero escribe tus usuarios de chess.com o Lichess en Cuenta.', 'Ir a Cuenta')) X.view('cta'); return; }
    const c = cfg(), r = await form('Partidas online', [{ k: 'who', t: 'Cuenta', opts: [['', 'Todas mis cuentas'], ...A.map(([w, u]) => [w + ':' + u, `${u} (${w === 'cc' ? 'chess.com' : 'Lichess'})`])] }, { k: 'm', t: 'Desde hace', opts: [[1, '1 mes'], [3, '3 meses'], [6, '6 meses'], [12, '1 año'], [36, '3 años'], [60, '5 años'], [120, '10 años'], [0, 'Todas']], v: 3 }, { k: 'sp', t: 'Ritmo', opts: [['', 'Todos'], ['bala', 'Bala (menos de 3 minutos)'], ['blitz', 'Blitz (de 3 a 10 minutos)'], ['rapida', 'Rápida (10 minutos o más)']] }, { k: 'f', t: 'Cargar las nuevas solas', opts: [[1, 'Cada día'], [7, 'Cada semana'], [0, 'Solo a mano']], v: c.gfreq ?? 1 }], 'Cargar', 'Las que ya tengas no se repiten. Si hay muchas, la app te dice cuántas antes de guardarlas.'); if (!r) return;
    c.gfreq = +r.f; X.saveCfg(); const d = new Date(); d.setMonth(d.getMonth() - +r.m); return pg.sync(false, { who: r.who ? [[r.who.slice(0, 2), r.who.slice(3)]] : A, since: +r.m ? +d : 0, sp: r.sp, ask: true });
  }
  pg.loadMenu = async () => {
    const v = await menu('Añadir partidas', [['Planilla', 'foto'], ['Manual', 'mano'], ['Importar PGN', 'pgn'], ['Partidas online de mis cuentas', 'on'], ['Estudio de Lichess', 'est']]);
    if (v === 'foto' || v === 'mano') return X.sheet.open('', v); if (v === 'pgn') return importPgn(); if (v === 'on') return online(); if (v === 'est') return X.book.importLichess();
  };
  async function importPgn() {
    const ta = el('textarea', { rows: 7, placeholder: 'Pega aquí una o varias partidas' }), fi = el('input', { type: 'file', accept: '.pgn,.txt,text/plain,application/x-chess-pgn', hidden: true, onchange: async () => { if (fi.files[0]) ta.value = await fi.files[0].text(); } }), err = el('p', { className: 'err' });
    const t = await sheet('Importar PGN', [ta, el('label', { className: 'btn wd' }, 'Elegir un archivo', fi), err], [['Cancelar', null], ['Seguir', () => { if (ta.value.trim()) return ta.value; err.textContent = 'Pega un PGN o elige un archivo.'; return undefined; }, 'main']]); if (!t) return;
    const gs = I.splitPgn(t); if (gs.length < 2) return X.sheet.open(t, 'pgn');
    const wd = x => flat(x).split(/[^a-z0-9]+/).filter(z => z.length > 2); let mine = new Set([...wd(own()), ...accs().flatMap(x => wd(x[1]))]); const hit = x => wd(x).filter(z => mine.has(z)).length, un = () => gs.filter(g => hit(g.h.White) === hit(g.h.Black)).length;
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
  pg.replaced = (g, d) => { Object.assign(g, d); if (d.analysis !== undefined) g.cps = d.analysis?.e.map(x => x[0]) || null; delete g.analysis; delete g._d; delete g._ds; delete g._e; delete g._h; delete g._b; order(); };
  const open = g => X.ana.game(g); pg.nameLine = nameLine; pg.fit = fit; pg.chips = chips; pg.val = val; pg.devLabel = devLabel; pg.tip = tip;
  pg.about = g => [g.result || 'sin resultado', date(g), g.event, g.tc, pg.opName(g)].filter(Boolean).join(' · ');
  /* Ficha de datos de una partida presencial. «yo» se cambia por tu nombre y tu Elo; el color sale de dónde estás tú */
  const isMe = x => { const t = flat(x).replace(/[^a-z0-9 ]+/g, ' ').trim(); if (t === 'yo') return true; const w = [flat(cfg().apellido), flat(cfg().nombre)].map(z => (z || '').trim()), ap = w[0].split(' ')[0]; return !!t && (ap ? t.split(' ').includes(ap) && (!w[1] || t.split(' ').some(z => z === w[1].split(' ')[0] || (z.length === 1 && z === w[1][0]))) : !!w[1] && t === w[1]); };
  pg.isMe = isMe;
  pg.dataSheet = async (v, title, yes, more = [], buttons = true) => {
    const I = {}, uniq = a => [...new Set(a.filter(Boolean))].sort((x, y) => x.localeCompare(y)), dl = (id, a) => el('datalist', { id }, ...a.map(value => el('option', { value }))), f = (k, t, i, x) => { I[k] = i; i.value = x ?? ''; return el('label', { className: 'fld' }, t, i); }, inp = (type = 'text', list, ph) => { const i = el('input', { type }); if (list) i.setAttribute('list', list); if (ph) i.placeholder = ph; if (type === 'number') { i.min = 0; i.max = 3500; } i.autocomplete = 'off'; return i; };
    const res = el('div', { className: 'seg3' }, ...[['1-0', '1-0'], ['1/2-1/2', '½-½'], ['0-1', '0-1'], ['', 'Sin resultado']].map(([r, t]) => { const b = el('button', { type: 'button', textContent: t, onclick: () => { res.v = r; res.querySelectorAll('button').forEach(z => z.setAttribute('aria-pressed', z === b)); } }); b.setAttribute('aria-pressed', (v.result || '') === r); return b; })); res.v = v.result || ''; const FD = { white: v.white_fid ? { id: v.white_fid } : null, black: v.black_fid ? { id: v.black_fid } : null }, FM = { white: el('p', { className: 'fdl' }), black: el('p', { className: 'fdl' }) }, seen = { white: v.white || '', black: v.black || '' }; const err = el('p', { className: 'err' }), who = el('p', { className: 'soft', style: 'margin:0' });
    const body = [el('div', { className: 'two' }, f('white', 'Blancas', inp('text', 'dlj', 'Escribe «yo» si eras tú'), v.white), f('white_elo', 'Elo', inp('number'), v.white_elo)), FM.white, el('div', { className: 'two' }, f('black', 'Negras', inp('text', 'dlj', 'Escribe «yo» si eras tú'), v.black), f('black_elo', 'Elo', inp('number'), v.black_elo)), FM.black, who, el('div', { className: 'fld' }, 'Resultado', res), el('div', { className: 'two' }, f('event', 'Torneo', inp('text', 'dlt'), v.event), f('round', 'Ronda', inp('text'), v.round)), f('d', 'Fecha', inp('date'), v.d), dl('dlj', uniq([own(), ...games.filter(x => x.kind === 'lenta').flatMap(x => [x.white, x.black])])), dl('dlt', uniq(games.map(evName))), err];
    const side = () => { const w = isMe(I.white.value), b = isMe(I.black.value); return w === b ? '' : w ? 'w' : 'b'; }, tell = () => { const c = side(); who.textContent = c ? `Llevas ${c === 'w' ? 'blancas' : 'negras'}.` : ''; };
    let at0 = side();
    /* Busca al rival en la lista FIDE: uno claro, se pone; varios, se elige */
    let run9 = {}; const paintF = c => { const p = FD[c], b = (t, f) => el('button', { type: 'button', className: 'fc', textContent: t, onclick: f }); FM[c].replaceChildren(...(p?.id ? [el('span', { className: 'soft', textContent: `FIDE ID ${p.id}${p.n ? ` · ${[p.t, p.fed, p.elo].filter(Boolean).join(' · ')}` : ''} ` }), isMe(I[c].value) ? '' : b('No es él', () => { FD[c] = { no: 1 }; paintF(c); })] : p?.L ? [el('span', { className: 'soft', textContent: (p.L.length === 1 ? 'Hay un jugador con ese nombre, pero no estoy seguro de que sea él. ' : `${p.L.length} jugadores con ese nombre. `) }), b('Elegir', () => pickF(c))] : p?.none ? [el('span', { className: 'soft', textContent: 'No está en la lista FIDE.' })] : [])); };
    const setF = async (c, p) => { const t = I[c].value; FD[c] = p; I[c].value = J.pretty(p.n, t); seen[c] = I[c].value; if (!I[c + '_elo'].value) { const e = await J.eloOn(p.id, I.d.value, p.elo); if (e && !I[c + '_elo'].value && FD[c] === p) I[c + '_elo'].value = e; } paintF(c); tell(); };
    const pickF = async c => { const p = await J.choose(I[c].value, FD[c].L); if (p) await setF(c, p); else if (p === 0) { FD[c] = { no: 1 }; paintF(c); } };
    const lookF = c => run9[c] = (async () => { const t = I[c].value.trim(); if (t === seen[c] && (FD[c] || !t)) return; seen[c] = t; FD[c] = null; if (!t || isMe(t)) return paintF(c); const e = +I[c + '_elo'].value || null, old = I.d.value && Date.now() - new Date(I.d.value) > 4e10; let L; FM[c].textContent = 'Buscando en la lista FIDE…'; try { L = await J.search(t, e); } catch { FM[c].textContent = ''; return; } if (I[c].value.trim() !== t) return; const p = J.sure(L, e, old ? 300 : 120); if (p) return setF(c, p); FD[c] = L.length ? { L } : { none: 1 }; paintF(c); })();
    for (const c of ['white', 'black']) { paintF(c); I[c].addEventListener('change', () => lookF(c)); if (!v.white_fid && !v.black_fid && buttons && v.look) setTimeout(() => lookF(c), 0); }
    for (const c of ['white', 'black']) { const fix = () => { if (/^\s*yo\s*$/i.test(I[c].value)) { if (own()) I[c].value = own(); const o = c === 'white' ? 'black' : 'white'; if (at0 === o[0]) { const t = I[o + '_elo'].value; I[o + '_elo'].value = I[c + '_elo'].value; I[c + '_elo'].value = t; } at0 = c[0]; if (!I[c + '_elo'].value) I[c + '_elo'].value = pg.lastElo() || ''; } tell(); }; I[c].addEventListener('change', fix); I[c].addEventListener('blur', fix); I[c].addEventListener('input', () => { if (/^yo$/i.test(I[c].value.trim())) fix(); else tell(); }); } tell();
    const read = () => ({ white: I.white.value.trim(), black: I.black.value.trim(), white_elo: +I.white_elo.value || null, black_elo: +I.black_elo.value || null, result: res.v || null, event: I.event.value.trim() || null, round: I.round.value.trim() || null, d: I.d.value }), was = JSON.stringify(read());
    const ok = async () => { await Promise.all(Object.values(run9)); for (const c of ['white', 'black']) if (FD[c]?.L) { await pickF(c); if (FD[c]?.L) { err.textContent = 'Elige quién es, o «Ninguno de estos».'; return undefined; } } const r = read(); for (const c of ['white', 'black']) r[c + '_fid'] = isMe(r[c]) ? +cfg().fide || null : FD[c]?.id || null; r.color = side(); if (!r.color) { const c = await menu('¿Con qué color jugaste?', [[`Blancas${r.white ? ` (${r.white})` : ''}`, 'w'], [`Negras${r.black ? ` (${r.black})` : ''}`, 'b']]); if (!c) { err.textContent = 'Falta saber con qué color jugaste. Escribe «yo» en tu lado.'; return undefined; } r.color = c; if (c === 'w' ? !r.white : !r.black) r[c === 'w' ? 'white' : 'black'] = own() || 'Yo'; } return r; };
    return sheet(title, [...body, ...more], buttons ? [['Cancelar', null], [yes, ok, 'main']] : [], 'wide', () => JSON.stringify(read()) !== was);
  };
  /* Cambia de lado: rehace precisión, errores y tipos para tu color */
  async function flipTo(g, c2) { const d = { color: c2 }; if (g.status !== 'analizada') return d; const a = await D.getAnalysis(g.id); if (!a) throw new Error('sin análisis'); const h = { ...g, color: c2 }, P = positions(h), r = summarize(h, a.e, P); d.summary = r.summary; d.errors = typeAll(h, P, r.errors, a.e, a.pv, g.errors); return d; }
  /* Corregir, analizar de nuevo o borrar: al tocar los nombres. Devuelve lo que hay que hacer después */
  pg.edit = async (g, a) => {
    const ph = g.kind === 'lenta', bad = e => { console.error(e); toast('No se ha podido guardar.'); return null; };
    const more = [ph && ['Corregir jugadas', 'mov'], !ph && ['Cambiar mi color', 'col'], g.status === 'analizada' && ['Analizar de nuevo', 'run'], a?.cut && ['Recuperar lo cortado', 'rec'], g.url && ['Abrir el original', 'url'], ['Borrar partida', 'del', 'err']].filter(Boolean).map(([t, v, c]) => el('button', { type: 'button', className: 'mi ' + (c || ''), textContent: t, onclick: e => e.target.closest('dialog').end(v) }));
    const v = ph ? await pg.dataSheet({ white: pg.player(g, 'w'), black: pg.player(g, 'b'), white_elo: g.white_elo, black_elo: g.black_elo, result: g.result, event: evName(g), round: g.round, d: (g.played_at || '').slice(0, 10), white_fid: pg.fid(g, 'w'), black_fid: pg.fid(g, 'b'), look: true }, 'Datos de la partida', 'Guardar', more) : await sheet(pg.names(g), more);
    if (v === 'run' || v === 'rec') return v; if (v === 'url') window.open(g.url, '_blank', 'noopener'); if (v === 'mov') { X.sheet.edit(g); return null; }
    const flipped = async d => { if (d.color === g.color) return; Object.assign(d, await flipTo({ ...g, ...d }, d.color)); if (g.status === 'analizada') D.dropGameExercises(g.id).then(() => X.newExercises(g.id, [])).catch(() => {}); };
    if (v === 'col') try { const d = { color: g.color === 'w' ? 'b' : 'w' }; await flipped(d); await D.updateGame(g.id, d); pg.replaced(g, d); return 'open'; } catch (e) { return bad(e); }
    if (v && typeof v === 'object') try {
      const d = { white: v.white || 'Rival', black: v.black || 'Rival', white_elo: v.white_elo, black_elo: v.black_elo, white_fid: v.white_fid, black_fid: v.black_fid, result: v.result, event: v.event || (evName(g) ? null : g.event), round: v.round, played_at: v.d ? ((g.played_at || '').slice(0, 10) === v.d ? g.played_at : v.d + 'T12:00:00Z') : null, color: v.color };
      if (d.color !== g.color) await flipped(d); const was = Object.fromEntries(Object.keys(d).map(k => [k, g[k] ?? null])); if (JSON.stringify(d) === JSON.stringify(was)) return null; await D.updateGame(g.id, d); pg.replaced(g, d); toast('Guardado'); if (d.color !== was.color) return 'open';
      return { undo: async () => { await D.updateGame(g.id, was); pg.replaced(g, was); toast('Deshecho'); } };
    } catch (e) { return bad(e); }
    if (v === 'del' && await confirmar('Borrar partida', `Se borra ${pg.names(g)} con su análisis, tus notas y sus ejercicios. No se puede deshacer.`, 'Borrar')) return D.deleteGame(g.id).then(() => { games = games.filter(x => x !== g); IX = null; X.newExercises(g.id, []); return 'gone'; }).catch(bad);
    return null;
  };
  /* ---- rivales sin ID FIDE ---- */
  const rv = g => g.color === 'w' ? 'black' : 'white', noId = () => { const M = new Map(), no = cfg().fidno || {}; for (const g of games) if (g.kind === 'lenta' && !g[rv(g) + '_fid']) { const k = J.flat(g[rv(g)]); if (!k.includes(' ') || no[k]) continue; M.has(k) ? M.get(k).push(g) : M.set(k, [g]); } return M; };
  const putId = async (L, p) => { for (const g of L) { const c = rv(g), d = { [c + '_fid']: p.id, [c]: J.pretty(p.n, L.map(x => x[c])) }; if (g[c] !== d[c]) d.names0 = { ...(g.names0 || {}), [c]: g[c] }; if (!g[c + '_elo'] && g.played_at) { const e = await J.eloOn(p.id, g.played_at, p.elo); if (e) d[c + '_elo'] = e; } await D.updateGame(g.id, d); pg.replaced(g, d); } };
  /* Partidas nuevas importadas y, cuando llega la lista de otro mes, las que siguen sin ID */
  pg.idents = async () => { const i = await J.listInfo().catch(() => null); if (!i) return; const all = cfg().fidm !== i.ym; let n = 0; for (const [, L] of noId()) { const g = L[0], c = rv(g); if (!all && !L.some(x => x._new)) continue; const w = L.find(x => x[c + '_elo'] && x.played_at) || L[0], p = await J.match(w[c], w[c + '_elo'], w.played_at); if (p) { await putId(L, p); n++; } } if (all) { cfg().fidm = i.ym; X.saveCfg(); } if (n) { order(); pg.refresh(); } return n; };
  pg.noIds = () => noId().size;
  pg.review = async () => { const box = el('div', { className: 'eli' }), paint = () => { const M = [...noId()].sort((a, b) => (b[1][0].played_at || '').localeCompare(a[1][0].played_at || '')); box.replaceChildren(el('p', { className: 'soft', textContent: M.length ? `${M.length} rivales sin ID FIDE.` : 'Todos tus rivales tienen ID.' }), ...M.slice(0, 60).map(([k, L]) => { const g = L[0], c = rv(g); return el('div', { className: 'wk' }, el('div', {}, el('b', { textContent: norm(g[c]) }), el('br'), el('span', { className: 'soft', textContent: L.map(x => `${x.played_at ? new Date(x.played_at).getFullYear() : 'sin fecha'}${x[c + '_elo'] ? ` (${x[c + '_elo']})` : ''}`).join(', ') })), el('button', { textContent: 'Buscar', onclick: async e => { e.target.disabled = true; const S = await J.search(g[c], g[c + '_elo']).catch(() => null); e.target.disabled = false; if (!S) return toast('La lista FIDE no responde ahora.'); if (!S.length) { toast('No está en la lista FIDE.'); return; } const p = await J.choose(norm(g[c]), S, `Elo que tenía en tus partidas: ${L.map(x => x[c + '_elo']).filter(Boolean).join(', ') || 'sin dato'}.`); if (p) { await putId(L, p); order(); toast('Guardado'); } else if (p === 0) { (cfg().fidno ||= {})[k] = 1; X.saveCfg(); } if (p != null) paint(); } })); })); }; paint(); await sheet('Rivales sin ID FIDE', [box], [['Cerrar', null, 'main']], 'wide'); pg.refresh(); };
  /* Alarga las líneas de los errores de las partidas ya analizadas, de la más reciente a la más antigua */
  pg.longer = async (L, tell) => { let n = 0, k = 0; const ok = new Set(await D.longIds().catch(() => [])); L = L.filter(g => !ok.has(g.id)); for (const g of L) { while (halt) await X.wait(5000); const a = await D.getAnalysis(g.id).catch(() => null); k++; if (a && !a.lg && await longer(g, a, () => false)) { await D.updateGame(g.id, { analysis: a }); n++; } tell?.(k, L.length, n); } return n; };
  return pg;
}
