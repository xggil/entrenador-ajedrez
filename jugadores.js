// Jugadores con su ficha FIDE. La lista oficial se baja sola cada mes (tarea de GitHub, rama «fide») y aquí se lee por trozos.
import { el, sheet, toast } from './ui.js?v=36';
const BASE = 'https://raw.githubusercontent.com/xggil/entrenador-ajedrez/fide/', MEM = new Map();
export const flat = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
const toks = s => flat(s).split(' ').filter(Boolean), LINK = new Set(['de', 'la', 'del', 'i', 'y', 'van', 'von', 'da', 'dos', 'el']), get = async f => { const r = await fetch(BASE + f); if (r.status === 404) return null; if (!r.ok) throw new Error('fide ' + r.status); return r.json(); };
/* Datos de la lista: {ym: 202612, at, n} */
export const listInfo = () => MEM.get('i') || (MEM.set('i', get('info.json').catch(e => { MEM.delete('i'); throw e; })), MEM.get('i'));
const shard = k => MEM.get(k) || (MEM.set(k, get(k + '.json').then(x => x || []).catch(e => { MEM.delete(k); throw e; })), MEM.get(k));
/* Formas catalana y castellana del mismo nombre */
const EQ = Object.fromEntries('joan juan|josep jose|jordi jorge|lluis luis|miquel miguel|pere pedro|pau pablo|francesc francisco|xavier javier|antoni antonio|andreu andres|joaquim joaquin|manel manuel|enric enrique|ramon raimundo|carles carlos|marc marcos|amadeu amadeo|constanti constantino|artur arturo|ferran fernando|jaume jaime|albert alberto|robert roberto|rafel rafael|ricard ricardo|eduard eduardo|vicenc vicente|esteve esteban|guillem guillermo|domenec domingo|ignasi ignacio|climent clemente|eugeni eugenio|frederic federico|agusti agustin|marti martin'.split('|').flatMap(p => { const [a, b] = p.split(' '); return [[a, b], [b, b]]; }));
const eq = t => EQ[t] || t;
const near = (a, b) => { if (a === b) return 0; if (eq(a) === eq(b)) return .3; if (Math.min(a.length, b.length) < 3 || Math.abs(a.length - b.length) > 1) return 9; let i = 0; while (i < a.length && a[i] === b[i]) i++; let j = 0; while (j < Math.min(a.length, b.length) - i && a.at(-1 - j) === b.at(-1 - j)) j++; return Math.max(a.length, b.length) - i - j <= 1 ? .6 : 9; };
/* Parecido entre un nombre escrito y el de una ficha: 0 = el mismo; null = no es */
export function dist(name, fide) {
  const A = toks(name).filter(t => !LINK.has(t)), [ap, no = ''] = fide.split(','), S = toks(ap).filter(t => !LINK.has(t)), N = toks(no).filter(t => !LINK.has(t)), F = [...S, ...N]; if (A.length < 2 || !S.length) return null; const used = new Set(); let d = 0, sur = false, nam = false;
  for (const t of A) { let b = 9, k = -1; F.forEach((f, i) => { if (used.has(i)) return; const q = t.length === 1 && i >= S.length && f[0] === t ? .4 : near(t, f); if (q < b) { b = q; k = i; } }); if (b > 1) return null; used.add(k); d += b; if (k < S.length) sur ||= k === 0; else nam = true; }
  if (!sur || (!nam && N.length)) return null; return d + (F.length - A.length) * .15;
}
/* Busca en la lista. elo: para ordenar y afinar. Devuelve [{id, n, fed, t, elo, d}] */
export async function search(name, elo) {
  const T = [...new Set(toks(name).filter(t => t.length > 1 && !LINK.has(t)))].slice(0, 5); if (T.length < 2) return []; const o = []; for (const L of await Promise.all([...new Set([...T, ...toks(name).filter(t => LINK.has(t) && t.length > 1)].map(t => t.slice(0, 2)))].map(shard))) for (const [id, n, fed, t, e] of L) { const d = dist(name, n); if (d != null) o.push({ id: +id, n, fed, t, elo: e || null, d }); }
  return o.sort((a, b) => a.d - b.d || (elo ? Math.abs((a.elo || 0) - elo) - Math.abs((b.elo || 0) - elo) : (b.fed === 'ESP') - (a.fed === 'ESP') || (b.elo || 0) - (a.elo || 0)));
}
/* El único que cuadra, o null si hay duda. gap: diferencia de Elo que se admite (más si han pasado años) */
export function sure(L, elo, gap = 150) { if (!L.length) return null; let C = L.filter(x => x.d <= L[0].d + .1); if (elo) { const K = L.filter(x => x.elo && Math.abs(x.elo - elo) <= gap); if (K.length === 1 && K[0].d < 1) return K[0]; if (C.length === 1 && C[0].elo && Math.abs(C[0].elo - elo) > gap * 2) return null; C = C.filter(x => K.includes(x)); } return C.length === 1 && C[0].d < .7 ? C[0] : null; }
/* Nombre de la ficha, con las tildes que tuviera el escrito */
export function pretty(fide, typed = []) { const W = new Map(); for (const s of [].concat(typed)) for (const w of (s || '').split(/[\s,]+/)) if (w && /[^\x00-\x7f]/.test(w)) W.set(flat(w).replace(/ /g, ''), w); return fide.split(' ').map(w => { const c = w.endsWith(',') ? ',' : '', b = c ? w.slice(0, -1) : w, x = W.get(flat(b).replace(/ /g, '')); return (x ? x[0].toUpperCase() + x.slice(1) : b) + c; }).join(' '); }
/* Elo estándar en un mes: la lista del mes si es la de ahora; si no, el histórico oficial que publica Lichess */
export async function eloOn(id, day, now) {
  const d = new Date(day || Date.now()), m = d.getFullYear() * 100 + d.getMonth() + 1, i = await listInfo().catch(() => null); if (i && m >= i.ym) return now || null; if (m < 201502) return null;
  try { const h = await fetch(`https://lichess.org/api/fide/player/${id}/ratings`).then(r => r.ok ? r.json() : null); let v = null; for (const n of h?.standard || []) { if (Math.floor(n / 1e4) <= m) v = n % 1e4; else break; } return v > 999 ? v : null; } catch { return null; }
}
export const tell = p => [p.t, p.fed, p.elo, 'ID ' + p.id].filter(Boolean).join(' · ');
/* Lista corta para elegir. Devuelve la ficha, 0 (ninguno) o null (cancelar) */
export const choose = (name, L, intro) => sheet(`¿Quién es ${name}?`, [intro ? el('p', { className: 'soft', textContent: intro }) : '', ...L.slice(0, 8).map(p => el('button', { type: 'button', className: 'mi mi2', onclick: e => e.target.closest('dialog').end(p) }, el('span', {}, el('b', { textContent: p.n }), el('span', { className: 'soft sb', textContent: tell(p) })))), el('button', { type: 'button', className: 'mi', textContent: 'Ninguno de estos', onclick: e => e.target.closest('dialog').end(0) })]);
/* Sin preguntar: solo si el nombre cuadra y el Elo que tenía ese mes también, y nadie más encaja */
export async function match(name, elo, day) {
  if (!elo) return null; const L = await search(name).catch(() => []); if (!L.length) return null; const C = L.filter(x => x.d <= L[0].d + .35).slice(0, 8), ok = [];
  for (const x of C) { const h = await eloOn(x.id, day, x.elo); if (h && Math.abs(h - elo) <= 60) ok.push(x); } return ok.length === 1 && ok[0].d <= .75 ? ok[0] : null;
}
