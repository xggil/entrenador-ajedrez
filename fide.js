// Elo FIDE estándar: la lista oficial, con todos sus meses, tal como la publica Lichess. Se mira como mucho una vez al día hasta tener el mes.
import { toast } from './ui.js?v=36';
import { listInfo, search } from './jugadores.js?v=36';
const ym = d => d.getFullYear() * 100 + d.getMonth() + 1;
/* cfg.elo: [[202609, 2131], …], solo los meses en que cambia; null, sin Elo desde ese mes */
export const eloAt = (E, y, m) => { let v = null; for (const [k, e] of E || []) if (k <= y * 100 + m) v = e; else break; return v; };
export function mergeElo(A, B) { const M = new Map((A || []).map(x => [x[0], x[1]])); for (const [k, v] of B) M.set(k, v); const o = []; for (const [k, v] of [...M].sort((a, b) => a[0] - b[0])) if (!o.length || o.at(-1)[1] !== v) o.push([k, v]); return o; }
export async function fideRead(id) {
  let r, h; try { r = await fetch(`https://lichess.org/api/fide/player/${id}`); if (r.status === 404) return {}; if (!r.ok) throw 0; r = await r.json(); h = await fetch(`https://lichess.org/api/fide/player/${id}/ratings`).then(z => z.ok ? z.json() : null).catch(() => null); } catch { throw new Error('La lista FIDE no responde ahora.'); }
  return { name: r.name, fed: r.federation, now: r.standard || null, std: (h?.standard || []).map(n => [Math.floor(n / 1e4), n % 1e4]).filter(x => x[1] > 999) };
}
export async function fideSync(X, force) {
  const c = X.cfg(); if (!c.fide) return; const now = new Date(), t = now.getTime(); if (!force && (c.eloYm === ym(now) || t - (c.eloTry || 0) < 864e5)) return; c.eloTry = t;
  try { const r = await fideRead(c.fide); c.elo = mergeElo(c.elo, [...r.std, ...(r.now ? [[ym(now), r.now]] : [])]); /* el mes en curso, de la lista oficial de la FIDE */ try { const i = await listInfo(), p = c.fideN && (await search(c.fideN)).find(x => x.id === +c.fide); if (p?.elo) c.elo = mergeElo(c.elo, [[i.ym, p.elo]]); } catch {} /* la lista del mes puede tardar unos días en llegar */ if (now.getDate() > 4) c.eloYm = ym(now); } catch (e) { if (force) toast(e.message); } X.saveCfg(); if (!X.$('inf').hidden) X.reports.show();
}
