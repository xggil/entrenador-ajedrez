// Repertorio: aperturas, capítulos y líneas. Todo se guarda en la app; Lichess solo para importar a mano.
import { START, convertPgn, readPgn, buildTree, toMt, toPgn, mergeTree, lineEnds, rivalNodes, treeValue, holes, answers, seq, plyOf, evalText, evalWord, isCrit, setCrit, pathTo, mv, newId, walk } from './core.js?v=22';
import { Chess } from './chess.js?v=22';
import * as I from './importa.js?v=22';
import { evaluate } from './engine.js?v=22';
import { el, menu, form, confirmar, toast, sheet, download } from './ui.js?v=22';
const DEPTH = 18, HOLE_PLY = 24, YEAR = /^\s*(19|20)\d\d\s*$/;

export function initBook(X) {
  const { $, D, L } = X, bk = {}; let halt = null; const openS = new Set(), openC = new Set();
  const T = s => X.title(s), cfg = () => X.cfg(), pl = (n, a, b) => `${n.toLocaleString('es', { useGrouping: 'always' })} ${n === 1 ? a : b}`;
  const val = (cp, side) => { const e = el('span', { className: 'val', textContent: evalText(cp), title: evalWord(cp) }), x = cp == null ? 0 : side === 'w' ? cp : -cp; if (x >= 30) e.classList.add('g'); if (x <= -60) e.classList.add('b'); return e; };
  const cache = new WeakMap(); const info = ch => { const root = X.treeOf(ch), side = X.sideOf(ch), k = side + ch.mt.length + (ch.crit ? 1 : 0); let c = cache.get(root); if (!c || c.k !== k) { const ends = lineEnds(root, side); c = { k, ends, cr: ends.filter(n => isCrit(ch, n)).length }; cache.set(root, c); } return { root, side, ...c }; };
  bk.sort = () => { const o = cfg().ord || {}; X.studies().sort((a, b) => (o[a.id] ?? 1e6) - (o[b.id] ?? 1e6) || T(a).localeCompare(T(b))); };

  /* ---- guardar ---- */
  let chain = Promise.resolve();
  bk.save = (s, ch) => chain = chain.catch(() => {}).then(async () => {
    const r = await D.saveStudySafe(s); if (r) { // alguien lo cambió en otro dispositivo: se conserva lo suyo y entra este capítulo
      const mine = ch && s.chapters.find(c => c.id === ch.id), rest = r.chapters.map(c => mine && c.id === mine.id ? mine : c); if (mine && !rest.includes(mine)) rest.push(mine);
      for (const c of r.chapters) if (c !== mine) X.dropTree(c.id); s.chapters.splice(0, s.chapters.length, ...rest); s.synced_at = r.synced_at; await D.saveStudySafe(s);
    }
    X.stale();
  });
  const saved = async (s, ch) => { try { await bk.save(s, ch); return true; } catch (e) { console.error(e); toast('No se ha podido guardar. Comprueba la conexión.'); return false; } };

  /* ---- vista ---- */
  bk.show = () => {
    const S = X.studies(), box = $('studies'); $('rq').hidden = !S.length;
    if (!S.length) { box.replaceChildren(el('p', { textContent: 'Todavía no hay aperturas. Crea una o impórtala de Lichess.' })); return; }
    box.replaceChildren(...S.map(s => study(s))); bk.remind();
  };
  function study(s, only) {
    const d = el('details', { className: 'ap', open: openS.has(s.id) }); let nl = 0, nc = 0; for (const c of s.chapters) { const i = info(c); nl += i.ends.length; nc += i.cr; }
    d.append(el('summary', {}, el('span', {}, el('b', { textContent: T(s) }), el('span', { className: 'soft sb', textContent: `${pl(s.chapters.length, 'capítulo', 'capítulos')} · ${pl(nl, 'línea', 'líneas')}` }, )), nc ? el('span', { className: 'cr', textContent: '★ ' + nc, title: `${nc} críticas` }) : '', el('button', { className: 'mb', textContent: '⋯', ariaLabel: 'Opciones de ' + T(s), onclick: e => { e.preventDefault(); studyMenu(s); } })));
    const fill = () => { if (d.dataset.f) return; d.dataset.f = 1; d.append(el('div', { className: 'chs' }, el('div', { className: 'act' }, el('button', { textContent: 'Entrenar', onclick: () => X.trainScope('s:' + s.id) }), el('button', { textContent: '+ Capítulo', onclick: () => newChapter(s) })), ...(only || s.chapters).map(c => chapter(s, c)))); };
    if (d.open) fill(); d.addEventListener('toggle', () => { if (d.open) { openS.add(s.id); fill(); } else openS.delete(s.id); }); return d;
  }
  function chapter(s, ch) {
    const { root, side, ends, cr } = info(ch), tot = treeValue(root, side, X.evals()), off = cfg().off[ch.id], d = el('details', { className: 'cp' + (off ? ' off' : ''), open: openC.has(ch.id) });
    d.append(el('summary', {}, el('span', {}, el('i', { className: 'dt ' + side, title: side === 'w' ? 'Con blancas' : 'Con negras' }), ch.name, el('span', { className: 'soft sb', textContent: pl(ends.length, 'línea', 'líneas') + (off ? ' · no se entrena' : '') })), cr ? el('span', { className: 'cr', textContent: '★' + (cr < ends.length ? ' ' + cr : '') }) : '', val(tot, side), el('button', { className: 'mb', textContent: '⋯', ariaLabel: 'Opciones de ' + ch.name, onclick: e => { e.preventDefault(); chapterMenu(s, ch); } })));
    const fill = () => { if (d.dataset.f) return; d.dataset.f = 1; d.append(el('div', { className: 'lns' }, ...lines(s, ch, root, side, ends, tot))); }; if (d.open) fill(); d.addEventListener('toggle', () => { if (d.open) { openC.add(ch.id); fill(); } else openC.delete(ch.id); }); return d;
  }
  const common = rows => { let i = 0; if (rows.length > 1) while (rows[0][i] && rows.every(r => r[i] === rows[0][i])) i++; return i; };
  function lines(s, ch, root, side, ends, tot) {
    const ev = X.evals(), sg = side === 'w' ? 1 : -1, p0 = plyOf(ch.fen), rows = ends.map(n => ({ n, cp: ev.get(n.k)?.cp ?? null, sans: X.fenOf(ch, n).sans })), c = common(rows.map(r => r.sans)), out = [];
    out.push(el('div', { className: 'act' }, el('button', { textContent: 'Entrenar', onclick: () => { delete cfg().off[ch.id]; X.stale(); X.trainScope('c:' + ch.id); } }), el('button', { textContent: 'Editar en el tablero', onclick: () => X.ana.chapter(s, ch) })));
    if (!ends.length) { out.push(el('p', { className: 'soft', textContent: 'Aún no tiene líneas. Ábrelo en el tablero para añadirlas.' })); return out; }
    const hs = holes(root, side, ev, HOLE_PLY); if (tot !== null) out.push(el('p', { className: 'soft' }, 'Si el rival juega siempre lo mejor: ', val(tot, side), ', ' + evalWord(tot) + '.'));
    if (hs.length) out.push(el('p', { className: 'err', textContent: hs.length === 1 ? 'Un hueco: el rival tiene una jugada mejor que no está aquí.' : hs.length + ' huecos: jugadas mejores del rival que no están aquí.' }), ...hs.slice(0, 8).map(h => { const f = X.fenOf(ch, h.n), m = f.g.move(mv(h.best)); return el('div', { className: 'ln' }, el('span'), el('button', { className: 'lt', onclick: () => X.ana.chapter(s, ch, pathTo(h.n).map(a => a.u)) }, el('b', { textContent: seq([m.san], f.sans.length + p0) }), ` tras ${seq(f.sans.slice(-4), Math.max(0, f.sans.length - 4) + p0)}`), val(h.cp, side), el('span')); }));
    if (c) out.push(el('p', { className: 'soft', textContent: 'Todas empiezan por: ' + seq(rows[0].sans.slice(0, c), p0) }));
    out.push(...rows.map(r => { const st = el('button', { className: 'star', textContent: isCrit(ch, r.n) ? '★' : '☆' }), set = () => { const v = isCrit(ch, r.n); st.textContent = v ? '★' : '☆'; st.setAttribute('aria-pressed', v); st.title = v ? 'Quitar de críticas' : 'Marcar como crítica'; }; set(); st.onclick = async () => { setCrit(ch, r.n, !isCrit(ch, r.n)); ch.mt = toMt(root); set(); await saved(s, ch); };
      return el('div', { className: 'ln' }, st, el('button', { className: 'lt', title: 'Abrir en el tablero', textContent: r.sans.length > c ? seq(r.sans.slice(c), c + p0) : seq(r.sans, p0), onclick: () => X.ana.chapter(s, ch, pathTo(r.n).map(a => a.u)) }), val(r.cp, side), el('button', { textContent: 'Entrenar', onclick: () => X.trainLine(ch, r.n, side) })); }));
    return out;
  }

  /* ---- opciones ---- */
  async function studyMenu(s) {
    const S = X.studies(), i = S.indexOf(s), all = s.chapters.every(c => cfg().off[c.id]), v = await menu(T(s), [['Entrenar', 'train'], ['Añadir capítulo', 'new'], ['Valorar líneas con el motor', 'ev'], ['Buscar huecos', 'ho'], ['Cambiar nombre', 'name'], i > 0 && ['Subir', 'up'], i < S.length - 1 && ['Bajar', 'down'], [all ? 'Volver a entrenarla' : 'No entrenar esta apertura', 'off'], ['Descargar PGN', 'pgn'], ['Borrar apertura', 'del', 'err']]);
    if (v === 'train') return X.trainScope('s:' + s.id); if (v === 'new') return newChapter(s); if (v === 'ev' || v === 'ho') return runEval(s, v);
    if (v === 'name') { const r = await form('Cambiar nombre', [{ k: 'n', t: 'Nombre', v: T(s), req: true }]); if (r) { s.alias = null; s.name = r.n; await saved(s); X.scopes(); } }
    if (v === 'up' || v === 'down') { const j = i + (v === 'up' ? -1 : 1);[S[i], S[j]] = [S[j], S[i]]; cfg().ord = Object.fromEntries(S.map((x, k) => [x.id, k])); X.saveCfg(); X.scopes(); }
    if (v === 'off') { for (const c of s.chapters) if (all) delete cfg().off[c.id]; else cfg().off[c.id] = 1; X.saveCfg(); X.stale(); }
    if (v === 'pgn') download(T(s).replace(/[^\p{L}\d ._-]+/gu, ' ') + '.pgn', studyPgn(s));
    if (v === 'del') { if (!await confirmar('Borrar apertura', `Se borra «${T(s)}» con sus ${s.chapters.length} capítulos. No se puede deshacer. En Lichess no cambia nada.`, 'Borrar')) return; await D.deleteStudy(s.id).then(() => { S.splice(S.indexOf(s), 1); X.stale(); X.scopes(); }).catch(() => toast('No se ha podido borrar.')); }
    if (v) bk.show();
  }
  async function chapterMenu(s, ch) {
    const i = s.chapters.indexOf(ch), n = s.chapters.length, off = cfg().off[ch.id], { cr, ends, root, side } = info(ch), allc = ends.length && cr === ends.length;
    const v = await menu(ch.name, [['Editar en el tablero', 'edit'], ['Entrenar', 'train'], [allc ? 'Quitar de críticas' : 'Marcar como crítico', 'crit'], ['Cambiar nombre', 'name'], [`Entreno con ${side === 'w' ? 'blancas' : 'negras'}: cambiar color`, 'side'], i > 0 && ['Subir', 'up'], i < n - 1 && ['Bajar', 'down'], ['Mover a otra apertura', 'move'], [off ? 'Volver a entrenarlo' : 'No entrenar este capítulo', 'off'], ['Descargar PGN', 'pgn'], ['Borrar capítulo', 'del', 'err']]);
    if (v === 'edit') return X.ana.chapter(s, ch); if (v === 'train') { delete cfg().off[ch.id]; X.stale(); return X.trainScope('c:' + ch.id); }
    if (v === 'crit') { walk(root, x => { if (x.n) { x.n = x.n.filter(y => y !== 250 && y !== 251); if (!x.n.length) x.n = null; } }); if (allc) delete ch.crit; else ch.crit = true; ch.mt = toMt(root); cache.delete(root); await saved(s, ch); }
    if (v === 'name') { const r = await form('Cambiar nombre', [{ k: 'n', t: 'Nombre', v: ch.name, req: true }]); if (r) { ch.name = r.n; await saved(s, ch); } }
    if (v === 'side') { cfg().sides[ch.id] = side === 'w' ? 'b' : 'w'; X.saveCfg(); X.stale(); }
    if (v === 'up' || v === 'down') { const j = i + (v === 'up' ? -1 : 1);[s.chapters[i], s.chapters[j]] = [s.chapters[j], s.chapters[i]]; await saved(s); }
    if (v === 'move') { const o = X.studies().filter(x => x !== s); if (!o.length) return toast('No hay otra apertura.'); const r = await form('Mover capítulo', [{ k: 's', t: 'A la apertura', opts: o.map(x => [x.id, T(x)]) }], 'Mover'); if (r) { const t = o.find(x => x.id === r.s); t.chapters.push(ch); if (await saved(t, ch)) { s.chapters.splice(i, 1); await saved(s); } else t.chapters.pop(); } }
    if (v === 'off') { if (off) delete cfg().off[ch.id]; else cfg().off[ch.id] = 1; X.saveCfg(); X.stale(); }
    if (v === 'pgn') download(ch.name.replace(/[^\p{L}\d ._-]+/gu, ' ') + '.pgn', chPgn(s, ch));
    if (v === 'del') { if (!await confirmar('Borrar capítulo', `Se borra «${ch.name}» con sus ${ends.length} líneas. No se puede deshacer.`, 'Borrar')) return; s.chapters.splice(i, 1); await saved(s); X.scopes(); }
    if (v) bk.show();
  }
  bk.newStudy = async () => { const r = await form('Nueva apertura', [{ k: 'n', t: 'Nombre', req: true, ph: 'Por ejemplo: Francesa' }], 'Crear'); if (!r) return; const s = { id: newId('app-'), name: r.n, alias: null, chapters: [], remote_updated: null }; X.studies().push(s); if (!await saved(s)) { X.studies().pop(); return; } bk.sort(); openS.add(s.id); X.scopes(); bk.show(); };
  async function newChapter(s) { const w = s.chapters.at(-1), r = await form('Nuevo capítulo', [{ k: 'n', t: 'Nombre', req: true }, { k: 'c', t: 'Llevas', opts: [['w', 'Blancas'], ['b', 'Negras']], v: w ? X.sideOf(w) : 'w' }], 'Crear'); if (!r) return; const ch = { id: newId('app-'), name: r.n, fen: '', side: r.c, mt: '' }; s.chapters.push(ch); if (!await saved(s, ch)) { s.chapters.pop(); return; } openS.add(s.id); X.ana.chapter(s, ch); }
  /* Desde una partida o el análisis libre: mete la línea en un capítulo */
  bk.addLine = async (ucis, fen, side, key) => {
    if (fen) return toast('Solo se pueden añadir líneas que empiezan en la posición inicial.'); const S = X.studies(); if (!S.length) return toast('Primero crea una apertura en Repertorio.');
    let best = null; for (const s of S) for (const ch of s.chapters) { if (ch.fen || X.sideOf(ch) !== side) continue; let n = X.treeOf(ch), k = 0; for (const u of ucis) { const x = n.ch.find(c => c.u === u); if (!x) break; n = x; k++; } if (!best || k > best.k) best = { s, ch, k }; }
    const r = await form('Añadir al repertorio', [{ k: 'c', t: 'En el capítulo', opts: [...S.flatMap(s => s.chapters.filter(c => !c.fen).map(c => [c.id, `${T(s)} · ${c.name}`])), ['new', 'Capítulo nuevo…']], v: best?.k ? best.ch.id : undefined }], 'Añadir', best?.k ? `Es donde más coincide: ${Math.ceil(best.k / 2)} jugadas.` : ''); if (!r) return;
    let s, ch; if (r.c === 'new') { const q = await form('Capítulo nuevo', [{ k: 's', t: 'Apertura', opts: S.map(x => [x.id, T(x)]) }, { k: 'n', t: 'Nombre', req: true }], 'Crear'); if (!q) return; s = S.find(x => x.id === q.s); ch = { id: newId('app-'), name: q.n, fen: '', side, mt: '' }; s.chapters.push(ch); } else { s = S.find(x => x.chapters.some(c => c.id === r.c)); ch = s.chapters.find(c => c.id === r.c); }
    const root = X.treeOf(ch), k = mergeTree(root, buildTree({ fen: '', mt: ucis.join(' ') })); fixKeys(root, ch); ch.mt = toMt(root); if (!await saved(s, ch)) return; toast(k ? 'Añadido al repertorio' : 'Esa línea ya estaba'); X.ana.chapter(s, ch, ucis);
  };
  /* Tras mezclar, los árboles se vuelven a montar para que las claves sean correctas */
  function fixKeys(root, ch) { ch.mt = toMt(root); X.dropTree(ch.id); }

  /* ---- motor ---- */
  async function runEval(s, kind) {
    if (halt) return toast('Ya hay una valoración en marcha.'); const jobs = new Map(), em = $('em');
    for (const ch of s.chapters) { const { side, root } = info(ch); for (const n of kind === 'ev' ? lineEnds(root, side) : rivalNodes(root, side, HOLE_PLY)) if (!X.evals().has(n.k)) jobs.set(n.k, { ch, n }); }
    if (kind === 'ho' && s.chapters.some(ch => info(ch).ends.some(n => !X.evals().has(n.k)))) { em.textContent = `Primero valora las líneas de ${T(s)}.`; return; }
    if (!jobs.size) { em.textContent = `${T(s)} ya está al día.`; return; }
    halt = { stop: false }; $('stop').hidden = false; const list = [...jobs].map(([k, j]) => ({ k, fen: X.fenOf(j.ch, j.n).fen })), t0 = Date.now(); let buf = new Map(), err = ''; em.textContent = `Arrancando el motor: ${list.length} posiciones.`;
    const save = async () => { const b = buf; buf = new Map(); if (b.size) try { await D.saveEvals(b); } catch { err = ' Algunas no se han podido guardar.'; } };
    try { await evaluate(list, DEPTH, async (k, r, n) => { X.evals().set(k, r); buf.set(k, r); if (n % 5 === 0 || n === list.length) { const left = Math.round((Date.now() - t0) / n * (list.length - n) / 60000); em.textContent = `${T(s)}: ${n} de ${list.length}. ${left ? 'Quedan unos ' + left + ' min. ' : ''}No cierres la app.`; } if (buf.size >= 40) await save(); }, () => halt.stop); await save(); em.textContent = (halt.stop ? 'Parado. Lo valorado queda guardado.' : `${T(s)}: listo.`) + err; } catch (e) { await save(); em.textContent = e.message || 'El motor ha fallado.'; }
    halt = null; $('stop').hidden = true; if (!$('rep').hidden) bk.show();
  }
  $('stop').onclick = () => { if (halt) halt.stop = true; };

  /* ---- importar ---- */
  const tame = s => ({ id: s.id, name: s.name, alias: s.alias || null, chapters: s.chapters, remote_updated: s.remote_updated || null });
  /* mode: sumar | sustituir | copia */
  async function putStudy(g, ids, mode) {
    const S = X.studies(), chs = g.chapters.filter(c => !ids || ids.has(c.id)); let s = S.find(x => x.id === g.id), moves = 0, neu = 0; if (!chs.length) return { neu, moves };
    if (s && mode === 'copia') { s = null; g = { ...g, id: newId('app-'), name: g.name + ' (copia)' }; for (const c of chs) c.id = newId('app-'); }
    if (!s) { s = tame({ ...g, chapters: chs }); S.push(s); neu = chs.length; } else {
      for (const c of chs) { const old = s.chapters.find(x => x.id === c.id); if (!old) { s.chapters.push(c); neu++; } else if (mode === 'sustituir') { X.dropTree(old.id); Object.assign(old, { name: c.name, fen: c.fen, mt: c.mt }); } else { const r = X.treeOf(old); moves += mergeTree(r, buildTree(c)); fixKeys(r, old); } }
      s.remote_updated = g.remote_updated || s.remote_updated;
    }
    await bk.save(s); return { neu, moves };
  }
  bk.importMenu = async () => { const v = await menu('Importar', [['Elegir estudios de Lichess', 'li'], ['Archivo PGN', 'pgn'], ['Pegar PGN', 'txt']]); if (v === 'li') return bk.importLichess(); if (v === 'pgn') return $('file').click(); if (v === 'txt') { const r = await form('Pegar PGN', [{ k: 't', t: 'PGN con variantes y comentarios', type: 'area', req: true }], 'Importar'); if (r) importText(r.t, 'PGN pegado'); } };
  bk.importLichess = async () => {
    if (!L.account()) { if (await confirmar('Conectar Lichess', 'Para importar tus estudios, también los privados, la app necesita permiso para leerlos. No puede cambiar nada en Lichess.', 'Conectar')) L.connect(); return; }
    const box = el('div', { className: 'im' }, el('p', { className: 'soft', textContent: 'Buscando tus estudios…' })), mode = el('select', {}, el('option', { value: 'sumar', textContent: 'Añadir lo nuevo, sin borrar nada' }), el('option', { value: 'sustituir', textContent: 'Sustituir por la versión de Lichess' }), el('option', { value: 'copia', textContent: 'Importar como copia' })), msg = el('p', { className: 'soft' }), P = []; let busy = false;
    const load = async p => { if (!p.pgn) p.pgn = await L.studyPgn(p.s.id, p.year); if (!p.chs) p.chs = p.year ? I.fromStudy(p.pgn).map(g => ({ id: g.id, name: `${g.white} - ${g.black}`, g })) : (convertPgn(p.pgn).find(x => x.id === p.s.id)?.chapters || []).map(c => ({ id: c.id, name: c.name, c })); return p.chs; };
    const run = async () => {
      const sel = P.filter(p => p.in.checked || p.pick?.size); if (!sel.length) { msg.textContent = 'Marca al menos un estudio.'; return undefined; } if (busy) return undefined;
      if (mode.value === 'sustituir' && !await confirmar('Sustituir', 'Los capítulos que ya tengas perderán los cambios que hayas hecho en la app.', 'Sustituir')) return undefined; busy = true; const out = []; let k = 0;
      for (const p of sel) { msg.textContent = `Importando ${p.s.name} (${++k} de ${sel.length})…`; try { await load(p); const ids = p.pick?.size && p.pick.size < p.chs.length ? p.pick : null; if (p.year) { const n = await X.games.importRows(p.chs.filter(c => !ids || ids.has(c.id)).map(c => c.g), mode.value === 'copia' ? 'sumar' : mode.value); out.push(`${p.s.name}: ${X.games.told(n, X.games.dups)}`); } else { const g = convertPgn(p.pgn).find(x => x.id === p.s.id); g.name = p.s.name; g.remote_updated = p.s.updatedAt; const r = await putStudy(g, ids, mode.value); out.push(`${p.s.name}: ${pl(r.neu, 'capítulo nuevo', 'capítulos nuevos')}${r.moves ? `, ${pl(r.moves, 'jugada nueva', 'jugadas nuevas')}` : ''}`); } } catch (e) { console.error(e); out.push(`${p.s.name}: no se ha podido importar`); } }
      bk.sort(); X.stale(); X.scopes(); busy = false; return out;
    };
    const pr = sheet('Importar de Lichess', [box, el('label', { className: 'fld' }, 'Si ya lo tienes en la app', mode), msg], [['Cancelar', null], ['Importar', run, 'main']], 'wide');
    L.listStudies().then(list => { box.replaceChildren(...list.map(s => { const p = { s, year: YEAR.test(s.name), in: el('input', { type: 'checkbox' }) }; P.push(p); const have = p.year ? '' : X.studies().some(x => x.id === s.id) ? ' · ya en la app' : '', d = el('details', {}, el('summary', {}, el('label', { onclick: e => e.stopPropagation() }, p.in, el('span', {}, s.name, el('span', { className: 'soft sb', textContent: (p.year ? 'Partidas' : 'Repertorio') + have }))))); d.addEventListener('toggle', async () => { if (!d.open || p.pick) return; p.pick = new Set(); const w = el('p', { className: 'soft', textContent: 'Leyendo capítulos…' }); d.append(w); try { const chs = await load(p); w.replaceWith(...chs.map(c => { const i = el('input', { type: 'checkbox', checked: p.in.checked }); if (i.checked) p.pick.add(c.id); i.onchange = () => { i.checked ? p.pick.add(c.id) : p.pick.delete(c.id); p.in.checked = p.pick.size === chs.length; p.in.indeterminate = p.pick.size > 0 && !p.in.checked; }; (p.boxes ||= []).push([c.id, i]); return el('label', { className: 'ic2' }, i, c.name); })); } catch (e) { w.textContent = e.message; p.pick = null; } }); p.in.onchange = () => { p.in.indeterminate = false; if (p.pick) { p.pick.clear(); for (const [id, i] of p.boxes || []) { i.checked = p.in.checked; if (i.checked) p.pick.add(id); } } }; return d; })); if (!list.length) box.textContent = 'No tienes estudios en Lichess.'; }).catch(e => { box.textContent = e.message; });
    const r = await pr; if (r) { await sheet('Importado', r.map(t => el('p', { textContent: t })), [['Vale', true, 'main']]); if (!$('rep').hidden) bk.show(); if (!$('par').hidden) X.games.show(); }
  };
  async function importText(t, name) {
    let out = []; try {
      const got = convertPgn(t); if (got.length) { for (const s of got) { const r = await putStudy(s, null, 'sumar'); out.push(`${s.name}: ${pl(r.neu, 'capítulo nuevo', 'capítulos nuevos')}`); } }
      else { const gs = readPgn(t); if (!gs.length) throw 0; const S = X.studies(), r = await form('Importar PGN', [{ k: 's', t: 'En la apertura', opts: [...S.map(s => [s.id, T(s)]), ['', 'Apertura nueva']] }, { k: 'n', t: 'Nombre, si es nueva', v: name.replace(/\.\w+$/, '') }, { k: 'c', t: 'Llevas', opts: [['w', 'Blancas'], ['b', 'Negras']] }], 'Importar'); if (!r) return; let s = S.find(x => x.id === r.s); if (!s) { s = { id: newId('app-'), name: r.n || 'Importada', alias: null, chapters: [], remote_updated: null }; S.push(s); } gs.forEach((g, i) => s.chapters.push({ id: newId('app-'), name: g.h.ChapterName || (g.h.White && g.h.White !== '?' ? `${g.h.White} - ${g.h.Black || ''}` : g.h.Event && g.h.Event !== '?' ? g.h.Event : 'Capítulo ' + (s.chapters.length + 1)), fen: g.h.FEN || '', side: r.c, mt: g.mt })); await bk.save(s); out.push(`${T(s)}: ${pl(gs.length, 'capítulo nuevo', 'capítulos nuevos')}`); }
    } catch (e) { if (e) console.error(e); out.push(`${name}: no he podido leerlo como PGN.`); }
    bk.sort(); X.stale(); X.scopes(); bk.show(); $('em').textContent = 'Listo. ' + out.join('. ');
  }
  $('file').onchange = async e => { const fs = [...e.target.files]; e.target.value = ''; for (const f of fs) await importText(await f.text(), f.name); };

  /* ---- traspaso único: última lectura de Lichess con flechas, variantes y comentarios ---- */
  bk.transfer = async say => {
    if (cfg().traspaso || !L.account()) return; const list = await L.listStudies(); let k = 0;
    for (const s of list) { const year = YEAR.test(s.name); if (!year && !X.studies().some(x => x.id === s.id)) continue; say(`Pasando ${s.name} a la app (${++k})…`); const pgn = await L.studyPgn(s.id, year); if (year) await X.games.importRows(I.fromStudy(pgn), 'sumar', true); else { const g = convertPgn(pgn).find(x => x.id === s.id); if (g) { const o = X.studies().find(x => x.id === s.id); g.name = o.name; g.remote_updated = s.updatedAt; await putStudy(g, null, 'sustituir'); } } }
    cfg().traspaso = Date.now(); cfg().bk ||= Date.now(); X.saveCfg(); X.stale(); say('');
  };

  /* ---- copia de seguridad ---- */
  const chPgn = (s, ch) => toPgn(X.treeOf(ch), ch.fen, { Event: `${T(s)}: ${ch.name}`, StudyName: T(s), ChapterName: ch.name, Orientation: X.sideOf(ch) === 'w' ? 'white' : 'black' });
  const studyPgn = s => s.chapters.map(c => chPgn(s, c)).join('\n');
  async function allPgn() { const o = [], N = X.studies().reduce((a, s) => a + s.chapters.length, 0); let k = 0; for (const s of X.studies()) for (const c of s.chapters) { if (k++ % 4 === 0) { toast(`Preparando la copia: ${Math.round(k / N * 100)} %`); await X.wait(10); } o.push(chPgn(s, c)); } return o.join('\n'); }
  bk.backup = async () => { try { const d = new Date().toISOString().slice(0, 10); download(`ajedrez-repertorio-${d}.pgn`, await allPgn()); await X.wait(400); download(`ajedrez-partidas-${d}.pgn`, await X.games.allPgn()); cfg().bk = Date.now(); X.saveCfg(); bk.remind(); } catch (e) { console.error(e); toast('No se ha podido preparar la copia.'); } };
  bk.remind = () => { const n = cfg().bk ? Math.floor((Date.now() - cfg().bk) / 864e5) : null, late = n !== null && n > 30; for (const id of ['bkn', 'bka']) $(id).hidden = !late; if (late) $('bkt').textContent = `Hace ${n} días que no descargas una copia de tu repertorio y tus partidas.`; $('bkd').textContent = n === null ? 'Todavía no has descargado ninguna copia.' : n ? `Última copia: hace ${pl(n, 'día', 'días')}.` : 'Última copia: hoy.'; };
  $('bkn').onclick = $('bkb').onclick = bk.backup; $('rnew').onclick = bk.newStudy; $('rimp').onclick = bk.importMenu; $('cimp').onclick = bk.importLichess;
  /* filtro rápido por nombre */
  $('rq').oninput = e => { const n = x => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), q = n(e.target.value.trim()); if (!q) return bk.show(); $('studies').replaceChildren(...X.studies().filter(s => n(T(s)).includes(q) || s.chapters.some(c => n(c.name).includes(q))).map(s => { if (n(T(s)).includes(q)) return study(s); const d = study(s, s.chapters.filter(c => n(c.name).includes(q))); d.open = true; return d; })); };
  return bk;
}
