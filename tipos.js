// Tipos de error y su origen. Árbol fijo, igual para todos. Reglas sobre el tablero, la línea buena y el castigo; no usa el motor.
import { Chess } from './chess.js?v=26';
export const VER = 2;
export const FAM = { T: 'Táctica', F: 'Finales', E: 'Estructuras', C: 'Cambios', Z: 'Piezas', X: 'Sin clasificar' };
/* id: [grupo, nombre, descripción] */
export const TIPOS = {
  sin: ['T', 'Sin defensa', 'Una pieza o un peón se puede capturar gratis, o cae al eliminar a quien lo defendía.'],
  dob: ['T', 'Ataque doble', 'Una jugada que ataca dos cosas a la vez.'],
  cla: ['T', 'Clavada', 'Dos piezas en la misma línea: la de delante no puede moverse, o al apartarse se pierde la de detrás.'],
  des: ['T', 'Descubierta', 'Al mover una pieza, ataca la que estaba detrás.'],
  atr: ['T', 'Atrapada', 'Una pieza se queda sin casillas y se pierde.'],
  dev: ['T', 'Desviación', 'La pieza que defendía tiene que irse y se pierde lo que defendía.'],
  int: ['T', 'Intermedia', 'En medio de unas capturas hay otra jugada mejor que volver a capturar.'],
  mat: ['T', 'Mate', 'Un mate permitido o que no se vio.'],
  tot: ['T', 'Otros', 'Se gana o se pierde material a la fuerza, sin un motivo claro.'],
  fto: ['F', 'Torres', 'Final de torres y peones.'],
  fpe: ['F', 'Peones', 'Final con solo reyes y peones.'],
  fda: ['F', 'Damas', 'Final de damas y peones.'],
  fme: ['F', 'Menores', 'Final de alfiles o caballos y peones.'],
  fre: ['F', 'Actividad de rey', 'En el final, el rey tenía que activarse.'],
  fot: ['F', 'Otros', 'Finales con piezas distintas mezcladas.'],
  rup: ['E', 'Rupturas', 'No hacer una ruptura buena o hacer una mala.'],
  cas: ['E', 'Casilla débil', 'Dejas una casilla que ningún peón tuyo puede defender, y el rival la usa.'],
  peo: ['E', 'Peones débiles', 'Te quedas con peones aislados, doblados o retrasados, o con uno que no puedes sostener.'],
  eot: ['E', 'Otros', 'Un avance de peón que no convenía, por otra razón.'],
  cbu: ['C', 'Cambio mi pieza buena', 'Eliminas una pieza tuya que dominaba muchas casillas.'],
  cma: ['C', 'Cambio pieza mala rival', 'Le quitas al rival una pieza que dominaba pocas casillas.'],
  cfi: ['C', 'Paso al final', 'Simplificas y llegas a un final inferior; sin simplificar no estabas peor.'],
  cot: ['C', 'Otros', 'Otro problema con un cambio: evitar uno bueno o capturar con lo que no tocaba.'],
  zpa: ['Z', 'Pieza pasiva', 'Llevas una pieza a una casilla peor o dejas pasiva la que tocaba activar.'],
  zto: ['Z', 'Torre en columna', 'No ocupas una columna abierta o la séptima, o se la cedes al rival.'],
  zpe: ['Z', 'Pieza en peligro', 'Dejas una pieza débil y el rival gana tiempo atacándola.'],
  zre: ['Z', 'Rey en centro', 'No enrocas a tiempo o pierdes el derecho a hacerlo.'],
  zen: ['Z', 'Enroque débil', 'Debilitas el enroque o llevas el rey a campo abierto.'],
  zde: ['Z', 'Desarrollo', 'Mueves otra cosa cuando faltaban piezas por sacar.'],
  x: ['X', 'Sin clasificar', 'Las reglas no encuentran el motivo con seguridad.'],
};
/* Origen del error, aparte del tipo */
export const ORIG = { r: ['No veo amenaza rival', 'El rival ya amenazaba algo y no lo paras.'], p: ['No veo oportunidad', 'Tenías una jugada que daba ventaja y no la hiciste, sin empeorar tu posición.'], e: ['Cometo error', 'Tu jugada crea el problema.'] };

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }, F = 'abcdefgh', mv = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }), oth = c => c === 'w' ? 'b' : 'w', fi = s => F.indexOf(s[0]), rk = s => +s[1];
const list = c => c.board().flat().filter(Boolean), att = (c, s, col) => { try { return c.attackers(s, col); } catch { return []; } }, bal = (c, me) => list(c).reduce((a, p) => a + (p.color === me ? 1 : -1) * VAL[p.type], 0);
/* Sigue una línea y mide el material en la última posición tranquila */
function follow(fen, us, me) { const c = new Chess(fen), b0 = bal(c, me), st = [], fens = [fen]; let d = 0; us.forEach((u, i) => { if (st.length < i) return; let x; try { x = c.move(mv(u)); } catch { return; } st.push(x); fens.push(c.fen()); let nx = null; if (us[i + 1]) try { nx = new Chess(c.fen()).move(mv(us[i + 1])); } catch {} if (!nx ? !x.captured : !nx.captured && !c.inCheck()) d = bal(c, me) - b0; }); return { d, st, fens, end: c, mate: c.isCheckmate() }; }
const pawns = (c, col) => list(c).filter(p => p.color === col && p.type === 'p').map(p => p.square);
const guard = (P, s, col) => P.some(p => Math.abs(fi(p) - fi(s)) === 1 && (col === 'w' ? rk(p) < rk(s) : rk(p) > rk(s)));
const bad = P => { const f = new Set(P.map(p => p[0])), n = {}; for (const p of P) n[p[0]] = (n[p[0]] || 0) + 1; return [...f].filter(x => !f.has(F[F.indexOf(x) - 1]) && !f.has(F[F.indexOf(x) + 1])).length + Object.values(n).filter(x => x > 1).length; };
const flip = fen => { const p = fen.split(' '); p[1] = oth(p[1]); p[3] = '-'; return p.join(' '); };
const movesOf = (c, s) => { const p = c.get(s); if (!p) return []; let k = c; if (c.turn() !== p.color) try { k = new Chess(flip(c.fen())); } catch { return []; } return k.moves({ square: s, verbose: true }).map(m => [k, m]); };
const mob = (c, s) => { const p = c.get(s); return !p ? 0 : movesOf(c, s).filter(([k, m]) => m.captured || !att(k, m.to, oth(p.color)).some(a => VAL[k.get(a).type] < VAL[p.type])).length; };
const openF = (c, f) => !pawns(c, 'w').some(p => p[0] === f) + !pawns(c, 'b').some(p => p[0] === f);
const kingOf = (c, col) => list(c).find(p => p.color === col && p.type === 'k').square;
/* Casillas entre dos de la misma línea, o null si no están en línea */
const between = (a, b) => { const dx = Math.sign(fi(b) - fi(a)), dy = Math.sign(rk(b) - rk(a)), X = Math.abs(fi(b) - fi(a)), Y = Math.abs(rk(b) - rk(a)); if (X && Y && X !== Y) return null; const o = []; for (let i = 1; i < Math.max(X, Y); i++) o.push(F[fi(a) + dx * i] + (rk(a) + dy * i)); return o; };
const runs = (t, a, b) => { const st = a[0] === b[0] || a[1] === b[1]; return t === 'q' || (t === 'r' ? st : t === 'b' ? !st : false); };
/* La pieza de s está clavada: una pieza de línea del otro bando la ataca y detrás hay algo de más valor */
function pinned(c, s, col) { const p = c.get(s); if (!p) return false; for (const a of att(c, s, oth(col))) { const t = c.get(a).type; if (!'brq'.includes(t) || !runs(t, a, s)) continue; for (const z of list(c)) { if (z.color !== col || z.square === s || !(z.type === 'k' || VAL[z.type] > Math.max(VAL[p.type], VAL[t]))) continue; const w = between(a, z.square); if (w?.includes(s) && w.every(q => q === s || !c.get(q))) return true; } } return false; }

