// El error, centro de la app: tipos propios, cambios a mano, reclasificación, evolución y entrenamiento.
import { TIPOS, FAM, VER, classify, COND, facts, fitsCond, hasCond } from './tipos.js?v=22';
import { positions } from './analiza.js?v=22';
import { newId } from './core.js?v=22';
import { el, sheet, form, menu, confirmar, toast } from './ui.js?v=22';

/* Deja respirar a la pantalla sin que el navegador lo frene en pestañas tapadas */
const mc = new MessageChannel(), qs = []; mc.port1.onmessage = () => qs.shift()?.(); const breathe = () => new Promise(r => { qs.push(r); mc.port2.postMessage(0); });
const sp = s => (s || '').split(' ').filter(Boolean);
/* Tipos de un error con el análisis guardado de la partida */
const RULES = { own: [], dead: new Set() }; // tipos propios con condiciones y tipos eliminados
export function typesOf(P, x, e, pv, color) {
  const y = base(P, x, e, pv); if (!RULES.own.length) return y; let F2 = null;
  for (const o of RULES.own) { try { if (o.c.de?.length && !o.c.de.includes(y[0])) continue; if (fitsCond(o.c, F2 ||= facts(P, x, color))) return [o.id, ...y.filter(k => k !== 'x')].slice(0, 4); } catch { } } return y;
}
function base(P, x, e, pv) { try { return classify({ dead: RULES.dead, fen: P.fens[x.p], u: x.u, best: sp(pv?.[x.p] || x.b), ref: sp(pv?.[x.p + 1] || e?.[x.p + 1]?.[1]), a: x.a, b: x.c, phase: x.f }); } catch { return ['x']; } }
/* Pone tipo a los errores de una partida. Respeta lo que haya puesto Javier o Claude */
export function typeAll(g, P, errors, e, pv, old) { const nt = new Map((old || []).filter(x => x.nt).map(x => [x.p + x.u, x.nt])); for (const x of errors) if (nt.has(x.p + x.u)) x.nt = nt.get(x.p + x.u); const fix = new Map((old || []).filter(x => x.by === 'j' || x.by === 'c').map(x => [x.p + x.u, x])); for (const x of errors) { const o = fix.get(x.p + x.u); if (o) { x.y = o.y; x.by = o.by; } else { x.y = typesOf(P, x, e, pv, g.color); delete x.by; } x.yv = VER; } return errors; }

