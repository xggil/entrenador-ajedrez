// Ventanas pequeñas: menús, formularios y confirmaciones.
export const el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k.filter(x => x != null)); return e; };
export function sheet(title, body, buttons = [], cls = '') {
  return new Promise(ok => {
    const d = el('dialog', { className: 'dlg ' + cls }), end = v => { if (d.open) d.close(); d.remove(); ok(v); };
    const x = el('button', { className: 'dx', type: 'button', textContent: '×', ariaLabel: 'Cerrar', onclick: () => end(null) });
    d.append(el('div', { className: 'dh' }, el('h2', { textContent: title }), x), el('div', { className: 'db' }, ...body));
    if (buttons.length) d.append(el('div', { className: 'act dft' }, ...buttons.map(([t, v, c]) => el('button', { type: 'button', textContent: t, className: c || '', onclick: async () => { const r = typeof v === 'function' ? await v() : v; if (r !== undefined) end(r); } }))));
    d.addEventListener('cancel', e => { e.preventDefault(); end(null); }); d.addEventListener('click', e => { if (e.target === d) end(null); });
    d.end = end; document.body.append(d); d.showModal();
  });
}
/* Lista de opciones: [[texto, valor, clase]] */
export const menu = (title, items) => { let go; const p = sheet(title, items.filter(Boolean).map(([t, v, c]) => el('button', { type: 'button', className: 'mi ' + (c || ''), textContent: t, onclick: e => e.target.closest('dialog').end(v) }))); return p; };
export const confirmar = (title, text, yes, cls = 'main') => sheet(title, [el('p', { textContent: text })], [['Cancelar', false], [yes, true, cls]]).then(v => !!v);
/* Campos: {k, t, type, v, opts, ph} -> objeto con los valores, o null */
export async function form(title, fields, yes = 'Guardar', intro) {
  const I = {}, row = f => { let i; if (f.opts) { i = el('select', {}, ...f.opts.map(([v, t]) => el('option', { value: v, textContent: t }))); i.value = f.v ?? f.opts[0]?.[0]; } else if (f.type === 'area') i = el('textarea', { rows: 4, value: f.v || '', placeholder: f.ph || '' }); else i = el('input', { type: f.type || 'text', value: f.v ?? '', placeholder: f.ph || '' }); if (f.on) i.onchange = () => f.on(I); I[f.k] = i; return el('label', { className: 'fld' }, f.t, i); };
  const err = el('p', { className: 'err' }), r = await sheet(title, [intro ? el('p', { className: 'soft', textContent: intro }) : null, ...fields.map(row), err], [['Cancelar', null], [yes, () => { const o = Object.fromEntries(Object.entries(I).map(([k, i]) => [k, i.value.trim()])); const f = fields.find(f => f.req && !o[f.k]); if (f) { err.textContent = `Falta: ${f.t.toLowerCase()}.`; return undefined; } return o; }, 'main']]);
  return r;
}
let tT; export function toast(t) { document.querySelector('.toast')?.remove(); clearTimeout(tT); const e = el('div', { className: 'toast', textContent: t, role: 'status' }); (document.querySelector('dialog[open]') || document.body).append(e); tT = setTimeout(() => e.remove(), 2600); }
export async function copy(t, msg = 'Copiado') { try { await navigator.clipboard.writeText(t); toast(msg); } catch { await sheet('Copia este texto', [el('textarea', { rows: 8, value: t, readOnly: true, onfocus: e => e.target.select() })]); } }
export function download(name, text) { const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/x-chess-pgn' })), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
