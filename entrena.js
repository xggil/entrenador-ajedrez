// Lo que comparten los tres entrenadores: estado de cada ejercicio, totales, sorteo y tablas del informe.
import { el, sheet } from './ui.js?v=31';
const DAY = 864e5, nf = n => n.toLocaleString('es', { useGrouping: 'always' });
/* s: [nivel, vence, bien, mal, última vez]. Cuenta el último resultado. Bien hace más de `meses` vuelve a pendiente;
   lo prioritario (crítico, con mal historial, desvíos) vuelve en un tercio del tiempo */
export const poor = s => !!s && s[3] >= 2 && s[3] / (s[2] + s[3]) >= .4;
export const state = (s, months, hot) => !s ? 'new' : s[0] < 1 ? 'ko' : Date.now() - s[4] > months * 30.4 * DAY / (hot || poor(s) ? 3 : 1) ? 'old' : 'ok';
export function tally(items, st) { const o = { t: items.length, ok: 0, ko: 0, new: 0, old: 0 }; for (const x of items) o[st(x)]++; o.done = o.ok + o.ko; o.pend = o.new + o.old; return o; }
/* Sorteo: lo fallado vuelve a las pocas jugadas; lo pendiente sale al azar, con más peso para lo prioritario.
   Con todo hecho, repaso libre de lo que ya sabes */
export function picker() {
  let n = 0, again = [], recent = []; const R = {
    done(id, ok) { n++; again = again.filter(x => x.id !== id); if (!ok) again.push({ id, at: n + 3 }); },
    reset() { again = []; }, seen: id => recent.includes(id),
    next(items, st, weight) {
      if (!items.length) return null; const by = new Map(items.map(x => [x.id, x])), a = again.find(x => x.at <= n && by.has(x.id)); let r = a && by.get(a.id);
      if (!r) { const free = items.filter(x => !recent.includes(x.id)), F = free.length ? free : items, S = new Map(F.map(x => [x, st(x)])); let P = F.filter(x => S.get(x) !== 'ok'); if (!P.length) P = F; let sum = 0; const W = P.map(x => { const w = weight(x) * (S.get(x) === 'ko' ? 4 : 1); sum += w; return w; }); let q = Math.random() * sum; r = P.at(-1); for (let i = 0; i < P.length; i++) if ((q -= W[i]) <= 0) { r = P[i]; break; } }
      recent = [r.id, ...recent].slice(0, Math.min(8, Math.floor(items.length / 2))); return r;
    },
  }; return R;
}
/* Totales de la selección, siempre a la vista */
export function strip(B, c, name, onKo) {
  const cell = (cls, n, t, f) => el(f && n ? 'button' : 'span', { className: 'st1 ' + cls, onclick: f && n ? f : null, title: f && n ? 'Ver cuáles son' : '' }, el('b', { className: 'num', textContent: nf(n) }), t), w = (n, k) => { const i = el('i', { className: k }); i.style.width = c.t ? n / c.t * 100 + '%' : 0; return i; };
  B.replaceChildren(el('div', { className: 'stc' }, cell('', c.t, name), cell('', c.done, 'Hechos'.replace('os', name === 'Líneas' ? 'as' : 'os')), cell('sok', c.ok, 'OK'), cell('sko', c.ko, 'KO', onKo), cell('', c.pend, 'Pendientes')), el('div', { className: 'stb' }, w(c.ok, 'cok'), w(c.ko, 'cko')));
}
/* Tabla del informe: filas {n, items, sub, go}. st: estado de cada ejercicio; S: historial de cada uno */
export function table(title, rows, st, S, open, redo) {
  const line = (cls, r, id) => { const c = tally(r.items, st), h = r.items.reduce((a, x) => { const s = S(x); return s ? [a[0] + s[2], a[1] + s[3]] : a; }, [0, 0]), t = h[0] + h[1], op = open.has(id), w = (n, k) => { const i = el('i', { className: k }); i.style.width = n / (c.t || 1) * 100 + '%'; return i; };
    return el('div', { className: 'etr ' + cls }, el('button', { className: 'ptn e0', disabled: !r.sub?.length, onclick: () => { op ? open.delete(id) : open.add(id); redo(); } }, r.sub?.length ? el('i', { className: 'cv2' + (op ? ' o' : '') }) : '', r.n), el('span', { className: 'stb e1' }, w(c.ok, 'cok'), w(c.ko, 'cko')), ...[[c.t], [c.done], [c.ok, 'xok'], [c.ko, 'xko'], [c.pend]].map(([n, k], i) => el('span', { className: `num e${i + 2} ${n ? k || '' : ''}`, textContent: nf(n) })), el('span', { className: 'num e7', textContent: t ? Math.round(h[0] / t * 100) + ' %' : '–', title: t ? `${nf(h[0])} bien y ${nf(h[1])} mal en total` : 'Sin hacer' }), r.go ? el('button', { className: 'e8 fc', textContent: 'Entrenar', onclick: r.go }) : el('span')); };
  const o = [el('div', { className: 'etr eth soft' }, ...[title, '', 'Total', 'Hechos', 'OK', 'KO', 'Pend.', 'Acierto', ''].map((t, i) => el('span', { className: 'e' + i, textContent: t })))];
  for (const r of rows) { const id = title + r.n; o.push(line('ptg', r, id)); if (open.has(id)) for (const z of r.sub || []) o.push(line('pts', z, id + z.n)); } return el('div', { className: 'etw' }, ...o);
}
export const pickList = (title, L) => sheet(title, L.map(([t, d, f]) => el('div', { className: 'wk' }, el('div', {}, el('b', { textContent: t }), d ? el('br') : '', el('span', { className: 'soft', textContent: d || '' })), el('button', { textContent: 'Repetir', onclick: e => { e.target.closest('dialog').end(null); f(); } }))), [], 'wide');
