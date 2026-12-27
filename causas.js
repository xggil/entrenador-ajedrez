// Explica la causa de un error comparando la partida con la mejor línea. Solo dice lo que se comprueba en el tablero.
import { Chess } from './chess.js?v=27';
import { say } from './core.js?v=27';
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }, NOM = { p: 'peón', n: 'caballo', b: 'alfil', r: 'torre', q: 'dama', k: 'rey' }, ART = { p: 'el', n: 'el', b: 'el', r: 'la', q: 'la', k: 'el' };
const mv = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }), F = 'abcdefgh', other = c => c === 'w' ? 'b' : 'w', the = t => ART[t] + ' ' + NOM[t];
const list = c => c.board().flat().filter(Boolean), count = (c, col) => { const o = { p: 0, n: 0, b: 0, r: 0, q: 0 }; for (const p of list(c)) if (p.color === col && p.type !== 'k') o[p.type]++; return o; };
const total = o => Object.entries(o).reduce((a, [k, n]) => a + VAL[k] * n, 0);

/* Avanza por la línea hasta la última posición tranquila y devuelve el cambio de material para `me` */
function follow(fen, us, me) {
  const c = new Chess(fen), m0 = count(c, me), r0 = count(c, other(me)), steps = []; let quiet = { d: 0, lost: {}, won: {}, at: -1 };
  const snap = i => { const m = count(c, me), r = count(c, other(me)), lost = {}, won = {}; for (const k of 'pnbrq') { lost[k] = m0[k] - m[k]; won[k] = r0[k] - r[k]; } return { d: (total(m) - total(r)) - (total(m0) - total(r0)), lost, won, at: i }; };
  us.forEach((u, i) => { let x; try { x = c.move(mv(u)); } catch { return; } steps.push(x); let nx = null; if (us[i + 1]) try { const k = new Chess(c.fen()); nx = k.move(mv(us[i + 1])); } catch {} if (!nx ? !x.captured : !nx.captured && !c.inCheck()) quiet = snap(i); });
  if (steps.length && c.isCheckmate()) quiet.mate = true; return { ...quiet, steps, end: c };
}
/* Nombre del material perdido: neto entre lo que se pierde y lo que se gana */
function name(lost, won, d) {
  const L = { ...lost }, W = { ...won }; for (const k of 'pnbrq') { if (L[k] < 0) { W[k] -= L[k]; L[k] = 0; } if (W[k] < 0) { L[k] -= W[k]; W[k] = 0; } } for (const k of 'pnbrq') { const x = Math.min(L[k], W[k]); if (x > 0) { L[k] -= x; W[k] -= x; } }
  const minor = L.n + L.b - W.n - W.b, only = o => 'pnbrq'.split('').filter(k => o[k] > 0);
  if (L.r - W.r === 1 && minor === -1 && Math.abs(L.p - W.p) <= 1) return 'la calidad';
  if (!only(W).length) { const k = only(L); if (k.length === 1) return L[k[0]] === 1 ? 'un' + (k[0] === 'r' || k[0] === 'q' ? 'a ' : ' ') + NOM[k[0]] : `${['', '', 'dos', 'tres', 'cuatro'][L[k[0]]] || L[k[0]]} ${k[0] === 'p' ? 'peones' : k[0] === 'b' ? 'alfiles' : NOM[k[0]] + 's'}`; }
  if (d < 1.5) return 'un peón';
  const say1 = o => { const x = 'qrbnp'.split('').filter(k => o[k] > 0).map(k => o[k] === 1 ? (k === 'r' || k === 'q' ? 'una ' : 'un ') + NOM[k] : (['', '', 'dos', 'tres'][o[k]] || o[k]) + ' ' + (k === 'p' ? 'peones' : k === 'r' ? 'torres' : NOM[k] + (k === 'b' ? 'es' : 's'))); return x.length > 1 ? x.slice(0, -1).join(', ') + ' y ' + x.at(-1) : x[0]; };
  return only(W).length ? `${say1(L)} por ${say1(W)}` : say1(L);
}
function structure(c, col) { const P = list(c).filter(p => p.color === col && p.type === 'p').map(p => p.square), by = {}; for (const s of P) (by[s[0]] ||= []).push(+s[1]); const iso = [], dob = []; for (const f in by) { const i = F.indexOf(f); if (!by[F[i - 1]] && !by[F[i + 1]]) iso.push(f); if (by[f].length > 1) dob.push(f); } return { iso, dob, P }; }
/* ¿Puede algún peón propio llegar a defender la casilla? */
const guarded = (P, sq, col) => { const i = F.indexOf(sq[0]), r = +sq[1]; return P.some(s => Math.abs(F.indexOf(s[0]) - i) === 1 && (col === 'w' ? +s[1] < r : +s[1] > r)); };
const attackers = (c, sq, col) => { try { return c.attackers(sq, col); } catch { return []; } };

