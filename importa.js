// Trae partidas de estudios de Lichess, de Lichess y de chess.com, y las deja todas con el mismo formato.
import { Chess } from './chess.js?v=32';
import { START, compact } from './core.js?v=32';
const norm = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]+/g, ' ').trim();
const clk = s => { const m = s.match(/\[%clk (\d+):(\d+):(\d+(?:\.\d+)?)\]/); return m ? +m[1] * 3600 + +m[2] * 60 + Math.round(+m[3]) : null; };

/* Línea principal de un PGN: jugadas en UCI y reloj tras cada una */
export function mainline(src, fen) {
  const c = new Chess(fen || START), moves = [], clocks = []; let depth = 0;
  for (const m of src.matchAll(/\{([^}]*)\}|([()])|\d+\.+|\$\d+|1-0|0-1|1\/2-1\/2|\*|([^\s(){}]+)/g)) {
    if (m[1] !== undefined) { if (!depth && moves.length) { const t = clk(m[1]); if (t !== null) clocks[moves.length - 1] = t; } }
    else if (m[2]) depth += m[2] === '(' ? 1 : -1;
    else if (m[3] && !depth) { const v = c.move(m[3].replace(/[!?]+$/, '')); moves.push(v.from + v.to + (v.promotion || '')); }
  }
  return { moves, clocks: clocks.length ? Array.from(moves, (_, i) => clocks[i] ?? null) : null };
}
export function splitPgn(t) {
  return t.split(/(?=^\[Event ")/m).filter(g => g.trim().startsWith('[')).map(g => {
    const head = g.match(/^(?:\s*\[[^\n]*\]\s*\n)+/)?.[0] || '', h = {};
    for (const m of head.matchAll(/\[(\w+) "((?:\\.|[^"\\])*)"\]/g)) h[m[1]] = m[2].replace(/\\(.)/g, '$1');
    return { h, body: g.slice(head.length) };
  });
}
export const withNotes = (body, fen) => { try { const t = compact(body, fen).text; return /[({$]/.test(t) ? t : null; } catch { return null; } };
/* «3», «3.1» o «Ronda 3» -> «3» */
export const roundOf = r => { const m = String(r || '').match(/\d+/); return m && +m[0] > 0 && +m[0] < 100 ? String(+m[0]) : null; };
const num = x => +x || null, res = r => /^(1-0|0-1|1\/2-1\/2)$/.test(r || '') ? r : null;

/* Partidas lentas: un capítulo por partida. Tu bando es el del nombre que más se repite en el estudio */
export function fromStudy(pgn) {
  const out = [], gs = splitPgn(pgn), freq = {};
  for (const g of gs) {
    let w = g.h.White, b = g.h.Black; const ok = x => x && x !== '?';
    if (!ok(w) && !ok(b)) { const p = (g.h.ChapterName || '').split(/\s*[-–]\s+|\s+[-–]\s*/); if (p.length === 2) [w, b] = p; }
    g.w = ok(w) ? w.trim() : ''; g.b = ok(b) ? b.trim() : '';
    for (const x of new Set([...norm(g.w).split(' '), ...norm(g.b).split(' ')])) if (x.length > 2) freq[x] = (freq[x] || 0) + 1;
  }
  const min = Math.max(2, gs.length * .45), pts = s => norm(s).split(' ').reduce((a, x) => a + (freq[x] >= min ? freq[x] : 0), 0);
  for (const { h, body, w, b } of gs) {
    const url = (h.ChapterURL || '').match(/study\/(\w{8})\/(\w{8})/); if (!url || (h.Variant && !/^(Standard|From Position)$/.test(h.Variant))) continue;
    let m; try { m = mainline(body, h.FEN); } catch { continue; } if (m.moves.length < 10) continue;
    const pw = pts(w), pb = pts(b), color = pw === pb ? (h.Orientation === 'black' ? 'b' : 'w') : pw > pb ? 'w' : 'b';
    const d = (h.Date || '').match(/^(\d{4})\.(\d\d)\.(\d\d)$/);
    out.push({ id: 's:' + url[2], source: 'estudio', kind: 'lenta', played_at: d ? `${d[1]}-${d[2]}-${d[3]}T12:00:00Z` : null, white: w || (color === 'w' ? 'Yo' : 'Rival'), black: b || (color === 'b' ? 'Yo' : 'Rival'), white_elo: num(h.WhiteElo), black_elo: num(h.BlackElo), color, result: res(h.Result), tc: h.TimeControl || null, event: h.Event && !h.Event.startsWith(h.StudyName + ':') ? h.Event : h.StudyName, round: roundOf(h.Round), opening: h.Opening && h.Opening !== '?' ? h.Opening : null, url: `https://lichess.org/study/${url[1]}/${url[2]}`, fen: h.FEN || null, moves: m.moves.join(' '), clocks: m.clocks, mt: withNotes(body, h.FEN) });
  }
  return out;
}
export function fromLichess(j, user) {
  if (j.variant !== 'standard' || !j.moves) return null; const u = user.toLowerCase(), P = j.players, nm = p => p.user?.name || (p.aiLevel ? 'Stockfish ' + p.aiLevel : 'Anónimo');
  const m = mainline(j.moves); if (m.moves.length < 10) return null;
  return { id: 'l:' + j.id, source: 'lichess', kind: 'online', played_at: new Date(j.createdAt).toISOString(), white: nm(P.white), black: nm(P.black), white_elo: num(P.white.rating), black_elo: num(P.black.rating), color: P.white.user?.name?.toLowerCase() === u ? 'w' : 'b', result: j.winner ? (j.winner === 'white' ? '1-0' : '0-1') : /draw|stalemate|insufficient/i.test(j.status) || j.status === 'outoftime' || j.status === 'timeout' ? '1/2-1/2' : null, tc: j.clock ? `${j.clock.initial / 60}+${j.clock.increment}` : null, event: 'Lichess', opening: j.opening?.name || null, url: 'https://lichess.org/' + j.id, fen: null, moves: m.moves.join(' '), clocks: j.clocks ? m.moves.map((_, i) => j.clocks[i] == null ? null : Math.round(j.clocks[i] / 100)) : null };
}
export function fromChesscom(g, user) {
  if (g.rules !== 'chess' || !g.pgn) return null; const { h, body } = splitPgn(g.pgn)[0]; if (h.SetUp === '1' || h.FEN) return null;
  const m = mainline(body); if (m.moves.length < 10) return null; const tc = (g.time_control || '').match(/^(\d+)(?:\+(\d+))?$/);
  return { id: 'c:' + (g.uuid || g.url.split('/').pop()), source: 'chesscom', kind: 'online', played_at: new Date(g.end_time * 1000).toISOString(), white: g.white.username, black: g.black.username, white_elo: num(g.white.rating), black_elo: num(g.black.rating), color: g.white.username.toLowerCase() === user.toLowerCase() ? 'w' : 'b', result: res(h.Result), tc: tc ? `${+(tc[1] / 60).toFixed(1)}+${tc[2] || 0}` : g.time_control, event: 'chess.com', opening: (g.eco || h.ECOUrl || '').split('/openings/')[1]?.split(/-\d/)[0].replace(/-/g, ' ') || null, url: g.url, fen: null, moves: m.moves.join(' '), clocks: m.clocks };
}

const J = async (u, o) => { const r = await fetch(u, o); if (r.status === 404) return null; if (r.status === 429) throw new Error('Demasiadas peticiones seguidas. Prueba en un par de minutos.'); if (!r.ok) throw new Error('No responde (' + r.status + ').'); return r; };
/* since en milisegundos; each recibe tandas de partidas */
/* Nombre tal como lo escribe la web, o null si no existe */
export async function userExists(web, u) { const r = await J(web === 'cc' ? `https://api.chess.com/pub/player/${encodeURIComponent(u.toLowerCase())}` : `https://lichess.org/api/user/${encodeURIComponent(u)}`); if (!r) return null; const d = await r.json(); return d.username || u; }
export async function getChesscom(user, since, each, stop) {
  const a = await J(`https://api.chess.com/pub/player/${encodeURIComponent(user.toLowerCase())}/games/archives`); if (!a) throw new Error('No existe el usuario ' + user + ' en chess.com.');
  const months = (await a.json()).archives.filter(u => { const [y, m] = u.split('/').slice(-2); return Date.UTC(+y, +m, 1) > since; });
  for (const u of months.reverse()) { if (stop?.()) return; const r = await J(u); if (!r) continue; await each((await r.json()).games.filter(g => g.end_time * 1000 > since).map(g => { try { return fromChesscom(g, user); } catch { return null; } }).filter(Boolean), u.split('/').slice(-2).reverse().join('/')); }
}
export async function getLichess(user, since, each) {
  const r = await J(`https://lichess.org/api/games/user/${encodeURIComponent(user)}?since=${since}&clocks=true&opening=true`, { headers: { Accept: 'application/x-ndjson' } }); if (!r) return;
  await each((await r.text()).split('\n').filter(x => x.trim()).map(x => { try { return fromLichess(JSON.parse(x), user); } catch { return null; } }).filter(Boolean), 'Lichess');
}