/* Motivo táctico de una línea ganadora. fen: juega quien ataca; vic: quien pierde; prev: jugada anterior de vic */
export function motif(fen, us, vic, prev) {
  const A = oth(vic), c = new Chess(fen), R = follow(fen, us, A), x0 = R.st[0]; if (!x0) return null; if (R.mate) return 'mat';
  const hits = R.st.map((x, i) => [x, i]).filter(([x, i]) => i % 2 === 0 && x.captured), big = hits.filter(([x]) => x.captured !== 'p'), won = (big.length ? big : hits), [take, ti] = won.at(0) || [], sq = take?.to, c1 = new Chess(R.fens[1]);
  /* Tras una captura no se vuelve a capturar enseguida */
  if (prev?.captured && x0.to !== prev.to && att(c, prev.to, A).length && (x0.san.includes('+') || x0.captured || hits.some(([x, i]) => i && x.to === prev.to)) && hits.some(([x, i]) => i && x.to === prev.to)) return 'int';
  if (!take) return x0.promotion ? 'tot' : null;
  if (ti === 0) { const D = att(c, sq, vic); if (D.length && VAL[take.captured] <= VAL[take.piece]) { if (D.some(d => pinned(c, d, vic))) return 'cla'; const t2 = won.find(([x, i]) => i > 0 && x.to !== sq); if (t2) { const [y] = t2; if (att(c, y.to, vic).includes(sq)) return 'sin'; if (R.st.some((z, i) => i % 2 && i < t2[1] && att(c, y.to, vic).includes(z.from) && z.to !== y.to)) return 'dev'; } return R.d >= 1 && att(c, sq, A).length > D.length ? 'sin' : null; } return pinned(c, sq, vic) && D.length ? 'cla' : 'sin'; }
  /* La pieza que cae estaba atrapada: atacada y sin salida */
  const here = c1.get(sq), stays = here && here.color === vic && !R.st.slice(1, ti).some(z => z.to === sq || z.from === sq);
  const H = list(c1).filter(p => p.color === vic && p.square !== x0.to && p.type !== 'p' && att(c1, p.square, A).includes(x0.to) && (p.type === 'k' || VAL[p.type] > VAL[x0.piece] || !att(c1, p.square, vic).length)).map(p => p.square);
  if (H.length >= 2 && take.from === x0.to) return 'dob';
  if (stays && att(c1, sq, A).length && take.captured !== 'p' && !c1.inCheck() && c1.moves({ square: sq, verbose: true }).every(z => { const t = new Chess(c1.fen()); t.move(z); const a = att(t, z.to, A); return a.length && (a.some(q => VAL[t.get(q).type] < VAL[here.type]) || !att(t, z.to, vic).length) && VAL[z.captured || 'k'] < VAL[here.type]; }) && !pinned(c1, sq, vic)) return 'atr';
  const t0 = take.from, was = c.get(t0); if (was && 'brq'.includes(was.type) && t0 !== x0.to && t0 !== x0.from && runs(was.type, t0, sq) && between(t0, sq)?.includes(x0.from) && !between(t0, sq).includes(x0.to)) return 'des';
  if (stays && pinned(c1, sq, vic)) return 'cla';
  /* Enfilada: la de delante se aparta y cae la de detrás */
  if (ti >= 2 && 'brq'.includes(x0.piece) && take.from === x0.to) { const v = R.st[ti - 1], w = between(x0.to, sq); if (v && w?.includes(v.from) && c1.get(v.from)?.color === vic) return 'cla'; }
  if (H.length >= 2) return 'dob';
  const Db = att(c, sq, vic); if (x0.captured && Db.includes(x0.to)) return 'sin';
  if (Db.length && R.st.some((z, i) => i % 2 && i < ti && Db.includes(z.from) && z.to !== sq) && (x0.captured || x0.san.includes('+') || att(c1, x0.to, vic).length)) return 'dev';
  if (stays && !att(c1, sq, vic).length) return 'sin'; return null;
}
/* Casillas que domina de media cada pieza en el medio juego */
const TYP = { n: 4.6, b: 4.9, r: 4.5, q: 9.4 };
const endType = c => { const k = new Set(list(c).map(p => p.type).filter(t => !'kp'.includes(t))); return !k.size ? 'fpe' : [...k].every(t => t === 'r') ? 'fto' : [...k].every(t => t === 'q') ? 'fda' : [...k].every(t => 'nb'.includes(t)) ? 'fme' : 'fot'; };

