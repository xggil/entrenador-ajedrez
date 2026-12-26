// El error, centro de la app: tipos propios, cambios a mano, reclasificación, evolución y entrenamiento.
import { TIPOS, FAM, VER, classify } from './tipos.js?v=18';
import { positions } from './analiza.js?v=18';
import { newId } from './core.js?v=18';
import { el, sheet, form, menu, confirmar, toast } from './ui.js?v=18';

/* Deja respirar a la pantalla sin que el navegador lo frene en pestañas tapadas */
const mc = new MessageChannel(), qs = []; mc.port1.onmessage = () => qs.shift()?.(); const breathe = () => new Promise(r => { qs.push(r); mc.port2.postMessage(0); });
const sp = s => (s || '').split(' ').filter(Boolean);
/* Tipos de un error con el análisis guardado de la partida */
export function typesOf(P, x, e, pv) { try { return classify({ fen: P.fens[x.p], u: x.u, best: sp(pv?.[x.p] || x.b), ref: sp(pv?.[x.p + 1] || e?.[x.p + 1]?.[1]), a: x.a, b: x.c, phase: x.f }); } catch { return ['x']; } }
/* Pone tipo a los errores de una partida. Respeta lo que haya puesto Javier o Claude */
export function typeAll(g, P, errors, e, pv, old) { const fix = new Map((old || []).filter(x => x.by === 'j' || x.by === 'c').map(x => [x.p + x.u, x])); for (const x of errors) { const o = fix.get(x.p + x.u); if (o) { x.y = o.y; x.by = o.by; } else { x.y = typesOf(P, x, e, pv); delete x.by; } x.yv = VER; } return errors; }

