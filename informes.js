// Informes: patrones calculados con las partidas analizadas y los textos del entrenador.
import { say, seq, evalText } from './core.js';
import { Chess } from './chess.js';
export function initReports(X) {
  const { $, el, D } = X; let reps = [], kind = 'all'; const R = {};
  R.load = async () => { reps = await D.loadReports(); };
  const pts = g => g.result === '1/2-1/2' ? .5 : (g.result === '1-0') === (g.color === 'w') ? 1 : 0, pc = x => Math.round(x * 100) + ' %', dec = x => x.toFixed(1).replace('.', ',');
  /* Tasa de errores por cada 100 jugadas en cada situación, frente a la media */
  function rates(gs) {
    const A = { 'Fase': [['Apertura', 'f', 0], ['Medio juego', 'f', 1], ['Final', 'f', 2]], 'Situación': [['Con ventaja', 's', 0], ['Igualado', 's', 1], ['Peor', 's', 2]] }, out = []; let E = 0, M = 0;
    const errs = gs.flatMap(g => g.errors.filter(e => e.g !== 6 && !e.q)); E = errs.length; for (const g of gs) M += g.summary.f.reduce((a, b) => a + b, 0); const avg = E / (M || 1) * 100;
    for (const [t, rs] of Object.entries(A)) out.push([t, rs.map(([n, k, i]) => { const e = errs.filter(x => x[k] === i).length, m = gs.reduce((a, g) => a + g.summary[k][i], 0); return { n, e, m, r: m ? e / m * 100 : 0 }; })]);
    out.push(['Color', ['w', 'b'].map(c => { const q = gs.filter(g => g.color === c), e = q.flatMap(g => g.errors.filter(e => e.g !== 6 && !e.q)).length, m = q.reduce((a, g) => a + g.summary.f.reduce((x, y) => x + y, 0), 0); return { n: c === 'w' ? 'Blancas' : 'Negras', e, m, r: m ? e / m * 100 : 0 }; })]);
    const ty = { golpe: 'Permites un golpe', ocasion: 'No castigas un error', plan: 'Decisión de plan' }, tot = errs.length || 1; return { out, avg, E, M, types: Object.entries(ty).map(([k, n]) => ({ n, e: errs.filter(x => x.k === k).length, r: errs.filter(x => x.k === k).length / tot * 100 })) };
  }
  const bar = (n, r, mx, txt, hot) => { const i = el('i', { className: hot ? 'k' : 'o' }); i.style.width = Math.max(1, r / (mx || 1) * 100) + '%'; return el('div', { className: 'br' }, el('span', { textContent: n }), el('div', {}, i), el('span', { className: 'num', textContent: txt })); };
  R.show = () => {
    const gs = X.games.list().filter(g => g.status === 'analizada' && (kind === 'all' || g.kind === kind)), all = X.games.list().filter(g => kind === 'all' || g.kind === kind), o = [];
    for (const r of reps.slice(0, 5)) o.push(el('article', { className: 'coach' }, el('h3', { textContent: r.title }), el('p', { className: 'soft', textContent: new Date(r.created_at).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' }) }), ...r.body.split(/\n\n+/).map(p => el('p', { textContent: p, style: 'white-space:pre-line' }))));
    if (!gs.length) o.push(el('p', { textContent: 'Aún no hay partidas analizadas. Cárgalas y analízalas en Partidas, desde el ordenador.' }));
    else {
      const w = gs.filter(g => g.result), q = rates(gs), sc = w.reduce((a, g) => a + pts(g), 0), ac = gs.filter(g => g.summary.acc[0] != null);
      o.push(el('div', { className: 'tiles num' }, ...[[gs.length, `partidas analizadas de ${all.length}`], [w.length ? pc(sc / w.length) : '–', 'de los puntos'], [ac.length ? dec(ac.reduce((a, g) => a + g.summary.acc[0], 0) / ac.length) + ' %' : '–', 'de precisión media'], [dec(q.E / gs.length), 'errores por partida']].map(([a, b]) => el('div', {}, el('b', { textContent: a }), b))));
      const cand = q.out.flatMap(([t, rs]) => rs.map(r => ({ ...r, t }))).filter(r => r.e >= 5 && r.m >= 60 && r.r > q.avg * 1.25).sort((a, b) => b.r / q.avg - a.r / q.avg);
      o.push(el('h2', { textContent: 'Áreas a trabajar' }), ...(cand.length ? cand.slice(0, 3).map(r => el('p', {}, el('b', { textContent: r.n }), `: fallas ${dec(r.r)} veces cada 100 jugadas, frente a ${dec(q.avg)} de media (${r.e} errores en ${r.m} jugadas).`)) : [el('p', { textContent: gs.length < 10 ? 'Hacen falta más partidas analizadas para sacar conclusiones.' : 'Ninguna situación destaca claramente sobre tu media.' })]));
      o.push(el('h2', { textContent: 'Dónde fallas' }), el('p', { className: 'soft', textContent: 'Errores y errores graves por cada 100 jugadas. No cuentan los de online con menos de 10 segundos.' }));
      const mx = Math.max(...q.out.flatMap(([, r]) => r.map(x => x.r)), .1); for (const [t, rs] of q.out) o.push(el('h3', { textContent: t }), ...rs.map(r => bar(r.n, r.r, mx, `${dec(r.r)} (${r.e})`, r.e >= 5 && r.r > q.avg * 1.25)));
      o.push(el('h3', { textContent: 'Tipo de error' }), ...q.types.map(r => bar(r.n, r.r, 100, `${Math.round(r.r)} % (${r.e})`)));
    }
    /* repertorio */
    const dv = { yo: new Map(), rival: new Map() }; for (const g of all) { const d = X.games.deviation(g); if (d.t !== 'yo' && d.t !== 'rival') continue; const k = d.k + d.u, x = dv[d.t].get(k) || { d, gs: [] }; x.gs.push(g); dv[d.t].set(k, x); }
    const tab = (t, h, none) => { const a = [...dv[t].values()].sort((a, b) => b.gs.length - a.gs.length || a.d.ply - b.d.ply).slice(0, 12); o.push(el('h2', { textContent: h })); if (!a.length) o.push(el('p', { textContent: none })); for (const { d, gs } of a) { const c = new Chess(); let pr = []; gs[0].moves.split(' ').slice(0, d.ply + 1).forEach(u => pr.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san)); const m = pr.pop(), r = gs.filter(g => g.result), ex = d.t === 'yo' ? [...d.r.main].map(u => { const k = new Chess(); gs[0].moves.split(' ').slice(0, d.ply).forEach(z => k.move({ from: z.slice(0, 2), to: z.slice(2, 4), promotion: z[4] })); return say(k.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); }).join(' o ') : ''; o.push(el('div', { className: 'wk' }, el('div', {}, el('b', { textContent: d.t === 'yo' ? `Jugaste ${seq([m], d.ply)}, tenías ${ex}` : `Te juegan ${seq([m], d.ply)}` }), el('br'), el('span', { className: 'soft', textContent: `Tras ${seq(pr.slice(-6), Math.max(0, pr.length - 6))}. ${X.title(d.r.s)}. ${gs.length} ${gs.length === 1 ? 'partida' : 'partidas'}${r.length ? ', ' + pc(r.reduce((a, g) => a + pts(g), 0) / r.length) + ' de los puntos' : ''}` })), el('button', { textContent: 'Ver', onclick: () => X.games.open(gs[0].id, d.ply) }))); } };
    if (all.length) { tab('rival', 'Te lo juegan y no lo tienes', 'Ninguna jugada del rival fuera de tu repertorio.'); tab('yo', 'Te sales de tu repertorio', 'No te has desviado de tu repertorio.');
      const op = new Map(); for (const g of all) if (g.result) { const n = (g.color === 'w' ? 'Blancas: ' : 'Negras: ') + (g.opening || 'Sin nombre').split(':')[0]; const x = op.get(n) || { n: 0, p: 0, c: [] }; x.n++; x.p += pts(g); if (g.summary) x.c.push(g.summary.c15 * (g.color === 'w' ? 1 : -1)); op.set(n, x); }
      const a = [...op].filter(([, x]) => x.n >= 2).sort((a, b) => b[1].n - a[1].n).slice(0, 15); if (a.length) o.push(el('h2', { textContent: 'Resultado por apertura' }), el('p', { className: 'soft', textContent: 'La valoración es la mediana en la jugada 15, desde tu lado.' }), ...a.map(([n, x]) => { const c = x.c.sort((p, q) => p - q)[Math.floor(x.c.length / 2)]; return bar(n, x.p / x.n, 1, `${pc(x.p / x.n)} de ${x.n}${c === undefined ? '' : ' · ' + evalText(c)}`, x.p / x.n < .4 && x.n >= 4); })); }
    $('ir').replaceChildren(...o);
  };
  $('ik').onchange = e => { kind = e.target.value; R.show(); }; return R;
}
