// PAES X - bot interactivo (comandos slash). Corre en GitHub Actions en bloques encadenados.
// Archivo independiente: NO toca index.js ni el desafio diario. Sin datos de miembros en logs.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const {
  Client, GatewayIntentBits, AttachmentBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder,
  ButtonStyle, ApplicationCommandOptionType, MessageFlags,
} = require('discord.js');

const GUILD_ID = process.env.GUILD_ID || '1520940076614553650';
// Mientras no haya OK de Matias, solo responden en estos canales privados.
const ALLOWED = (process.env.ALLOWED_CHANNELS || '1579093155679051976,1521319129313841214').split(',');
const TEST_MODE = process.env.TEST_MODE !== '0'; // permite aceptar tu propio duelo (para pruebas con 1 cuenta)
const RUN_MS = Number(process.env.RUN_MINUTES || 325) * 60000;
const ROUNDS = 3, ROUND_MS = 90000;
const LETTERS = ['A', 'B', 'C', 'D', 'E'];
const COLOR = { duelo: 0x7C3AED, ok: 0x2E8B57, rev: 0xD97706 };
const FOOT = 'PAES X • Tu esfuerzo de hoy es tu cupo de mañana.';
const LABEL = {
  m1: 'Matemática M1', m2: 'Matemática M2', 'ciencias-biologia': 'Biología', 'ciencias-fisica': 'Física',
  'ciencias-quimica': 'Química', 'ciencias-tp': 'Ciencias TP', historia: 'Historia',
};

function parseCSV(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); f = ''; if (row.length > 1 || row[0] !== '') rows.push(row); row = []; }
    else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows;
}
function loadBank() {
  const items = [];
  for (const f of fs.readdirSync(__dirname).filter((x) => /^bank_queue_\d+\.csv$/.test(x))) {
    const rows = parseCSV(fs.readFileSync(path.join(__dirname, f), 'utf8'));
    if (rows.length < 2) continue;
    const h = rows[0];
    for (const r of rows.slice(1)) {
      if (r.length !== h.length) continue;
      const o = {}; h.forEach((k, i) => { o[k] = r[i]; });
      // solo claves verificadas del banco, nunca lectora
      if (!/^[A-E]$/.test(o.respuesta) || o.materia === 'lectora' || o.materia === 'historia' || !o.rects) continue;
      items.push(o);
    }
  }
  return items;
}
const BANK = loadBank();
console.log(`Banco cargado: ${BANK.length} preguntas`);
const pick = (arr, n) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };

function crop(row) {
  return new Promise((resolve, reject) => {
    const out = path.join(os.tmpdir(), `q_${Date.now()}_${Math.random().toString(36).slice(2)}.png`);
    execFile('python3', ['bank_crop.py', JSON.stringify(row), out], { timeout: 180000 }, (e) => {
      if (e) return reject(e);
      const buf = fs.readFileSync(out); fs.unlinkSync(out); resolve(buf);
    });
  });
}

const duels = new Map(); // id mensaje desafio -> estado (solo memoria)

const COMMANDS = [
  {
    name: 'duelo', description: 'Desafía a alguien a un duelo de 3 preguntas PAES',
    default_member_permissions: '0',
    options: [{
      type: ApplicationCommandOptionType.String, name: 'materia', description: 'Materia (opcional)', required: false,
      choices: [['Matemática M1', 'm1'], ['Matemática M2', 'm2'], ['Biología', 'ciencias-biologia'], ['Física', 'ciencias-fisica'], ['Química', 'ciencias-quimica']].map(([name, value]) => ({ name, value })),
    }],
  },
];

// /canjear (producto de pago): solo se activa si existen los secrets PAYHIP_PRODUCT_SECRET y PRO_ROLE_ID
const CANJ = (process.env.PAYHIP_PRODUCT_SECRET && process.env.PRO_ROLE_ID) ? require('./canjear') : null;
if (CANJ) COMMANDS.push(CANJ.canjearCommand);


// Herramientas web de PAES X (links publicos, solo ver)
const HERR = {
  ensayo: ['📝 Simulador de ensayos', 'Ensayo con diagnóstico: responde, mide tu nivel y ve qué reforzar.', 'https://files.instinct.com/dh56dh8fuygj-ensayo-paes-x-simulador-con-diagnostico'],
  arcade: ['🎮 Arcade PAES X', 'Juegos rápidos para practicar en pausas cortas.', 'https://files.instinct.com/9pv3ns2vfv6d-paes-x-arcade-prueba-jugable'],
  repaso: ['🧠 Repaso espaciado', 'Repasa justo cuando estás por olvidar. Menos horas, más retención.', 'https://files.instinct.com/53llbll840eu-repaso-espaciado-paes-x'],
  puntaje: ['🧮 Calculadora de puntaje ponderado', 'Calcula tu puntaje ponderado por carrera con tus resultados.', 'https://files.instinct.com/3nmex05vsujn-calculadora-de-puntaje-ponderado-paes'],
};
const herrEmbed = (keys, title) => new EmbedBuilder().setColor(COLOR.duelo).setTitle(title)
  .setDescription(keys.map((k) => `**${HERR[k][0]}**\n${HERR[k][1]}\n[Abrir](${HERR[k][2]})`).join('\n\n')).setFooter({ text: FOOT });
