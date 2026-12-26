// Tipos de error: qué falló en cada jugada mala. Reglas sobre el tablero, la línea buena y el castigo; no usa el motor.
import { Chess } from './chess.js?v=20';
export const VER = 1;
export const FAM = { T: 'Táctica', C: 'Cambios', P: 'Peones y casillas', Z: 'Piezas', R: 'Rey', L: 'Plan', F: 'Final', X: 'Sin causa clara', M: 'Míos' };
/* id: [familia, nombre, descripción] */
export const TIPOS = {
  taca: ['T', 'Pieza sin defensa', 'Dejas una pieza o un peón que se puede capturar sin compensación.'],
  tmate: ['T', 'Mate no visto', 'Permites un mate o no das el que tenías.'],
  tdob: ['T', 'Doble', 'Permites una jugada que ataca dos cosas a la vez.'],
  tcla: ['T', 'Clavada o descubierta', 'Una pieza queda clavada, atravesada o expuesta a un ataque descubierto.'],
  tatr: ['T', 'Pieza atrapada', 'Una pieza tuya se queda sin casillas y se pierde.'],
  tdef: ['T', 'Dejar de defender', 'La pieza que mueves defendía algo, o te eliminan al defensor.'],
  tcal: ['T', 'Mal cálculo', 'Una captura o una secuencia que no sale: falta una jugada intermedia o la cuenta está mal.'],
  toca: ['T', 'Ocasión perdida', 'Había una jugada que ganaba material y no la viste.'],
  cbuena: ['C', 'Cambiar tu pieza buena', 'Cambias una pieza activa por otra que valía menos en la posición.'],
  cayuda: ['C', 'Cambio que ayuda al rival', 'El cambio mejora su estructura, sus piezas o le quita la presión.'],
  cevita: ['C', 'Evitar un cambio bueno', 'Convenía cambiar y no lo haces.'],
  crec: ['C', 'Capturar mal', 'Había que capturar otra cosa o con otra pieza.'],
  cfin: ['C', 'Pasar a un final peor', 'Cambias piezas y llegas a un final que no te conviene.'],
  pdeb: ['P', 'Casilla débil', 'Dejas una casilla que ningún peón tuyo puede defender, y el rival la usa.'],
  pest: ['P', 'Estructura de peones', 'Te quedas con peones aislados, doblados o retrasados.'],
  pava: ['P', 'Avance precipitado', 'Un avance de peón que debilita o que no estaba preparado.'],
  prup: ['P', 'Ruptura no hecha', 'Tocaba romper con un peón y no lo haces.'],
  zpas: ['Z', 'Pieza pasiva', 'Llevas una pieza a una casilla peor o dejas pasiva la que tocaba activar.'],
  zdes: ['Z', 'Desarrollo retrasado', 'Mueves otra cosa cuando faltaban piezas por sacar.'],
  zcol: ['Z', 'Columna o séptima cedida', 'El rival toma una columna abierta o entra en tu segunda línea, o no la tomas tú.'],
  renr: ['R', 'Rey expuesto', 'Debilitas el enroque o llevas el rey a campo abierto.'],
  rcen: ['R', 'Rey en el centro', 'No enrocas a tiempo o pierdes el derecho a hacerlo.'],
  rata: ['R', 'Ataque sin continuar', 'Tenías ataque contra su rey y no lo sigues.'],
  lriv: ['L', 'No ver la idea del rival', 'La amenaza ya estaba en el tablero y no la paras.'],
  lesp: ['L', 'Jugada de espera', 'Una jugada tranquila cuando había que actuar.'],
  lcon: ['L', 'Ventaja sin concretar', 'Vas ganando y dejas pasar la forma de rematar.'],
  frey: ['F', 'Rey pasivo', 'En el final, el rey tenía que activarse.'],
  fpas: ['F', 'Peón pasado', 'Empujas, frenas o creas mal un peón pasado.'],
  ftec: ['F', 'Técnica de finales', 'Otra jugada mejor en el final, sin una causa más concreta.'],
  x: ['X', 'Sin causa clara', 'Las reglas no encuentran el motivo con seguridad.'],
};
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }, F = 'abcdefgh', mv = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }), oth = c => c === 'w' ? 'b' : 'w', fi = s => F.indexOf(s[0]), rk = s => +s[1];
const list = c => c.board().flat().filter(Boolean), att = (c, s, col) => { try { return c.attackers(s, col); } catch { return []; } }, bal = (c, me) => list(c).reduce((a, p) => a + (p.color === me ? 1 : -1) * VAL[p.type], 0);
/* Sigue una línea y mide el material en la última posición tranquila */
function follow(fen, us, me) { const c = new Chess(fen), b0 = bal(c, me), st = [], fens = [fen]; let d = 0; us.forEach((u, i) => { if (st.length < i) return; let x; try { x = c.move(mv(u)); } catch { return; } st.push(x); fens.push(c.fen()); let nx = null; if (us[i + 1]) try { nx = new Chess(c.fen()).move(mv(us[i + 1])); } catch {} if (!nx ? !x.captured : !nx.captured && !c.inCheck()) d = bal(c, me) - b0; }); return { d, st, fens, end: c }; }
const pawns = (c, col) => list(c).filter(p => p.color === col && p.type === 'p').map(p => p.square);
const guard = (P, s, col) => P.some(p => Math.abs(fi(p) - fi(s)) === 1 && (col === 'w' ? rk(p) < rk(s) : rk(p) > rk(s)));
const bad = P => { const f = new Set(P.map(p => p[0])), n = {}; for (const p of P) n[p[0]] = (n[p[0]] || 0) + 1; return [...f].filter(x => !f.has(F[F.indexOf(x) - 1]) && !f.has(F[F.indexOf(x) + 1])).length + Object.values(n).filter(x => x > 1).length; };
const passed = (c, s, col) => !pawns(c, oth(col)).some(p => Math.abs(fi(p) - fi(s)) <= 1 && (col === 'w' ? rk(p) > rk(s) : rk(p) < rk(s)));
const flip = fen => { const p = fen.split(' '); p[1] = oth(p[1]); p[3] = '-'; return p.join(' '); };
const mob = (c, s) => { const p = c.get(s); if (!p) return 0; let k = c; if (c.turn() !== p.color) try { k = new Chess(flip(c.fen())); } catch { return 0; } return k.moves({ square: s, verbose: true }).filter(m => m.captured || !att(k, m.to, oth(p.color)).some(a => VAL[k.get(a).type] < VAL[p.type])).length; };
const openF = (c, f) => !pawns(c, 'w').some(p => p[0] === f) + !pawns(c, 'b').some(p => p[0] === f);
const slide = (c, from, me) => { const p = c.get(from); return p && 'brq'.includes(p.type); };
function pinned(c, s, col) { const k = list(c).find(x => x.color === col && x.type === 'k').square, t = new Chess(c.fen()); const p = t.remove(s); return p && att(t, k, oth(col)).length > att(c, k, oth(col)).length; }

