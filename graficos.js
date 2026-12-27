// Gráficas en el tiempo: varios paneles con el mismo eje, detalle al pasar, desplazamiento y ampliación.
import { el } from './ui.js?v=31';
const NS = 'http://www.w3.org/2000/svg', sv = (t, a = {}, ...k) => { const e = document.createElementNS(NS, t); for (const x in a) if (a[x] != null) e.setAttribute(x, a[x]); e.append(...k); return e; };
const loc = (i, m) => new Date(2000, i, 15).toLocaleDateString('es', { month: m }).replace('.', ''), cap = t => t[0].toUpperCase() + t.slice(1);
/* Periodos: d día, w semana, m mes, q trimestre, y año. Cada uno se numera seguido, para que los huecos se vean */
const DAY = 864e5, dayNo = d => Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) / DAY), un = n => new Date(n * DAY), dm = d => `${d.getUTCDate()} ${loc(d.getUTCMonth(), 'short')}`;
export const PER = {
  d: { t: 'Día', id: d => dayNo(d), lab: k => dm(un(k)), long: k => cap(un(k).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })) },
  w: { t: 'Semana', id: d => Math.floor((dayNo(d) + 3) / 7), lab: k => dm(un(k * 7 - 3)), long: k => `Semana del ${dm(un(k * 7 - 3))} al ${dm(un(k * 7 + 3))} de ${un(k * 7 + 3).getUTCFullYear()}` },
  m: { t: 'Mes', id: d => d.getFullYear() * 12 + d.getMonth(), lab: k => `${loc(k % 12, 'short')}-${String(Math.floor(k / 12)).slice(2)}`, long: k => `${cap(loc(k % 12, 'long'))} de ${Math.floor(k / 12)}` },
  q: { t: 'Trimestre', id: d => d.getFullYear() * 4 + Math.floor(d.getMonth() / 3), lab: k => `${loc(k % 4 * 3 + 2, 'short')}-${String(Math.floor(k / 4)).slice(2)}`, long: k => `${cap(loc(k % 4 * 3, 'long'))} a ${loc(k % 4 * 3 + 2, 'long')} de ${Math.floor(k / 4)}` },
  y: { t: 'Año', id: d => d.getFullYear(), lab: k => String(k), long: k => `Año ${k}` },
};
/* items: [{at: Date, …}] -> periodos seguidos, también los vacíos */
export function slotsOf(items, per, to) { const P = PER[per], M = new Map(); for (const x of items) { const k = P.id(x.at); M.has(k) ? M.get(k).push(x) : M.set(k, [x]); } if (!M.size) return []; const a = Math.min(...M.keys()), b = Math.max(...M.keys(), to ? P.id(to) : -1e9), o = []; for (let k = a; k <= b; k++) o.push({ k, lab: P.lab(k), long: P.long(k), items: M.get(k) || [] }); return o; }
export const legend = L => el('span', { className: 'lgd2' }, ...L.map(([c, t]) => el('span', {}, el('i', { className: c }), t)));
const hover = matchMedia('(hover:hover)').matches;
/* panels: [{t, sub, h, line: s => valor, pct}|{t, sub, h, bars: s => [[valor, clase]…], fmt}] · tip(s) -> nodos · click(s) · V: {fit, a, b} vista */
export function timeChart({ slots, panels, tip: tipOf, click, V, minW = 46, redo, more }) {
  if (V.a != null && slots.some(s => s.k >= V.a && s.k <= V.b)) slots = slots.filter(s => s.k >= V.a && s.k <= V.b); else V.a = V.b = null;
  const box = el('div', { className: 'pg' }), wrap = el('div', { className: 'pgw' }), tip = el('div', { className: 'pgt', hidden: true }), axis = el('div', { className: 'pga' }), scr = el('div', { className: 'pgx' }); let last = -1;
  const niceN = (lo, hi) => { const r = Math.max(hi - lo, 20), s = [5, 10, 20, 25, 50, 100, 200, 500].find(z => r / z <= 5) || 1000; return { a: Math.floor((lo - r * .08) / s) * s, b: Math.ceil((hi + r * .05) / s) * s, s }; }, nice = (lo, hi) => { const r = Math.max(hi - lo, 4), s = [1, 2, 5, 10, 20].find(z => r / z <= 5) || 25; return { a: Math.max(0, Math.floor(lo / s) * s), b: Math.min(100, Math.ceil(hi / s) * s), s }; };
  function paint() {
    const cw = box.clientWidth || 900, AX = 46, avail = cw - AX, natural = avail / slots.length, sw = Math.min(slots.length < 7 ? 320 : 170, V.fit || V.a != null ? natural : Math.max(minW, natural)), W = Math.max(avail, sw * slots.length), x = i => sw * i + sw / 2, PT = 36, XH = 26, GAP = 22; let y0 = 0; const Q = panels.map(p => { const o = { ...p, y0 }; y0 += p.h + XH + GAP; return o; }), H = y0 - GAP;
    const svg = sv('svg', { width: W, height: H, class: 'pgv', role: 'img', 'aria-label': panels.map(p => p.t).join(', ') }), ax = sv('svg', { width: AX, height: H }), band = sv('rect', { y: 0, height: H, width: sw, class: 'band', x: -999 }), sel = sv('rect', { y: 0, height: H, class: 'zsel', x: -999, width: 0 }), every = Math.max(1, Math.ceil((slots[0]?.lab.length > 4 ? 52 : 40) / sw)), from = (slots.length - 1) % every, big = sw >= 30; svg.append(band); const heads = [];
    for (const p of Q) {
      const base = p.y0 + p.h, grid = (y, t) => { svg.append(sv('line', { x1: 0, x2: W, y1: y, y2: y, class: 'gd' })); ax.append(sv('text', { x: AX - 8, y: y + 4, class: 'at', 'text-anchor': 'end' }, t)); };
      const hd = el('div', { className: 'phd', style: `top:${p.y0}px` }, el('b', { textContent: p.t }), p.sub && cw > 640 ? el('span', { className: 'soft', textContent: p.sub }) : '', p.leg ? legend(p.leg) : ''); heads.push(hd);
      if (p.line) {
        const v = slots.map(p.line), av = v.filter(z => z != null), un2 = p.unit ?? ' %', sc = p.unit === '' ? niceN(Math.min(...(av.length ? av : [0])), Math.max(...(av.length ? av : [100]))) : p.full ? { a: 0, b: 100, s: 25 } : nice(Math.min(...(av.length ? av : [80])), Math.max(...(av.length ? av : [100]))), Y = z => p.y0 + PT + (1 - (z - sc.a) / (sc.b - sc.a || 1)) * (p.h - PT); for (let z = sc.a; z <= sc.b + .01; z += sc.s) grid(Y(z), z + un2);
        let run = []; const flush = () => { if (run.length > 1) svg.append(sv('path', { d: 'M' + run.join('L'), class: 'pl lall', pathLength: 1 })); run = []; }; v.forEach((z, i) => { if (z == null) return flush(); run.push(x(i).toFixed(1) + ',' + Y(z).toFixed(1)); }); flush();
        v.forEach((z, i) => { if (z == null) return; svg.append(sv('circle', { cx: x(i), cy: Y(z), r: Math.min(4.5, Math.max(1.6, sw / 4)), class: 'pt lall' })); if (sw >= (un2 ? 30 : 38)) svg.append(sv('text', { x: x(i), y: Y(z) - 10, class: 'vt', 'text-anchor': 'middle' }, Math.round(z))); });
      } else {
        const v = slots.map(p.bars), tot = v.map(L => L.reduce((a, b) => a + b[0], 0)), mx = Math.max(...tot, p.min || .1), st = [.05, .1, .25, .5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000].find(z => mx / z <= 4) || 2000, step = p.int ? Math.max(1, st) : st, top = Math.ceil(mx / step - .0001) * step, Y = z => p.y0 + PT + (1 - z / top) * (p.h - PT), bw = Math.min(54, Math.max(1.5, sw * .7)); for (let z = 0; z <= top + .001; z += step) grid(Y(z), z.toLocaleString('es', { useGrouping: 'always' }));
        v.forEach((L, i) => { if (!tot[i]) return; let b = 0; const g = sv('g', { class: 'bar' }); g.style.transformOrigin = `0 ${base}px`; g.style.animationDelay = Math.min(300, i * 8) + 'ms'; for (const [z, c] of L) { if (!z) continue; const y1 = Y(b), y2 = Y(b + z); g.append(sv('rect', { x: x(i) - bw / 2, y: y2, width: bw, height: Math.max(1, y1 - y2 - (sw > 8 ? 1 : 0)), rx: sw > 14 ? 1.5 : 0, class: 's' + c })); b += z; } svg.append(g); if (big) svg.append(sv('text', { x: x(i), y: Y(b) - 6, class: 'vt', 'text-anchor': 'middle' }, p.fmt(b))); });
      }
      svg.append(sv('line', { x1: 0, x2: W, y1: base, y2: base, class: 'bl' })); slots.forEach((s, i) => { if (i % every === from) svg.append(sv('text', { x: Math.max(16, Math.min(W - 16, x(i))), y: base + 17, class: 'at', 'text-anchor': 'middle' }, s.lab)); });
    }
    svg.append(sel); const at = e => Math.max(0, Math.min(slots.length - 1, Math.floor((e.clientX - svg.getBoundingClientRect().left) / sw))), hide = () => { tip.hidden = true; band.setAttribute('x', -999); }; let d0 = null, moved = false;
    const show = e => { const i = at(e), s = slots[i]; band.setAttribute('x', x(i) - sw / 2); tip.replaceChildren(el('b', { textContent: s.long }), ...tipOf(s)); tip.hidden = false; const wr = wrap.getBoundingClientRect(), px = svg.getBoundingClientRect().left - wr.left + x(i), tw = tip.offsetWidth, L = px + sw / 2 + 10 + tw < wr.width ? px + sw / 2 + 10 : px - sw / 2 - 10 - tw; tip.style.left = Math.max(0, Math.min(wr.width - tw, L)) + 'px'; tip.style.top = Math.max(0, Math.min(H - tip.offsetHeight, e.clientY - wr.top - 40)) + 'px'; };
    svg.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; if (d0 !== null && at(e) !== d0) moved = true; if (d0 !== null && moved) { const a = Math.min(d0, at(e)), b = Math.max(d0, at(e)); sel.setAttribute('x', a * sw); sel.setAttribute('width', (b - a + 1) * sw); tip.hidden = true; return; } show(e); });
    svg.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && d0 === null) hide(); }); svg.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button) return; d0 = at(e); moved = false; svg.setPointerCapture(e.pointerId); });
    svg.addEventListener('pointerup', e => { if (d0 === null) return; const a = d0, b = at(e); d0 = null; sel.setAttribute('x', -999); if (!moved || a === b) return; V.a = slots[Math.min(a, b)].k; V.b = slots[Math.max(a, b)].k; redo(); });
    svg.addEventListener('click', e => { if (moved) { moved = false; return; } const i = at(e), s = slots[i]; if (!hover && last !== i) { last = i; show(e); if (click && s.items.length) tip.append(el('button', { className: 'fc', textContent: more || 'Ver', onclick: () => click(s) })); return; } if (click && s.items.length) click(s); });
    axis.replaceChildren(ax); scr.replaceChildren(svg); wrap.replaceChildren(...heads, axis, scr, tip); scr.scrollLeft = scr.scrollWidth;
  }
  box.append(wrap); requestAnimationFrame(paint); let rw = 0; new ResizeObserver(() => { const w = box.clientWidth; if (w && Math.abs(w - rw) > 8) { if (rw) paint(); rw = w; } }).observe(box); return box;
}
/* Botones de periodo, «Ver todo» y pista */
export function timeBar({ pers, per, set, V, redo, long }) {
  const seg = !pers.length ? '' : el('div', { className: 'seg pgs', role: 'group', ariaLabel: 'Agrupar por' }, ...pers.map(k => { const b = el('button', { textContent: PER[k].t, onclick: () => { V.a = V.b = null; V.fit = false; set(k); } }); b.setAttribute('aria-pressed', k === per); return b; }));
  const zoomed = V.a != null, b = long || zoomed || V.fit ? el('button', { className: 'fc', textContent: zoomed || !V.fit ? 'Ver todo' : 'Ver lo reciente', onclick: () => { const f = zoomed ? true : !V.fit; V.a = V.b = null; V.fit = f; redo(); } }) : '';
  return el('div', { className: 'pgb' }, seg, b, el('span', { className: 'soft', textContent: hover ? 'Pasa por encima para ver el detalle y arrastra para ampliar.' : 'Toca un periodo para ver el detalle.' }));
}
export const tipLine = (c, t, v) => el('div', { className: 'tl' }, el('i', { className: c }), el('span', { textContent: t }), el('b', { className: 'num', textContent: v }));
/* Bien y mal en el tiempo, para los entrenadores. rows: [{at: Date, ok: bool}] */
const VV = {};
export function okko({ rows, name, X, unit, redo }) {
  if (!rows.length) return [el('p', { className: 'soft', textContent: `Aquí verás ${unit} bien y mal cada día en cuanto entrenes.` })]; const cfg = X.cfg(), per = cfg.pere || 'd', V = VV[name] ||= {}, S = slotsOf(rows, per, new Date()), ok = s => s.items.filter(x => x.ok).length, ko = s => s.items.length - ok(s), nice = n => n.toLocaleString('es', { useGrouping: 'always' });
  const go = () => redo(); while (S.length < 7) { const k = S[0].k - 1; S.unshift({ k, lab: PER[per].lab(k), long: PER[per].long(k), items: [] }); }
  return [timeBar({ pers: ['d', 'w', 'm', 'y'], per, set: k => { cfg.pere = k; X.saveCfg(); go(); }, V, redo: go, long: S.length > 20 }), timeChart({ slots: S, V, redo: go, minW: 44, panels: [{ t: 'Bien y mal', sub: unit, h: 210, bars: s => [[ok(s), 'ok'], [ko(s), 'ko']], int: true, min: 4, fmt: nice, leg: [['cok', 'Bien'], ['cko', 'Mal']] }, { t: 'Acierto', h: 150, full: true, line: s => s.items.length ? 100 * ok(s) / s.items.length : null }], tip: s => s.items.length ? [tipLine('cok', 'Bien', nice(ok(s))), tipLine('cko', 'Mal', nice(ko(s))), tipLine('', 'Acierto', Math.round(100 * ok(s) / s.items.length) + ' %')] : [el('div', { className: 'soft', textContent: 'Sin entrenar' })] })];
}