COMMANDS.push(
  { name: 'ensayo', description: 'Abre el simulador de ensayos PAES X' },
  { name: 'herramientas', description: 'Todas las herramientas de práctica de PAES X' },
);


// /estudio: bloque de estudio con temporizador (pomodoro). Aviso al terminar solo a quien lo inicio.
COMMANDS.push({ name: 'estudio', description: 'Inicia un bloque de estudio con temporizador y descanso',
  options: [
    { type: ApplicationCommandOptionType.Integer, name: 'minutos', description: 'Duración del bloque (5 a 90, por defecto 25)', required: false, min_value: 5, max_value: 90 },
    { type: ApplicationCommandOptionType.Integer, name: 'descanso', description: 'Minutos de descanso (1 a 30, por defecto 5)', required: false, min_value: 1, max_value: 30 },
  ] });
async function handleEstudio(it) {
  const mins = it.options.getInteger('minutos') || 25, rest = it.options.getInteger('descanso') || 5;
  const end = Math.floor(Date.now() / 1000) + mins * 60;
  await it.reply({ embeds: [new EmbedBuilder().setColor(COLOR.ok).setTitle('📚 Bloque de estudio en marcha')
    .setDescription(`<@${it.user.id}> estudia ${mins} minutos. Termina <t:${end}:R> (a las <t:${end}:t>).\nCelular lejos, una materia, una meta. Después descansas ${rest} minutos.`).setFooter({ text: FOOT })], allowedMentions: { parse: [] } });
  const ch = it.channel; const uid = it.user.id;
  setTimeout(() => ch.send({ content: `<@${uid}> terminó tu bloque de ${mins} minutos 🎉 Descansa ${rest} minutos: agua, estirarte, nada de pantallas.`, allowedMentions: { users: [uid] } }).catch(() => {}), mins * 60000);
  setTimeout(() => ch.send({ content: `<@${uid}> se acabó el descanso. ¿Otro bloque? Usa \`/estudio\`.`, allowedMentions: { users: [uid] } }).catch(() => {}), (mins + rest) * 60000);
}

const btnRow = (id, n, off) => new ActionRowBuilder().addComponents(
  ...LETTERS.slice(0, n).map((l) => new ButtonBuilder().setCustomId(`${id}:${l}`).setLabel(l).setStyle(ButtonStyle.Secondary).setDisabled(!!off)));

