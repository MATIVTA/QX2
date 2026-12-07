// /canjear: verifica una clave de licencia de Payhip y entrega el rol PAES X Pro.
// Solo archivos nuevos: no toca index.js ni quiz_v2.yml. Se registra en live.js:
//   const { canjearCommand, handleCanjear } = require('./canjear');
// Secretos (GitHub Actions secrets, nunca en el repo): PAYHIP_PRODUCT_SECRET, PRO_ROLE_ID
const MAX_USES = 2; // permite recuperar el rol una vez si cambia de cuenta de Discord
const API = 'https://payhip.com/api/v2/license';

async function redeem({ key, secret, fetchImpl = fetch, maxUses = MAX_USES }) {
  const clean = String(key || '').trim().toUpperCase();
  if (!/^[A-Z0-9-]{8,100}$/.test(clean)) return { ok: false, reason: 'formato' };
  const headers = { 'product-secret-key': secret };
  const r = await fetchImpl(`${API}/verify?license_key=${encodeURIComponent(clean)}`, { headers });
  if (!r.ok) return { ok: false, reason: 'no_encontrada' };
  let body; try { body = await r.json(); } catch { return { ok: false, reason: 'no_encontrada' }; }
  const d = body && body.data;
  if (!d || !d.license_key) return { ok: false, reason: 'no_encontrada' };
  if (d.enabled === false) return { ok: false, reason: 'desactivada' }; // reembolsada o desactivada
  if ((d.uses || 0) >= maxUses) return { ok: false, reason: 'usada' };
  const u = await fetchImpl(`${API}/usage`, { method: 'PUT', headers: { ...headers, 'content-type': 'application/x-www-form-urlencoded' }, body: `license_key=${encodeURIComponent(clean)}` });
  if (!u.ok) return { ok: false, reason: 'error' };
  return { ok: true };
}

const MSG = {
  formato: 'Ese código no tiene el formato correcto. Cópialo tal cual viene en el correo de tu compra.',
  no_encontrada: 'No encontré ese código. Revisa que lo copiaste completo.',
  desactivada: 'Ese código está desactivado (por ejemplo, por un reembolso).',
  usada: 'Ese código ya se usó el máximo de veces. Escribe en #soporte si cambiaste de cuenta.',
  error: 'Hubo un problema al validar tu código. Intenta de nuevo en unos minutos.',
};

const canjearCommand = {
  name: 'canjear',
  description: 'Canjea tu código de PAES X Pro para recibir el rol premium',
  options: [{ type: 3, name: 'codigo', description: 'El código que llegó con tu compra', required: true }],
};

async function handleCanjear(interaction, env = process.env) {
  await interaction.deferReply({ ephemeral: true }); // la respuesta es privada
  const res = await redeem({ key: interaction.options.getString('codigo'), secret: env.PAYHIP_PRODUCT_SECRET });
  if (!res.ok) return interaction.editReply(MSG[res.reason] || MSG.error);
  try {
    await interaction.member.roles.add(env.PRO_ROLE_ID, 'Canje PAES X Pro');
  } catch (e) {
    return interaction.editReply('Tu código es válido, pero no pude darte el rol. Avisa en #soporte y lo resolvemos hoy.');
  }
  // Log mínimo sin datos personales: ni clave ni correo.
  console.log('canje ok');
  return interaction.editReply('Listo, ya tienes el rol PAES X Pro. Bienvenido al canal premium.');
}

module.exports = { redeem, canjearCommand, handleCanjear, MSG };
