// Publica (o edita, si trae "editar" con el id del mensaje) en Discord los mensajes de paginas-envio/*.json agregados en el ultimo commit. Solo embeds de PAES X, sin menciones.
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const H = { Authorization: `Bot ${process.env.DISCORD_TOKEN}`, 'Content-Type': 'application/json' };
(async () => {
  const nuevos = execSync('git diff --name-only --diff-filter=A HEAD~1 HEAD', { encoding: 'utf8' }).split('\n').filter((f) => /^paginas-envio\/.*\.json$/.test(f));
  for (const f of nuevos) {
    const a = JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8'));
    const url = `https://discord.com/api/v10/channels/${a.canal}/messages` + (a.editar ? `/${a.editar}` : '');
    const r = await fetch(url, { method: a.editar ? 'PATCH' : 'POST', headers: H, body: JSON.stringify({ embeds: a.embeds, allowed_mentions: { parse: [] } }) });
    const j = await r.json().catch(() => ({}));
    console.log(f, 'POST', r.status, j.id || '');
  }
})();