/* fen antes, jugada u, mejor línea best[], castigo ref[], valoraciones a y b desde blancas. Devuelve frases */
export function explain({ fen, u, best, ref, a, b, missed }) {
  const c0 = new Chess(fen), me = c0.turn(), op = other(me), s = me === 'w' ? 1 : -1, c1 = new Chess(fen), m = c1.move(mv(u)), out = [], A = a * s, B = b * s;
  const R = follow(c1.fen(), ref, me), G = follow(fen, best, me), take = m.captured ? VAL[m.captured] : 0, r1 = R.steps[0], played = R.d + take;
  let bestSan = ''; try { bestSan = say(new Chess(fen).move(mv(best[0])).san); } catch {}
  // mates
  if (B < -9000) out.push(`Permites mate en ${10000 - Math.abs(b)}.`); else if (A > 9000) out.push(`Tenías mate en ${10000 - Math.abs(a)} con ${bestSan}.`);
  // material
  const net = { lost: { ...R.lost }, won: { ...R.won } }; if (m.captured) net.won[m.captured] = (net.won[m.captured] || 0) + 1;
  let mat = false;
  const fits = pts => pts < 2 || A - B >= 40 * pts; // si la valoración no acompaña, hay compensación
  if (!out.length && R.steps.length && played <= -1 && fits(-played)) { out.push(`Pierdes ${name(net.lost, net.won, -played)}.`); mat = true; }
  else if (!out.length && G.steps.length && G.d >= 1 && G.d - played >= 1 && A > B + 60 && fits(G.d - played)) { out.push(`Dejas escapar ${name(G.won, G.lost, G.d)}: ${bestSan} lo ganaba.`); mat = true; }
  // mecanismo táctico del castigo
  if (r1 && (mat && played <= -1 || out[0]?.startsWith('Permites'))) {
    const c2 = new Chess(c1.fen()); c2.move(mv(ref[0])); const T = list(c2).filter(p => p.color === me && p.square !== r1.to && attackers(c2, p.square, op).includes(r1.to) && (p.type === 'k' || VAL[p.type] > VAL[r1.piece] || !attackers(c2, p.square, me).length) && p.type !== 'p');
    if (r1.captured && !attackers(c1, r1.to, me).length) out.push(r1.to === m.to ? `${the(r1.captured)[0].toUpperCase() + the(r1.captured).slice(1)} queda sin defensa en ${r1.to}.` : `${the(r1.captured)[0].toUpperCase() + the(r1.captured).slice(1)} de ${r1.to} estaba sin defensa.`);
    else if (T.length >= 2) out.push(`Permites ${say(r1.san)}, que ataca a la vez ${T.slice(0, 2).map(p => the(p.type)).join(' y ')}.`);
    else if (c2.inCheck() && c2.isCheck()) out.push(`El castigo empieza con jaque: ${say(r1.san)}.`);
    const pin = list(c1).find(p => p.color === me && p.type !== 'k' && p.type !== 'p' && r1.captured && r1.to === p.square && pinned(c1, p, me)); if (pin) out.push(`${the(pin.type)[0].toUpperCase() + the(pin.type).slice(1)} de ${pin.square} estaba clavad${ART[pin.type] === 'la' ? 'a' : 'o'}.`);
  }
  // posición
  const pos = [], before = structure(c0, me), after = structure(c1, me), king = list(c1).find(p => p.color === me && p.type === 'k').square, kf = F.indexOf(king[0]), late = list(c0).filter(p => 'nbrq'.includes(p.type)).length;
  const rights = c0.getCastlingRights(me); if (m.piece === 'k' && !/O-O/.test(m.san) && (rights.k || rights.q) && late > 8) pos.push('Pierdes el derecho a enrocar.');
  if (m.piece === 'p' && late > 6 && (kf >= 5 || kf <= 2) && Math.abs(F.indexOf(m.from[0]) - kf) <= 1 && (me === 'w' ? +king[1] <= 2 : +king[1] >= 7)) { const chk = R.steps.some((x, i) => i % 2 === 0 && (/[+#]/.test(x.san) || Math.abs(F.indexOf(x.to[0]) - kf) <= 1 && (me === 'w' ? +x.to[1] <= 4 : +x.to[1] >= 5))); if (chk) pos.push(`Debilitas el enroque: con ${say(m.san)} tu rey pierde protección.`); }
  // casilla débil: el rival mete una pieza en una casilla que ningún peón tuyo puede defender ya, y antes sí
  if (m.piece === 'p') { const w = R.steps.find((x, i) => i % 2 === 0 && 'nbrq'.includes(x.piece) && (me === 'w' ? +x.to[1] <= 4 && +x.to[1] >= 2 : +x.to[1] >= 5 && +x.to[1] <= 7) && !guarded(after.P, x.to, me) && guarded(before.P, x.to, me)); if (w) pos.push(`Dejas débil la casilla ${w.to}, donde entra ${the(w.piece)} rival.`); }
  const post = R.steps.find((x, i) => i % 2 === 0 && x.piece === 'n' && !x.captured && (me === 'w' ? +x.to[1] <= 4 : +x.to[1] >= 5) && !guarded(after.P, x.to, me)); if (!pos.length && post && !G.steps.some((x, i) => i % 2 === 1 && x.to === post.to && x.piece === 'n')) pos.push(`Permites que su caballo se instale en ${post.to}, donde ningún peón tuyo puede echarlo.`);
  const R4 = follow(c1.fen(), ref.slice(0, 4), me), e1 = structure(R4.end, me), g1 = structure(G.end, me), ni = e1.iso.filter(f => !before.iso.includes(f) && !g1.iso.includes(f)), nd = e1.dob.filter(f => !before.dob.includes(f) && !g1.dob.includes(f)); if (!mat && R4.at >= 0 && nd.length) pos.push(`Te quedan peones doblados en la columna ${nd[0]}.`); else if (!mat && R4.at >= 0 && ni.length && late > 4) pos.push(`Te queda un peón aislado en la columna ${ni[0]}.`);
  const sev = R.steps.find((x, i) => i % 2 === 0 && (x.piece === 'r' || x.piece === 'q') && x.to[1] === (me === 'w' ? '2' : '7') && !x.captured); if (sev && !G.steps.some((x, i) => i % 2 === 1 && x.to[1] === (me === 'w' ? '2' : '7') && 'rq'.includes(x.piece))) pos.push(`Dejas que su ${NOM[sev.piece]} entre en tu segunda línea (${sev.to}).`);
  if (m.piece === 'b' && m.captured === 'n' && count(c0, me).b === 2 && count(c0, op).b >= 1 && R.steps[0]?.to === m.to) pos.push('Cedes la pareja de alfiles.');
  const pass = R.steps.filter((x, i) => i % 2 === 0 && x.piece === 'p').map(x => x.to).find(q => passed(R.end, q, op) && /^[a-h][1-8]$/.test(q) && (me === 'w' ? +q[1] <= 4 : +q[1] >= 5) && !passed(c0, list(c0).find(p => p.color === op && p.type === 'p' && p.square[0] === q[0])?.square, op)); if (pass) pos.push(`Le dejas un peón pasado en ${pass}.`);
  out.push(...pos.slice(0, mat ? 1 : 2));
  if (missed) out.unshift('Tu rival acababa de fallar y no lo aprovechas.');
  const none = !mat && !pos.length && !out.some(x => /mate/.test(x));
  // qué significa para la partida
  const z = v => v >= 180 ? 3 : v >= 80 ? 2 : v > 30 ? 1 : v >= -30 ? 0 : v > -80 ? -1 : v > -180 ? -2 : -3, W = { 3: 'ganabas', 2: 'tenías ventaja', 1: 'tenías ligera ventaja', 0: 'la posición estaba igualada', '-1': 'estabas algo peor', '-2': 'estabas peor' }, Y = { 3: 'sigues ganando', 2: 'conservas ventaja', 1: 'te queda ligera ventaja', 0: 'queda igualado', '-1': 'quedas algo peor', '-2': 'quedas peor', '-3': 'quedas perdido' }, zA = z(A), zB = z(B);
  if (zA !== zB && W[zA]) out.push(`${W[zA][0].toUpperCase() + W[zA].slice(1)} y ahora ${Y[zB]}.`);
  return { txt: out.join(' '), none };
}
function passed(c, sq, col) { if (!sq || c.get(sq)?.type !== 'p') return false; const i = F.indexOf(sq[0]), r = +sq[1]; return !list(c).some(p => p.type === 'p' && p.color !== col && Math.abs(F.indexOf(p.square[0]) - i) <= 1 && (col === 'w' ? +p.square[1] > r : +p.square[1] < r)); }
function pinned(c, p, col) { const k = list(c).find(x => x.color === col && x.type === 'k').square, t = new Chess(c.fen()); t.remove(p.square); return attackers(t, k, col === 'w' ? 'b' : 'w').length > attackers(c, k, col === 'w' ? 'b' : 'w').length; }
/* Por qué la mejor jugada es mejor, en una frase o dos que se comprueban en el tablero */
export function better({ fen, u, best, ref, a, b }) {
  if (!best?.length) return ''; const c0 = new Chess(fen), me = c0.turn(), op = other(me), s = me === 'w' ? 1 : -1, A = a * s, B = b * s, c1 = new Chess(fen), m = c1.move(mv(best[0])), k = new Chess(fen), mu = k.move(mv(u)), n = say(m.san).replace(/[+#]$/, ''), out = [];
  const G = follow(fen, best, me), R = follow(k.fen(), ref, me), lost = -(R.d + (mu.captured ? VAL[mu.captured] : 0));
  if (A > 9000) return `${n} da mate en ${10000 - Math.abs(a)}.`; if (B < -9000 && A > -9000) out.push(`${n} evita el mate.`);
  if (!out.length && G.d >= 1 && A > B + 60) out.push(`${n} gana ${name(G.won, G.lost, G.d)}.`); else if (!out.length && lost >= 1 && G.d > -1 && A - B >= 60) out.push(`Con ${n} no pierdes material.`);
  if (/^O-O/.test(m.san)) out.push(`${m.san === 'O-O' ? 'El enroque' : 'El enroque largo'} pone tu rey a salvo y activa la torre.`);
  else if (!out.length) {
    const T = list(c1).filter(p => p.color === op && p.type !== 'k' && attackers(c1, p.square, me).includes(m.to) && !attackers(c0, p.square, me).includes(m.from)).filter(p => VAL[p.type] > VAL[m.piece] || !attackers(c1, p.square, op).length).sort((x, y) => VAL[y.type] - VAL[x.type]), home = me === 'w' ? '1' : '8';
    if (T.length > 1) out.push(`${n} ataca a la vez ${the(T[0].type)} de ${T[0].square} y ${the(T[1].type)} de ${T[1].square}.`); else if (T.length) out.push(`${n} ataca ${the(T[0].type)} de ${T[0].square}${VAL[T[0].type] > VAL[m.piece] ? '' : ', que está sin defensa'}.`.replace('ataca el ', 'ataca al ').replace('ataca la ', 'ataca la '));
    else if (attackers(c0, m.from, op).length && !attackers(c1, m.to, op).length && m.piece !== 'p' && m.piece !== 'k') out.push(`${n} quita ${the(m.piece)} del ataque${m.captured ? ' y captura' : ''}.`);
    else if ('nb'.includes(m.piece) && m.from[1] === home && m.to[1] !== home) out.push(`${n} desarrolla una pieza.`);
    else if (m.piece === 'r') { const f = list(c1).filter(p => p.type === 'p' && p.square[0] === m.to[0]), own = f.some(p => p.color === me); if (m.from[0] !== m.to[0] && !f.length) out.push(`${n} lleva la torre a la columna abierta.`); else if (m.from[0] !== m.to[0] && !own) out.push(`${n} pone la torre en una columna semiabierta.`); else if (m.to[1] === (me === 'w' ? '7' : '2')) out.push(`${n} mete la torre en su segunda línea.`); }
    else if (m.piece === 'p' && 'de'.includes(m.to[0]) && 'cdef'.includes(m.from[0]) && '45'.includes(m.to[1])) out.push(`${n} gana espacio en el centro${m.captured ? ' y abre la posición' : ''}.`);
    else if (m.piece === 'p' && passed(c1, m.to, me)) out.push(`${n} avanza tu peón pasado.`);
    else if (m.captured && G.d > -1) out.push(`${n} cambia piezas cuando te conviene.`);
    else if (m.piece === 'k' && c0.board().flat().filter(p => p && 'nbrq'.includes(p.type)).length <= 6) out.push(`${n} activa el rey en el final.`);
  }
  const z = v => v >= 180 ? 'sigues ganando' : v >= 80 ? 'conservas la ventaja' : v > 30 ? 'mantienes ligera ventaja' : v >= -30 ? 'mantienes la igualdad' : v > -80 ? 'quedas solo algo peor' : v > -180 ? 'aguantas mejor' : ''; const t = z(A); if (t && !out.some(x => /gana |mate/.test(x)) || !out.length && t) out.push(out.length ? t[0].toUpperCase() + t.slice(1) + '.' : `Con ${n} ${t}.`);
  return out.join(' ');
}
