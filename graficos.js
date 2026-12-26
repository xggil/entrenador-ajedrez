// Progreso: precisión y errores en el tiempo, con el mismo eje, cruceta, detalle y ampliación.
import { el } from './ui.js?v=21';
const NS = 'http://www.w3.org/2000/svg', sv = (t, a = {}, ...k) => { const e = document.createElementNS(NS, t); for (const x in a) if (a[x] != null) e.setAttribute(x, a[x]); e.append(...k); return e; };
const PER = { m: 'Mes', q: 'Trimestre', y: 'Año' }, STEP = { m: 1, q: 3, y: 12 };
const MS = i => new Date(2000, i, 15).toLocaleDateString('es', { month: 'short' }).replace('.', ''), ML = i => new Date(2000, i, 15).toLocaleDateString('es', { month: 'long' }), cap = t => t[0].toUpperCase() + t.slice(1);
export function progress({ X, gs, F, SEV, acc, flat, dec, pl, see, tname, redo }) {
  const D2 = gs.filter(g => g.played_at), cfg = X.cfg(); if (!D2.length) return [el('p', { textContent: 'Ninguna partida con fecha.' })];
  const mon = g => +g.played_at.slice(0, 4) * 12 + +g.played_at.slice(5, 7) - 1, ms = D2.map(mon), a0 = Math.min(...ms), a1 = Math.max(...ms), per = cfg.per || (a1 - a0 < 15 ? 'm' : a1 - a0 < 60 ? 'q' : 'y'), st = STEP[per], id = m => Math.floor(m / st);
  /* Etiqueta: mes y año, también en trimestre (su último mes) */
  const lab = k => { const m = k * st + st - 1; return per === 'y' ? String(k) : `${MS(m % 12)}-${String(Math.floor(m / 12)).slice(2)}`; };
  const long = k => { const a = k * st, y = Math.floor(a / 12); return per === 'y' ? `Año ${y}` : per === 'm' ? `${cap(ML(a % 12))} de ${y}` : `${cap(ML(a % 12))} a ${ML((a + 2) % 12)} de ${y}`; };
  const by = new Map(); for (const g of D2) { const k = id(mon(g)); by.has(k) ? by.get(k).push(g) : by.set(k, [g]); }
  let ks = [...by.keys()].sort((a, b) => a - b), Z = progress.zoom; if (Z && (Z.per !== per || !ks.some(k => k >= Z.a && k <= Z.b))) Z = progress.zoom = null; if (Z) ks = ks.filter(k => k >= Z.a && k <= Z.b);
  /* Huecos: hasta dos periodos vacíos se ven; más, se comprimen con una marca */
  const slots = []; ks.forEach((k, i) => { const gap = i ? k - ks[i - 1] - 1 : 0; if (gap > 2) slots.push({ brk: gap }); else for (let z = 1; z <= gap; z++) slots.push({ k: ks[i - 1] + z, gs: [] }); slots.push({ k, gs: by.get(k) }); });
  const SER = [['all', 'Blancas y negras', () => true], ['w', 'Blancas', g => g.color === 'w'], ['b', 'Negras', g => g.color === 'b']].filter(s => !F.c || s[0] === F.c), off = progress.off ||= new Set();
  const cnt = L => SEV.map(([q]) => L.filter(([, x]) => x.g === q).length), sum = e => e.reduce((a, b) => a + b, 0);
  for (const s of slots) if (!s.brk) s.v = SER.map(([, , f]) => { const q = s.gs.filter(f), it = flat(q); return { n: q.length, acc: acc(q), it, e: cnt(it).map(c => q.length ? c / q.length : 0) }; });
  const real = slots.filter(s => !s.brk && s.gs.length), hover = matchMedia('(hover:hover)').matches;
  const box = el('div', { className: 'pg' }), wrap = el('div', { className: 'pgw' }), tip = el('div', { className: 'pgt', hidden: true }), axis = el('div', { className: 'pga' }), scr = el('div', { className: 'pgx' });
  const seg = el('div', { className: 'seg pgs', role: 'group', ariaLabel: 'Agrupar por' }, ...Object.entries(PER).map(([k, t]) => { const b = el('button', { textContent: t, onclick: () => { cfg.per = k; progress.zoom = null; X.saveCfg(); redo(); } }); b.setAttribute('aria-pressed', k === per); return b; }));
  const zb = el('button', { className: 'fc', textContent: 'Ver todo', hidden: !Z, onclick: () => { progress.zoom = null; redo(); } });
  const legA = el('div', { className: 'lgd2' }, ...SER.map(([k, t]) => { const b = el('button', { className: 'lgb', onclick: () => { off.has(k) ? off.delete(k) : off.add(k); if (SER.every(s => off.has(s[0]))) off.delete(k); paint(); } }, el('i', { className: 'ln' + k }), t); b.dataset.k = k; return b; }));
  const legE = el('div', { className: 'lgd2' }, ...SEV.filter(s => F.g.has(s[0])).map(([, t, c]) => el('span', {}, el('i', { className: c }), cap(t))));
  const HA = 210, HE = 170, PT = 34, GAP = 34, XH = 28; let last = '';
  const nice = (lo, hi) => { const r = Math.max(hi - lo, 4), s = [1, 2, 5, 10, 20].find(z => r / z <= 5) || 25; return { a: Math.max(0, Math.floor(lo / s) * s), b: Math.min(100, Math.ceil(hi / s) * s), s }; };
  function paint() {
    legA.querySelectorAll('button').forEach(b => b.setAttribute('data-off', off.has(b.dataset.k)));
    const cw = box.clientWidth || 900, phone = cw < 640, AX = 44, avail = cw - AX, sw = Math.min(slots.length < 7 ? 220 : 120, Math.max(phone ? 38 : 26, avail / slots.length)), W = Math.max(avail, sw * slots.length), x = i => sw * i + sw / 2;
    const vis = SER.map((s, j) => j).filter(j => !off.has(SER[j][0])), av = real.flatMap(s => vis.map(j => s.v[j].acc)).filter(v => v != null), sc = nice(Math.min(...(av.length ? av : [80])), Math.max(...(av.length ? av : [100]))), yA = v => PT + (1 - (v - sc.a) / (sc.b - sc.a || 1)) * (HA - PT);
    const panels = SER.map((s, j) => ({ j, y0: HA + XH + GAP + (HE + XH + GAP) * j })), mx = Math.max(...real.flatMap(s => s.v.map(v => sum(v.e))), .1), es = [.05, .1, .25, .5, 1, 2, 5, 10].find(z => mx / z <= 4) || 20, top = Math.ceil(mx / es - .0001) * es, yE = (p, v) => p.y0 + PT + (1 - v / top) * (HE - PT), H = panels.at(-1).y0 + HE + XH;
    const svg = sv('svg', { width: W, height: H, class: 'pgv', role: 'img', 'aria-label': 'Evolución de la precisión y de los errores por partida' }), ax = sv('svg', { width: AX, height: H }), heads = sv('svg', { width: cw, height: H, class: 'pgh' });
    const every = Math.ceil((per === 'y' ? 36 : 50) / sw), grid = (y, t) => { svg.append(sv('line', { x1: 0, x2: W, y1: y, y2: y, class: 'gd' })); ax.append(sv('text', { x: AX - 8, y: y + 4, class: 'at', 'text-anchor': 'end' }, t)); };
    const xax = y => { svg.append(sv('line', { x1: 0, x2: W, y1: y, y2: y, class: 'bl' })); const from = (slots.length - 1) % every; slots.forEach((s, i) => { if (s.brk) return svg.append(sv('text', { x: x(i), y: y + 5, class: 'at', 'text-anchor': 'middle' }, '//')); if (i % every === from) svg.append(sv('text', { x: x(i), y: y + 18, class: 'at', 'text-anchor': 'middle' }, lab(s.k))); }); };
    const head = (y, t, d) => heads.append(sv('text', { x: 0, y: y + 14, class: 'ph' }, t, sv('tspan', { class: 'pd2', dx: 8 }, d)));
    slots.forEach((s, i) => { if (s.brk) svg.append(sv('rect', { x: x(i) - sw / 2, y: PT - 10, width: sw, height: H - PT - XH + 10, class: 'brk' }, sv('title', {}, `${s.brk} ${per === 'm' ? 'meses' : per === 'q' ? 'trimestres' : 'años'} sin partidas`))); });
    /* precisión */
    head(0, 'Precisión', phone ? '' : `media de cada ${PER[per].toLowerCase()}`); for (let v = sc.a; v <= sc.b + .01; v += sc.s) grid(yA(v), v + ' %'); xax(HA);
    for (const j of vis.slice().reverse()) {
      const k = SER[j][0], one = vis.length === 1, tot = one ? acc(real.flatMap(s => s.gs).filter(SER[j][2])) : null; if (tot != null) svg.append(sv('line', { x1: 0, x2: W, y1: yA(tot), y2: yA(tot), class: 'mean' }), sv('text', { x: W - 4, y: yA(tot) - 5, class: 'at', 'text-anchor': 'end' }, `media ${Math.round(tot)} %`));
      let run = []; const flush = () => { if (run.length > 1) svg.append(sv('path', { d: 'M' + run.map(p => p.join(',')).join('L'), class: 'pl l' + k, pathLength: 1 })); run = []; };
      slots.forEach((s, i) => { const v = s.v?.[j]; if (s.brk || v?.acc == null) return flush(); run.push([x(i).toFixed(1), yA(v.acc).toFixed(1)]); }); flush();
      slots.forEach((s, i) => { const v = s.v?.[j]; if (v?.acc == null) return; svg.append(sv('circle', { cx: x(i), cy: yA(v.acc), r: v.n < 5 ? 3 : 4.5, class: 'pt l' + k + (v.n < 5 ? ' few' : '') })); if (one && sw >= 34) svg.append(sv('text', { x: x(i), y: yA(v.acc) - 10, class: 'vt', 'text-anchor': 'middle' }, Math.round(v.acc))); });
    }
    /* errores por partida, apilados: dudosas abajo, muy malas arriba */
    for (const p of panels) {
      head(p.y0, 'Errores, ' + SER[p.j][1].toLowerCase(), phone ? '' : `por partida${F.t ? `, solo «${tname()}»` : ''}`); for (let v = 0; v <= top + .001; v += es) grid(yE(p, v), v.toLocaleString('es')); xax(p.y0 + HE);
      const bw = Math.min(56, Math.max(10, sw * .68)); slots.forEach((s, i) => { const v = s.v?.[p.j]; if (!v?.n) return; let b = 0; const g = sv('g', { class: 'bar' }); g.style.transformOrigin = `0 ${p.y0 + HE}px`; g.style.animationDelay = Math.min(300, i * 12) + 'ms'; v.e.forEach((e, q) => { if (!e) return; const y1 = yE(p, b), y2 = yE(p, b + e); g.append(sv('rect', { x: x(i) - bw / 2, y: y2, width: bw, height: Math.max(1, y1 - y2 - 1), rx: 1.5, class: 's' + SEV[q][2] })); b += e; }); svg.append(g); if (sw >= 34) svg.append(sv('text', { x: x(i), y: yE(p, b) - 6, class: 'vt', 'text-anchor': 'middle' }, dec(b))); });
    }
    const band = sv('rect', { y: PT - 14, height: H - PT + 14, width: sw, class: 'band', x: -999 }), sel = sv('rect', { y: PT - 14, height: H - PT + 14, class: 'zsel', x: -999, width: 0 }); svg.prepend(band); svg.append(sel);
    const at = e => Math.max(0, Math.min(slots.length - 1, Math.floor((e.clientX - svg.getBoundingClientRect().left) / sw))), panel = e => { const y = e.clientY - svg.getBoundingClientRect().top; return panels.filter(q => y >= q.y0 - 10).at(-1)?.j || 0; }, hide = () => { tip.hidden = true; band.setAttribute('x', -999); }; let d0 = null, moved = false;
    const tl = (c, t, v) => el('div', { className: 'tl' }, el('i', { className: c }), el('span', { textContent: t }), el('b', { className: 'num', textContent: v }));
    const show = e => {
      const i = at(e), s = slots[i]; if (s.brk) return hide(); band.setAttribute('x', x(i) - sw / 2); const j = panel(e), v = s.v[j], rows = [el('b', { textContent: long(s.k) }), el('div', { className: 'soft', textContent: s.gs.length ? pl(s.gs.length, 'partida', 'partidas') : 'Sin partidas' })];
      if (s.gs.length) rows.push(...SER.map(([k, t], z) => s.v[z].n ? tl('ln' + k, t, s.v[z].acc == null ? '–' : dec(s.v[z].acc, 1) + ' %') : '')); if (v.n) rows.push(el('hr'), el('div', { className: 'soft', textContent: `Errores por partida, ${SER[j][1].toLowerCase()}` }), ...SEV.map(([q, t, c], z) => F.g.has(q) ? tl(c, cap(t), dec(v.e[z])) : ''), tl('', 'Total', dec(sum(v.e))));
      tip.replaceChildren(...rows); tip.hidden = false; const wr = wrap.getBoundingClientRect(), px = svg.getBoundingClientRect().left - wr.left + x(i), tw = tip.offsetWidth, L = px + sw / 2 + 10 + tw < wr.width ? px + sw / 2 + 10 : px - sw / 2 - 10 - tw; tip.style.left = Math.max(0, Math.min(wr.width - tw, L)) + 'px'; tip.style.top = Math.max(0, Math.min(H - tip.offsetHeight, e.clientY - wr.top - 40)) + 'px';
    };
    svg.addEventListener('pointermove', e => { if (d0 !== null && at(e) !== d0) moved = true; if (d0 !== null && moved) { const a = Math.min(d0, at(e)), b = Math.max(d0, at(e)); sel.setAttribute('x', a * sw); sel.setAttribute('width', (b - a + 1) * sw); tip.hidden = true; return; } if (e.pointerType === 'mouse') show(e); });
    svg.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && d0 === null) hide(); });
    svg.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button) return; d0 = at(e); moved = false; svg.setPointerCapture(e.pointerId); });
    svg.addEventListener('pointerup', e => { if (d0 === null) return; const a = d0, b = at(e); d0 = null; sel.setAttribute('x', -999); if (!moved || a === b) return; const kk = slots.slice(Math.min(a, b), Math.max(a, b) + 1).filter(s => !s.brk && s.gs.length).map(s => s.k); if (kk.length) { progress.zoom = { per, a: kk[0], b: kk.at(-1) }; redo(); } });
    svg.addEventListener('click', e => { if (moved) { moved = false; return; } const i = at(e), s = slots[i], j = panel(e), it = s.v?.[j].it || [], go = () => see(`${long(s.k)}, ${SER[j][1].toLowerCase()}`, it); if (!hover && last !== i + ':' + j) { last = i + ':' + j; show(e); if (it.length) tip.append(el('button', { className: 'fc', textContent: 'Ver errores', onclick: go })); return; } if (it.length) go(); });
    axis.replaceChildren(ax); scr.replaceChildren(svg); wrap.replaceChildren(heads, axis, scr, tip); scr.scrollLeft = scr.scrollWidth;
  }
  box.append(el('div', { className: 'pgb' }, seg, zb, el('span', { className: 'soft', textContent: hover ? 'Pasa por encima para ver el detalle, pulsa para ver los errores y arrastra para ampliar.' : 'Toca un periodo para ver el detalle.' })), el('div', { className: 'pgl' }, legA, legE), wrap);
  requestAnimationFrame(paint); let rw = 0; new ResizeObserver(() => { const w = box.clientWidth; if (w && Math.abs(w - rw) > 8) { if (rw) paint(); rw = w; } }).observe(box);
  /* Los mismos datos en tabla */
  const row = s => el('tr', {}, ...[lab(s.k), s.gs.length, s.v[0].acc == null ? '–' : dec(s.v[0].acc, 1) + ' %', ...s.v[0].e.map(e => dec(e)), dec(sum(s.v[0].e))].map(t => el('td', { textContent: t })));
  const tb = el('details', { className: 'pgd' }, el('summary', {}, el('span', { textContent: 'Ver los datos en una tabla' })), el('div', { className: 'pgo' }, el('table', {}, el('thead', {}, el('tr', {}, ...['Periodo', 'Partidas', 'Precisión', ...SEV.map(s => cap(s[1])), 'Total'].map(t => el('th', { textContent: t })))), el('tbody', {}, ...real.slice().reverse().map(row)))));
  return [box, tb];
}
