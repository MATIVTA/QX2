// Crea #calendario-demre, de solo lectura, en la categoría del calendario.
// Con MODE=ver solo lista la estructura; con MODE=aplicar crea el canal.
const H = { Authorization: `Bot ${process.env.DISCORD_TOKEN}`, 'Content-Type': 'application/json' };
const API = 'https://discord.com/api/v10';
const GUILD = '1520940076614553650';
const NOMBRE = 'calendario-demre';

(async () => {
  const modo = (process.env.MODE || 'ver').trim();
  const canales = await (await fetch(`${API}/guilds/${GUILD}/channels`, { headers: H })).json();
  if (!Array.isArray(canales)) { console.log('no se pudo listar:', JSON.stringify(canales).slice(0, 200)); process.exit(1); }
  const cats = canales.filter((c) => c.type === 4);
  console.log('categorias:', cats.map((c) => `${c.name} (${c.id})`).join(' | '));
  // Nombre con el formato del servidor: emoji, punto medio y nombre.
  const NOMBRE_FINAL = process.env.NOMBRE_FINAL || '📅・calendario-demre';
  const existente = canales.find((c) => c.name === NOMBRE || c.name === NOMBRE_FINAL);
  if (existente) {
    console.log(`ya existe: ${existente.id} (nombre actual: ${existente.name})`);
    if (existente.name === NOMBRE_FINAL) { console.log('el nombre ya es el final'); return; }
    if (modo !== 'aplicar') { console.log(`modo ver: se renombraria a ${NOMBRE_FINAL}`); return; }
    const r = await fetch(`${API}/channels/${existente.id}`, {
      method: 'PATCH', headers: H,
      body: JSON.stringify({
        name: NOMBRE_FINAL,
        topic: 'Calendario oficial del DEMRE para el proceso de Admisión 2027. Solo lectura.',
      }),
    });
    const d = await r.json().catch(() => ({}));
    console.log(`renombrar -> ${r.status} ${d.name || JSON.stringify(d).slice(0, 120)}`);
    return;
  }
  // #eventos-paes y #anuncios viven en INFORMACIÓN: el calendario va ahí.
  const CATEGORIA = process.env.CATEGORIA_ID || '1520940533005156403';
  const cat = cats.find((c) => c.id === CATEGORIA)
    || cats.find((c) => /informaci/i.test(c.name))
    || cats.find((c) => /calendario|demre|eventos/i.test(c.name));
  console.log('categoria elegida:', cat ? `${cat.name} (${cat.id})` : 'ninguna (va sin categoria)');
  if (modo !== 'aplicar') { console.log('modo ver: no se crea nada'); return; }
  const cuerpo = {
    name: NOMBRE,
    type: 0,
    topic: 'Calendario oficial del DEMRE para el proceso de Admisión 2027. Solo lectura.',
    permission_overwrites: [
      {
        id: GUILD,
        type: 0,
        allow: String(1 << 10),
        deny: String((1 << 11) | (1 << 34) | (1 << 38)),
      },
    ],
  };
  if (cat) cuerpo.parent_id = cat.id;
  const r = await fetch(`${API}/guilds/${GUILD}/channels`, { method: 'POST', headers: H, body: JSON.stringify(cuerpo) });
  const d = await r.json().catch(() => ({}));
  console.log('crear canal ->', r.status, d.id || JSON.stringify(d).slice(0, 160));
})();
