// Lectura y escritura en Supabase. La app trabaja con [nivel, vence, aciertos, fallos, última vez, última errónea].
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
export const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { flowType: 'pkce', detectSessionInUrl: false } });
const must = async q => { const { data, error } = await q; if (error) throw error; return data; };
async function all(table, cols, key) { const out = []; for (let i = 0; ; i += 1000) { const r = await must(sb.from(table).select(cols).order(key).range(i, i + 999)); out.push(...r); if (r.length < 1000) return out; } }

export async function loadAll() {
  const [prof, studies, prog, daily, ev] = await Promise.all([
    must(sb.from('profiles').select('*').maybeSingle()), must(sb.from('studies').select('*').order('name')),
    all('progress', 'card,level,due,ok,ko,last_at,last_wrong', 'card'), all('daily', 'day,ok,ko,fresh', 'day'), all('evals', 'pos,cp,depth,best', 'pos')]);
  return {
    profile: prof || {}, studies,
    stats: Object.fromEntries(prog.map(r => [r.card, [r.level, +new Date(r.due), r.ok, r.ko, +new Date(r.last_at), r.last_wrong || '']])),
    log: Object.fromEntries(daily.map(r => [r.day, [r.ok, r.ko, r.fresh]])),
    evals: new Map(ev.map(r => [r.pos, { cp: r.cp, d: r.depth, best: r.best }])),
  };
}
const up = async (t, rows) => { for (let i = 0; i < rows.length; i += 500) await must(sb.from(t).upsert(rows.slice(i, i + 500))); };
export const saveProgress = o => up('progress', Object.entries(o).map(([card, s]) => ({ card, level: s[0], due: new Date(s[1]).toISOString(), ok: s[2], ko: s[3], last_at: new Date(s[4]).toISOString(), last_wrong: s[5] || null })));
export const saveDay = (day, d) => up('daily', [{ day, ok: d[0], ko: d[1], fresh: d[2] }]);
export const saveProfile = p => up('profiles', [p]);
export const saveStudy = s => up('studies', [{ id: s.id, name: s.name, alias: s.alias || null, chapters: s.chapters, remote_updated: s.remote_updated || null, synced_at: new Date().toISOString() }]);
export const saveEvals = m => up('evals', [...m].map(([pos, e]) => ({ pos, cp: e.cp, depth: e.d, best: e.best || null })));
