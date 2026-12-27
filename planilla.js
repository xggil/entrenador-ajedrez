// Partidas metidas a mano, pegadas o leídas de la foto de una planilla. La app comprueba que cada jugada sea legal.
import { Chess } from './chess.js?v=34';
import { START, readPgn, buildTree, toMt, mergeTree, mv, say, seq, newId } from './core.js?v=34';
import { LECTOR } from './config.js?v=34';
import { el, menu, toast, confirmar } from './ui.js?v=34';

const PROMPT = `Esta foto es la planilla de una partida de ajedrez escrita a mano, seguramente en español (R=rey, D=dama, T=torre, A=alfil, C=caballo).
Transcribe todas las jugadas en orden. Comprueba que cada una sea legal en la posición; si la letra admite varias lecturas, elige la que encaje con la posición y con las jugadas siguientes. Si aun así dudas, añade (?) justo detrás de esa jugada. No inventes jugadas: si una es ilegible, escribe [?].
Responde solo con este formato, sin explicaciones:
Blancas: nombre
Negras: nombre
EloBlancas: número
EloNegras: número
Torneo: nombre
Fecha: AAAA-MM-DD
Resultado: 1-0, 0-1 o 1/2-1/2
1. e4 c5 2. Nf3 d6 ... (jugadas en notación inglesa: K Q R B N)
Deja en blanco los datos que no aparezcan.`;
export { PROMPT };

