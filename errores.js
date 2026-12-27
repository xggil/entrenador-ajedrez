// El error, centro de la app: tipo y origen, cambios a mano, evolución y entrenamiento.
import { TIPOS, FAM, VER, ORIG, OLD, classify } from './tipos.js?v=28';
import { positions } from './analiza.js?v=28';
import { el, sheet, toast } from './ui.js?v=28';

/* Deja respirar a la pantalla sin que el navegador lo frene en pestañas tapadas */
const mc = new MessageChannel(), qs = []; mc.port1.onmessage = () => qs.shift()?.(); const breathe = () => new Promise(r => { qs.push(r); mc.port2.postMessage(0); });
const sp = s => (s || '').split(' ').filter(Boolean), num = (v, n = 2) => v.toFixed(n).replace('.', ',');
/* Tipo y origen de un error con el análisis guardado de la partida */
export function typeOf(P, x, e, pv) { try { return classify({ fen: P.fens[x.p], u: x.u, best: sp(pv?.[x.p] || x.b), ref: sp(pv?.[x.p + 1] || e?.[x.p + 1]?.[1]), a: x.a, b: x.c, a0: x.p ? e?.[x.p - 1]?.[0] : null, phase: x.f, pf: x.p ? P.fens[x.p - 1] : null, pu: x.p ? P.info[x.p - 1].u : null }); } catch (er) { console.warn(er); return { y: 'x', o: 'e' }; } }
/* Lo que haya puesto a mano Javier o Claude (o) se respeta; los tipos antiguos se traducen si tienen equivalente */
function put(x, r, o) { x.y = [r.y]; x.o = r.o; delete x.by; delete x.oj; if (o?.by) { const k = TIPOS[o.y?.[0]] ? o.y[0] : x.f !== 2 && r.y !== 'mat' ? OLD[o.y?.[0]] : null; if (k) { x.y = [k]; x.by = o.by; } else if (o.y?.[0] === 'lriv') x.o = 'r'; } if (o?.oj) { x.o = o.o; x.oj = 1; } x.yv = VER; return x; }
export function typeAll(g, P, errors, e, pv, old) { const was = new Map((old || []).map(x => [x.p + x.u, x])); for (const x of errors) { const o = was.get(x.p + x.u); if (o?.nt) x.nt = o.nt; if (o?.z) x.z = o.z; put(x, typeOf(P, x, e, pv), o); } return errors; }

