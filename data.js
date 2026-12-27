// Lectura y escritura en Supabase. La app trabaja con [nivel, vence, aciertos, fallos, última vez, última errónea].
import { SUPABASE_URL, SUPABASE_KEY } from './config.js?v=34';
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
export const getConfig = async () => (await must(sb.from('profiles').select('config').maybeSingle()))?.config || {};
export const saveProfile = p => up('profiles', [p]);
/* Guarda si nadie lo ha cambiado desde otro dispositivo; si no, devuelve la versión que hay */
export async function saveStudySafe(s) {
  const at = new Date().toISOString(), row = { name: s.name, alias: s.alias || null, chapters: s.chapters, remote_updated: s.remote_updated || null, synced_at: at };
  if (s.synced_at) { const r = await must(sb.from('studies').update(row).eq('id', s.id).eq('synced_at', s.synced_at).select('id')); if (r.length) { s.synced_at = at; return null; } const o = await must(sb.from('studies').select('*').eq('id', s.id).maybeSingle()); if (o) return o; }
  await up('studies', [{ id: s.id, ...row }]); s.synced_at = at; return null;
}
export const deleteStudy = id => must(sb.from('studies').delete().eq('id', id));
export const studyStamps = () => must(sb.from('studies').select('id,synced_at'));
export const getStudy = id => must(sb.from('studies').select('*').eq('id', id).maybeSingle());
export const getMt = async id => (await must(sb.from('games').select('mt').eq('id', id).maybeSingle()))?.mt;
export const allMt = async () => new Map((await must(sb.from('games').select('id,mt').not('mt', 'is', null))).map(r => [r.id, r.mt]));
export const notedIds = async () => new Set((await must(sb.from('games').select('id').not('mt', 'is', null))).map(r => r.id));
export const deleteGame = async id => { await must(sb.from('exercises').delete().eq('game_id', id)); await must(sb.from('games').delete().eq('id', id)); };
export const planilla = body => sb.functions.invoke('planilla', { body });
export const saveEvals = m => up('evals', [...m].map(([pos, e]) => ({ pos, cp: e.cp, depth: e.d, best: e.best || null })));
const GCOL = 'id,source,kind,played_at,white,black,white_elo,black_elo,white_fid,black_fid,names0,color,result,tc,event,round,opening,url,fen,moves,clocks,status,summary,errors,cps';
export const loadGames = () => all('games', GCOL, 'id');
export const loadExercises = async () => (await all('exercises', 'id,kind,fen,data,source,game_id,priority,flagged,created_at', 'id')).filter(x => !x.flagged);
export const loadReports = () => must(sb.from('reports').select('*').order('created_at', { ascending: false }).limit(20));
export const saveGames = rows => up('games', rows);
export const updateGame = (id, d) => must(sb.from('games').update(d).eq('id', id));
export const getAnalyses = ids => must(sb.from('games').select('id,analysis').in('id', ids));
export const getAnalysis = async id => (await must(sb.from('games').select('analysis').eq('id', id).maybeSingle()))?.analysis;
export const saveExercises = rows => up('exercises', rows);
export const flagExercise = (id, v = true) => must(sb.from('exercises').update({ flagged: v }).eq('id', id));
export const dropGameExercises = id => must(sb.from('exercises').delete().eq('game_id', id).eq('source', 'auto'));
export const saveAttempt = a => must(sb.from('attempts').insert(a));
export const loadAttempts = () => all('attempts', 'id,exercise,kind,score,at', 'id');

/* Partidas con las líneas de los errores ya largas */
export const longIds = async () => (await must(sb.from('games').select('id').eq('kind', 'lenta').eq('analysis->>lg', '1'))).map(r => r.id);