/* Busca la jugada escrita entre las legales. Devuelve {m, doubt} o {near} si no encaja */
export function resolve(raw, c, es) {
  const L = c.moves({ verbose: true }), t0 = raw.replace(/^0-0-0/i, 'O-O-O').replace(/^0-0/i, 'O-O').replace(/^o-o-o/, 'O-O-O').replace(/^o-o/, 'O-O').replace(/[+#!?]|e\.?p\.?$/g, '').replace(/[x:×=\-–()\s]/g, s => s === '-' ? '-' : '');
  if (/^[a-h][1-8]-?[a-h][1-8][qrbn]?$/.test(t0)) { const u = t0.replace('-', ''), m = L.find(m => m.from + m.to === u.slice(0, 4) && (!m.promotion || m.promotion === (u[4] || 'q'))); if (m) return { m }; }
  const tr = s => s.replace(/[CATDR]/g, p => ({ C: 'N', A: 'B', T: 'R', D: 'Q', R: 'K' })[p]), cl = s => s.replace(/[+#x=]/g, ''), forms = t0.startsWith('O') ? [t0] : es ? [tr(t0), t0] : [t0, tr(t0)];
  for (const f of forms) { const m = L.filter(m => cl(m.san) === (f.startsWith('O') ? f : f.replace(/-/g, ''))); if (m.length) return { m: m[0] }; }
  for (const f0 of forms) { const f = f0.replace(/-/g, ''), q = f.match(/^([KQRBN])?([a-h1-8]{0,2})([a-h][1-8])([QRBN])?$/); if (!q) continue; const w = (q[1] || 'P').toLowerCase(), m = L.filter(m => m.piece === w && m.to === q[3] && (!m.promotion || m.promotion === (q[4] || 'Q').toLowerCase())); if (m.length === 1) return { m: m[0], doubt: !!q[2] }; if (m.length) return { m: m[0], doubt: true }; }
  const d = (a, b) => { const T = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) T[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) T[i][j] = Math.min(T[i - 1][j] + 1, T[i][j - 1] + 1, T[i - 1][j - 1] + (a[i - 1] !== b[j - 1])); return T[a.length][b.length]; };
  return { near: L.map(m => ({ m, k: Math.min(...forms.map(f => d(cl(m.san), f))) })).filter(x => x.k < 2).sort((a, b) => a.k - b.k).slice(0, 5).map(x => x.m) };
}
/* Separa datos y jugadas de lo que devuelve la IA o de un PGN sin variantes */
export function split(text) {
  const h = {}, keys = { blancas: 'white', negras: 'black', eloblancas: 'we', elonegras: 'be', torneo: 'event', fecha: 'date', resultado: 'result', white: 'white', black: 'black', whiteelo: 'we', blackelo: 'be', event: 'event', date: 'date', result: 'result' };
  let t = text.replace(/```\w*/g, '').replace(/^\s*\[(\w+)\s+"([^"]*)"\]\s*$/gm, (_, k, v) => { const q = keys[k.toLowerCase()]; if (q && v && !/^[?.*]+$/.test(v)) h[q] = v; return ''; }).replace(/^\s*\**([A-Za-zÁÉÍÓÚáéíóú ]{4,12})\**\s*:\**[ \t]*(.*)$/gm, (l, k, v) => { const q = keys[k.replace(/\s/g, '').toLowerCase()]; if (!q) return l; v = v.trim(); if (v && !/^[?\-–]+$/.test(v)) h[q] = v; return ''; });
  t = t.replace(/\{[^}]*\}/g, ' ').replace(/\$\d+/g, ' ').replace(/\[\?\]/g, ' ¿¿ '); for (let p; p !== t;) { p = t; t = t.replace(/\((?!\?\))[^()]*\)/g, ' '); }
  const r = t.match(/(1-0|0-1|1\/2-1\/2|½-½)\s*$/); if (r) { h.result ||= r[1].replace('½-½', '1/2-1/2'); t = t.slice(0, r.index); }
  const toks = t.replace(/\s+\(\?\)/g, '(?)').replace(/(\d+)\s*\.+(?:\s*…)?/g, ' ').replace(/…/g, ' ').split(/\s+/).filter(x => x && !/^\d+$/.test(x) && (x === '¿¿' || /^[0Oo]-[0Oo]/.test(x) || /^(?=.*\d)(?=.*[A-Za-z])[A-Za-z0-9+#x×:=\-!?().]{2,9}$/.test(x))).map(x => ({ raw: x.replace(/\(\?\)/g, ''), ask: /\(\?\)/.test(x) }));
  if (h.date) { const d = h.date.match(/(\d{4})[-./](\d\d?)[-./](\d\d?)/) || (h.date.match(/(\d\d?)[-./](\d\d?)[-./](\d{4})/) || []).slice().map((x, i, a) => [a[0], a[3], a[2], a[1]][i]); h.date = d?.[1] ? `${d[1]}-${String(d[2]).padStart(2, '0')}-${String(d[3]).padStart(2, '0')}` : ''; }
  return { h, toks };
}
const spanish = toks => { let e = 0, i = 0; for (const { raw } of toks) { if (/^[CATD]/.test(raw)) e++; if (/^[NBQK]/.test(raw)) i++; } return e > i; };

export function initSheet(X) {
  const { $, D, board } = X, sh = {}; let E = null; const cfg = () => X.cfg();
  /* Borrador: lo que llevas metido se guarda en este dispositivo hasta que guardas la partida o la descartas */
  const DK = 'borrador-partida', keep = () => { if (!E || E.g) return; try { if (E.moves.length || E.toks.length) localStorage.setItem(DK, JSON.stringify({ toks: E.toks, es: E.es, h: E.h, fen: E.fen, mt: E.mt, f: E.f, phase: E.phase })); } catch {} }, clear = () => { try { localStorage.removeItem(DK); } catch {} };
  sh.open = async (text, mode) => { let dr = null; if (!text && mode !== 'edit') try { dr = JSON.parse(localStorage.getItem(DK) || 'null'); } catch {} if (dr?.toks?.length) { const v = await menu('Tienes una partida sin guardar', [[`Seguir con ella (${Math.ceil(dr.toks.length / 2)} jugadas)`, 'si'], ['Empezar otra', 'no']]); if (!v) return; if (v === 'no') { clear(); dr = null; } } else dr = null; E = { toks: [], moves: [], at: 0, h: {}, es: true, ins: false, id: null, mt: null }; $('etx').value = ''; $('eimg').hidden = true; $('eimg').replaceChildren(); $('ebox').hidden = mode === 'mano' || mode === 'edit'; $('etit').textContent = mode === 'edit' ? 'Corregir jugadas' : mode === 'foto' ? 'Foto de planilla' : 'Partida nueva'; E.phase = mode === 'foto' ? 1 : 2; await X.view('ent'); board.mount('eb'); ias(); if (text) take(text); else if (dr) { Object.assign(E, dr); run(0); E.at = E.moves.length; paint(); } else paint(); if (mode === 'foto') $('ent').scrollTop = 0; };
  sh.edit = async g => { await sh.open('', 'edit'); E.g = g; E.id = g.id; E.fen = g.fen || null; E.toks = g.moves.split(' ').map(raw => ({ raw })); E.color = g.color; run(0); E.at = E.moves.length; paint(); };
  function take(text) {
    if (/[({]/.test(text.replace(/\(\?\)/g, '')) || /\[FEN/.test(text)) try { const r = readPgn(text)[0]; if (r) { const root = buildTree({ fen: r.h.FEN || '', mt: r.mt }), us = []; for (let n = root.ch[0]; n; n = n.ch[0]) us.push(n.u); const s = split(text); E.h = s.h; E.fen = r.h.FEN || null; E.mt = r.mt; E.toks = us.map(raw => ({ raw })); run(0); E.at = E.moves.length; paint(); return; } } catch {}
    const s = split(text); if (!s.toks.length) { $('est').textContent = 'No encuentro jugadas en ese texto.'; $('est').className = 'err'; return; } E.h = { ...E.h, ...s.h }; E.toks = s.toks; E.es = spanish(s.toks); E.mt = null; run(0); E.at = E.moves.length; paint();
  }
  /* Interpreta las jugadas leídas desde la número i */
  function run(i) { E.moves = E.moves.slice(0, i); const c = new Chess(E.fen || START); for (const m of E.moves) c.move(mv(m.u)); E.near = null; for (; i < E.toks.length; i++) { const t = E.toks[i], r = t.raw === '¿¿' ? { near: [] } : resolve(t.raw, c, E.es); if (!r.m) { E.near = r.near; break; } c.move(r.m.san); E.moves.push({ u: r.m.from + r.m.to + (r.m.promotion || ''), san: r.m.san, q: (t.ask || r.doubt) && !t.ok }); } }
  const stuck = () => E.moves.length < E.toks.length;
  function paint() {
    keep();
    const c = new Chess(E.fen || START); for (const m of E.moves.slice(0, E.at)) c.move(mv(m.u)); E.c = c; board.set(c.fen(), (E.color || (E.h.black && !E.h.white ? 'b' : 'w')) === 'b' || E.flip, E.at ? E.moves[E.at - 1].u : null); board.ask(c.isGameOver() ? null : onMove);
    const S = $('est'), n = E.moves.length, dq = E.moves.filter(m => m.q).length; S.className = 'est';
    if (stuck()) { const raw = E.toks[n].raw, no = (n >> 1) + 1 + (n % 2 ? '...' : '.'); S.className = 'est err'; S.replaceChildren(raw === '¿¿' ? `La jugada ${no} no se lee. ` : `En la jugada ${no} pone «${raw}» y no es legal. `, E.at === n ? 'Juégala en el tablero.' : el('button', { textContent: 'Ir ahí', onclick: () => { E.at = n; paint(); } }), ...(E.near || []).map(m => el('button', { textContent: say(m.san), onclick: () => fix(m.from + m.to + (m.promotion || '')) })), el('button', { textContent: 'Falta una jugada antes', ariaPressed: E.ins, onclick: () => { E.ins = !E.ins; paint(); } }), el('button', { textContent: 'Descartar lo que sigue', onclick: () => { E.toks.length = n; E.near = null; paint(); } })); }
    else S.textContent = !n ? 'Mueve las piezas en el tablero para meter las jugadas.' : `${Math.ceil(n / 2)} jugadas, todas legales.` + (dq ? ` ${dq === 1 ? 'Hay una dudosa' : `Hay ${dq} dudosas`}, en naranja: tócalas y compruébalas con la planilla.` : '');
    $('emv').replaceChildren(...E.moves.map((m, i) => el('button', { className: (m.q ? 'dq' : '') + (i === E.at - 1 ? ' on' : ''), textContent: (i % 2 === 0 ? (i >> 1) + 1 + '. ' : '') + say(m.san), onclick: () => { if (m.q && E.at === i + 1) { m.q = false; E.toks[i].ok = true; } E.at = i + 1; paint(); } })));
    $('epv').disabled = !E.at; $('enx').disabled = E.at >= n; $('edl').disabled = !E.at; $('esv').disabled = n < 4; $('emv').querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  }
  async function onMove(f, t) { const o = E.c.moves({ verbose: true }).filter(m => m.from === f && m.to === t); let p = ''; if (o[0]?.promotion) { p = await menu('Coronar', [['Dama', 'q'], ['Torre', 'r'], ['Alfil', 'b'], ['Caballo', 'n']]); if (!p) return paint(); } fix(f + t + p); }
  function fix(u) { const i = E.at; if (E.ins && i === E.moves.length) E.toks.splice(i, 0, { raw: u, ok: true }); else E.toks[i] = { raw: u, ok: true }; E.ins = false; E.mt = null; run(i); E.at = i + 1; if (E.at < E.moves.length && stuck()) E.at = E.moves.length; paint(); }
  $('epv').onclick = () => { E.at--; paint(); }; $('enx').onclick = () => { E.at++; paint(); }; $('edl').onclick = async () => { const i = E.at - 1; if (E.toks.length - i > 4 && !await confirmar('Borrar jugadas', `Se borran las jugadas desde la ${(i >> 1) + 1}.`, 'Borrar')) return; E.toks.length = i; run(i); E.at = i; paint(); }; $('efl').onclick = () => { E.flip = !E.flip; paint(); };
  $('ego').onclick = () => take($('etx').value); $('eps').onclick = async () => { try { const t = await navigator.clipboard.readText(); $('etx').value = t; take(t); } catch { $('etx').focus(); toast('Mantén pulsado en el recuadro y elige Pegar.'); } };
  $('ecl').onclick = async () => { const g = E.g; if (g ? E.moves.map(m => m.u).join(' ') !== g.moves : E.moves.length) { const v = await menu('Salir sin guardar', g ? [['Salir y perder los cambios', 'x'], ['Seguir corrigiendo', 'q']] : [['Salir y dejarla en borrador', 'b'], ['Descartar la partida', 'x', 'err'], ['Seguir metiendo jugadas', 'q']]); if (!v || v === 'q') return; if (v === 'x' && !g) clear(); } E = null; g ? X.games.open(g.id) : X.go('par'); };

  /* ---- foto e IA ---- */
  const small = f => new Promise((ok, ko) => { const i = new Image(); i.onload = () => { const k = Math.min(1, 2000 / Math.max(i.width, i.height)), c = el('canvas', { width: i.width * k, height: i.height * k }); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); c.toBlob(b => b ? ok(b) : ko(new Error('foto')), 'image/jpeg', .88); }; i.onerror = () => ko(new Error('foto')); i.src = URL.createObjectURL(f); });
  $('efile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { E.img = new File([await small(f)], 'planilla.jpg', { type: 'image/jpeg' }); } catch { $('est').textContent = 'No he podido abrir esa foto.'; return; } const im = el('img', { src: URL.createObjectURL(E.img), alt: 'Planilla' }); im.onclick = () => $('eimg').classList.toggle('big'); $('eimg').replaceChildren(im); $('eimg').hidden = false; ias(); };
  const IA = { pro: 'Claude, gratis o Pro', max: 'Claude Max, Ultra o Team', gpt: 'ChatGPT', otra: 'Otra IA', no: 'Ninguna, lo haré a mano' }, SHORT = { pro: 'Claude', max: 'Claude', gpt: 'ChatGPT', otra: 'mi IA' };
  function ias() {
    const a = cfg().ia || {}, L = [a.a, a.b].filter((x, i, z) => x && x !== 'no' && z.indexOf(x) === i), B = $('eia'); if (!a.a) { B.replaceChildren(el('p', { className: 'soft', textContent: '¿Qué IA quieres que lea la planilla? Se usa tu propia cuenta.' }), ...Object.entries(IA).map(([k, t]) => el('button', { textContent: t, onclick: () => { cfg().ia = { a: k }; X.saveCfg(); ias(); } }))); return; }
    B.replaceChildren(...(E?.img || L[0] === 'pro' ? L.map((k, i) => el('button', { className: i ? '' : 'main', textContent: 'Leer con ' + SHORT[k], onclick: () => readWith(k) })) : [el('p', { className: 'soft', textContent: a.a === 'no' ? 'Haz la foto para tenerla a la vista mientras metes las jugadas.' : 'Haz la foto o elígela, y después pulsa Leer.' })]));
  }
  async function readWith(k) {
    const S = $('est'); if (k === 'max') { if (!E.img) { S.textContent = 'Primero haz la foto.'; return; } S.textContent = 'Leyendo la planilla…'; const b64 = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(E.img); }); const { data, error } = await D.planilla({ action: 'read', image: b64, prompt: PROMPT }).catch(error => ({ error })); if (error || data?.error) { S.textContent = data?.error || 'No se ha podido leer. Prueba con tu otra IA o mete la partida a mano.'; S.className = 'est err'; return; } $('etx').value = data.text; take(data.text); return; }
    if (k === 'pro') { if (!LECTOR) { S.textContent = 'El lector de Claude aún no está disponible.'; return; } window.open(LECTOR, '_blank', 'noopener'); S.textContent = 'En la página de Claude haz la foto y pulsa Leer. Después copia el resultado y pulsa aquí Pegar.'; return; }
    navigator.clipboard?.writeText(PROMPT).catch(() => {}); const tell = 'Las instrucciones ya están copiadas: pégalas junto a la foto. Copia la respuesta y pulsa aquí Pegar.';
    if (navigator.canShare?.({ files: [E.img] })) { S.textContent = tell; try { await navigator.share({ files: [E.img] }); } catch {} } else { if (k === 'gpt') window.open('https://chatgpt.com/', '_blank', 'noopener'); S.textContent = 'Adjunta la foto en tu IA. ' + tell; }
  }
  $('eprm').onclick = () => navigator.clipboard.writeText(PROMPT).then(() => toast('Instrucciones copiadas'));

  /* ---- guardar ---- */
  $('esv').onclick = async () => {
    const S = $('est'), mvs = E.moves.map(m => m.u).join(' '); if (stuck() && !await confirmar('Quedan jugadas sin leer', `Se guardarán las ${E.moves.length} primeras medias jugadas y se perderá el resto.`, 'Guardar así')) return;
    if (E.g) { const g = E.g; if (mvs === g.moves) return X.games.open(g.id); const d = { moves: mvs, clocks: null, status: 'pendiente', summary: null, errors: null, analysis: null }; try { const old = await D.getMt(g.id); if (old) { const r = buildTree({ fen: g.fen || '', mt: mvs }); mergeTree(r, buildTree({ fen: g.fen || '', mt: old })); d.mt = toMt(r); } await D.updateGame(g.id, d); await D.dropGameExercises(g.id); X.newExercises(g.id, []); delete d.mt; delete d.analysis; Object.assign(g, d, { cps: null }); X.games.touched(g); E = null; X.games.open(g.id); } catch (e) { console.error(e); S.textContent = 'No se ha podido guardar.'; } return; }
    const own = [cfg().nombre, cfg().apellido].filter(Boolean).join(' ') || 'Yo', me = X.games.isMe, H = E.h, f0 = E.f || { white: me(H.white) ? own : H.white || '', black: me(H.black) && !me(H.white) ? own : H.black || '', white_elo: H.we || (me(H.white) ? X.games.lastElo() : ''), black_elo: H.be || (me(H.black) ? X.games.lastElo() : ''), result: ['1-0', '0-1', '1/2-1/2'].includes(H.result) ? H.result : null, event: H.event || '', round: H.round || '', d: H.date || new Date().toISOString().slice(0, 10), look: true };
    const r = await X.games.dataSheet(f0, 'Datos de la partida', 'Guardar partida'); if (!r) return; E.f = r; keep();
    const g = { id: newId('p-'), source: 'propia', kind: 'lenta', played_at: r.d ? r.d + 'T12:00:00Z' : null, white: r.white || 'Rival', black: r.black || 'Rival', white_elo: r.white_elo, black_elo: r.black_elo, white_fid: r.white_fid, black_fid: r.black_fid, color: r.color, result: r.result, tc: null, event: r.event, round: r.round, opening: null, url: null, fen: E.fen || null, moves: mvs, clocks: null, status: 'pendiente', summary: null, errors: null, mt: E.mt };
    try { const same = X.games.same(g); if (same) { if (await confirmar('Ya tienes esta partida', `Tiene las mismas jugadas que ${X.games.names(same)}, así que no se guarda otra vez.`, 'Abrir la que tengo')) { E = null; clear(); X.games.open(same.id); } return; } await X.games.add(g); E = null; clear(); toast('Partida guardada'); X.games.open(g.id); } catch (e) { console.error(e); S.textContent = 'No se ha podido guardar. Comprueba la conexión.'; }
  };

  /* ---- Cuenta: qué IA usar ---- */
  sh.account = () => {
    const a = cfg().ia ||= {}, o = extra => [...(extra ? [['', extra]] : []), ...Object.entries(IA)].map(([v, t]) => el('option', { value: v, textContent: t })); $('ia1').replaceChildren(...o('Sin elegir')); $('ia2').replaceChildren(...o('Ninguna')); $('ia1').value = a.a || ''; $('ia2').value = a.b || ''; const m = a.a === 'max' || a.b === 'max'; $('iakb').hidden = !m; $('ias').textContent = m ? (a.key ? 'Tu clave está guardada, cifrada en el servidor.' : 'Tu plan incluye un saldo mensual de API. Actívalo en claude.ai (Settings, Billing), crea una clave en Claude Console y guárdala aquí. Deja sin activar la recarga automática.') : '';
  };
  for (const [i, k] of [['ia1', 'a'], ['ia2', 'b']]) $(i).onchange = e => { (cfg().ia ||= {})[k] = e.target.value; X.saveCfg(); sh.account(); };
  $('iaks').onclick = async () => { const key = $('iak').value.trim(); if (!/^sk-ant-/.test(key)) { $('ias').textContent = 'La clave tiene que empezar por sk-ant-.'; return; } $('ias').textContent = 'Guardando…'; const { data, error } = await D.planilla({ action: 'key', key }).catch(error => ({ error })); $('iak').value = ''; if (error || data?.error) { $('ias').textContent = data?.error || 'No se ha podido guardar.'; return; } cfg().ia.key = true; X.saveCfg(); sh.account(); };
  window.addEventListener('beforeunload', e => { if (E && E.moves.length && !$('ent').hidden) { keep(); if (E.g) e.preventDefault(); } });
  return sh;
}
