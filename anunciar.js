// Publica en #anuncios cada anuncios/*.json que aun no este publicado (idempotente por titulo). Solo embeds de PAES X.
const fs = require('fs'), path = require('path');
const H = { Authorization: `Bot ${process.env.DISCORD_TOKEN}`, 'Content-Type': 'application/json' };
const API = 'https://discord.com/api/v10';
const CH = process.env.ANUNCIOS_CHANNEL_ID || '1520940538055102527';
const FOOT = 'PAES X \u2022 Tu esfuerzo de hoy es tu cupo de ma\u00f1ana.';
(async () => {
  const dir = path.join(__dirname, 'anuncios');
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : [];
  const ms = await (await fetch(`${API}/channels/${CH}/messages?limit=100`, { headers: H })).json();
  const hechos = new Set((Array.isArray(ms) ? ms : []).filter((m) => m.author && m.author.bot).flatMap((m) => (m.embeds || []).map((e) => e.title)));
  for (const f of files) {
    const a = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (hechos.has(a.title)) { console.log(f, 'ya publicado'); continue; }
    const emb = { title: a.title, description: a.description, color: a.color || 0x7C3AED, footer: { text: FOOT } };
    if (a.fields) emb.fields = a.fields;
    const r = await fetch(`${API}/channels/${CH}/messages`, { method: 'POST', headers: H, body: JSON.stringify({ embeds: [emb], allowed_mentions: { parse: [] }, ...(a.button ? { components: [{ type: 1, components: [{ type: 2, style: 5, label: a.button.label, url: a.button.url }] }] } : {}) }) });
    console.log(f, 'POST', r.status);
  }
})();
