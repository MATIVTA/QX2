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

// ===== /puntaje y /ensayo-rapido =====
const PESO_KEYS = ['nem', 'ranking', 'm1', 'm2', 'lenguaje', 'electiva'];
const PESO_LABEL = { nem: 'NEM', ranking: 'Ranking', m1: 'M1', m2: 'M2', lenguaje: 'Lenguaje', electiva: 'Electiva (Ciencias o Historia)' };
function handlePuntaje(it) {
 const cod = it.options.getString('carrera');
 if (cod) return handlePuntajeCarrera(it, cod);
 const g = (n) => it.options.getInteger(n);
 const sc = { nem: g('nem'), ranking: g('ranking'), m1: g('m1'), m2: g('m2'), lenguaje: g('lenguaje') };
 const ci = g('ciencias'), hi = g('historia');
 sc.electiva = (ci != null || hi != null) ? Math.max(ci || 0, hi || 0) : null;
 const w = {}; const txt = String(it.options.getString('pesos') || '');
 const re = /(nem|ranking|m1|m2|lenguaje|lectora|electiva|ciencias|historia)\s*[=:]?\s*(\d+(?:[.,]\d+)?)/gi; let m;
 while ((m = re.exec(txt))) {
 let k = m[1].toLowerCase(); if (k === 'lectora') k = 'lenguaje'; if (k === 'ciencias' || k === 'historia') k = 'electiva';
 w[k] = parseFloat(m[2].replace(',', '.'));
 }
 const used = PESO_KEYS.filter((k) => w[k] > 0);
 const bad = (s) => it.reply({ content: s, flags: MessageFlags.Ephemeral });
 if (!used.length) return bad('No pude leer las ponderaciones. Escríbelas así: `nem=10 ranking=20 m1=30 lenguaje=20 electiva=20` (los porcentajes de tu carrera, los ves en demre.cl o en la web de la universidad).');
 const falta = used.filter((k) => sc[k] == null);
 if (falta.length) return bad(`Tu carrera pondera ${falta.map((k) => PESO_LABEL[k]).join(', ')} pero no pusiste ese puntaje. Agrégalo y vuelve a correr el comando.`);
 const tot = used.reduce((a, k) => a + w[k], 0);
 const pts = used.reduce((a, k) => a + sc[k] * w[k], 0) / tot;
 const emb = new EmbedBuilder().setColor(COLOR.duelo).setTitle('🧮 Tu puntaje ponderado')
 .setDescription(`**${pts.toFixed(1)} puntos**\n\n` + used.map((k) => `${PESO_LABEL[k]}: ${sc[k]} × ${w[k]}%`).join('\n')
 + (Math.abs(tot - 100) > 0.01 ? `\n\nOjo: tus porcentajes suman ${tot}, no 100. Normalicé el resultado.` : '')
 + '\n\nUsa los porcentajes de tu carrera en <https://demre.cl> (oficial). Si el puntaje es de mínimos o cortes, revisa la oferta del proceso. Es una estimación, no un resultado oficial.')
 .setFooter({ text: FOOT });
 return void it.reply({ embeds: [emb], flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
}

// ----- /puntaje con carrera (Oferta DEMRE Admision 2027, carreras2027.json) -----
const CARR = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'carreras2027.json'), 'utf8')); } catch (e) { return []; } })();
const normT = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function handleCarreraAuto(it) {
 const q = normT(it.options.getFocused() || '');
 const r = CARR.map((c, i) => [c, i]).filter(([c]) => { const h = normT(`${c.uni} ${c.nombre} ${c.sede}`); return q.split(/\s+/).filter(Boolean).every((t) => h.includes(t)); }).slice(0, 25)
 .map(([c, i]) => ({ name: `${c.nombre} · ${c.uni} · ${c.sede}`.slice(0, 100), value: String(i) }));
 return it.respond(r).catch(() => {});
}
function handlePuntajeCarrera(it, cod) {
 const bad = (t) => it.reply({ content: t, flags: MessageFlags.Ephemeral });
 const c = CARR[Number(cod)];
 if (!c) return bad('No encontré esa carrera. Elige una de la lista que aparece al escribir en la opción carrera.');
 if (c.esp > 0) {
 const pes = [`NEM ${c.nem}%`, `Ranking ${c.ranking}%`, `C. Lectora ${c.cl}%`, `M1 ${c.m1}%`];
 if (c.electiva === 'any') pes.push(`Historia o Ciencias ${c.electivaPct}%`);
 else if (c.electiva === 'cien') pes.push(`Ciencias ${c.cien}%`);
 else pes.push(`Historia ${c.hist}%`);
 if (c.m2 > 0) pes.push(`M2 ${c.m2}%`);
 pes.push(`prueba especial ${c.esp}%`);
 const emb = new EmbedBuilder().setColor(COLOR.duelo).setTitle(`🧮 ${c.nombre} · ${c.uni}`.slice(0, 250))
 .setDescription(`Esta carrera pondera una **prueba especial** (${c.esp}%), así que el ponderado no se puede calcular solo con los puntajes PAES.\n\n${pes.join(' · ')}\n\nFuente: Oferta Definitiva de Carreras, Vacantes y Ponderaciones, Admisión 2027 (DEMRE y Mineduc), pág. ${c.pagina}, código ${c.codigo}.`)
 .setFooter({ text: FOOT });
 return void it.reply({ embeds: [emb], flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
 }
 const g = (n) => it.options.getInteger(n);
 const s = { nem: g('nem'), ranking: g('ranking'), cl: g('lenguaje'), m1: g('m1'), m2: g('m2') };
 const ci = g('ciencias'), hi = g('historia');
 let el = null, elTxt;
 if (c.electiva === 'cien') { el = ci; elTxt = 'Ciencias'; }
 else if (c.electiva === 'hist') { el = hi; elTxt = 'Historia'; }
 else { const v = [ci, hi].filter((x) => x != null); el = v.length ? Math.max(...v) : null; elTxt = 'Historia o Ciencias (usa la mejor)'; }
 const falta = [];
 if (c.m2 > 0 && s.m2 == null) falta.push('M2 (opción m2)');
 if (c.electivaPct > 0 && el == null) falta.push(`${elTxt} (opción ${c.electiva === 'hist' ? 'historia' : c.electiva === 'cien' ? 'ciencias' : 'ciencias o historia'})`);
 if (falta.length) return bad(`Para ${c.nombre} (${c.uni}) necesito también: ${falta.join(', ')}. Vuelve a correr el comando con ese puntaje.`);
 const pond = (s.nem * c.nem + s.ranking * c.ranking + s.cl * c.cl + s.m1 * c.m1 + (c.m2 > 0 ? s.m2 * c.m2 : 0) + (c.electivaPct > 0 ? el * c.electivaPct : 0)) / 100;
 const prom = (s.cl + s.m1) / 2;
 const lin = [`NEM ${s.nem} × ${c.nem}%`, `Ranking ${s.ranking} × ${c.ranking}%`, `Lenguaje ${s.cl} × ${c.cl}%`, `M1 ${s.m1} × ${c.m1}%`];
 if (c.m2 > 0) lin.push(`M2 ${s.m2} × ${c.m2}%`);
 if (c.electivaPct > 0) lin.push(`${elTxt.split(' (')[0]} ${el} × ${c.electivaPct}%`);
 const av = [];
 if (c.pondMin != null && pond < c.pondMin) av.push(`Bajo el ponderado mínimo de postulación (${c.pondMin}): la postulación no sería válida.`);
 if (c.promMin != null && prom < c.promMin) av.push(`Tu promedio Lenguaje y M1 (${prom.toFixed(1)}) queda bajo el mínimo de ${c.promMin}.`);
 const emb = new EmbedBuilder().setColor(COLOR.duelo).setTitle(`🧮 ${c.nombre} · ${c.uni} (${c.sede})`.slice(0, 250))
 .setDescription(`**${pond.toFixed(1)} puntos ponderados**\n\n${lin.join('\n')}`
 + (av.length ? `\n\n⚠️ ${av.join('\n⚠️ ')}` : '')
 + `\n\nFuente: Oferta Definitiva de Carreras, Vacantes y Ponderaciones, Admisión 2027 (DEMRE y Mineduc), pág. ${c.pagina}, código ${c.codigo}. Confirma siempre en la Oferta y en tu universidad antes de postular.`)
 .setFooter({ text: FOOT });
 return void it.reply({ embeds: [emb], flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
}

const ER = new Map(); // id sesion -> estado (solo memoria, sin guardar datos)
const ER_N = 10;
function erCrop(s, q) { return crop(q).then((b) => ({ q, b })).catch(() => null); }
async function erLoad(s, idx) {
 // devuelve {q,b} para la posicion idx; si falla el recorte, reemplaza por otra pregunta del pool
 for (let t = 0; t < 4; t++) {
 const r = await erCrop(s, s.qs[idx]);
 if (r) return r;
 const spare = s.pool.filter((x) => !s.qs.includes(x));
 if (!spare.length) break;
 s.qs[idx] = spare[Math.floor(Math.random() * spare.length)];
 }
 return null;
}
async function erShow(it, s) {
 let cur = s.pre && s.pre.idx === s.i ? await s.pre.p : await erLoad(s, s.i);
 s.pre = null;
 if (!cur) return void it.editReply({ content: 'No pude cargar la pregunta (falla de descarga). Intenta de nuevo con /ensayo-rapido.', files: [], attachments: [], components: [] });
 if (s.i + 1 < s.qs.length) s.pre = { idx: s.i + 1, p: erLoad(s, s.i + 1) };
 const q = cur.q;
 const row = new ActionRowBuilder().addComponents(LETTERS.map((l) => new ButtonBuilder().setCustomId(`er:${s.id}:${l}`).setLabel(l).setStyle(ButtonStyle.Secondary)));
 await it.editReply({ content: `**Pregunta ${s.i + 1} de ${s.qs.length}** · ${LABEL[q.materia] || q.materia}`, embeds: [], files: [new AttachmentBuilder(cur.b, { name: `p${s.i + 1}.png` })], attachments: [], components: [row] });
}
async function handleEnsayoRapido(it) {
 const mat = it.options.getString('materia');
 const pool = BANK.filter((q) => !mat || q.materia === mat);
 if (pool.length < ER_N) return void it.reply({ content: 'No hay suficientes preguntas verificadas de esa materia todavía.', flags: MessageFlags.Ephemeral });
 await it.deferReply({ flags: MessageFlags.Ephemeral });
 const id = Math.random().toString(36).slice(2, 8);
 const s = { id, user: it.user.id, pool, qs: pick(pool, ER_N), i: 0, ans: [], busy: false, pre: null };
 ER.set(id, s); setTimeout(() => ER.delete(id), 45 * 60000);
 await erShow(it, s);
}
async function handleErButton(it) {
 const [, id, L] = it.customId.split(':');
 const s = ER.get(id);
 if (!s || s.user !== it.user.id) return void it.reply({ content: 'Este ensayo ya terminó o no es tuyo. Usa /ensayo-rapido para uno nuevo.', flags: MessageFlags.Ephemeral });
 if (s.busy) return void it.deferUpdate();
 s.busy = true;
 try {
 await it.deferUpdate();
 s.ans.push(L); s.i++;
 if (s.i < s.qs.length) { await erShow(it, s); return; }
 let ok = 0; const por = {}; const fallos = [];
 s.qs.forEach((q, i) => {
 const bien = s.ans[i] === q.respuesta; if (bien) ok++;
 const k = LABEL[q.materia] || q.materia; por[k] = por[k] || [0, 0]; por[k][1]++; if (bien) por[k][0]++;
 if (!bien) fallos.push(`P${i + 1}: marcaste ${s.ans[i]}, la clave es ${q.respuesta}`);
 });
 const fuentes = [...new Set(s.qs.map((q) => q.doc_url).filter(Boolean))].slice(0, 8).map((u) => `<${u}>`).join('\n');
 const emb = new EmbedBuilder().setColor(COLOR.duelo).setTitle('📝 Ensayo rápido terminado')
 .setDescription(`**${ok} de ${s.qs.length} correctas**\n\n**Por materia**\n` + Object.entries(por).map(([k, v]) => `${k}: ${v[0]}/${v[1]}`).join('\n')
 + (fallos.length ? `\n\n**Para repasar**\n${fallos.join('\n')}` : '\n\nSin errores. Crack.')
 + `\n\n**Fuente de las preguntas y claves**\n${fuentes || 'banco verificado de PAES X'}`)
 .setFooter({ text: FOOT });
 await it.editReply({ content: '', embeds: [emb], files: [], attachments: [], components: [] });
 ER.delete(id);
 } finally { s.busy = false; }
}

const duels = new Map(); // id mensaje desafio -> estado (solo memoria)

const COMMANDS = [
 {
 name: 'puntaje', description: 'Calcula tu puntaje ponderado con las ponderaciones de tu carrera',
 options: [
 { type: ApplicationCommandOptionType.Integer, name: 'nem', description: 'Puntaje NEM', required: true, min_value: 100, max_value: 1000 },
 { type: ApplicationCommandOptionType.Integer, name: 'ranking', description: 'Puntaje Ranking', required: true, min_value: 100, max_value: 1000 },
 { type: ApplicationCommandOptionType.Integer, name: 'lenguaje', description: 'Puntaje Competencia Lectora', required: true, min_value: 100, max_value: 1000 },
 { type: ApplicationCommandOptionType.Integer, name: 'm1', description: 'Puntaje Matemática M1', required: true, min_value: 100, max_value: 1000 },
 { type: ApplicationCommandOptionType.String, name: 'carrera', description: 'Carrera de la Oferta 2027 (escribe para buscar)', required: false, autocomplete: true },
 { type: ApplicationCommandOptionType.String, name: 'pesos', description: 'Si tu carrera no está en la lista: nem=10 ranking=20 m1=30 lenguaje=40', required: false },
 { type: ApplicationCommandOptionType.Integer, name: 'm2', description: 'Puntaje Matemática M2 (si tu carrera la pide)', required: false, min_value: 100, max_value: 1000 },
 { type: ApplicationCommandOptionType.Integer, name: 'ciencias', description: 'Puntaje Ciencias (opcional)', required: false, min_value: 100, max_value: 1000 },
 { type: ApplicationCommandOptionType.Integer, name: 'historia', description: 'Puntaje Historia (opcional)', required: false, min_value: 100, max_value: 1000 },
 ],
 },
 {
 name: 'ensayo-rapido', description: 'Ensayo rápido de 10 preguntas PAES con botones y resultado por materia',
 options: [{
 type: ApplicationCommandOptionType.String, name: 'materia', description: 'Materia (opcional)', required: false,
 choices: [['Matemática M1', 'm1'], ['Matemática M2', 'm2'], ['Biología', 'ciencias-biologia'], ['Física', 'ciencias-fisica'], ['Química', 'ciencias-quimica']].map(([name, value]) => ({ name, value })),
 }],
 },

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
  ensayo: ['📝 Simulador de ensayos', 'Ensayo con diagnóstico: responde, mide tu nivel y ve qué reforzar.', 'https://mativta.github.io/QX2/herramientas/sim.html'],
  arcade: ['🎮 Arcade PAES X', 'Juegos rápidos para practicar en pausas cortas.', 'https://mativta.github.io/QX2/herramientas/arcade.html'],
  repaso: ['🧠 Repaso espaciado', 'Repasa justo cuando estás por olvidar. Menos horas, más retención.', 'https://mativta.github.io/QX2/herramientas/repaso.html'],
  puntaje: ['🧮 Calculadora de puntaje ponderado', 'Calcula tu puntaje ponderado por carrera con tus resultados.', 'https://mativta.github.io/QX2/herramientas/puntaje.html'],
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
 if (it.isAutocomplete() && it.commandName === 'puntaje') return void handleCarreraAuto(it);
 if (it.isChatInputCommand() && it.commandName === 'puntaje') return void handlePuntaje(it);
 if (it.isChatInputCommand() && it.commandName === 'ensayo-rapido') return void handleEnsayoRapido(it);
 if (it.isButton() && it.customId.startsWith('er:')) return void handleErButton(it);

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