/* Devuelve { y: tipo, o: origen }. a, b: valoración antes y después, desde blancas; a0: antes de la última jugada del rival; pu: esa jugada; pf: posición previa */
export function classify({ fen, u, best, ref, a, b, a0, phase, pf, pu }) {
  const c0 = new Chess(fen), me = c0.turn(), op = oth(me), s = me === 'w' ? 1 : -1, A = a * s, B = b * s, Z = a0 == null ? null : a0 * s, c1 = new Chess(fen), m = c1.move(mv(u)), f1 = c1.fen();
  let bm = null, prev = null; try { bm = new Chess(fen).move(mv(best[0])); } catch {} if (pf && pu) try { prev = new Chess(pf).move(mv(pu)); } catch {}
  const R = follow(f1, ref, me), G = follow(fen, best, me), r1 = R.st[0], lost = -(R.d + (m.captured ? VAL[m.captured] : 0)), gain = G.d, drop = A - B, fits = p => p < 2 || drop >= 40 * p, late = list(c0).filter(p => 'nbrq'.includes(p.type)).length, mine = R.st.filter((_, i) => i % 2 === 0);
  /* ¿Ya lo amenazaba? La misma línea del rival, si le tocara jugar antes */
  let threat = false; if (r1 && !c0.inCheck()) try { const T = follow(flip(fen), ref, op); threat = T.st[0]?.san === r1.san && (T.mate || (lost >= 1 && T.d >= lost) || (lost < 1 && !!r1.captured && r1.captured !== 'p' && T.d >= 1)); } catch {}
  const mateIn = B < -9000 && A > -9000, mateFor = A > 9000 && B < 9000, hurt = r1 && lost >= 1 && fits(lost), miss = !hurt && gain >= 1 && gain + lost >= 1 && drop >= 60 && fits(gain + lost);
  const orig = side => side === 'p' ? 'p' : threat ? 'r' : side === 'r' ? 'e' : Z != null && A - Z >= 50 && B >= Z - 30 ? 'p' : 'e', out = (y, side) => ({ y, o: orig(side) });

  /* ---- táctica ---- */
  if (mateIn) return out('mat', 'r'); if (mateFor && (A > 9990 || B < 600)) return out('mat', 'p');
  let tac = null, side = ''; if (hurt) { tac = motif(f1, ref, me, m); side = 'r'; if (!tac && m.captured && r1.captured && r1.to !== m.to) tac = null; } else if (miss) { tac = motif(fen, best, op, prev); side = 'p'; }
  if (tac === 'mat') return out('mat', side); const size = hurt ? lost : gain; if (tac && tac !== 'tot' && (phase !== 2 || size >= 2)) return out(tac, side);

  /* ---- finales ---- */
  if (phase === 2) { const kb = bm?.piece === 'k' && !bm.captured, km = m.piece === 'k'; return out((kb && !km && !m.captured) || (kb && km && bm.to !== m.to) || (km && !m.captured && !c0.inCheck() && bm && bm.piece !== 'k' && !bm.captured && mine[0]?.piece === 'k') ? 'fre' : endType(c0), side); }
  if (hurt || miss) { const ex = m.captured && r1?.captured && r1.to === m.to && Math.abs(VAL[m.captured] - VAL[m.piece]) <= 1 && m.captured !== 'p'; if (!ex) return out('tot', side); }

  /* ---- cambios ---- */
  const like = (p, q) => p && q && p !== 'p' && q !== 'p' && Math.abs(VAL[p] - VAL[q]) <= 1; let ex = null;
  if (like(m.piece, m.captured) && r1?.captured && r1.to === m.to) ex = [m.from, m.to]; // cambias tú
  else if (r1 && like(r1.piece, r1.captured) && R.st[1]?.captured && R.st[1].to === r1.to && !(att(c0, r1.to, op).includes(r1.from) && c0.get(r1.to)?.color === me && r1.to !== m.to)) ex = [r1.to === m.to ? m.from : r1.to, r1.from]; // se lo ofreces
  if (ex) {
    const end = list(R.st[2]?.captured ? new Chess(R.fens.at(-1)) : new Chess(R.fens[Math.min(2, R.fens.length - 1)])).filter(p => 'nbrq'.includes(p.type)).length; if (late > 6 && end <= 6 && A >= -30 && B < -30) return out('cfi');
    const [p, q] = ex.map(z => c0.get(z)), up = p ? movesOf(c0, ex[0]).length / TYP[p.type] - 1 : 0, dn = q ? 1 - movesOf(c0, ex[1]).length / TYP[q.type] : 0; if (Math.max(up, dn) < .12) return out('cot'); return out(up >= dn ? 'cbu' : 'cma');
  }
  if (bm?.captured && m.captured && (bm.to !== m.to || bm.piece !== m.piece)) return out('cot'); if (bm && like(bm.piece, bm.captured) && !m.captured && G.st[1]?.captured && G.st[1].to === bm.to) return out('cot');

  /* ---- rey ---- */
  const kg = kingOf(c0, me), home = me === 'w' ? '1' : '8', rt = c0.getCastlingRights(me), near = (x, k) => Math.max(Math.abs(fi(x) - fi(k)), Math.abs(rk(x) - rk(k))) <= 2, cas = x => x && /^O-O/.test(x.san), P0 = pawns(c0, me), P1 = pawns(c1, me), adv = q => me === 'w' ? rk(q) <= 4 && rk(q) >= 2 : rk(q) >= 5 && rk(q) <= 7;
  const checks = mine.filter(x => /[+#]/.test(x.san)).length, close = mine.filter(x => near(x.to, kg)).length;
  if ((rt.k || rt.q) && !cas(m) && (cas(bm) || (m.piece === 'k' && late > 8) || (best.length > 2 && cas(G.st[2]) && checks))) return out('zre');
  if (m.piece === 'k' && !cas(m) && list(c0).some(p => p.type === 'q' && p.color === op) && (checks >= 2 || close >= 2)) return out('zen');
  if (m.piece === 'p' && late > 6 && (fi(kg) >= 5 || fi(kg) <= 2) && Math.abs(fi(m.from) - fi(kg)) <= 1 && (me === 'w' ? rk(kg) <= 2 : rk(kg) >= 7) && (checks || close)) return out('zen');

  /* ---- estructuras ---- */
  const brk = x => x && x.piece === 'p' && (x.captured === 'p' || [F[fi(x.to) - 1], F[fi(x.to) + 1]].some(f => { const q = f && c0.get(f + (rk(x.to) + (me === 'w' ? 1 : -1))); return q && q.color === op && q.type === 'p'; }));
  const R4 = follow(f1, ref.slice(0, 4), me), worse = R4.st.length >= 2 && bad(pawns(R4.end, me)) > bad(P0) && bad(pawns(G.end, me)) <= bad(P0);
  const hole = m.piece === 'p' && mine.find(x => 'nbrqk'.includes(x.piece) && adv(x.to) && !guard(P1, x.to, me) && guard(P0, x.to, me)), post = mine.find(x => 'nb'.includes(x.piece) && !x.captured && adv(x.to) && rk(x.to) !== (me === 'w' ? 2 : 7) && !guard(P1, x.to, me) && !G.st.some((y, i) => i % 2 && y.to === x.to));
  if (m.piece === 'p') {
    if (hole) return out('cas'); if (worse) return out('peo'); if (brk(m)) return out('rup'); const t = m.to; if (R.st.some((x, i) => i % 2 === 0 && x.captured === 'p' && (x.to === t || Math.abs(fi(x.to) - fi(t)) <= 1))) return out('peo'); if (brk(bm)) return out('rup'); if (post) return out('cas'); return out('eot');
  }
  if (brk(bm)) return out('rup');

  /* ---- piezas ---- */
  const dev = x => x && 'nb'.includes(x.piece) && x.from[1] === home && c0.moveNumber() <= 16; if (dev(bm) && !dev(m) && !cas(m)) return out('zde');
  const rook = x => x && x.piece === 'r' && !x.captured && (openF(c0, x.to[0]) === 2 || (openF(c0, x.to[0]) === 1 && !pawns(c0, x.color).some(p => p[0] === x.to[0])) || x.to[1] === (x.color === 'w' ? '7' : '2')); if ((rook(bm) && bm.from !== m.from) || (rook(mine[0]) && !G.st.some((y, i) => i % 2 && y.to === mine[0].to))) return out('zto');
  /* El rival gana tiempo con una pieza tuya que queda débil */
  if (r1 && !r1.captured) { const c2 = new Chess(R.fens[1]), T = list(c2).filter(p => p.color === me && !'pk'.includes(p.type) && att(c2, p.square, op).includes(r1.to) && (VAL[p.type] > VAL[r1.piece] || !att(c2, p.square, me).length)); if (T.some(p => R.st[1]?.from === p.square)) return out('zpe'); }
  if (post?.piece === 'n') return out('cas'); if (worse) return out('peo');
  if (bm && !m.captured && 'nbrq'.includes(m.piece)) { const c9 = new Chess(fen); c9.move(bm.san); const dm = mob(c1, m.to) - mob(c0, m.from), db = mob(c9, bm.to) - mob(c0, bm.from), ret = me === 'w' ? rk(m.to) < rk(m.from) : rk(m.to) > rk(m.from); if (dm < 0 || (ret && dm <= 1) || (bm.from === m.from && 'nbrq'.includes(bm.piece)) || ('nbrq'.includes(bm.piece) && !bm.captured && !/[+]/.test(bm.san))) return out('zpa'); }
  return out('x');
}
/* Tipos de antes que siguen valiendo tal cual cuando los puso una persona */
export const OLD = { cbuena: 'cbu', cfin: 'cfi', cevita: 'cot', crec: 'cot', pdeb: 'cas', pest: 'peo', prup: 'rup', zpas: 'zpa', zdes: 'zde', zcol: 'zto', renr: 'zen', rcen: 'zre', tdob: 'dob', tatr: 'atr', taca: 'sin', tmate: 'mat' };
