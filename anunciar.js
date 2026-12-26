// Publica en #anuncios cada anuncios/*.json que aun no este publicado (idempotente por titulo). Embeds de PAES X con mencion al rol Miembro.
const fs = require('fs'), path = require('path');
const H = { Authorization: `Bot ${process.env.DISCORD_TOKEN}`, 'Content-Type': 'application/json' };
const API = 'https://discord.com/api/v10';
const CH = process.env.ANUNCIOS_CHANNEL_ID || '1520940538055102527';
const FOOT = 'PAES X \u2022 Tu esfuerzo de hoy es tu cupo de ma\u00f1ana.';
async function mencion() {
  const r = await (await fetch(`${API}/guilds/${process.env.GUILD_ID || '1520940076614553650'}/roles`, { headers: H })).json();
  const m = Array.isArray(r) ? r.find((x) => x.name === 'Miembro') : null;
  return m ? m.id : null;
}
(async () => {
  let mid = null; // el rol Miembro se resuelve solo cuando el destino es #anuncios
  const dir = path.join(__dirname, 'anuncios');
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : [];
  const cache = {};
  const hechosDe = async (c) => { if (!cache[c]) { const ms = await (await fetch(`${API}/channels/${c}/messages?limit=100`, { headers: H })).json(); cache[c] = new Set((Array.isArray(ms) ? ms : []).filter((m) => m.author && m.author.bot).flatMap((m) => (m.embeds || []).map((e) => e.title))); } return cache[c]; };
  for (const f of files) {
    const a = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    const chId = a.canal || CH;
    const hechos = await hechosDe(chId);
    if (hechos.has(a.title)) { console.log(f, 'ya publicado'); continue; }
    const emb = { title: a.title, description: a.description, color: a.color || 0x7C3AED, footer: { text: FOOT } };
    if (a.fields) emb.fields = a.fields;
    // La mencion al rol Miembro es solo para #anuncios: en otros canales
    // (por ejemplo #desafios) nadie tiene por que recibir una notificacion.
    const esAnuncios = chId === CH;
    if (esAnuncios && mid === null) { mid = await mencion(); console.log('mencion_rol_miembro', mid ? 'ok' : 'no encontrado'); }
    const mencionar = esAnuncios ? mid : null;
    const r = await fetch(`${API}/channels/${chId}/messages`, { method: 'POST', headers: H, body: JSON.stringify({ ...(mencionar ? { content: `<@&${mencionar}>` } : {}), embeds: [emb], allowed_mentions: mencionar ? { roles: [mencionar] } : { parse: [] }, ...(a.button ? { components: [{ type: 1, components: [{ type: 2, style: 5, label: a.button.label, url: a.button.url }] }] } : {}) }) });
    console.log(f, 'POST', r.status);
    if (r.ok) { const pm = await r.json().catch(() => null); if (pm && pm.id) { const e = await fetch(`${API}/channels/${chId}/messages/${pm.id}/reactions/${encodeURIComponent(a.reaccion || '\u{1F44D}')}/@me`, { method: 'PUT', headers: H }); console.log(f, 'reaccion', e.status); } }
  }
})();