export function initTypes(X) {
  const { $, D } = X, T = {}, C = () => { const c = X.cfg().tipos ||= {}; c.own ||= []; c.ren ||= {}; c.hid ||= []; c.mer ||= {}; return c; }; let undo = null, busy = false;
  const real = id => { const m = C().mer; for (let i = 0; m[id] && i < 9; i++) id = m[id]; return id; };
  T.get = id => { id = real(id); const o = C().own.find(x => x.id === id), b = TIPOS[id], r = C().ren[id] || {}; return o ? { id, f: o.f || 'M', n: o.n, d: o.d || '', own: true } : b ? { id, f: b[0], n: r.n || b[1], d: r.d || b[2] } : { id: 'x', f: 'X', n: TIPOS.x[1], d: TIPOS.x[2] }; };
  T.of = x => { const k = real(x.y?.[0] || 'x'); return TIPOS[k] || C().own.some(o => o.id === k) ? k : 'x'; }; T.also = x => [...new Set((x.y || []).slice(1).map(real))].filter(k => k !== T.of(x)); T.fam = FAM; T.name = id => T.get(id).n;
  T.list = all => [...Object.keys(TIPOS), ...C().own.map(o => o.id)].filter(id => !C().mer[id] && (all || !C().hid.includes(id))).map(T.get);
  T.who = x => ({ j: 'Puesto por ti', c: 'Revisado por Claude' })[x.by] || 'Automático';

  /* ---- cambiar el tipo ---- */
  const pickSheet = (title, cur) => { const b = [], end = v => e => e.target.closest('dialog').end(v); for (const [f, n] of Object.entries(FAM)) { const L = T.list().filter(t => t.f === f); if (!L.length) continue; b.push(el('h3', { textContent: n }), el('div', { className: 'tys' }, ...L.map(t => { const x = el('button', { type: 'button', textContent: t.n, title: t.d, onclick: end(t.id) }); x.setAttribute('aria-pressed', t.id === cur); return x; }))); } b.push(el('button', { type: 'button', className: 'mi', textContent: '+ Tipo nuevo', onclick: end('+') })); return sheet(title, b, [], 'wide'); };
  T.choose = async (title, cur) => { const v = await pickSheet(title, cur); return v === '+' ? T.create() : v; };
  T.create = async f => { const r = await form('Tipo nuevo', [{ k: 'n', t: 'Nombre', req: true, ph: 'Por ejemplo: Cambiar damas sin necesidad' }, { k: 'f', t: 'Grupo', opts: Object.entries(FAM).filter(([k]) => k !== 'X'), v: f || 'M' }, { k: 'd', t: 'Cómo reconocerlo', type: 'area', ph: 'Con esta descripción lo buscará Claude en tus partidas' }], 'Crear'); if (!r) return null; const id = newId('t-'); C().own.push({ id, n: r.n, f: r.f, d: r.d }); X.saveCfg(); return id; };
  const store = async m => { const L = [...m]; for (let i = 0; i < L.length; i += 12) await Promise.all(L.slice(i, i + 12).map(g => D.updateGame(g.id, { errors: g.errors }))); };
  /* items: [[partida, error]] */
  T.set = async (items, id, by = 'j') => { undo = items.map(([g, x]) => [g, x.p, x.y, x.by]); const gs = new Set(); for (const [g, x] of items) { x.y = [id, ...(x.y || []).filter(k => k !== id && k !== 'x')].slice(0, 4); x.by = by; gs.add(g); } try { await store(gs); return true; } catch { toast('No se ha podido guardar.'); return false; } };
  T.canUndo = () => !!undo; T.undo = async () => { const u = undo; undo = null; if (!u) return; const gs = new Set(); for (const [g, p, y, by] of u) { const x = g.errors?.find(z => z.p === p); if (!x) continue; x.y = y; if (by) x.by = by; else delete x.by; gs.add(g); } await store(gs).then(() => toast('Deshecho')).catch(() => toast('No se ha podido guardar.')); };

  /* ---- clasificar con las reglas ---- */
  /* only(g, x): qué errores se tocan. Devuelve cuántos cambian de tipo */
  T.classify = async (games, only, tell) => {
    if (busy) return null; busy = true; const back = [], n = { ch: 0, all: 0, mv: new Map() }; let done = 0, t0 = performance.now();
    try { for (let i = 0; i < games.length; i += 20) {
      const part = games.slice(i, i + 20), A = new Map((await D.getAnalyses(part.map(g => g.id))).map(r => [r.id, r.analysis])), send = new Set();
      for (const g of part) { const a = A.get(g.id); done++; if (!a || !g.errors) continue; let P = null; for (const x of g.errors) { if (x.by === 'j' || x.by === 'c' || !only(g, x)) continue; P ||= positions(g); const y = typesOf(P, x, a.e, a.pv), was = x.y; n.all++; if (was?.join() !== y.join() || x.yv !== VER) { back.push([g, x.p, was, x.by]); if (was && was[0] !== y[0]) { n.ch++; const k = was[0] + '>' + y[0]; n.mv.set(k, (n.mv.get(k) || 0) + 1); } x.y = y; x.yv = VER; send.add(g); } if (performance.now() - t0 > 30) { await breathe(); t0 = performance.now(); } } tell?.(done, games.length); }
      if (send.size) await store(send);
    } } finally { busy = false; } undo = back.length ? back : undo; return n;
  };
  /* Partidas analizadas antes de que hubiera tipos */
  T.upgrade = async () => { const L = X.games.list().filter(g => g.errors?.some(x => x.yv !== VER && !x.by)).sort((a, b) => (a.kind === 'online') - (b.kind === 'online')); if (!L.length) return; const say = t => { if (!$('par').hidden) $('gm').textContent = t; if (!$('inf').hidden) $('iw').textContent = t; }; let last = 0; await T.classify(L, (g, x) => x.yv !== VER, (a, b) => { if (a - last < 10 && a < b) return; last = a; say(a < b ? `Clasificando tus errores: ${a} de ${b} partidas.` : ''); }).catch(e => console.error(e)); undo = null; say(''); if (!$('inf').hidden) X.reports.show(); };
  T.ask = async (games, label, sel) => { // sel: errores a los que afecta
    const v = await menu('Reclasificar ' + label, [['Con las reglas, ahora mismo', 'r'], ['Con Claude, a partir de las descripciones', 'c']]); if (!v) return;
    if (v === 'c') { const r = await form('Pedir a Claude', [{ k: 't', t: 'Qué quieres que revise', type: 'area', v: `Reclasifica ${label}.` }], 'Dejar pedido', 'La app no puede llamar a Claude con tu plan. La petición queda guardada y Claude la hace cuando se lo pidas en el chat del proyecto Ajedrez.'); if (!r) return; (X.cfg().pide ||= []).push({ at: new Date().toISOString(), t: r.t, n: games.length }); X.saveCfg(); toast('Pedido guardado'); return; }
    const n = await T.classify(games, sel || (() => true), (a, b) => { $('iw').textContent = a < b ? `Reclasificando: ${a} de ${b} partidas.` : ''; }).catch(() => null); $('iw').textContent = ''; if (!n) return toast('No se ha podido reclasificar.');
    const mv = [...n.mv].sort((a, b) => b[1] - a[1]).slice(0, 8), r = await sheet('Reclasificados', [el('p', { textContent: `${n.all.toLocaleString('es')} errores revisados, ${n.ch.toLocaleString('es')} cambian de tipo. Los que has puesto tú o ha revisado Claude no se tocan.` }), ...mv.map(([k, c]) => { const [a, b] = k.split('>'); return el('p', { className: 'soft', textContent: `${T.name(a)} → ${T.name(b)}: ${c}` }); })], [...(n.ch ? [['Deshacer', 'u']] : []), ['Vale', true, 'main']]); if (r === 'u') await T.undo(); X.reports.show();
  };

  /* ---- evolución: errores por partida en las últimas 20 frente a las 40 anteriores ---- */
  T.state = (id, gs) => { const L = gs.filter(g => g.errors && g.played_at).sort((a, b) => b.played_at.localeCompare(a.played_at)), cnt = a => a.reduce((s, g) => s + g.errors.filter(x => T.of(x) === id).length, 0), A = L.slice(0, 20), B = L.slice(20, 60); if (A.length < 20 || B.length < 20) return null; const a = cnt(A), b = cnt(B), r1 = a / A.length, r0 = b / B.length, s = a + b < 5 ? ['Pocos datos', 'v0'] : !a ? ['Corregido', 'vg'] : !b ? ['Ha vuelto', 'vb'] : r1 < r0 * .7 ? ['Mejorando', 'vg'] : r1 > r0 * 1.3 ? ['En aumento', 'vb'] : ['Se mantiene', 'v0']; return { t: s[0], c: s[1], r1, r0 }; };

  /* ---- entrenamiento ---- */
  const LI = { taca: 'hangingPiece', tmate: 'mateIn2', tdob: 'fork', tcla: 'pin', tatr: 'trappedPiece', tdef: 'deflection', tcal: 'intermezzo', toca: 'middlegame', crec: 'intermezzo', renr: 'exposedKing', rcen: 'exposedKing', rata: 'kingsideAttack', lriv: 'defensiveMove', lesp: 'quietMove', lcon: 'crushing', frey: 'pawnEndgame', fpas: 'advancedPawn', ftec: 'endgame', zcol: 'rookEndgame' };
  T.similar = id => LI[real(id)];
  T.items = (id, gs) => gs.flatMap(g => (g.errors || []).filter(x => T.of(x) === id).map(x => [g, x]));
  T.train = (id, gs) => X.exercises.byType(id, T.items(id, gs || X.games.list()));
  /* El tipo que más puntos cuesta en presenciales, sin contar los que no tienen causa */
  T.worst = gs => { const m = new Map(); for (const g of gs) for (const x of g.errors || []) { const k = T.of(x); if (k !== 'x') m.set(k, (m.get(k) || 0) + Math.min(50, x.d)); } return [...m].sort((a, b) => b[1] - a[1]).map(x => x[0]); };

  /* ---- pantalla de tipos ---- */
  T.screen = (root, gs, open) => {
    const n = new Map(); for (const g of gs) for (const x of g.errors || []) { const k = T.of(x); n.set(k, (n.get(k) || 0) + 1); } const c = C(), again = () => X.reports.show(), o = [el('div', { className: 'act' }, el('button', { className: 'main', textContent: '+ Tipo nuevo', onclick: async () => { if (await T.create()) again(); } }), el('button', { textContent: 'Reclasificar todo', onclick: () => T.ask(gs.filter(g => g.errors?.length), 'todos los errores de este filtro') }), undo ? el('button', { textContent: 'Deshacer', onclick: () => T.undo().then(again) }) : '')];
    const pd = X.cfg().pide || []; if (pd.length) o.push(el('div', { className: 'coach' }, el('b', { textContent: 'Pedido a Claude' }), ...pd.map((p, i) => el('p', { className: 'pd' }, p.t, el('button', { className: 'fc', textContent: 'Quitar', onclick: () => { pd.splice(i, 1); X.saveCfg(); again(); } })))));
    for (const [f, name] of Object.entries(FAM)) { const L = T.list(true).filter(t => t.f === f); if (!L.length) continue; o.push(el('h3', { textContent: name }), ...L.map(t => { const h = c.hid.includes(t.id); return el('div', { className: 'tyr' + (h ? ' off' : '') }, el('div', {}, el('b', { textContent: t.n }), h ? el('span', { className: 'soft', textContent: ' oculto' }) : '', el('span', { className: 'soft sb', textContent: t.d })), el('button', { className: 'num', textContent: n.get(t.id) || 0, ariaLabel: `Ver ${n.get(t.id) || 0} errores`, disabled: !n.get(t.id), onclick: () => open(t.id) }), el('button', { textContent: 'Editar', onclick: () => edit(t).then(again) })); })); }
    root.append(...o);
  };
  async function edit(t) {
    const c = C(), h = c.hid.includes(t.id), v = await menu(t.n, [['Cambiar nombre o descripción', 'n'], t.id !== 'x' && ['Unir a otro tipo', 'm'], t.id !== 'x' && [h ? 'Volver a mostrar' : 'Ocultar de la lista', 'h'], ['Reclasificar los de este tipo', 'r'], t.own && ['Borrar', 'd', 'err']]); if (!v) return;
    if (v === 'n') { const r = await form(t.n, [{ k: 'n', t: 'Nombre', v: t.n, req: true }, ...(t.own ? [{ k: 'f', t: 'Grupo', opts: Object.entries(FAM).filter(([k]) => k !== 'X'), v: t.f }] : []), { k: 'd', t: 'Cómo reconocerlo', type: 'area', v: t.d }]); if (r) { const o = c.own.find(x => x.id === t.id); if (o) Object.assign(o, r); else c.ren[t.id] = { n: r.n, d: r.d }; } }
    if (v === 'm') { const k = await pickSheet('Unir «' + t.n + '» a…', ''); if (k && k !== '+' && real(k) !== t.id) { c.mer[t.id] = k; toast('Unidos'); } }
    if (v === 'h') c.hid = h ? c.hid.filter(x => x !== t.id) : [...c.hid, t.id];
    if (v === 'r') await T.ask(X.games.list().filter(g => g.errors?.some(x => T.of(x) === t.id)), `los de «${t.n}»`, (g, x) => T.of(x) === t.id);
    if (v === 'd' && await confirmar('Borrar tipo', `Los errores de «${t.n}» pasan a «Sin causa clara».`, 'Borrar')) c.own = c.own.filter(x => x.id !== t.id);
    X.saveCfg();
  }
  T.raw = k => (C().own.find(o => o.id === k) || {}).n || TIPOS[k]?.[1] || k; T.merged = () => Object.keys(C().mer).filter(k => C().mer[k]); T.split = k => { delete C().mer[k]; X.saveCfg(); };
  return T;
}
