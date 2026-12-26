// Limpieza puntual: borra los avisos de hitos sueltos que publicó el webhook
// de PAES X en #anuncios antes de unificarlos en un solo mensaje editable.
// Solo toca mensajes de webhook que llevan la firma "Hito del calendario
// oficial DEMRE" en su contenido. Con MODE=ver no borra nada.
const H = { Authorization: `Bot ${process.env.DISCORD_TOKEN}`, 'Content-Type': 'application/json' };
const API = 'https://discord.com/api/v10';
const CANAL = '1520940538055102527';
const FIRMA = 'Hito del calendario oficial DEMRE';

(async () => {
  const modo = (process.env.MODE || 'ver').trim();
  const ms = await (await fetch(`${API}/channels/${CANAL}/messages?limit=50`, { headers: H })).json();
  if (!Array.isArray(ms)) { console.log('no se pudo listar:', JSON.stringify(ms).slice(0, 200)); process.exit(1); }
  for (const m of ms.slice(0, 12)) {
    const txt = JSON.stringify(m.components || m.embeds || []);
    console.log(`ver ${m.id} bot=${!!(m.author && m.author.bot)} webhook=${m.webhook_id || "-"} flags=${m.flags || 0} len=${txt.length} :: ${txt.slice(0, 90)}`);
  }
  const objetivos = ms.filter((m) => {
    const texto = JSON.stringify(m.components || []) + JSON.stringify(m.embeds || []);
    return texto.includes(FIRMA);
  });
  console.log(`mensajes en el canal: ${ms.length}; hitos sueltos encontrados: ${objetivos.length} (modo ${modo})`);
  for (const m of objetivos) {
    const c = (m.components || [])[0];
    const titulo = c && c.components && c.components[0] ? String(c.components[0].content || '').split('\n')[0] : '(sin titulo)';
    console.log(`- ${m.id} ${titulo}`);
  }
  if (modo !== 'aplicar') { console.log('modo ver: no se borra nada'); return; }
  for (const m of objetivos) {
    const r = await fetch(`${API}/channels/${CANAL}/messages/${m.id}`, { method: 'DELETE', headers: H });
    console.log(`DELETE ${m.id} -> ${r.status}`);
  }
})();
