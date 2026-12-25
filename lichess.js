// Conexión con Lichess (OAuth PKCE, sin contraseña). El permiso se queda en este dispositivo.
const H = 'https://lichess.org', KEY = 'lichess-permiso', TMP = 'lichess-ida';
const client = location.host + location.pathname.replace(/[^/]*$/, ''), back = location.origin + location.pathname;
const b64 = a => btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const rnd = () => b64(crypto.getRandomValues(new Uint8Array(32)));
const get = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
export const account = () => get()?.user || null;
export async function connect() {
  const v = rnd(), state = rnd(); sessionStorage.setItem(TMP, JSON.stringify({ v, state }));
  const c = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))));
  location.href = H + '/oauth?' + new URLSearchParams({ response_type: 'code', client_id: client, redirect_uri: back, scope: 'study:read', code_challenge_method: 'S256', code_challenge: c, state });
}
/* Vuelta desde Lichess. Devuelve true si se acaba de conectar */
export async function finishConnect() {
  const q = new URLSearchParams(location.search); if (!q.get('state')) return false;
  const t = JSON.parse(sessionStorage.getItem(TMP) || 'null'); sessionStorage.removeItem(TMP); window.history.replaceState(null, '', back);
  if (!t || t.state !== q.get('state')) return false;
  if (!q.get('code')) throw new Error('No diste permiso en Lichess.');
  const r = await fetch(H + '/api/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'authorization_code', code: q.get('code'), code_verifier: t.v, redirect_uri: back, client_id: client }) });
  if (!r.ok) throw new Error('Lichess no ha aceptado la conexión.');
  const token = (await r.json()).access_token, me = await (await fetch(H + '/api/account', { headers: { Authorization: 'Bearer ' + token } })).json();
  localStorage.setItem(KEY, JSON.stringify({ token, user: me.username })); return true;
}
export async function disconnect() { const t = get(); localStorage.removeItem(KEY); if (t) await fetch(H + '/api/token', { method: 'DELETE', headers: { Authorization: 'Bearer ' + t.token } }).catch(() => {}); }
async function call(path) {
  for (let i = 0; ; i++) {
    const r = await fetch(H + path, { headers: { Authorization: 'Bearer ' + get()?.token } });
    if (r.status === 429 && i < 2) { await new Promise(f => setTimeout(f, 61000)); continue; }
    if (r.status === 401) { localStorage.removeItem(KEY); throw new Error('El permiso de Lichess ha caducado. Vuelve a conectarlo.'); }
    if (!r.ok) throw new Error('Lichess no responde (' + r.status + ').'); return r.text();
  }
}
export const listStudies = async () => (await call('/api/study/by/' + encodeURIComponent(account()))).split('\n').filter(x => x.trim()).map(x => JSON.parse(x));
export const studyPgn = (id, clocks = false) => call(`/api/study/${id}.pgn?clocks=${clocks}&orientation=true`);