export function initTypes(X) {
  const { $, D } = X, T = {}; let undo = null, busy = false;
  T.get = id => { const b = TIPOS[id] || TIPOS.x; return { id: TIPOS[id] ? id : 'x', f: b[0], n: b[1], d: b[2] }; }; T.of = x => TIPOS[x.y?.[0]] ? x.y[0] : 'x'; T.fam = FAM; T.list = () => Object.keys(TIPOS).map(T.get);
  /* Nombre fuera de su grupo: «Otros» solo no dice nada */
  T.name = id => { const t = T.get(id); return t.n === 'Otros' ? `${FAM[t.f]}: otros` : t.f === 'F' && id !== 'fre' ? `Final: ${t.n.toLowerCase()}` : t.n; };
  T.org = x => ORIG[x.o] ? x.o : 'e'; T.orig = ORIG; T.rules = () => {}; T.who = x => ({ j: 'Puesto por ti', c: 'Revisado por Claude' })[x.by] || 'Automático';

  /* ---- cambiar a mano ---- */
  T.choose = (title, cur) => { const b = [], end = v => e => e.target.closest('dialog').end(v); for (const [f, n] of Object.entries(FAM)) { const L = T.list().filter(t => t.f === f); if (f !== 'X') b.push(el('h3', { textContent: n })); b.push(el('div', { className: 'tys' }, ...L.map(t => { const x = el('button', { type: 'button', textContent: t.n, title: t.d, onclick: end(t.id) }); x.setAttribute('aria-pressed', t.id === cur); return x; }))); } return sheet(title, b, [], 'wide'); };
  T.chooseOrg = cur => { const end = v => e => e.target.closest('dialog').end(v); return sheet('Origen del error', Object.entries(ORIG).map(([k, [n, d]]) => { const b = el('button', { type: 'button', className: 'mi mi2', onclick: end(k) }, el('span', {}, el('b', { textContent: n + (k === cur ? ' ✓' : '') }), el('span', { className: 'soft sb', textContent: d }))); return b; })); };
  const store = async m => { const L = [...m]; for (let i = 0; i < L.length; i += 12) await Promise.all(L.slice(i, i + 12).map(g => D.updateGame(g.id, { errors: g.errors }))); }; T.store = g => D.updateGame(g.id, { errors: g.errors });
  /* items: [[partida, error]] */
  T.set = async (items, id, by = 'j') => { undo = { L: items.map(([g, x]) => [g, x.p, x.y, x.by]) }; const gs = new Set(); for (const [g, x] of items) { x.y = [id]; x.by = by; gs.add(g); } try { await store(gs); return true; } catch { toast('No se ha podido guardar.'); return false; } };
  T.setOrg = async (g, x, o) => { x.o = o; x.oj = 1; try { await T.store(g); return true; } catch { toast('No se ha podido guardar.'); return false; } };
  T.canUndo = () => !!undo; T.undo = async () => { const u = undo; undo = null; if (!u) return; const gs = new Set(); for (const [g, p, y, by] of u.L) { const x = g.errors?.find(z => z.p === p); if (!x) continue; x.y = y; if (by) x.by = by; else delete x.by; gs.add(g); } await store(gs).then(() => toast('Deshecho')).catch(() => toast('No se ha podido guardar.')); };

  /* ---- clasificar con las reglas las partidas que aún no lo están ---- */
  T.classify = async (games, tell) => {
    if (busy) return 0; busy = true; let done = 0, n = 0, t0 = performance.now();
    try { for (let i = 0; i < games.length; i += 20) { const part = games.slice(i, i + 20), A = new Map((await D.getAnalyses(part.map(g => g.id))).map(r => [r.id, r.analysis])), send = []; for (const g of part) { const a = A.get(g.id); done++; if (!a || !g.errors) continue; const P = positions(g); for (const x of g.errors) { if (x.yv === VER) continue; put(x, typeOf(P, x, a.e, a.pv), { ...x }); n++; if (performance.now() - t0 > 30) { await breathe(); t0 = performance.now(); } } send.push(g); } await store(send); tell?.(done, games.length); } } finally { busy = false; } return n;
  };
  T.upgrade = async () => { const L = X.games.list().filter(g => g.errors?.some(x => x.yv !== VER)).sort((a, b) => (a.kind === 'online') - (b.kind === 'online')); if (!L.length) return 0; const say = t => { if (!$('par').hidden) $('gm').textContent = t; if (!$('inf').hidden) $('iw').textContent = t; }; let last = 0; const n = await T.classify(L, (a, b) => { if (a - last < 10 && a < b) return; last = a; say(a < b ? `Clasificando tus errores: ${a} de ${b} partidas.` : ''); }).catch(e => { console.error(e); return 0; }); say(''); if (!$('inf').hidden) X.reports.show(); return n; };
  T.pending = () => X.cfg().pide || [];

  /* ---- evolución: las últimas partidas frente a todas las anteriores de su clase ---- */
  /* L: cuántas de las últimas por clase. Hacen falta 4 anteriores, y cuantas menos haya, mayor tiene que ser el cambio */
  const SORTED = new WeakMap(), byDate = games => { let o = SORTED.get(games); if (!o) { o = {}; for (const k of ['lenta', 'online']) o[k] = games.filter(g => g.kind === k && g.errors && g.summary && g.played_at).sort((a, b) => b.played_at.localeCompare(a.played_at)); SORTED.set(games, o); } return o; };
  T.trend = (hit, games, L = { lenta: 25, online: 50 }) => {
    let act = 0, exp = 0, vr = 0, la = 0, ln = 0; const t = [], S = byDate(games), c = a => a.reduce((s, g) => s + g.errors.reduce((z, x) => z + (hit(x, g) ? 1 : 0), 0), 0);
    for (const k of ['lenta', 'online']) { const N = L[k], A = S[k].slice(0, N), B = S[k].slice(N); if (A.length < N) continue; const a = c(A); la += a; ln += N; if (B.length < 4) continue; const b = c(B), e = b / B.length * N; act += a; exp += e; vr += e * (1 + N / B.length); t.push(`${k === 'lenta' ? 'Presenciales' : 'Online'}: ${num(a / N)} en las últimas ${N}; ${num(b / B.length)} en las ${B.length} anteriores`); }
    const last = ln ? la / ln : null; if (!t.length) return { last }; const d = act - exp, flat = Math.abs(d) < exp * .15 || d * d <= Math.max(vr, 4); return { last, k: flat ? 'eq' : d < 0 ? 'dn' : 'up', t: t.join('. ') + '.' };
  };

  /* ---- entrenamiento ---- */
  const LI = { sin: 'hangingPiece', dob: 'fork', cla: 'pin', des: 'discoveredAttack', atr: 'trappedPiece', dev: 'deflection', int: 'intermezzo', mat: 'mate', fto: 'rookEndgame', fpe: 'pawnEndgame', fda: 'queenEndgame', fme: 'minorEndgame', fre: 'pawnEndgame', zen: 'exposedKing', zre: 'exposedKing' };
  T.similar = id => LI[id]; T.items = (id, gs) => gs.flatMap(g => (g.errors || []).filter(x => T.of(x) === id).map(x => [g, x])); T.train = id => X.exercises.byType(id);
  return T;
}