/* Devuelve los tipos, el primero es el principal. a, b: valoración antes y después, desde blancas */
export function classify({ fen, u, best, ref, a, b, phase, prev, dead }) {
  const c0 = new Chess(fen), me = c0.turn(), op = oth(me), s = me === 'w' ? 1 : -1, A = a * s, B = b * s, c1 = new Chess(fen), m = c1.move(mv(u)), out = [], add = t => { if (!out.includes(t) && !(t !== 'x' && dead?.has(t))) out.push(t); };
  let bm = null; try { bm = new Chess(fen).move(mv(best[0])); } catch {}
  const f1 = c1.fen(), R = follow(f1, ref, me), G = follow(fen, best, me), r1 = R.st[0], lost = -(R.d + (m.captured ? VAL[m.captured] : 0)), gain = G.d, drop = A - B, fits = p => p < 2 || drop >= 40 * p, sw = m.captured && r1?.captured && r1.to === m.to, late = list(c0).filter(p => 'nbrq'.includes(p.type)).length, mine = R.st.filter((_, i) => i % 2 === 0);
  let threat = false; if (r1 && !c0.inCheck()) try { const q = new Chess(flip(fen)), x = q.move(mv(ref[0])); threat = !!x && r1.to !== m.to && r1.from !== m.to && (x.captured || '') === (r1.captured || ''); } catch {}

  /* ---- táctica ---- */
  if (B < -9000 || A > 9000) add('tmate');
  else if (r1 && lost >= 1 && fits(lost)) {
    const c2 = new Chess(R.fens[1]), big = p => p.color === me && (p.type === 'k' || VAL[p.type] > VAL[r1.piece] || !att(c2, p.square, me).length), hit = list(c2).filter(p => p.square !== r1.to && p.type !== 'p' && big(p) && att(c2, p.square, op).includes(r1.to)), def0 = r1.captured && r1.to !== m.to && att(c0, r1.to, me).includes(m.from);
    /* lo que se acaba perdiendo */
    const take = mine.find((x, i) => x.captured && x.captured !== 'p') || mine.find(x => x.captured), ti = take ? R.st.indexOf(take) : -1, sq = take?.to;
    const wasDef = sq && ti > 0 && att(c1, sq, me).length && r1.captured && att(c1, sq, me).includes(r1.to);
    let trap = false; if (ti > 0 && take.captured !== 'p' && !hit.length) { const k = new Chess(R.fens[1]), p = k.get(sq); trap = !!p && p.color === me && k.turn() === me && !k.inCheck() && k.moves({ square: sq, verbose: true }).every(x => { const t = new Chess(k.fen()); t.move(x); const at = att(t, x.to, op); return at.length && (at.some(z => VAL[t.get(z).type] < VAL[p.type]) || !att(t, x.to, me).length) && VAL[x.captured || 'k'] < VAL[p.type]; }); }
    if (def0 || (ti > 0 && sq !== m.to && !r1.captured && att(c0, sq, me).includes(m.from) && !att(c1, sq, me).length)) add('tdef');
    if (hit.length >= 2) add('tdob');
    if (r1.captured && r1.to !== m.to && c1.get(r1.to) && pinned(c1, r1.to, me)) add('tcla'); else if (take && ti >= 0 && take.captured !== 'p' && c1.get(sq)?.color === me && c1.get(sq).type !== 'k' && pinned(c1, sq, me)) add('tcla');
    if (r1.san.includes('+') && ti > 1 && slide(c2, take.from) && take.from !== r1.to && !att(c1, sq, op).includes(take.from) && att(c2, sq, op).includes(take.from)) add('tcla');
    if (trap) add('tatr'); if (wasDef) add('tdef');
    if (r1.captured && !out.length) { const free = !att(c1, r1.to, me).length || VAL[r1.captured] > VAL[r1.piece]; add(sw || (m.captured && r1.to === m.to) ? 'tcal' : free ? 'taca' : 'tcal'); }
    if (!out.length) add(m.captured || r1.captured ? 'tcal' : take && !att(c1, sq, me).length ? 'taca' : 'tcal');
    if (threat && !def0) add('lriv');
  } else if (gain >= 1 && gain + lost >= 1 && drop >= 60 && fits(gain + lost)) add('toca');

  /* ---- finales ---- */
  const pPush = x => x && x.piece === 'p' && passed(c0, x.from, me);
  if (phase === 2 && !out.length) {
    if (pPush(bm) || pPush(m) || mine.some(x => x.piece === 'p' && passed(c1, x.from, op)) && !mine.slice(0, 1).some(x => x.captured)) add('fpas'); else if (bm?.piece === 'k' && m.piece !== 'k') add('frey'); else if (m.piece === 'k' && bm && bm.piece !== 'k' && mine[0]?.piece === 'k') add('frey');
  }

  /* ---- cambios ---- */
  if (!out.length || out[0] === 'toca') {
    const even = m.captured && Math.abs(VAL[m.captured] - VAL[m.piece]) <= 1 && m.captured !== 'p' && sw, bEven = bm?.captured && bm.captured !== 'p' && Math.abs(VAL[bm.captured] - VAL[bm.piece]) <= 1;
    if (bm?.captured && m.captured && (bm.to === m.to ? bm.piece !== m.piece : true) && !even) add('crec');
    else if (bm?.captured && m.captured && bm.to === m.to && bm.piece !== m.piece) add('crec');
    else if (even) { const after = R.fens.at(-1), end = list(new Chess(after)).filter(p => 'nbrq'.includes(p.type)).length <= 6; if (late > 6 && end && B < 30) add('cfin'); else add(mob(c0, m.from) >= mob(c0, m.to) || (m.piece === 'b' && m.captured === 'n') ? 'cbuena' : 'cayuda'); }
    else if (bEven && !m.captured) add('cevita');
    else if (m.captured === 'p' && m.piece === 'p') add('cayuda');
    else if (r1?.captured && r1.captured !== 'p' && r1.to !== m.to && R.st[1]?.captured && R.st[1].to === r1.to && Math.abs(VAL[r1.captured] - VAL[r1.piece]) <= 1 && !att(c0, r1.to, op).length) add('cayuda');
  }
  /* ---- rey ---- */
  const kg = list(c0).find(p => p.color === me && p.type === 'k').square, ok = list(c0).find(p => p.color === op && p.type === 'k').square, home = me === 'w' ? '1' : '8', rt = c0.getCastlingRights(me), near = (x, k) => Math.max(Math.abs(fi(x) - fi(k)), Math.abs(rk(x) - rk(k))) <= 2, cas = x => x && /^O-O/.test(x.san);
  if (m.piece === 'k' && !/^O-O/.test(m.san) && list(c0).some(p => p.type === 'q' && p.color === op) && mine.filter(x => /[+#]/.test(x.san)).length >= 2) add('renr');
  if (phase !== 2) {
    if ((rt.k || rt.q) && !cas(m) && (cas(bm) || (m.piece === 'k' && late > 8) || (best.length > 2 && cas(G.st[2]) && mine.some(x => /[+]/.test(x.san))))) add('rcen');
    if (m.piece === 'p' && late > 6 && (fi(kg) >= 5 || fi(kg) <= 2) && Math.abs(fi(m.from) - fi(kg)) <= 1 && (me === 'w' ? rk(kg) <= 2 : rk(kg) >= 7) && mine.some(x => /[+#]/.test(x.san) || near(x.to, kg))) add('renr');
    const hits = G.st.filter((x, i) => i % 2 === 0 && (/[+#]/.test(x.san) || near(x.to, ok))).length, mh = /[+#]/.test(m.san) || near(m.to, ok); if (hits >= 2 && !mh && A >= 60 && bm && (near(bm.to, ok) || /[+#]/.test(bm.san))) add('rata');
  }
  /* ---- peones y casillas ---- */
  const P0 = pawns(c0, me), P1 = pawns(c1, me), adv = q => me === 'w' ? rk(q) <= 4 && rk(q) >= 2 : rk(q) >= 5 && rk(q) <= 7;
  if (phase !== 2 || !out.length) {
    const out1 = m.piece === 'p' && mine.find(x => 'nbrq'.includes(x.piece) && adv(x.to) && !guard(P1, x.to, me) && guard(P0, x.to, me)), post = mine.find(x => 'nb'.includes(x.piece) && !x.captured && adv(x.to) && rk(x.to) !== (me === 'w' ? 2 : 7) && !guard(P1, x.to, me) && !G.st.some((y, i) => i % 2 && y.to === x.to));
    if (out1) add('pdeb'); else if (post && post.piece === 'n') add('pdeb');
    const brk = x => x && x.piece === 'p' && (x.captured === 'p' || [F[fi(x.to) - 1], F[fi(x.to) + 1]].some(f => { const q = f && c0.get(f + (rk(x.to) + (me === 'w' ? 1 : -1))); return q && q.color === op && q.type === 'p'; }));
    if (m.piece === 'p' && !m.captured && !out.length) add('pava'); else if (brk(bm) && m.piece !== 'p') add('prup');
  }
  /* ---- piezas ---- */
  const back = q => q[1] === home, dev = x => x && 'nb'.includes(x.piece) && back(x.from) && c0.moveNumber() <= 16;
  if (phase !== 2 && lost < 1) {
    if (dev(bm) && !dev(m) && !cas(m)) add('zdes');
    const rook = x => x && (x.piece === 'r' || x.piece === 'q') && !x.captured && (openF(c0, x.to[0]) === 2 || x.to[1] === (x.color === 'w' ? '7' : '2')); if ((bm?.piece === 'r' && rook(bm)) || (mine[0]?.piece === 'r' && rook(mine[0]) && !G.st.some((y, i) => i % 2 && y.to === mine[0].to))) add('zcol');
    if (bm && !m.captured && 'nbrq'.includes(m.piece)) { const c9 = new Chess(fen); c9.move(bm.san); const dm = mob(c1, m.to) - mob(c0, m.from), db = mob(c9, bm.to) - mob(c0, bm.from), ret = me === 'w' ? rk(m.to) < rk(m.from) : rk(m.to) > rk(m.from); if (dm < 0 || (ret && dm <= 1) || (bm.from === m.from && 'nbrq'.includes(bm.piece)) || ('nbrq'.includes(bm.piece) && !bm.captured && db - dm >= 3)) add('zpas'); }
  }
  /* La estructura solo es la causa principal si no hay otra más concreta */
  { const R4 = follow(f1, ref.slice(0, 4), me), w = m.piece === 'p' || R4.st.some((x, i) => i % 2 && x.piece === 'p'); if (w && R4.st.length >= 2 && lost < 1 && bad(pawns(R4.end, me)) > bad(P0) && bad(pawns(G.end, me)) <= bad(P0)) add('pest'); }
  /* ---- plan ---- */
  if (!out.length && threat) add('lriv');
  if (!out.length && m.piece !== 'p' && !m.captured && !/[+]/.test(m.san) && bm && (bm.piece === 'p' || bm.captured || /[+]/.test(bm.san))) add('lesp');
  if (A >= 180 && B >= 100) out.length ? add('lcon') : add('lcon'); if (!out.length && phase === 2) add('ftec'); if (!out.length) add('x');
  return out.slice(0, 4);
}
/* Escalones de ventaja, desde tu lado */
export const ADV = ['Ganando', 'Mejor', 'Igualado', 'Peor', 'Perdiendo'];
export const adv = x => x >= 180 ? 0 : x >= 60 ? 1 : x > -60 ? 2 : x > -180 ? 3 : 4;
/* Condiciones de los tipos propios */
export const COND = {
  f: ['Fase', [['0', 'Apertura'], ['1', 'Medio juego'], ['2', 'Final']]],
  m: ['Pieza que mueves', [['p', 'Peón'], ['n', 'Caballo'], ['b', 'Alfil'], ['r', 'Torre'], ['q', 'Dama'], ['k', 'Rey']]],
  j: ['Jugada', [['cambio', 'Cambio de piezas'], ['damas', 'Cambio de damas'], ['captura', 'Captura'], ['no', 'No captura']]],
  v: ['Ventaja previa', ADV.map((t, i) => [String(i), t])],
  n: ['Momento', [['1', 'Jugadas 1 a 10'], ['2', '11 a 20'], ['3', '21 a 30'], ['4', '31 a 40'], ['5', '41 o más']]],
  g: ['Gravedad', [['6', 'Dudosa'], ['2', 'Mala'], ['4', 'Muy mala']]],
};
/* Datos de un error para comprobar las condiciones. P: posiciones de la partida */
export function facts(P, x, color) {
  /* Cambio: en la jugada, la respuesta y la siguiente, cada bando pierde una pieza de valor parecido */
  const c = new Chess(P.fens[x.p]), m = c.move(mv(x.u)), cnt = f => { const o = { w: {}, b: {} }; for (const z of f.split(' ')[0]) if (/[nbrq]/i.test(z)) { const t = o[z < 'a' ? 'w' : 'b'], k = z.toLowerCase(); t[k] = (t[k] || 0) + 1; } return o; }, A = cnt(P.fens[x.p]), B = cnt(P.fens[Math.min(P.fens.length - 1, x.p + 3)]), lost = q => 'nbrq'.split('').reduce((v, k) => v + Math.max(0, (A[q][k] || 0) - (B[q][k] || 0)) * VAL[k], 0), lw = lost('w'), lb = lost('b'), tr = lw > 0 && lb > 0 && Math.abs(lw - lb) <= 1, qs = tr && A.w.q && A.b.q && !B.w.q && !B.b.q, no = (x.p >> 1) + 1;
  return { f: String(x.f), m: x.m, j: [tr && 'cambio', qs && 'damas', m.captured ? 'captura' : 'no'].filter(Boolean), v: String(adv(x.a * (color === 'w' ? 1 : -1))), n: String(no <= 10 ? 1 : no <= 20 ? 2 : no <= 30 ? 3 : no <= 40 ? 4 : 5), g: String(x.g) };
}
export const fitsCond = (cond, F2) => Object.entries(cond || {}).every(([k, L]) => k === 'de' || !L?.length || (Array.isArray(F2[k]) ? F2[k].some(z => L.includes(z)) : L.includes(F2[k])));
export const hasCond = c => Object.entries(c || {}).some(([k, L]) => k !== 'de' && L?.length);
