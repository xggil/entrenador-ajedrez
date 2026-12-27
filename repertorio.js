// Repertorio: aperturas, capítulos y líneas. Todo se guarda en la app; Lichess solo para importar a mano.
import { START, convertPgn, readPgn, buildTree, toMt, toPgn, mergeTree, lineEnds, rivalNodes, treeValue, holes, answers, seq, plyOf, evalText, evalWord, isCrit, setCrit, pathTo, mv, newId, walk } from './core.js?v=28';
import { Chess } from './chess.js?v=28';
import * as I from './importa.js?v=28';
import { evaluate } from './engine.js?v=28';
import { el, menu, form, confirmar, toast, sheet, download } from './ui.js?v=28';
import { fams, varsOf, node, NONE } from './aperturas.js?v=28';
import { arrange, opAt, movesName, trainEnds } from './reparto.js?v=28';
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

  /* ---- vista: color, apertura, subapertura y capítulos ---- */
  const all = () => X.studies().flatMap(s => s.chapters.map(ch => ({ s, ch, side: X.sideOf(ch), op: X.opOf(ch) }))), rank = x => cfg().co?.[x.ch.id] ?? 1e6;
  /* Agrupa capítulos: [{fid, f, side, items, vars: [{n, items}]}] */
  bk.groups = (L = all()) => { const M = new Map(); for (const x of L) { const k = x.side + x.op.fid; let g = M.get(k); if (!g) M.set(k, g = { k, fid: x.op.fid, f: x.op.f, side: x.side, items: [], V: new Map() }); g.items.push(x); let v = g.V.get(x.op.id); if (!v) g.V.set(x.op.id, v = { n: x.op, items: [] }); v.items.push(x); } const G = [...M.values()].sort((a, b) => (a.side < b.side) - (a.side > b.side) || a.f.localeCompare(b.f, 'es')); for (const g of G) { g.vars = [...g.V.values()].sort((a, b) => (b.n.v === 'General') - (a.n.v === 'General') || a.n.v.localeCompare(b.n.v, 'es')); for (const v of g.vars) v.items.sort((a, b) => rank(a) - rank(b)); } return G; };
  bk.show = () => {
    const box = $('studies'), L = all(); $('rq').hidden = !L.length; bk.remind(); if (!L.length) { box.replaceChildren(el('p', { textContent: 'Todavía no hay capítulos. Crea uno o impórtalos de Lichess.' })); return; }
    const G = bk.groups(), q = L.filter(x => mixed(x.ch).length > 1), o = []; if (q.length) o.push(el('div', { className: 'coach', style: 'margin:10px 0' }, el('p', { textContent: `${pl(q.length, 'capítulo tiene', 'capítulos tienen')} líneas de más de una subapertura. Cada línea va en la suya.` }), el('button', { textContent: 'Repartir', onclick: async e => { e.target.disabled = true; const r = await bk.tidy(q.map(x => x.ch)); bk.show(); if (r) told(r); } })));
    for (const [c, t] of [['w', 'Con blancas'], ['b', 'Con negras']]) { const g = G.filter(x => x.side === c); if (g.length) o.push(el('h2', { textContent: t }), ...g.map(x => fam(x))); } box.replaceChildren(...o);
  };
  const mixed = ch => X.opAll(ch).map(x => x[0]);
  const stat = L => { let nl = 0, nc = 0; for (const { ch } of L) { const i = info(ch); nl += i.ends.length; nc += i.cr; } return [nl, nc]; };
  const fold = (cls, id, name, sub, nc, onMenu, fill0, force) => {
    const d = el('details', { className: cls, open: force || openS.has(id) }), fill = () => { if (d.dataset.f) return; d.dataset.f = 1; d.append(el('div', { className: 'chs' }, ...fill0())); };
    d.append(el('summary', {}, el('span', {}, el('b', { textContent: name }), el('span', { className: 'soft sb', textContent: sub })), nc ? el('span', { className: 'cr', textContent: '★ ' + nc, title: `${nc} críticas` }) : '', el('button', { className: 'mb', textContent: '⋯', ariaLabel: 'Opciones de ' + name, onclick: e => { e.preventDefault(); onMenu(); } })));
    if (d.open) fill(); d.addEventListener('toggle', () => { if (d.open) { openS.add(id); fill(); } else openS.delete(id); }); return d;
  };
  function fam(g, force) { const [nl, nc] = stat(g.items); return fold('ap', 'f' + g.k, g.f, `${pl(g.vars.length, 'subapertura', 'subaperturas')} · ${pl(g.items.length, 'capítulo', 'capítulos')} · ${pl(nl, 'línea', 'líneas')}`, nc, () => groupMenu(g.f, g.items, 'f:' + g.k, g), () => g.vars.map(v => variant(g, v, force)), force); }
  function variant(g, v, force) { const [nl, nc] = stat(v.items), nm = v.n.v; return fold('av', 'v' + g.side + v.n.id, nm, `${pl(v.items.length, 'capítulo', 'capítulos')} · ${pl(nl, 'línea', 'líneas')}`, nc, () => groupMenu(`${g.f}: ${nm}`, v.items, 'v:' + g.side + v.n.id, g, v), () => [el('div', { className: 'act' }, el('button', { textContent: 'Entrenar', onclick: () => X.trainScope('v:' + g.side + v.n.id) }), el('button', { textContent: '+ Capítulo', onclick: () => newChapter(g.side, v.n) })), ...v.items.map(x => chapter(x.s, x.ch, v))], force); }
  /* Ir desde Informes a una apertura del repertorio */
  bk.goTo = async (side, fid, id) => { openS.add('f' + side + fid); if (id) openS.add('v' + side + id); await X.view('rep'); const n = [...document.querySelectorAll('#studies details.ap')].find(d => d.open); n?.scrollIntoView({ block: 'start' }); };
  bk.has = (side, fid, id) => all().some(x => x.side === side && x.op.fid === fid && (!id || x.op.id === id));
  /* Elegir apertura y subapertura del árbol */
  async function pickOp(title, cur, yes = 'Guardar', extra = [], intro) {
    const F = fams(), vs = el('select', {}), fs = el('select', { onchange: () => fillV() }, ...F.map(([v, t]) => el('option', { value: v, textContent: t }))); fs.value = cur && cur !== NONE ? cur.fid : F[0][0];
    const fillV = () => { vs.replaceChildren(...varsOf(fs.value).map(n => el('option', { value: n.id, textContent: n.v }))); if (cur?.fid === fs.value) vs.value = cur.id; }; fillV();
    const v = await sheet(title, [intro ? el('p', { className: 'soft', textContent: intro }) : '', ...extra, el('label', { className: 'fld' }, 'Apertura', fs), el('label', { className: 'fld' }, 'Subapertura', vs)], [['Cancelar', null], [yes, () => vs.value, 'main']]); return v ? node(v) : null;
  }
  const place = (ch, n) => { (cfg().caps ||= {})[ch.id] = n.id; (cfg().capok ||= {})[ch.id] = 1; X.saveCfg(); X.opChanged(); };
  /* Regla: cada línea vive en su apertura y subapertura. Reparte los capítulos dados; devuelve [{de, a, lineas, en, nuevo}] */
  bk.tidy = async (chs, o = {}) => {
    const work = new Set(chs), L = all().map(x => ({ s: x.s, ch: x.ch, side: x.side, off: !!cfg().off[x.ch.id], n: X.opOf(x.ch) })), r = arrange(L, { work, treeOf: ch => X.treeOf(ch), ...o }), S = new Set(), C = cfg().caps ||= {};
    for (const x of r.out) { if (work.has(x.ch) || x.part || x.touched || x.renamed !== undefined) { if (!x.s.chapters.includes(x.ch)) { const i = x.s.chapters.findIndex(c => c.name === x.was); x.s.chapters.splice(i < 0 ? x.s.chapters.length : i + 1, 0, x.ch); } if (x.part || x.touched || x.renamed !== undefined) { S.add(x.s); X.dropTree(x.ch.id); } if (x.n !== NONE) C[x.ch.id] = x.n.id; if (x.off) cfg().off[x.ch.id] = 1; } }
    X.saveCfg(); X.opChanged(); for (const s of S) if (!await saved(s)) return null; if (S.size) { X.stale(); X.scopes(); } return r.log;
  };
  const told = log => { if (!log.length) return; const n = log.reduce((a, x) => a + (x.nuevo === false ? 0 : x.lineas), 0); return sheet('Repartido', [el('p', { className: 'soft', textContent: `${pl(n, 'línea ha pasado', 'líneas han pasado')} a su subapertura.` }), el('div', { className: 'eli' }, ...log.filter(x => x.nuevo !== false).map(x => el('div', { className: 'wk' }, el('div', {}, el('b', { textContent: `${x.a.f}: ${x.a.v} · ${x.en.ch.name}` }), el('br'), el('span', { className: 'soft', textContent: `${pl(x.lineas, 'línea', 'líneas')} de «${x.de}»` })))))], [['Vale', true, 'main']], 'wide'); };
  function chapter(s, ch, v) {
    const { root, side, ends, cr } = info(ch), tot = treeValue(root, side, X.evals()), off = cfg().off[ch.id], d = el('details', { className: 'cp' + (off ? ' off' : ''), open: openC.has(ch.id) });
    d.append(el('summary', {}, el('span', {}, el('i', { className: 'dt ' + side, title: side === 'w' ? 'Con blancas' : 'Con negras' }), ch.name, el('span', { className: 'soft sb', textContent: pl(ends.length, 'línea', 'líneas') + (off ? ' · no se entrena' : '') })), cr ? el('span', { className: 'cr', textContent: '★' + (cr < ends.length ? ' ' + cr : '') }) : '', val(tot, side), el('button', { className: 'mb', textContent: '⋯', ariaLabel: 'Opciones de ' + ch.name, onclick: e => { e.preventDefault(); chapterMenu(s, ch, v); } })));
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
  async function groupMenu(name, L, scope, g, v0) {
    const off = L.every(x => cfg().off[x.ch.id]), v = await menu(name, [['Entrenar', 'train'], ['Añadir capítulo', 'new'], ['Valorar líneas con el motor', 'ev'], ['Buscar huecos', 'ho'], [off ? 'Volver a entrenarla' : 'No entrenar esta parte', 'off'], ['Descargar PGN', 'pgn'], ['Borrar', 'del', 'err']]);
    if (v === 'train') return X.trainScope(scope); if (v === 'new') return newChapter(g.side, v0?.n || g.vars[0].n); if (v === 'ev' || v === 'ho') return runEval({ name, chapters: L.map(x => x.ch) }, v);
    if (v === 'off') { for (const { ch } of L) if (off) delete cfg().off[ch.id]; else cfg().off[ch.id] = 1; X.saveCfg(); X.stale(); }
    if (v === 'pgn') download(name.replace(/[^\p{L}\d ._-]+/gu, ' ') + '.pgn', L.map(x => chPgn(x.s, x.ch)).join('\n'));
    if (v === 'del') { if (!await confirmar('Borrar ' + name, `Se borran ${pl(L.length, 'capítulo', 'capítulos')} con sus líneas. No se puede deshacer. En Lichess no cambia nada.`, 'Borrar')) return; for (const s of new Set(L.map(x => x.s))) { const was = s.chapters.slice(); s.chapters = s.chapters.filter(c => !L.some(x => x.ch === c)); if (!await saved(s)) s.chapters = was; } X.stale(); X.scopes(); }
    if (v) bk.show();
  }
  async function chapterMenu(s, ch, vr) {
    const S2 = vr?.items.map(x => x.ch) || [ch], i = S2.indexOf(ch), n = S2.length, off = cfg().off[ch.id], { cr, ends, root, side } = info(ch), allc = ends.length && cr === ends.length;
    const v = await menu(ch.name, [['Editar en el tablero', 'edit'], ['Entrenar', 'train'], [allc ? 'Quitar de críticas' : 'Marcar como crítico', 'crit'], ['Cambiar nombre', 'name'], [`Entreno con ${side === 'w' ? 'blancas' : 'negras'}: cambiar color`, 'side'], i > 0 && ['Subir', 'up'], i < n - 1 && ['Bajar', 'down'], [off ? 'Volver a entrenarlo' : 'No entrenar este capítulo', 'off'], ['Descargar PGN', 'pgn'], ['Borrar capítulo', 'del', 'err']]);
    if (v === 'edit') return X.ana.chapter(s, ch); if (v === 'train') { delete cfg().off[ch.id]; X.stale(); return X.trainScope('c:' + ch.id); }
    if (v === 'crit') { walk(root, x => { if (x.n) { x.n = x.n.filter(y => y !== 250 && y !== 251); if (!x.n.length) x.n = null; } }); if (allc) delete ch.crit; else ch.crit = true; ch.mt = toMt(root); cache.delete(root); await saved(s, ch); }
    if (v === 'name') { const r = await form('Cambiar nombre', [{ k: 'n', t: 'Nombre', v: ch.name, req: true }]); if (r) { ch.name = r.n; await saved(s, ch); } }
    if (v === 'side') { cfg().sides[ch.id] = side === 'w' ? 'b' : 'w'; X.saveCfg(); X.stale(); }
    if (v === 'up' || v === 'down') { const j = i + (v === 'up' ? -1 : 1);[S2[i], S2[j]] = [S2[j], S2[i]]; const co = cfg().co ||= {}; S2.forEach((c, k) => { co[c.id] = k; }); X.saveCfg(); }
    if (v === 'off') { if (off) delete cfg().off[ch.id]; else cfg().off[ch.id] = 1; X.saveCfg(); X.stale(); }
    if (v === 'pgn') download(ch.name.replace(/[^\p{L}\d ._-]+/gu, ' ') + '.pgn', chPgn(s, ch));
    if (v === 'del') { if (!await confirmar('Borrar capítulo', `Se borra «${ch.name}» con sus ${ends.length} líneas. No se puede deshacer.`, 'Borrar')) return; s.chapters.splice(s.chapters.indexOf(ch), 1); await saved(s); X.scopes(); }
    if (v) bk.show();
  }
  /* Dónde se guarda un capítulo nuevo: con los de su apertura, o en un grupo nuevo */
  const host = (side, n) => all().find(x => x.side === side && x.op.fid === n.fid)?.s || (() => { const s = { id: newId('app-'), name: n.f, alias: null, chapters: [], remote_updated: null }; X.studies().push(s); return s; })();
  async function newChapter(side = 'w', op = null) {
    const nm = el('input', { type: 'text', placeholder: 'Por ejemplo: Avance con h4' }), co = el('select', {}, el('option', { value: 'w', textContent: 'Blancas' }), el('option', { value: 'b', textContent: 'Negras' })), au = el('input', { type: 'checkbox', checked: !op }); co.value = side;
    const n = await pickOp('Capítulo nuevo', op, 'Crear', [el('label', { className: 'fld' }, 'Nombre', nm), el('label', { className: 'fld' }, 'Llevas', co), el('label', { className: 'ic2', style: 'padding-left:0' }, au, 'Que la app la elija por las jugadas')], 'Al cerrar el capítulo, las líneas que sean de otra subapertura pasan solas a la suya.'); if (!n) return;
    const s = host(co.value, au.checked ? NONE : n), ch = { id: newId('app-'), name: nm.value.trim() || 'Capítulo nuevo', fen: '', side: co.value, mt: '' }; s.chapters.push(ch); if (!au.checked) place(ch, n); if (!await saved(s, ch)) { s.chapters.pop(); return; } X.scopes(); X.ana.chapter(s, ch);
  }
  /* Desde una partida o el análisis libre: mete la línea en un capítulo de su subapertura, con tus comentarios y signos */
  bk.addLine = async (path, fen, side, { done, open } = {}) => {
    if (fen) return toast('Solo se pueden añadir líneas que empiezan en la posición inicial.'); const ucis = path.map(n => n.u), op = opAt(path.at(-1)), line = () => { const root = buildTree({ fen: '', mt: ucis.join(' ') }); let a = root; for (const n of path) { a = a.ch[0]; a.c = n.c || ''; const z = (n.n || []).filter(x => x < 200); a.n = z.length ? z : null; if (n.s?.length) a.s = n.s.slice(); } return root; };
    const L = all().filter(x => x.side === side && !x.ch.fen && x.op.id === op.id).map(x => { let n = X.treeOf(x.ch), k = 0; for (const u of ucis) { const y = n.ch.find(c => c.u === u); if (!y) break; n = y; k++; } return { ...x, k }; }).sort((a, b) => b.k - a.k), no = k => Math.ceil(k / 2);
    const box = el('div', { className: 'opl' }), rad = (v, t, d, on) => el('label', {}, el('input', { type: 'radio', name: 'cap', value: v, checked: on }), el('span', {}, t, d ? el('span', { className: 'soft sb', textContent: d }) : '')); box.append(...L.map((x, i) => rad(x.ch.id, x.ch.name, x.k ? `Coincide hasta la jugada ${no(x.k)}` : 'No coincide', !i)), rad('new', 'Capítulo nuevo aquí', '', !L.length));
    const id = await sheet('Añadir a mi repertorio', [el('p', {}, el('b', { textContent: `${op.f}: ${op.v}` }), el('span', { className: 'soft', textContent: `, con ${side === 'w' ? 'blancas' : 'negras'}` })), box], [['Cancelar', null], ['Añadir', () => box.querySelector('input:checked')?.value, 'main']]); if (!id) return;
    let s, ch, neu = id === 'new'; if (neu) { s = host(side, op); const used = new Set(all().filter(x => x.side === side && x.op.id === op.id).map(x => x.ch.name)); ch = { id: newId('app-'), name: movesName(line(), side, used, op), fen: '', side, mt: '' }; s.chapters.push(ch); place(ch, op); } else ({ s, ch } = L.find(x => x.ch.id === id));
    const mt0 = ch.mt, crit0 = ch.crit, root = X.treeOf(ch); let n = root, swap = null, sans = X.fenOf({ fen: '' }, path.at(-1)).sans;
    /* Si en una jugada tuya ya tenías otra, se pregunta qué hacer */
    for (let i = 0; i < path.length; i++) { const y = n.ch.find(c => c.u === ucis[i]), { main } = answers(n); if (n.t === side && main && main.u !== ucis[i] && n.p && (!y || isBadMove(y))) { const was = X.fenOf(ch, main).sans.at(-1), v = await menu(`En la jugada ${(i >> 1) + 1} ya tenías ${seq([was], i)}`, [[`Añadir ${seq([sans[i]], i)} como alternativa`, 'alt'], [`Sustituir ${seq([was], i)} por ${seq([sans[i]], i)}`, 'sus', 'err']]); if (!v) { if (neu) { s.chapters.splice(s.chapters.indexOf(ch), 1); } return; } if (v === 'sus') { let k = 0; walk(main, () => k++); if (!await confirmar('Sustituir', `Se quitan de «${ch.name}» ${seq([was], i)} y las ${k - 1} jugadas que siguen. Se puede deshacer.`, 'Sustituir')) return; swap = { n, main, u: ucis[i] }; } if (!y) break; n = y; continue; } if (!y) break; n = y; }
    if (swap) swap.n.ch = swap.n.ch.filter(x => x !== swap.main); const k = mergeTree(root, line()); if (swap) { const x = swap.n.ch.find(c => c.u === swap.u); swap.n.ch = [x, ...swap.n.ch.filter(c => c !== x)]; } fixKeys(root, ch); if (!await saved(s, ch)) { ch.mt = mt0; X.dropTree(ch.id); return; } X.scopes(); done?.();
    toast(k || swap ? `Añadido a «${ch.name}»` : 'Esa línea ya estaba', ['Ir al capítulo', () => open?.(s, ch, ucis)], ...(k || swap ? [['Deshacer', async () => { if (neu) s.chapters.splice(s.chapters.indexOf(ch), 1); else { ch.mt = mt0; if (crit0) ch.crit = crit0; } X.dropTree(ch.id); if (await saved(s, neu ? undefined : ch)) toast('Deshecho'); X.scopes(); done?.(); }]] : []));
  };
  const isBadMove = x => !!x.n && x.n.some(v => v === 2 || v === 4 || v === 6);
  /* Tras mezclar, los árboles se vuelven a montar para que las claves sean correctas */
  function fixKeys(root, ch) { ch.mt = toMt(root); X.dropTree(ch.id); }

  /* ---- motor ---- */
  async function runEval(s, kind) {
    if (halt) return toast('Ya hay una valoración en marcha.'); const jobs = new Map(), em = $('em');
    for (const ch of s.chapters) { const { side, root } = info(ch); for (const n of kind === 'ev' ? lineEnds(root, side) : rivalNodes(root, side, HOLE_PLY)) if (!X.evals().has(n.k)) jobs.set(n.k, { ch, n }); }
    if (kind === 'ho' && s.chapters.some(ch => info(ch).ends.some(n => !X.evals().has(n.k)))) { em.textContent = `Primero valora las líneas de ${s.name}.`; return; }
    if (!jobs.size) { em.textContent = `${s.name} ya está al día.`; return; }
    halt = { stop: false }; $('stop').hidden = false; const list = [...jobs].map(([k, j]) => ({ k, fen: X.fenOf(j.ch, j.n).fen })), t0 = Date.now(); let buf = new Map(), err = ''; em.textContent = `Arrancando el motor: ${list.length} posiciones.`;
    const save = async () => { const b = buf; buf = new Map(); if (b.size) try { await D.saveEvals(b); } catch { err = ' Algunas no se han podido guardar.'; } };
    try { await evaluate(list, DEPTH, async (k, r, n) => { X.evals().set(k, r); buf.set(k, r); if (n % 5 === 0 || n === list.length) { const left = Math.round((Date.now() - t0) / n * (list.length - n) / 60000); em.textContent = `${s.name}: ${n} de ${list.length}. ${left ? 'Quedan unos ' + left + ' min. ' : ''}No cierres la app.`; } if (buf.size >= 40) await save(); }, () => halt.stop); await save(); em.textContent = (halt.stop ? 'Parado. Lo valorado queda guardado.' : `${s.name}: listo.`) + err; } catch (e) { await save(); em.textContent = e.message || 'El motor ha fallado.'; }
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
    await bk.save(s); await bk.tidy(s.chapters.filter(c => !ids || ids.has(c.id) || mode === 'copia')); return { neu, moves };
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
      else { const gs = readPgn(t); if (!gs.length) throw 0; const S = X.studies(), r = await form('Importar PGN', [{ k: 'c', t: 'Llevas', opts: [['w', 'Blancas'], ['b', 'Negras']] }], 'Importar', 'Cada capítulo se coloca solo en su apertura.'); if (!r) return; const s = { id: newId('app-'), name: name.replace(/\.\w+$/, ''), alias: null, chapters: [], remote_updated: null }; S.push(s); gs.forEach((g, i) => s.chapters.push({ id: newId('app-'), name: g.h.ChapterName || (g.h.White && g.h.White !== '?' ? `${g.h.White} - ${g.h.Black || ''}` : g.h.Event && g.h.Event !== '?' ? g.h.Event : 'Capítulo ' + (s.chapters.length + 1)), fen: g.h.FEN || '', side: r.c, mt: g.mt })); await bk.save(s); await bk.tidy(s.chapters.slice()); out.push(`${T(s)}: ${pl(gs.length, 'capítulo nuevo', 'capítulos nuevos')}`); }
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
  const chPgn = (s, ch) => toPgn(X.treeOf(ch), ch.fen, { Event: `${X.opOf(ch).f}: ${ch.name}`, StudyName: X.opOf(ch).f, ChapterName: ch.name, Orientation: X.sideOf(ch) === 'w' ? 'white' : 'black' });
  async function allPgn() { const o = [], N = X.studies().reduce((a, s) => a + s.chapters.length, 0); let k = 0; for (const s of X.studies()) for (const c of s.chapters) { if (k++ % 4 === 0) { toast(`Preparando la copia: ${Math.round(k / N * 100)} %`); await X.wait(10); } o.push(chPgn(s, c)); } return o.join('\n'); }
  bk.backup = async () => { try { const d = new Date().toISOString().slice(0, 10); download(`ajedrez-repertorio-${d}.pgn`, await allPgn()); await X.wait(400); download(`ajedrez-partidas-${d}.pgn`, await X.games.allPgn()); cfg().bk = Date.now(); X.saveCfg(); bk.remind(); } catch (e) { console.error(e); toast('No se ha podido preparar la copia.'); } };
  bk.remind = () => { const n = cfg().bk ? Math.floor((Date.now() - cfg().bk) / 864e5) : null, late = n !== null && n > 30; for (const id of ['bkn', 'bka']) $(id).hidden = !late; if (late) $('bkt').textContent = `Hace ${n} días que no descargas una copia de tu repertorio y tus partidas.`; $('bkd').textContent = n === null ? 'Todavía no has descargado ninguna copia.' : n ? `Última copia: hace ${pl(n, 'día', 'días')}.` : 'Última copia: hoy.'; };
  $('bkn').onclick = $('bkb').onclick = bk.backup; $('rnew').onclick = () => newChapter(); $('rimp').onclick = bk.importMenu; $('cimp').onclick = bk.importLichess;
  /* filtro rápido por nombre */
  $('rq').oninput = e => { const n = x => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), q = n(e.target.value.trim()); if (!q) return bk.show(); const G = bk.groups(all().filter(x => n(`${x.op.f} ${x.op.v} ${x.ch.name}`).includes(q))); $('studies').replaceChildren(...(G.length ? G.map(g => fam(g, true)) : [el('p', { textContent: 'Nada con ese nombre.' })])); };
  return bk;
}
