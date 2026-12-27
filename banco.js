// Base común de problemas de táctica: bloques compartidos por todos. Se guardan en el dispositivo y solo se bajan los nuevos.
import { sb } from './data.js?v=25';
const db = () => new Promise((ok, ko) => { const r = indexedDB.open('ajedrez-banco', 1); r.onupgradeneeded = () => r.result.createObjectStore('b'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
const rq = r => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
let P = null;
/* Fila: [id, fen, solución, última jugada, temas, dificultad, de dónde sale] */
const item = r => ({ id: r[0], kind: 'tactica', fen: r[1], source: r[0][0] === 'c' ? 'maestros' : 'lichess', bank: true, data: { sol: r[2].split(' '), last: r[3], th: r[4] ? r[4].split(' ') : [], r: r[5] || 0, ref: r[6] || '' } });
export const loadBank = () => P ||= (async () => {
  let d = null, C = new Map(); try { d = await db(); const s = d.transaction('b').objectStore('b'), [k, v] = await Promise.all([rq(s.getAllKeys()), rq(s.getAll())]); C = new Map(k.map((x, i) => [x, v[i]])); } catch { /* sin almacén: se baja entero */ }
  const flat = () => [...C.values()].flatMap(b => b.data.map(item)); let M; try { const { data, error } = await sb.from('banco').select('n,v'); if (error) throw error; M = data; } catch (e) { if (C.size) { P = null; return flat(); } P = null; throw e; }
  const live = new Set(M.map(x => x.n)); for (const k of [...C.keys()]) if (!live.has(k)) C.delete(k); const need = M.filter(x => C.get(x.n)?.v !== x.v).map(x => x.n);
  for (let i = 0; i < need.length; i += 3) { const { data, error } = await sb.from('banco').select('n,v,data').in('n', need.slice(i, i + 3)); if (error) { P = null; if (C.size) return flat(); throw error; } for (const b of data) C.set(b.n, b); }
  if (d && need.length) try { const t = d.transaction('b', 'readwrite').objectStore('b'); for (const n of need) if (C.has(n)) t.put(C.get(n), n); } catch { /* sin sitio: se vuelve a bajar otro día */ }
  return flat();
})();