export function initTypes(X) {
  const { $, D } = X, T = {}, C = () => { const c = X.cfg().tipos ||= {}; c.own ||= []; c.ren ||= {}; c.del ||= []; c.mer ||= {}; if (c.hid) { c.del = [...new Set([...c.del, ...c.hid])]; delete c.hid; } return c; }; let undo = null, busy = false;
  const real = id => { const m = C().mer; for (let i = 0; m[id] && i < 9; i++) id = m[id]; return id; }, known = k => !!TIPOS[k] || C().own.some(o => o.id === k), alive = k => k === 'x' || (known(k) && !C().del.includes(k));
  T.rules = () => { const c = C(); RULES.dead = new Set(c.del); RULES.own = c.own.filter(o => hasCond(o.c) && !c.del.includes(o.id)).map(o => ({ id: o.id, c: o.c })).reverse(); };
  T.get = id => { id = real(id); const o = C().own.find(x => x.id === id), b = TIPOS[id], r = C().ren[id] || {}; return o ? { id, f: o.f || 'M', n: o.n, d: o.d || '', c: o.c, own: true } : b ? { id, f: r.f || b[0], n: r.n || b[1], d: r.d || b[2] } : { id: 'x', f: 'X', n: TIPOS.x[1], d: TIPOS.x[2] }; };
  T.of = x => { for (const k of x.y || []) { const r = real(k); if (alive(r)) return r; } return 'x'; }; T.fam = FAM; T.name = id => T.get(id).n;
  T.list = () => [...Object.keys(TIPOS), ...C().own.map(o => o.id)].filter(id => !C().mer[id] && alive(id)).map(T.get);
  T.who = x => ({ j: 'Puesto por ti', c: 'Revisado por Claude' })[x.by] || 'Automático';

  /* ---- cambiar el tipo ---- */
  const pickSheet = (title, cur) => { const b = [], end = v => e => e.target.closest('dialog').end(v); b.push(el('button', { type: 'button', className: 'mi', textContent: '+ Tipo nuevo', onclick: end('+') })); for (const [f, n] of Object.entries(FAM)) { const L = T.list().filter(t => t.f === f); if (!L.length) continue; b.push(el('h3', { textContent: n }), el('div', { className: 'tys' }, ...L.map(t => { const x = el('button', { type: 'button', textContent: t.n, title: t.d, onclick: end(t.id) }); x.setAttribute('aria-pressed', t.id === cur); return x; }))); } return sheet(title, b, [], 'wide'); };
  T.choose = async (title, cur) => { const v = await pickSheet(title, cur); return v === '+' ? T.create(null, true) : v; };
  /* Ficha de un tipo: nombre, grupo, descripción y condiciones para que la app lo reconozca sola */
  async function card(t) {
    const nm = el('input', { type: 'text', value: t?.n || '', placeholder: 'Cambiar damas sin necesidad' }), gr = el('select', {}, ...Object.entries(FAM).filter(([k]) => k !== 'X').map(([v, n]) => el('option', { value: v, textContent: n }))), ds = el('textarea', { rows: 2, value: t?.d || '', placeholder: 'Cómo se reconoce' }), err = el('p', { className: 'err' }), cond = JSON.parse(JSON.stringify(t?.c || {})), cnt = el('p', { className: 'soft', ariaLive: 'polite' }); gr.value = t?.f || 'M'; if (!gr.value) gr.value = 'M';
    let tk = 0; const count = async () => { const me = ++tk; if (!hasCond(cond)) { cnt.textContent = 'Sin condiciones, la app no sabe reconocerlo: lo pones tú a mano o se lo pides a Claude en el chat.'; return; } cnt.textContent = 'Contando…'; const n = await T.matches(cond, () => me !== tk); if (me === tk) cnt.textContent = `${n.toLocaleString('es', { useGrouping: 'always' })} ${n === 1 ? 'error cumple' : 'errores cumplen'} estas condiciones.`; };
    const chip = (k, v, n) => { const b = el('button', { type: 'button', textContent: n, onclick: () => { const L = cond[k] ||= []; const i = L.indexOf(v); i < 0 ? L.push(v) : L.splice(i, 1); if (!L.length) delete cond[k]; b.setAttribute('aria-pressed', i < 0); count(); } }); b.setAttribute('aria-pressed', !!cond[k]?.includes(v)); return b; };
    const de = el('details', { className: 'cde' }, el('summary', {}, el('span', { textContent: 'Solo si las reglas lo ponen en…' })), el('div', { className: 'tys' }, ...T.list().filter(z => !z.own && z.id !== t?.id).map(z => chip('de', z.id, z.n)))); de.open = !!cond.de;
    const box = !t || t.own ? [el('h3', { textContent: 'Condiciones' }), cnt, ...Object.entries(COND).map(([k, [n, L]]) => el('div', { className: 'cnd' }, el('span', { className: 'soft', textContent: n }), el('div', { className: 'tys' }, ...L.map(([v, x]) => chip(k, v, x))))), de] : [];
    if (box.length) count(); const r = await sheet(t ? t.n : 'Tipo nuevo', [el('label', { className: 'fld' }, 'Nombre', nm), el('label', { className: 'fld' }, 'Grupo', gr), el('label', { className: 'fld' }, 'Descripción', ds), ...box, err], [['Cancelar', null], [t ? 'Guardar' : 'Crear', () => { if (nm.value.trim()) return true; err.textContent = 'Falta el nombre.'; return undefined; }, 'main']], 'wide'); tk++; if (!r) return null;
    return { n: nm.value.trim(), f: gr.value, d: ds.value.trim(), c: hasCond(cond) ? cond : undefined };
  }
  const FC = new WeakMap();
  T.matches = async (cond, stop) => { let n = 0, t0 = performance.now(); for (const g of X.games.list()) { if (!g.errors?.length) continue; let P = null; for (const x of g.errors) { if (cond.de?.length && !cond.de.includes(x.y?.find(k => TIPOS[k]) || 'x')) continue; let f = FC.get(x); if (!f) { try { f = facts(P ||= positions(g), x, g.color); } catch { continue; } FC.set(x, f); } if (fitsCond(cond, f)) n++; } if (performance.now() - t0 > 30) { await breathe(); if (stop?.()) return 0; t0 = performance.now(); } } return n; };
  T.create = async (_, quiet) => { const r = await card(null); if (!r) return null; const id = newId('t-'); C().own.push({ id, ...r }); X.saveCfg(); T.rules(); if (r.c && !quiet && await confirmar('Tipo creado', '¿Busco ya qué errores van aquí? Los que has puesto a mano no se tocan.', 'Reclasificar')) await T.redo(X.games.list(), null); return id; };
  const store = async m => { const L = [...m]; for (let i = 0; i < L.length; i += 12) await Promise.all(L.slice(i, i + 12).map(g => D.updateGame(g.id, { errors: g.errors }))); }; T.store = g => D.updateGame(g.id, { errors: g.errors });
  /* items: [[partida, error]] */
  T.set = async (items, id, by = 'j') => { undo = { L: items.map(([g, x]) => [g, x.p, x.y, x.by]) }; const gs = new Set(); for (const [g, x] of items) { x.y = [id, ...(x.y || []).filter(k => k !== id && k !== 'x')].slice(0, 4); x.by = by; gs.add(g); } try { await store(gs); return true; } catch { toast('No se ha podido guardar.'); return false; } };
  T.canUndo = () => !!undo; T.undo = async () => { const u = undo; undo = null; if (!u) return; if (u.del) { const c = C(); c.del = c.del.filter(k => k !== u.del); X.saveCfg(); T.rules(); } const gs = new Set(); for (const [g, p, y, by] of u.L) { const x = g.errors?.find(z => z.p === p); if (!x) continue; x.y = y; if (by) x.by = by; else delete x.by; gs.add(g); } await store(gs).then(() => toast('Deshecho')).catch(() => toast('No se ha podido guardar.')); };

  /* ---- clasificar con las reglas ---- */
  /* only(g, x): qué errores se tocan. force: también los puestos a mano (solo al eliminar su tipo) */
  T.classify = async (games, only, tell, force) => {
    if (busy) return null; busy = true; T.rules(); const back = [], n = { ch: 0, all: 0, man: 0, mv: new Map() }; let done = 0, t0 = performance.now(); games = games.filter(g => g.errors?.some(x => only(g, x)));
    try { for (let i = 0; i < games.length; i += 20) {
      const part = games.slice(i, i + 20), A = new Map((await D.getAnalyses(part.map(g => g.id))).map(r => [r.id, r.analysis])), send = new Set();
      for (const g of part) { const a = A.get(g.id); done++; if (!a || !g.errors) continue; let P = null; for (const x of g.errors) { if (!only(g, x)) continue; const man = x.by === 'j' || x.by === 'c'; if (man && !force) { n.man++; continue; } const o0 = T.of(x); P ||= positions(g); const y = typesOf(P, x, a.e, a.pv, g.color), was = x.y; n.all++; if (was?.join() !== y.join() || x.yv !== VER || man) { back.push([g, x.p, was, x.by]); x.y = y; x.yv = VER; delete x.by; const now = T.of(x), k0 = force || o0; if (was && k0 !== now) { n.ch++; const k = k0 + '>' + now; n.mv.set(k, (n.mv.get(k) || 0) + 1); } send.add(g); } if (performance.now() - t0 > 30) { await breathe(); t0 = performance.now(); } } tell?.(done, games.length); }
      if (send.size) await store(send);
    } } finally { busy = false; } undo = back.length ? { L: back } : undo; return n;
  };
  /* Partidas analizadas antes de que hubiera tipos */
  T.upgrade = async () => { const L = X.games.list().filter(g => g.errors?.some(x => x.yv !== VER && !x.by)).sort((a, b) => (a.kind === 'online') - (b.kind === 'online')); if (!L.length) return; const say = t => { if (!$('par').hidden) $('gm').textContent = t; if (!$('inf').hidden) $('iw').textContent = t; }; let last = 0; await T.classify(L, (g, x) => x.yv !== VER, (a, b) => { if (a - last < 10 && a < b) return; last = a; say(a < b ? `Clasificando tus errores: ${a} de ${b} partidas.` : ''); }).catch(e => console.error(e)); undo = null; say(''); if (!$('inf').hidden) X.reports.show(); };
  const tell = t => (a, b) => { $('iw').textContent = a < b ? `${t}: ${a} de ${b} partidas.` : ''; };
  /* sel: tipos que se reclasifican (Set), una función, o nada para todos */
  T.redo = async (games, sel, label = 'todos') => {
    const only = typeof sel === 'function' ? sel : sel ? (g, x) => sel.has(T.of(x)) : () => true; const n = await T.classify(games, only, tell('Reclasificando')).catch(e => { console.error(e); return null; }); $('iw').textContent = ''; if (!n) return toast('No se ha podido reclasificar.');
    const r = await report(n, 'Reclasificados', n.man ? `${n.man.toLocaleString('es', { useGrouping: 'always' })} puestos a mano o revisados por Claude no se tocan.` : ''); if (r === 'u') await T.undo(); if (r === 'c') await askClaude(label, games.length); X.reports.show();
  };
  const report = (n, title, extra) => { const mv = [...n.mv].sort((a, b) => b[1] - a[1]).slice(0, 8); return sheet(title, [el('p', { textContent: `${n.all.toLocaleString('es', { useGrouping: 'always' })} errores revisados, ${n.ch.toLocaleString('es', { useGrouping: 'always' })} cambian de tipo. ${extra}` }), ...mv.map(([k, c]) => { const [a, b] = k.split('>'); return el('p', { className: 'soft', textContent: `${T.name(a)} → ${T.name(b)}: ${c}` }); })], [...(n.all && title !== 'Tipo eliminado' ? [['Pedir a Claude', 'c']] : []), ...(n.ch || title === 'Tipo eliminado' ? [['Deshacer', 'u']] : []), ['Vale', true, 'main']]); };
  async function askClaude(label, k) { const r = await form('Pedir a Claude', [{ k: 't', t: 'Qué quieres que revise', type: 'area', v: `Reclasifica ${label}.` }], 'Dejar pedido', 'La app no puede llamar a Claude con tu plan. La petición queda guardada y Claude la hace cuando se lo pidas en el chat del proyecto Ajedrez.'); if (!r) return; (X.cfg().pide ||= []).push({ at: new Date().toISOString(), t: r.t, n: k }); X.saveCfg(); toast('Pedido guardado'); }
  T.remove = async id => {
    const its = X.games.list().flatMap(g => (g.errors || []).filter(x => T.of(x) === id).map(x => [g, x])), man = its.filter(([, x]) => x.by === 'j' || x.by === 'c').length, nm = T.name(id);
    if (!await confirmar('Eliminar tipo', its.length ? `«${nm}» tiene ${its.length.toLocaleString('es', { useGrouping: 'always' })} ${its.length === 1 ? 'error' : 'errores'}${man ? `, ${man.toLocaleString('es', { useGrouping: 'always' })} puestos a mano o por Claude` : ''}. Se reparten entre los tipos que quedan, y los que la app no sepa van a «Sin causa clara».` : `«${nm}» no tiene errores.`, 'Eliminar')) return;
    const S = new Set(its.map(x => x[1])); C().del.push(id); X.saveCfg(); T.rules(); if (!its.length) { undo = { L: [], del: id }; toast('Tipo eliminado'); return X.reports.show(); }
    const n = await T.classify([...new Set(its.map(x => x[0]))], (g, x) => S.has(x), tell('Repartiendo sus errores'), id).catch(e => { console.error(e); return null; }); $('iw').textContent = ''; if (!n) return toast('No se han podido repartir todos. Pulsa Reclasificar.'); undo = { L: undo?.L || [], del: id }; const r = await report(n, 'Tipo eliminado', ''); if (r === 'u') await T.undo(); X.reports.show();
  };
  T.edit = async id => { const t = T.get(id), c = C(), r = await card(t); if (!r) return; const o = c.own.find(x => x.id === t.id), was = JSON.stringify(o?.c); if (o) { Object.assign(o, r); if (!r.c) delete o.c; } else c.ren[t.id] = { n: r.n, f: r.f, d: r.d }; X.saveCfg(); T.rules(); if (o && r.c && JSON.stringify(r.c) !== was && await confirmar('Condiciones cambiadas', '¿Reclasifico los errores con las condiciones nuevas?', 'Reclasificar')) return T.redo(X.games.list(), null); };
  T.deleted = () => C().del.filter(known).map(id => ({ id, n: C().own.find(o => o.id === id)?.n || C().ren[id]?.n || TIPOS[id][1] }));
  T.restore = async id => { C().del = C().del.filter(k => k !== id); X.saveCfg(); T.rules(); if (await confirmar('Tipo recuperado', '¿Reclasifico para que vuelva a tener errores?', 'Reclasificar')) return T.redo(X.games.list(), null); };
  T.pending = () => X.cfg().pide || [];

  /* ---- evolución: últimas 25 presenciales y 50 online frente a todas las anteriores de su clase ---- */
  /* L: cuántas de las últimas por clase; min: cuántas anteriores hacen falta. last: media por partida en esas últimas */
  const SORTED = new WeakMap(), byDate = games => { let o = SORTED.get(games); if (!o) { o = {}; for (const k of ['lenta', 'online']) o[k] = games.filter(g => g.kind === k && g.errors && g.summary && g.played_at).sort((a, b) => b.played_at.localeCompare(a.played_at)); SORTED.set(games, o); } return o; };
  T.trend = (hit, games, L = { lenta: 25, online: 50 }, min = 25) => {
    let act = 0, exp = 0, na = 0, la = 0, ln = 0; const t = [], S = byDate(games); for (const k of ['lenta', 'online']) { const N = L[k], A = S[k].slice(0, N), B = S[k].slice(N); if (A.length < N) continue; const c = a => a.reduce((s, g) => s + g.errors.reduce((z, x) => z + (hit(x, g) ? 1 : 0), 0), 0), a = c(A); la += a; ln += N; if (B.length < min) continue; const b = c(B); act += a; exp += b / B.length * N; na += N; t.push(`${(a / N).toFixed(2).replace('.', ',')} en las últimas ${N} ${k === 'lenta' ? 'presenciales' : 'online'}, ${(b / B.length).toFixed(2).replace('.', ',')} en las ${B.length} anteriores`); }
    const last = ln ? la / ln : null; if (!na) return { last }; const d = act - exp, flat = Math.abs(d) < exp * .15 || Math.abs(d) <= Math.sqrt(Math.max(exp, 4)); return { last, k: flat ? 'eq' : d < 0 ? 'dn' : 'up', t: t.join('. ') + '.' };
  };

  /* ---- entrenamiento ---- */
  const LI = { taca: 'hangingPiece', tmate: 'mateIn2', tdob: 'fork', tcla: 'pin', tatr: 'trappedPiece', tdef: 'deflection', tcal: 'intermezzo', toca: 'middlegame', crec: 'intermezzo', renr: 'exposedKing', rcen: 'exposedKing', rata: 'kingsideAttack', lriv: 'defensiveMove', lesp: 'quietMove', lcon: 'crushing', frey: 'pawnEndgame', fpas: 'advancedPawn', ftec: 'endgame', zcol: 'rookEndgame' };
  T.similar = id => LI[real(id)];
  T.items = (id, gs) => gs.flatMap(g => (g.errors || []).filter(x => T.of(x) === id).map(x => [g, x]));
  T.train = (id, gs) => X.exercises.byType(id, T.items(id, gs || X.games.list()));
  /* El tipo que más puntos cuesta en presenciales, sin contar los que no tienen causa */
  T.worst = gs => { const m = new Map(); for (const g of gs) for (const x of g.errors || []) { const k = T.of(x); if (k !== 'x') m.set(k, (m.get(k) || 0) + Math.min(50, x.d)); } return [...m].sort((a, b) => b[1] - a[1]).map(x => x[0]); };
  return T;
}
