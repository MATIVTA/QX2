// Limpieza puntual: borra los cuatro avisos de hitos que el webhook de PAES X
// publicó en #anuncios el 26 dic antes de unificarlos en un solo mensaje.
// Los ids están fijos a propósito: se identificaron en la corrida de "ver"
// (mensajes de webhook con flags=32768 publicados esa noche). No toca nada más.
const H = { Authorization: `Bot ${process.env.DISCORD_TOKEN}`, 'Content-Type': 'application/json' };
const API = 'https://discord.com/api/v10';
const CANAL = '1520940538055102527';
const IDS = [
  '1586499751418011689',
  '1586499752768311539',
  '1586499759798099989',
  '1586499762041917523',
];

(async () => {
  const modo = (process.env.MODE || 'ver').trim();
  console.log(`modo ${modo}; ids a borrar: ${IDS.length}`);
  for (const id of IDS) {
    if (modo !== 'aplicar') { console.log(`ver ${id} (no se borra)`); continue; }
    const r = await fetch(`${API}/channels/${CANAL}/messages/${id}`, { method: 'DELETE', headers: H });
    console.log(`DELETE ${id} -> ${r.status}`);
  }
  const ms = await (await fetch(`${API}/channels/${CANAL}/messages?limit=20`, { headers: H })).json();
  if (Array.isArray(ms)) {
    const v2 = ms.filter((m) => m.flags && (m.flags & 32768) && m.webhook_id);
    console.log(`quedan ${v2.length} mensajes de webhook con contenedores: ${v2.map((m) => m.id).join(', ')}`);
  }
})();