async function startDuel(msg, d) {
  d.started = true;
  try {
    for (let r = 0; r < ROUNDS; r++) {
      const q = d.qs[r];
      d.cur = { r, answers: {}, key: q.respuesta };
      const png = await crop(q);
      const emb = new EmbedBuilder().setColor(COLOR.duelo)
        .setTitle(`⚔️ Duelo • Pregunta ${r + 1} de ${ROUNDS}`)
        .setDescription(`${LABEL[q.materia] || q.materia}. Tienen ${ROUND_MS / 1000} segundos. Responde con los botones.`)
        .setImage('attachment://q.png').setFooter({ text: FOOT });
      const m = await msg.channel.send({ embeds: [emb], files: [new AttachmentBuilder(png, { name: 'q.png' })], components: [btnRow(d.id, Number(q.alternativas) || 4)] });
      d.cur.msgId = m.id;
      const t0 = Date.now();
      while (Date.now() - t0 < ROUND_MS && Object.keys(d.cur.answers).length < 2) await new Promise((s) => setTimeout(s, 1000));
      await m.edit({ components: [btnRow(d.id, Number(q.alternativas) || 4, true)] }).catch(() => {});
      const [a, b] = d.players;
      const line = (u) => { const x = d.cur.answers[u]; return x == null ? 'sin respuesta ⏱️' : (x === q.respuesta ? `${x} ✅` : `${x} ❌`); };
      for (const u of d.players) if (d.cur.answers[u] === q.respuesta) d.score[u]++;
      await msg.channel.send({ embeds: [new EmbedBuilder().setColor(COLOR.rev).setTitle(`Respuesta correcta: ${q.respuesta}`)
        .setDescription(`<@${a}>: ${line(a)}\n${b === 'prueba' ? 'Rival de prueba' : '<@' + b + '>'}: ${line(b)}\n\nFuente: ${q.fuente_nombre}, [documento oficial](${q.pagina_url || q.doc_url}) (${q.examen} ${q.proceso}, pregunta ${q.numero}).`)
        .setFooter({ text: FOOT })], allowedMentions: { parse: [] } });
    }
    const [a, b] = d.players;
    const sa = d.score[a], sb = d.score[b];
    const res = sa === sb ? 'Empate. Revancha cuando quieran 🤝' : `Gana <@${sa > sb ? a : b}> 🏆`;
    await msg.channel.send({ embeds: [new EmbedBuilder().setColor(COLOR.ok).setTitle('Duelo terminado')
      .setDescription(`<@${a}> ${sa} - ${sb} <@${b}>\n${res}`).setFooter({ text: FOOT })], allowedMentions: { parse: [] } });
  } catch (e) {
    console.log('Error en duelo:', String(e.message || e).slice(0, 200));
    await msg.channel.send('Algo falló con el duelo. Se cancela, perdón.').catch(() => {});
  } finally { duels.delete(d.id); }
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
client.once('ready', async () => {
  try {
    const g = await client.guilds.fetch(GUILD_ID);
    const set = await g.commands.set(COMMANDS);
    console.log(`Comandos registrados: ${[...set.values()].map((c) => c.name).join(', ')}`);
  } catch (e) { console.log('ERROR registrando comandos:', String(e.message || e).slice(0, 300)); }
  console.log('Bot interactivo listo.');
});

client.on('interactionCreate', async (it) => {
  try {
    if (it.guildId !== GUILD_ID) return;
    if (it.isChatInputCommand() && it.commandName === 'estudio') return void handleEstudio(it);
    if (it.isChatInputCommand() && it.commandName === 'ensayo') return void it.reply({ embeds: [herrEmbed(['ensayo'], '📝 Ensayo PAES X')], allowedMentions: { parse: [] } });
    if (it.isChatInputCommand() && it.commandName === 'herramientas') return void it.reply({ embeds: [herrEmbed(['ensayo', 'arcade', 'repaso', 'puntaje'], '🛠️ Herramientas PAES X')], allowedMentions: { parse: [] } });
    if (CANJ && it.isChatInputCommand() && it.commandName === 'canjear') return void CANJ.handleCanjear(it);
    const inTest = ALLOWED.includes(it.channelId);
    if (it.isChatInputCommand() && it.commandName === 'duelo') {
      if (!inTest) return void it.reply({ content: 'Este comando todavía está en pruebas.', flags: MessageFlags.Ephemeral });
      const mat = it.options.getString('materia');
      const pool = BANK.filter((q) => !mat || q.materia === mat);
      if (pool.length < ROUNDS) return void it.reply({ content: 'No hay suficientes preguntas de esa materia.', flags: MessageFlags.Ephemeral });
      const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('duelo_acc').setLabel('Aceptar duelo').setStyle(ButtonStyle.Success).setEmoji('⚔️'));
      await it.reply({
        embeds: [new EmbedBuilder().setColor(COLOR.duelo).setTitle('⚔️ Duelo PAES X')
          .setDescription(`<@${it.user.id}> desafía a quien se atreva. ${ROUNDS} preguntas del banco oficial, gana quien acierte más.${mat ? `\nMateria: ${LABEL[mat]}.` : ''}`).setFooter({ text: FOOT })],
        components: [row], allowedMentions: { parse: [] } });
      const m = await it.fetchReply();
      duels.set(m.id, { id: m.id, host: it.user.id, qs: pick(pool, ROUNDS), players: [], score: {}, started: false });
      return;
    }
    if (it.isButton() && it.customId === 'duelo_acc') {
      const d = duels.get(it.message.id);
      if (!d || d.started) return void it.reply({ content: 'Ese duelo ya no está disponible.', flags: MessageFlags.Ephemeral });
      if (it.user.id === d.host && !TEST_MODE) return void it.reply({ content: 'Necesitas un rival, no puedes aceptar tu propio duelo.', flags: MessageFlags.Ephemeral });
      d.players = [d.host, it.user.id]; d.score = { [d.host]: 0 }; d.score[it.user.id] = d.score[it.user.id] || 0;
      if (d.host === it.user.id) d.players = [d.host, 'prueba'], d.score = { [d.host]: 0, prueba: 0 };
      await it.update({ components: [] });
      const msg = await it.message.fetch();
      d.id = msg.id;
      startDuel(msg, d);
      return;
    }
    if (it.isButton()) {
      const [id, letter] = it.customId.split(':');
      const d = [...duels.values()].find((x) => x.id === id && x.cur && x.cur.msgId === it.message.id);
      if (!d || !letter) return void it.reply({ content: 'Esta pregunta ya cerró.', flags: MessageFlags.Ephemeral });
      let who = it.user.id;
      if (!d.players.includes(who)) return void it.reply({ content: 'No eres parte de este duelo.', flags: MessageFlags.Ephemeral });
      if (d.players.includes('prueba') && d.cur.answers[who] != null) who = 'prueba'; // modo prueba: segunda respuesta cuenta como rival
      if (d.cur.answers[who] != null) return void it.reply({ content: 'Ya respondiste esta.', flags: MessageFlags.Ephemeral });
      d.cur.answers[who] = letter;
      await it.reply({ content: `Respuesta ${letter} guardada.`, flags: MessageFlags.Ephemeral });
    }
  } catch (e) { console.log('Error interaction:', String(e.message || e).slice(0, 200)); }
});

client.login(process.env.DISCORD_TOKEN);
setTimeout(() => { console.log('Fin del bloque, reiniciando por encadenado.'); client.destroy(); process.exit(0); }, RUN_MS);
