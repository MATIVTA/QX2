// Calendario oficial del DEMRE en #calendario-demre.
// Lee calendario/demre.json y mantiene UN mensaje fijo que se edita en el
// mismo lugar: cajas separadas por hito, con el borde del color del tiempo que
// falta (verde próximo, naranja esta semana, dorado hoy, gris ya pasó), igual
// que el tablero de ensayos.
const fs = require('fs'), path = require('path');
const H = { Authorization: `Bot ${process.env.DISCORD_TOKEN}`, 'Content-Type': 'application/json' };
const API = 'https://discord.com/api/v10';
const MARCA = '📅 Calendario DEMRE';
const COLOR = { proximo: 0x2A8A55, pronto: 0xD97D1E, hoy: 0xD4AF37, pasado: 0x6B7280 };
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

function hoyChile() {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return f; // YYYY-MM-DD
}
function diasEntre(a, b) {
  return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000);
}
function fechaLarga(iso) {
  const d = new Date(iso + 'T12:00:00Z');
  return `${DIAS[(d.getUTCDay() + 6) % 7]} ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`;
}

(async () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'calendario', 'demre.json'), 'utf8'));
  const canal = (cfg.canal || process.env.CANAL_CALENDARIO || '').trim();
  if (!canal) { console.log('falta el id del canal en calendario/demre.json'); process.exit(1); }
  const hoy = hoyChile();
  const hitos = (cfg.hitos || []).slice().sort((a, b) => (a.fecha + (a.hora || '')).localeCompare(b.fecha + (b.hora || '')));
  const bloques = [];
  for (const h of hitos) {
    const d = diasEntre(hoy, h.fecha);
    let clave, estado;
    if (d < 0) { clave = 'pasado'; estado = 'Ya pasó'; }
    else if (d === 0) { clave = 'hoy'; estado = 'HOY'; }
    else if (d <= 7) { clave = 'pronto'; estado = `En ${d} día${d === 1 ? '' : 's'}`; }
    else { clave = 'proximo'; estado = `En ${d} días`; }
    if (d < 0) continue; // los que ya pasaron salen de la lista
    const hora = h.hora ? ` · 🕐 ${h.hora}` : '';
    bloques.push({
      type: 17,
      accent_color: COLOR[clave],
      components: [{
        type: 10,
        content: `**${estado}** · ${fechaLarga(h.fecha)}${hora}\n### ${h.titulo}\n${h.detalle || ''}`.trim(),
      }],
    });
  }
  const cab = {
    type: 10,
    content: `# ${MARCA}\nFechas oficiales del proceso de Admisión 2027. Este mensaje se actualiza solo; no se publica uno nuevo.\n-# verde: más adelante · naranja: esta semana · dorado: hoy`,
  };
  const pie = { type: 10, content: '-# PAES X • Tu esfuerzo de hoy es tu cupo de mañana.' };
  const payload = { flags: 32768, components: [cab, ...bloques, pie], allowed_mentions: { parse: [] } };
  if (!bloques.length) { console.log('no hay hitos vigentes; no se publica nada'); return; }

  const yo = await (await fetch(`${API}/users/@me`, { headers: H })).json();
  const botId = yo && yo.id;
  const ms = await (await fetch(`${API}/channels/${canal}/messages?limit=50`, { headers: H })).json();
  if (!Array.isArray(ms)) { console.log('no se pudo leer el canal:', JSON.stringify(ms).slice(0, 160)); process.exit(1); }
  const propio = ms.find((m) => m.author && m.author.id === botId && m.flags && (m.flags & 32768));
  if (propio) {
    const r = await fetch(`${API}/channels/${canal}/messages/${propio.id}`, { method: 'PATCH', headers: H, body: JSON.stringify(payload) });
    console.log(`calendario editado en el mismo lugar (${propio.id}) -> ${r.status}`);
  } else {
    const r = await fetch(`${API}/channels/${canal}/messages`, { method: 'POST', headers: H, body: JSON.stringify(payload) });
    const d = await r.json().catch(() => ({}));
    console.log(`calendario publicado -> ${r.status} ${d.id || ''}`);
  }
})();
