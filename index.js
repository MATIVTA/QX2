require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const {
  Client,
  GatewayIntentBits,
  AttachmentBuilder,
  PollLayoutType,
  MessageType,
} = require('discord.js');

const QUEUE_PATH = path.join(__dirname, 'queue.csv');
const STATE_PATH = path.join(__dirname, 'state.json');
const RANKING_CHANNEL_ID = process.env.RANKING_CHANNEL_ID || '1578990584977301615';

const ANSWER_LABELS = ['A', 'B', 'C', 'D', 'E'];

const MATERIA_LABELS = {
  m1: 'Matemática M1',
  m2: 'Matemática M2',
  lectora: 'Competencia Lectora',
  historia: 'Historia y Ciencias Sociales',
  'ciencias-biologia': 'Ciencias — Biología',
  'ciencias-fisica': 'Ciencias — Física',
  'ciencias-quimica': 'Ciencias — Química',
  'ciencias-tp': 'Ciencias (técnico-profesional)',
};

// ---------- utilidades de almacenamiento ----------

function readJSON(filePath, fallback) {
  try { return JSON.parse(fs.readFileSync(filePath, 'utf8')); } catch { return fallback; }
}
function writeJSON(filePath, data) { fs.writeFileSync(filePath, JSON.stringify(data, null, 2)); }

// El banco de preguntas vive en banco.js: lo usan el bot al publicar y la
// simulación en seco (herramientas/simular-seleccion.js), para que las dos lean
// exactamente lo mismo.
const { loadBankQueue } = require('./banco');
const { completarOrden, siguientePendiente } = require('./seleccion');

// banco_estado.json: el orden sorteado una sola vez y los ids ya publicados.
// No lleva datos de miembros: son ids de preguntas del banco.
const BANCO_ESTADO_PATH = path.join(__dirname, 'banco_estado.json');
function loadBancoEstado() {
  const st = readJSON(BANCO_ESTADO_PATH, null);
  return { version: 2, mezcladoEl: null, orden: [], publicados: [], descartados: [], ...(st || {}) };
}
function saveBancoEstado(estado) { writeJSON(BANCO_ESTADO_PATH, estado); }

// El orden se sortea una sola vez y queda guardado en banco_estado.json. Si el
// banco cambia (se agregan preguntas o se quita alguna), las nuevas se suman al
// final del orden, también al azar, y los ids que ya no existen se descartan.
function asegurarOrdenBanco(bankQueue, estado) {
  const { orden, cambio, nuevas } = completarOrden(estado.orden, bankQueue, estado.descartados);
  if (!cambio) return estado;
  estado.orden = orden;
  estado.mezcladoEl = estado.mezcladoEl || new Date().toISOString();
  saveBancoEstado(estado);
  console.log(`banco: orden actualizado a ${orden.length} preguntas (${nuevas} nuevas al final)`);
  return estado;
}

// queue.csv (flujo manual del Sheet): image,answer
function loadQueue() {
  if (!fs.existsSync(QUEUE_PATH)) return [];
  const lines = fs.readFileSync(QUEUE_PATH, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return [];
  return lines.slice(1).map((line) => {
    const [image, answer] = line.split(',').map((c) => c.trim());
    return { image, answer: (answer || '').toUpperCase() };
  });
}
function saveQueue(queue) {
  fs.writeFileSync(QUEUE_PATH, 'image,answer\n' + queue.map((i) => `${i.image},${i.answer}`).join('\n') + (queue.length ? '\n' : ''));
}

// ---------- estado del desafio pendiente: PRIVADO ----------
// La respuesta correcta y la fuente del desafio activo NUNCA van al repo (publico): viven como adjunto JSON del bot
// en el canal privado (RANKING_STORE_CHANNEL_ID). state.json en el repo queda siempre como {"pending":null}.
const PENDING_FILE = 'pending-state.json';
async function loadState() {
  if (!STORE_CHANNEL_ID) throw new Error('RANKING_STORE_CHANNEL_ID no configurado: el estado pendiente debe ser privado');
  const res = await fetch(`https://discord.com/api/v10/channels/${STORE_CHANNEL_ID}/messages?limit=50`, { headers: botHeaders() });
  if (!res.ok) throw new Error(`estado privado: lectura ${res.status}`);
  const msgs = await res.json();
  const mine = msgs.find((m) => m.author && m.author.bot && (m.attachments || []).some((a) => a.filename === PENDING_FILE));
  if (mine) {
    const att = mine.attachments.find((a) => a.filename === PENDING_FILE);
    const f = await fetch(att.url);
    if (!f.ok) throw new Error(`estado privado: adjunto ${f.status}`);
    const data = await f.json();
    return { pending: data.pending || null };
  }
  // migracion unica: si el repo aun trae un pendiente (version anterior), pasarlo al almacen privado y limpiar el repo
  const legacy = readJSON(STATE_PATH, { pending: null });
  if (legacy.pending && legacy.pending.messageId) {
    const st = { pending: legacy.pending };
    await saveState(st);
    console.log('estado: pendiente migrado al almacen privado');
    return st;
  }
  return { pending: null };
}
async function saveState(state) {
  if (!STORE_CHANNEL_ID) throw new Error('RANKING_STORE_CHANNEL_ID no configurado: el estado pendiente debe ser privado');
  const form = new FormData();
  form.append('payload_json', JSON.stringify({ content: 'Estado del desafio (privado, no borrar)', attachments: [{ id: 0, filename: PENDING_FILE }] }));
  form.append('files[0]', new Blob([JSON.stringify({ pending: state.pending || null })], { type: 'application/json' }), PENDING_FILE);
  const res = await fetch(`https://discord.com/api/v10/channels/${STORE_CHANNEL_ID}/messages`, { method: 'POST', headers: botHeaders(), body: form });
  if (!res.ok) throw new Error(`estado privado: escritura ${res.status}`);
  const created = await res.json();
  const list = await fetch(`https://discord.com/api/v10/channels/${STORE_CHANNEL_ID}/messages?limit=50`, { headers: botHeaders() });
  if (list.ok) {
    for (const m of await list.json()) {
      if (m.id !== created.id && m.author && m.author.bot && (m.attachments || []).some((a) => a.filename === PENDING_FILE)) {
        await fetch(`https://discord.com/api/v10/channels/${STORE_CHANNEL_ID}/messages/${m.id}`, { method: 'DELETE', headers: botHeaders() });
      }
    }
  }
  writeJSON(STATE_PATH, { pending: null }); // el repo nunca guarda el desafio activo
}

// ---------- almacen PRIVADO del ranking acumulado ----------
// Datos de miembros (id, nombre, aciertos) SOLO en un canal privado de Discord (RANKING_STORE_CHANNEL_ID),
// como adjunto JSON del bot. Nunca se escriben en el repo (es publico). Sin la variable: ranking solo diario.
const STORE_CHANNEL_ID = process.env.RANKING_STORE_CHANNEL_ID || '';
const STORE_FILE = 'ranking-data.json';
const botHeaders = () => ({ Authorization: `Bot ${process.env.DISCORD_TOKEN}` });

async function loadStore() {
  const empty = { enabled: false, data: { users: {}, last: '' } };
  if (!STORE_CHANNEL_ID) return empty;
  const res = await fetch(`https://discord.com/api/v10/channels/${STORE_CHANNEL_ID}/messages?limit=20`, { headers: botHeaders() });
  if (!res.ok) throw new Error(`almacen privado: lectura ${res.status}`);
  const msgs = await res.json();
  const mine = msgs.find((m) => m.author && m.author.bot && (m.attachments || []).some((a) => a.filename === STORE_FILE));
  if (!mine) return { enabled: true, data: { users: {}, last: '' } };
  const att = mine.attachments.find((a) => a.filename === STORE_FILE);
  const f = await fetch(att.url);
  if (!f.ok) throw new Error(`almacen privado: adjunto ${f.status}`);
  const data = await f.json();
  return { enabled: true, data: { users: data.users || {}, last: data.last || '', agg: data.agg, done: data.done || [] } };
}

async function saveStore(store) {
  if (!STORE_CHANNEL_ID || !store.enabled) return;
  const form = new FormData();
  form.append('payload_json', JSON.stringify({ content: 'Datos del ranking (privado, no borrar)', attachments: [{ id: 0, filename: STORE_FILE }] }));
  form.append('files[0]', new Blob([JSON.stringify(store.data)], { type: 'application/json' }), STORE_FILE);
  const res = await fetch(`https://discord.com/api/v10/channels/${STORE_CHANNEL_ID}/messages`, { method: 'POST', headers: botHeaders(), body: form });
  if (!res.ok) throw new Error(`almacen privado: escritura ${res.status}`);
  const created = await res.json();
  // borrar versiones anteriores del almacen
  const list = await fetch(`https://discord.com/api/v10/channels/${STORE_CHANNEL_ID}/messages?limit=50`, { headers: botHeaders() });
  if (list.ok) {
    for (const m of await list.json()) {
      if (m.id !== created.id && m.author && m.author.bot && (m.attachments || []).some((a) => a.filename === STORE_FILE)) {
        await fetch(`https://discord.com/api/v10/channels/${STORE_CHANNEL_ID}/messages/${m.id}`, { method: 'DELETE', headers: botHeaders() });
      }
    }
  }
}

// ---------- llamadas REST a Discord (para datos que discord.js no expone comodo) ----------
async function discordREST(pathSuffix, method = 'GET') {
  const res = await fetch(`https://discord.com/api/v10${pathSuffix}`, {
    method,
    headers: { Authorization: `Bot ${process.env.DISCORD_TOKEN}` },
  });
  if (!res.ok) throw new Error(`Discord REST ${method} ${pathSuffix}: ${res.status}`);
  if (res.status === 204) return null;
  return res.json();
}

// ---------- ranking abierto: votantes, nombre visible y mensaje fijo ----------
async function pollVoterIds(channelId, messageId, answerId) {
  const ids = [];
  let after = '';
  for (let k = 0; k < 20; k++) {
    const r = await discordREST(`/channels/${channelId}/polls/${messageId}/answers/${answerId}?limit=100${after ? '&after=' + after : ''}`);
    const us = (r && r.users) || [];
    for (const u of us) if (!u.bot) ids.push(u.id);
    if (us.length < 100) break;
    after = us[us.length - 1].id;
  }
  return ids;
}
async function nombreVisible(guildId, id) {
  try {
    const r = await restJSON(`/guilds/${guildId}/members/${id}`);
    if (r.status === 200) return r.data.nick || r.data.user.global_name || r.data.user.username;
  } catch {}
  try {
    const u = await discordREST(`/users/${id}`);
    return u.global_name || u.username;
  } catch {}
  return 'Participante';
}
const escMd = (t) => String(t || '').replace(/([\\*_~`|>])/g, '\\$1').replace(/@/g, '@\u200b').replace(/<#/g, '<\u200b#');
const FOOTER_TXT = 'PAES X \u2022 Tu esfuerzo de hoy es tu cupo de mañana.';
const MEDALLAS = ['🥇', '🥈', '🥉'];
const cortar = (t, n) => { const x = String(t || ''); return x.length > n ? x.slice(0, n - 1) + '…' : x; };
function buildRevealEmbed({ answer, aggregate, names, top, fuente }) {
  const fields = [];
  if (aggregate && aggregate.total > 0) {
    const pct = Math.round((aggregate.correctCount / aggregate.total) * 100);
    fields.push({ name: '✅ Aciertos de hoy', value: `**${pct}%** (${aggregate.correctCount} de ${aggregate.total} votos)`, inline: true });
    const det = Object.entries(aggregate.byLetter).sort((x, y) => x[0].localeCompare(y[0])).map(([l, c]) => `${l}: ${c}`).join(' · ');
    fields.push({ name: '🗳️ Votos por alternativa', value: det, inline: true });
  } else if (aggregate) {
    fields.push({ name: '✅ Aciertos de hoy', value: 'No hubo votos esta vez.', inline: false });
  }
  if (names && names.length) {
    const shown = names.slice(0, 20).map((n) => escMd(cortar(n, 32)));
    const resto = names.length - shown.length;
    fields.push({ name: '🏅 Acertaron', value: cortar(shown.join(', ') + (resto > 0 ? ` y ${resto} más` : ''), 1000), inline: false });
  }
  if (top && top.length) {
    fields.push({ name: '🏆 Ranking general', value: cortar(top.map((t, i) => `${MEDALLAS[i] || `**${i + 1}.**`} ${escMd(cortar(t.username, 32))} · ${t.aciertos}`).join('\n') + '\nTabla completa en <#1578990584977301615>', 1000), inline: false });
  }
  if (fuente) fields.push({ name: '📎 Fuente', value: cortar(fuente, 1000), inline: false });
  return { title: '🎯 Respuesta del desafío', description: `La alternativa correcta era **${answer}**.\nTodos los que votan suman puntos.`, color: 0xD97706, fields, footer: { text: FOOTER_TXT } };
}
function embedRanking(store) {
  const top = Object.values(store.data.users).filter((x) => x.a > 0).sort((x, y) => y.a - x.a).slice(0, 10);
  const lista = top.length
    ? top.map((t, i) => `${MEDALLAS[i] || `**${i + 1}.**`} ${escMd(cortar(t.u, 32))} · ${t.a} ${t.a === 1 ? 'punto' : 'puntos'}`).join('\n')
    : 'Todavía no hay puntajes. Vota en <#1531136613885673533> cada día y aparecerás aquí.';
  const fields = [{ name: 'Top 10', value: cortar(lista, 1000), inline: false }];
  const ag = store.data.agg;
  if (ag && ag.votos > 0) fields.push({ name: '👥 Comunidad', value: `${ag.dias} ${ag.dias === 1 ? 'desafío revelado' : 'desafíos revelados'} · **${Math.round((ag.aciertos / ag.votos) * 100)}%** de acierto en total`, inline: false });
  return { title: '🏆 Ranking de PAES X', description: 'Cada desafío que aciertas suma 1 punto. Cuenta todo el que vota, sin inscribirse. Acumulado, sin reinicio.', color: 0x7C3AED, fields, footer: { text: FOOTER_TXT } };
}
async function updateRankingPin(store) {
  const body = JSON.stringify({ content: '', embeds: [embedRanking(store)], allowed_mentions: { parse: [] } });
  const h = { ...botHeaders(), 'Content-Type': 'application/json' };
  let pin = null;
  try {
    const pins = await discordREST(`/channels/${RANKING_CHANNEL_ID}/pins`);
    pin = (Array.isArray(pins) ? pins : []).map((x) => x.message || x).find((x) => x.author && x.author.bot && !x.webhook_id) || null;
  } catch (err) { console.error('pins:', err.message); }
  if (pin) {
    const res = await fetch(`https://discord.com/api/v10/channels/${RANKING_CHANNEL_ID}/messages/${pin.id}`, { method: 'PATCH', headers: h, body });
    if (!res.ok) throw new Error(`ranking pin PATCH ${res.status}`);
  } else {
    const res = await fetch(`https://discord.com/api/v10/channels/${RANKING_CHANNEL_ID}/messages`, { method: 'POST', headers: h, body });
    if (!res.ok) throw new Error(`ranking pin POST ${res.status}`);
    const m = await res.json();
    await fetch(`https://discord.com/api/v10/channels/${RANKING_CHANNEL_ID}/pins/${m.id}`, { method: 'PUT', headers: botHeaders() });
  }
  console.log('ranking: mensaje fijo actualizado');
}

// Mensaje fijo de inscripcion al ranking: el fijado del canal de ranking (si no hay, el ultimo)
async function getRankingMessage() {
  try {
    const pins = await discordREST(`/channels/${RANKING_CHANNEL_ID}/pins`);
    if (Array.isArray(pins) && pins.length) return pins[0];
  } catch (err) { console.error('No se pudieron leer los fijados del canal de ranking:', err); }
  try {
    const msgs = await discordREST(`/channels/${RANKING_CHANNEL_ID}/messages?limit=1`);
    if (Array.isArray(msgs) && msgs.length) {
      try { await discordREST(`/channels/${RANKING_CHANNEL_ID}/pins/${msgs[0].id}`, 'PUT'); } catch (e) { console.error('No se pudo fijar el mensaje de inscripcion:', e); }
      return msgs[0];
    }
  } catch (err) { console.error('No se pudo leer el canal de ranking:', err); }
  return null;
}

// ---------- revelar ----------
async function revealPreviousAnswer(client, state) {
  if (!state.pending) return;
  const p = state.pending;
  const channel = await client.channels.fetch(p.channelId);

  let pollMessage = null;
  try { pollMessage = await channel.messages.fetch(p.messageId); } catch {
    console.warn('No se encontro el mensaje de la encuesta; se envia igual la respuesta.');
  }

  // Votantes de la alternativa correcta: se leen ANTES de cerrar la encuesta (despues Discord ya no los entrega)
  let preVoters = null;
  try { preVoters = await pollVoterIds(p.channelId, p.messageId, ANSWER_LABELS.indexOf(p.answer) + 1); } catch (err) { console.error('No se pudieron leer los votantes (antes de cerrar):', err.message); }

  if (pollMessage) {
    try {
      if (pollMessage.poll && !pollMessage.poll.resultsFinalized) await pollMessage.poll.end();
      // Borrar el mensaje automatico "PollResult" (reintentos porque tarda en aparecer)
      let resultMessage = null;
      for (let intento = 0; intento < 10 && !resultMessage; intento++) {
        await new Promise((r) => setTimeout(r, 3000));
        const recent = await channel.messages.fetch({ limit: 15 });
        resultMessage = recent.find((m) => m.type === MessageType.PollResult && m.reference?.messageId === p.messageId);
      }
      if (resultMessage) await resultMessage.delete();
    } catch (err) { console.error('Error cerrando/limpiando la encuesta (se revela igual):', err); }
  }

  // Resultados agregados (sin identidades) via REST
  let aggregate = null;
  try {
    const msg = await discordREST(`/channels/${p.channelId}/messages/${p.messageId}`);
    const counts = msg?.poll?.results?.answer_counts;
    if (counts) {
      const byLetter = {};
      counts.forEach((c) => { byLetter[ANSWER_LABELS[c.id - 1]] = c.count; });
      const total = counts.reduce((s, c) => s + c.count, 0);
      aggregate = { byLetter, total, correctCount: byLetter[p.answer] || 0 };
    }
  } catch (err) { console.error('No se pudieron leer los resultados agregados:', err); }

  // Ranking abierto: cuentan TODOS los que votan la alternativa correcta (ids solo en el almacen privado)
  const optins = {}; // id -> nombre visible
  let aciertosInscritos = [];
  let votantesOk = false;
  try {
    const correctId = ANSWER_LABELS.indexOf(p.answer) + 1;
    const guildId = await guildIdDe(p.channelId);
    const ids = preVoters || await pollVoterIds(p.channelId, p.messageId, correctId);
    for (const id of ids) optins[id] = await nombreVisible(guildId, id);
    aciertosInscritos = ids;
    votantesOk = true;
  } catch (err) { console.error('No se pudieron leer los votantes:', err); }

  // Ranking acumulado (todos los votantes), guardado en el almacen privado
  const fecha = new Date().toLocaleDateString('es-CL');
  let store = { enabled: false, data: { users: {}, last: '' } };
  try {
    store = await loadStore();
    if (store.enabled && votantesOk && store.data.last !== fecha) {
      for (const id of aciertosInscritos) {
        const r = store.data.users[id] || (store.data.users[id] = { u: optins[id], a: 0 });
        r.u = optins[id];
        r.a++;
      }
      const ag = store.data.agg || (store.data.agg = { dias: 0, votos: 0, aciertos: 0 });
      ag.dias++;
      if (aggregate) { ag.votos += aggregate.total; ag.aciertos += aggregate.correctCount; }
      store.data.last = fecha;
      await saveStore(store);
    }
  } catch (err) { console.error('Ranking acumulado no disponible (se muestra solo el diario):', err); store = { enabled: false, data: { users: {}, last: '' } }; }
  try { if (store.enabled) await updateRankingPin(store); } catch (err) { console.error('No se pudo actualizar el mensaje fijo del ranking:', err); }
  const top = Object.values(store.data.users).map((x) => ({ username: x.u, aciertos: x.a })).filter((x) => x.aciertos > 0).sort((x, y) => y.aciertos - x.aciertos).slice(0, 5);


  // Armar el mensaje de revelado (embed)
  const topNom = Object.values(store.data.users).filter((x) => x.a > 0).sort((x, y) => y.a - x.a).slice(0, 5).map((x) => ({ username: x.u, aciertos: x.a }));
  const embedReveal = buildRevealEmbed({
    answer: p.answer,
    aggregate,
    names: aciertosInscritos.map((id) => optins[id]),
    top: topNom,
    fuente: p.fuenteLinea ? p.fuenteLinea.replace(/https?:\/\/(www\.)?psulibros\.cl\/?/g, PSU_LIBROS_ENSAYO1_URL) : '',
  });
  try { await channel.send({ embeds: [embedReveal], allowedMentions: { parse: [] } }); } catch (err) {
    console.error('No se pudo enviar el mensaje de revelado:', err);
  }

  state.pending = null;
  await saveState(state);
}

// ---------- publicar ----------
// El dominio correcto de PSU Libros es psulibros.com (psulibros.cl no existe). El ensayo nacional 1 tiene su pagina propia.
const PSU_LIBROS_ENSAYO1_URL = 'https://psulibros.com/producto/1er-ensayo-nacional-digital/';
const fixPsuUrl = (u) => (/^https?:\/\/(www\.)?psulibros\.cl\/?$/.test(u || '') ? PSU_LIBROS_ENSAYO1_URL : u);
function fuenteLineaDesafio(row) {
  row = { ...row, pagina_url: fixPsuUrl(row.pagina_url) };
  if (row.fuente_nombre === 'DEMRE') {
    const examen = row.examen === 'invierno' ? 'PAES de Invierno' : 'PAES Regular';
    return `Fuente: DEMRE, Universidad de Chile — ${examen} ${row.proceso}, pregunta N°${row.numero} (selección oficial publicada): <${row.pagina_url}>`;
  }
  return `Fuente: ${row.fuente_nombre} — ${row.examen}, pregunta N°${row.numero}: <${row.pagina_url}>`;
}
function fuenteLineaPauta(row) {
  row = { ...row, pagina_url: fixPsuUrl(row.pagina_url) };
  if (row.fuente_nombre === 'DEMRE') {
    return `Pauta: clavijero oficial DEMRE, Universidad de Chile — <${row.pagina_url}>`;
  }
  return `Pauta: solucionario oficial de ${row.fuente_nombre} — <${row.pagina_url}>`;
}

async function postNextChallenge(client) {
  const manualQueue = loadQueue();
  const bankQueue = loadBankQueue();
  const bancoEstado = loadBancoEstado();
  const state = await loadState();

  if (manualQueue.length === 0 && bankQueue.length === 0) {
    console.log('No hay desafios en cola (queue.csv ni bank_queue.csv).');
    return;
  }

  const channel = await client.channels.fetch(process.env.CHANNEL_ID);
  const useBank = manualQueue.length === 0;
  let answer, alternativesCount, attachment = null, captionLines = [], fuentePauta = null, threadName = null;
  // La fila del banco que sale hoy: se guarda acá porque el registro de publicados
  // se escribe al final, cuando la publicación ya salió, y `row` vive dentro del
  // bloque del banco. Sin esto el registro quedaba fuera de alcance y el proceso
  // moría después de publicar (15/12).
  let filaDelBanco = null;

  if (useBank) {
    // Orden sorteado una sola vez + registro de ids ya publicados: la pregunta es
    // la primera del orden que no salió todavía, así que no se repite ninguna.
    asegurarOrdenBanco(bankQueue, bancoEstado);
    const idElegido = siguientePendiente(bancoEstado.orden, bancoEstado.publicados, bankQueue.map((r) => r.id));
    const row = idElegido ? bankQueue.find((r) => r.id === idElegido) : null;
    if (!row) {
      console.log(`Banco agotado: las ${bancoEstado.publicados.length} preguntas del banco ya se publicaron. Agrega preguntas nuevas a bank_queue_*.csv.`);
      return;
    }
    console.log(`banco: sale ${row.id} (${row.materia}, ${row.examen}, pregunta N°${row.numero}); publicadas hasta hoy: ${bancoEstado.publicados.length}`);
    filaDelBanco = row;
    answer = row.respuesta.toUpperCase();
    alternativesCount = Math.min(Math.max(parseInt(row.alternativas, 10) || 4, 2), 5);
    const materia = MATERIA_LABELS[row.materia] || row.materia;
    captionLines.push(`📚 **Desafío del día — ${materia}**`);
    captionLines.push(fuenteLineaDesafio(row));
    fuentePauta = fuenteLineaPauta(row);
    threadName = `Debate - Desafío del ${new Date().toLocaleDateString('es-CL')}`;

    // Recortar la imagen de la pregunta desde el PDF fuente
    try {
      const outPath = `/tmp/desafio-${Date.now()}.png`;
      execFileSync('python3', ['bank_crop.py', JSON.stringify(row), outPath], { stdio: 'inherit', timeout: 180000 });
      attachment = new AttachmentBuilder(fs.readFileSync(outPath), { name: 'desafio.png' });
      fs.unlinkSync(outPath);
    } catch (err) {
      console.error(`Fallo el recorte de ${row.id}; se publica en modo enlace:`, err.message);
      captionLines.push(`⚠️ No se pudo adjuntar la imagen hoy. La pregunta N°${row.numero} está en el documento original: <${row.doc_url}>`);
    }
  } else {
    const next = manualQueue[0];
    answer = next.answer;
    alternativesCount = 4;
    try {
      const imageResponse = await fetch(next.image);
      if (!imageResponse.ok) throw new Error(`status ${imageResponse.status}`);
      const imageBuffer = Buffer.from(await imageResponse.arrayBuffer());
      const extension = (next.image.split('.').pop() || 'png').split('?')[0];
      attachment = new AttachmentBuilder(imageBuffer, { name: `desafio.${extension}` });
    } catch (err) {
      console.error(`No se pudo descargar la imagen ${next.image}: ${err.message}. Se descarta.`);
      saveQueue(manualQueue.slice(1));
      return;
    }
    threadName = `Debate - Desafío del ${new Date().toLocaleDateString('es-CL')}`;
  }

  // 1) Mensaje con la imagen (y la cita de la fuente si es del banco)
  const sendPayload = {};
  if (captionLines.length) sendPayload.content = captionLines.join('\n');
  if (attachment) sendPayload.files = [attachment];
  await channel.send(sendPayload);

  // 2) Encuesta nativa
  const durationHours = Number(process.env.POLL_DURATION_HOURS || 12);
  const pollMessage = await channel.send({
    poll: {
      question: { text: '¿Cuál es la alternativa correcta?' },
      answers: ANSWER_LABELS.slice(0, alternativesCount).map((label) => ({ text: label })),
      duration: durationHours,
      allowMultiselect: false,
      layoutType: PollLayoutType.Default,
    },
  });

  // 3) (el ranking ahora se activa con el rol Ranking; ya no hace falta la reaccion)

  // 4) Hilo de debate enlazado a la encuesta
  const thread = await pollMessage.startThread({
    name: threadName,
    autoArchiveDuration: 1440,
    reason: 'Hilo de discusión del desafío diario',
  });
  let threadCreatedMessage = null;
  for (let intento = 0; intento < 10 && !threadCreatedMessage; intento++) {
    await new Promise((r) => setTimeout(r, 2000));
    const recent = await channel.messages.fetch({ limit: 15 });
    threadCreatedMessage = recent.find((m) => m.type === MessageType.ThreadCreated && m.id !== pollMessage.id);
  }
  if (threadCreatedMessage) await threadCreatedMessage.delete();

  // 5) Guardar estado y avanzar la cola correspondiente
  state.pending = {
    messageId: pollMessage.id,
    channelId: channel.id,
    threadId: thread.id,
    answer,
    fuenteLinea: fuentePauta,
  };
  await saveState(state);
  // El banco no se recorta: queda entero y el registro de publicados es el que
  // marca qué salió. La cola manual sí avanza, como antes.
  if (useBank && filaDelBanco) {
    bancoEstado.publicados = [...bancoEstado.publicados, filaDelBanco.id];
    saveBancoEstado(bancoEstado);
  } else saveQueue(manualQueue.slice(1));

  console.log(`Desafio publicado. Estado guardado en el almacen privado (${alternativesCount} alternativas)`);
}

// ---------- modo auto: se auto-repara (publica si falta el de hoy, revela si toca) ----------
function snowflakeMs(id) { return Number((BigInt(id) >> 22n) + 1420070400000n); }
function chileParts(ms) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const o = {};
  for (const p of f.formatToParts(new Date(ms))) o[p.type] = p.value;
  return { day: o.year + '-' + o.month + '-' + o.day, minutes: Number(o.hour) * 60 + Number(o.minute) };
}
// ---------- ranking semanal (domingo a domingo) para el resumen de #anuncios de PAES X ----------
// La base de cada domingo vive en el almacen privado (store.data.semana). El unico archivo publico
// es ranking_semanal.json: nombre y puntos de la semana, sin ids ni nada mas.
const SEMANA_FILE = path.join(__dirname, 'ranking_semanal.json');
const TOP_SEMANA = 10; // el archivo publico lleva solo el Top 10 (nombre y puntos), nada mas
function fechaChileISO(ms = Date.now()) { return chileParts(ms).day; }
function sumarDias(fecha, n) {
  const d = new Date(fecha + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function domingoEnCurso(ms = Date.now()) {
  const hoy = fechaChileISO(ms);
  return sumarDias(hoy, -new Date(hoy + 'T12:00:00Z').getUTCDay());
}
function rankingDeLaSemana(store, base) {
  const out = [];
  for (const [id, r] of Object.entries(store.data.users || {})) {
    const puntos = (Number(r.a) || 0) - (Number(base && base[id]) || 0);
    if (puntos > 0) out.push({ nombre: String(r.u || '').trim() || 'Anonimo', puntos });
  }
  return out.sort((a, b) => b.puntos - a.puntos || a.nombre.localeCompare(b.nombre, 'es'));
}
// Cierra la semana que termino (escribe el JSON) y abre la nueva con la base de hoy.
// Con soloVista no escribe nada: sirve para probar el calculo desde el log.
async function semanaTick({ soloVista = false } = {}) {
  const store = await loadStore();
  if (!store.enabled) { console.log('semana: sin almacen privado, no hay ranking semanal'); return null; }
  const domingo = domingoEnCurso();
  const sem = store.data.semana;
  if (!sem) {
    // Primera vez: la base se toma recien el domingo, para no publicar una semana a medias.
    if (fechaChileISO() !== domingo) {
      console.log('semana: sin base previa; la primera base se toma el domingo ' + sumarDias(domingo, 7) + ' y esa semana se publica el ' + sumarDias(domingo, 14));
      return { domingo, publicado: null };
    }
  } else if (sem.inicio === domingo) {
    console.log('semana: la base ya es la del domingo ' + domingo);
    return { domingo, publicado: null };
  }
  let publicado = null;
  if (sem && sem.inicio === sumarDias(domingo, -7)) {
    const lista = rankingDeLaSemana(store, sem.base);
    const top = lista.slice(0, TOP_SEMANA);
    publicado = top;
    if (!soloVista) {
      fs.writeFileSync(SEMANA_FILE, JSON.stringify(top, null, 2) + '\n');
      console.log('semana: publicado ranking_semanal.json con el Top ' + top.length + ' de ' + lista.length + ' personas (' + sem.inicio + ' a ' + sumarDias(domingo, -1) + ')');
    } else {
      console.log('semana (vista): la semana ' + sem.inicio + ' a ' + sumarDias(domingo, -1) + ' tendria ' + lista.length + ' personas');
    }
  } else if (sem) {
    console.log('semana: la base anterior (' + sem.inicio + ') no cubre una semana completa; no se publica y se reinicia en ' + domingo);
  }
  const base = {};
  for (const [id, r] of Object.entries(store.data.users || {})) base[id] = Number(r.a) || 0;
  if (!soloVista) {
    store.data.semana = { inicio: domingo, base };
    await saveStore(store);
    console.log('semana: base del domingo ' + domingo + ' guardada para ' + Object.keys(base).length + ' personas');
  }
  return { domingo, publicado };
}

async function autoRun(client) {
  const now = Date.now();
  const state = await loadState();
  if (state.pending) {
    const edadH = (now - snowflakeMs(state.pending.messageId)) / 3600000;
    if (edadH >= 11.5) {
      console.log('auto: revelando la respuesta pendiente (publicada hace ' + edadH.toFixed(1) + ' h)');
      await revealPreviousAnswer(client, state);
    } else {
      console.log('auto: hay un desafio pendiente dentro de su plazo (' + edadH.toFixed(1) + ' h)');
    }
  }
  const hoy = chileParts(now);
  if (hoy.minutes >= 8 * 60 + 7) {
    const channel = await client.channels.fetch(process.env.CHANNEL_ID);
    const msgs = await channel.messages.fetch({ limit: 50 });
    const ultimo = msgs.filter((m) => m.author.id === client.user.id && m.poll).first();
    const yaHoy = ultimo && chileParts(ultimo.createdTimestamp).day === hoy.day;
    if (yaHoy) console.log('auto: ya se publico el desafio de hoy');
    else if ((await loadState()).pending) console.log('auto: aun hay un desafio pendiente; no se publica otro');
    else { console.log('auto: falta el desafio de hoy; publicando'); await postNextChallenge(client); }
  } else {
    console.log('auto: aun no es hora de publicar (antes de las 08:07 de Chile)');
  }
  try { await semanaTick(); } catch (e) { console.error('semana: fallo (no critico):', e.message || e); }
  try { await sweepMiembro(); } catch (e) { console.error('auto: rolesweep fallo (no critico):', e); }
}

// ---------- rol base "Miembro" (todos los humanos); sin pings, sin permisos ----------
const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));
async function restJSON(pathSuffix, method = 'GET', body, reason) {
  for (let intento = 0; intento < 4; intento++) {
    const headers = { Authorization: `Bot ${process.env.DISCORD_TOKEN}` };
    if (body) headers['Content-Type'] = 'application/json';
    if (reason) headers['X-Audit-Log-Reason'] = encodeURIComponent(reason);
    const res = await fetch(`https://discord.com/api/v10${pathSuffix}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
    if (res.status === 429) { const j = await res.json().catch(() => ({})); await sleepMs(((j.retry_after || 1) + 0.2) * 1000); continue; }
    if (res.status === 204) return { status: 204 };
    const text = await res.text();
    let data = null; try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data };
  }
  return { status: 429, data: null };
}
async function guildIdDe(channelId) {
  const r = await restJSON(`/channels/${channelId}`);
  if (r.status !== 200) throw new Error(`no se pudo leer el canal ${channelId}: ${r.status}`);
  return r.data.guild_id;
}
// Cuenta y asigna el rol Miembro. Solo imprime numeros (los logs de Actions son publicos).
async function sweepMiembro({ dryRun = false } = {}) {
  const guildId = await guildIdDe(process.env.CHANNEL_ID);
  const roles = await restJSON(`/guilds/${guildId}/roles`);
  if (roles.status !== 200) throw new Error(`roles: ${roles.status}`);
  const miembro = roles.data.find((r) => r.name === 'Miembro');
  if (!miembro) throw new Error('No existe el rol Miembro');
  const yo = await restJSON(`/guilds/${guildId}/members/@me`);
  const misRoles = yo.status === 200 ? roles.data.filter((r) => yo.data.roles.includes(r.id)) : [];
  const perms = misRoles.reduce((a, r) => a | BigInt(r.permissions), 0n);
  const puedeRoles = Boolean(perms & 0x10000000n) || Boolean(perms & 0x8n);
  const miPos = Math.max(0, ...misRoles.map((r) => r.position));
  console.log(`bot: manage_roles=${puedeRoles} posicion=${miPos} posicion_miembro=${miembro.position}`);
  let after = '0'; const miembros = [];
  for (;;) {
    const r = await restJSON(`/guilds/${guildId}/members?limit=1000&after=${after}`);
    if (r.status !== 200) throw new Error(`listar miembros: ${r.status} (falta el intent de Server Members?)`);
    if (!r.data.length) break;
    miembros.push(...r.data);
    after = r.data[r.data.length - 1].user.id;
    if (r.data.length < 1000) break;
  }
  const humanos = miembros.filter((m) => !m.user.bot);
  const sinRol = humanos.filter((m) => m.roles.length === 0);
  const sinMiembro = humanos.filter((m) => !m.roles.includes(miembro.id));
  console.log(`miembros=${miembros.length} humanos=${humanos.length} sin_ningun_rol=${sinRol.length} sin_rol_Miembro=${sinMiembro.length}`);
  if (dryRun) return { total: humanos.length, sinRol: sinRol.length, sinMiembro: sinMiembro.length, asignados: 0, fallos: 0 };
  let asignados = 0, fallos = 0;
  for (const m of sinMiembro) {
    const r = await restJSON(`/guilds/${guildId}/members/${m.user.id}/roles/${miembro.id}`, 'PUT', undefined, 'Rol base Miembro');
    if (r.status === 204) asignados++; else fallos++;
    await sleepMs(350);
  }
  console.log(`rolesweep: asignados=${asignados} fallos=${fallos}`);
  return { total: humanos.length, sinRol: sinRol.length, sinMiembro: sinMiembro.length, asignados, fallos };
}

// ---------- arranque ----------
const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages] });

client.once('ready', async () => {
  console.log(`Bot conectado como ${client.user.tag}`);
  const mode = (process.env.MODE || 'publish').toLowerCase();
  try {
    if (mode === 'rolecheck') {
      await sweepMiembro({ dryRun: true });
    } else if (mode === 'semanapreview') {
      const st = await loadStore();
      if (!st.enabled) throw new Error('semanapreview: sin RANKING_STORE_CHANNEL_ID');
      const domingo = domingoEnCurso();
      const base = (st.data.semana && st.data.semana.base) || {};
      const lista = rankingDeLaSemana(st, base);
      console.log('semana preview: domingo en curso ' + domingo + ', base ' + ((st.data.semana && st.data.semana.inicio) || 'ninguna') + ', personas en el almacen ' + Object.keys(st.data.users || {}).length + ', con puntos esta semana ' + lista.length);
      const muestra = lista.slice(0, 3).map((x) => ({ nombre: x.nombre.slice(0, 1) + '***(' + x.nombre.length + ')', puntos: x.puntos }));
      const inicioVista = (st.data.semana && st.data.semana.inicio) || domingo;
      console.log('semana preview: semana ' + inicioVista + ' a ' + sumarDias(inicioVista, 6) + ', se publicaria el Top ' + Math.min(TOP_SEMANA, lista.length) + ' de ' + lista.length + ': ' + JSON.stringify(muestra));
      const ordenado = lista.every((x, i) => i === 0 || lista[i - 1].puntos >= x.puntos);
      console.log('semana preview: orden descendente ok=' + ordenado + ', maximo=' + (lista[0] ? lista[0].puntos : 0) + ', minimo=' + (lista.length ? lista[lista.length - 1].puntos : 0));
    } else if (mode === 'rolesweep') {
      await sweepMiembro();
    } else if (mode === 'fixlink') {
      const ch = process.env.CHANNEL_ID;
      const msgs = await discordREST(`/channels/${ch}/messages?limit=30`);
      let n = 0;
      for (const m of msgs) {
        if (m.author && m.author.id === client.user.id && /psulibros\.cl/.test(m.content || '')) {
          const nuevo = m.content.replace(/https?:\/\/(www\.)?psulibros\.cl\/?/g, PSU_LIBROS_ENSAYO1_URL);
          const res = await fetch(`https://discord.com/api/v10/channels/${ch}/messages/${m.id}`, { method: 'PATCH', headers: { ...botHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ content: nuevo }) });
          if (!res.ok) throw new Error(`fixlink PATCH ${res.status}`);
          n++;
        }
      }
      console.log(`fixlink: ${n} mensaje(s) corregidos`);
    } else if (mode === 'fixrank') {
      const pin = await getRankingMessage();
      if (!pin || !pin.author || pin.author.id !== client.user.id) throw new Error('el mensaje fijado no es del bot');
      const txt = '🏆 **Ranking de PAES X**\nCada desafío que aciertas suma 1 punto. Cuenta todo el que vota en <#1531136613885673533>, no hay que inscribirse. Es acumulado, sin reinicio. Aquí se publica la tabla después de cada respuesta.';
      const res = await fetch(`https://discord.com/api/v10/channels/${RANKING_CHANNEL_ID}/messages/${pin.id}`, { method: 'PATCH', headers: { ...botHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ content: txt }) });
      if (!res.ok) throw new Error(`fixrank PATCH ${res.status}`);
      console.log('fixrank: mensaje fijado actualizado');
    } else if (mode === 'ranktest') {
      const orig = await loadStore();
      if (!orig.enabled) throw new Error('RANKING_STORE_CHANNEL_ID no configurado');
      const t = JSON.parse(JSON.stringify(orig));
      t.data.users['0'] = { u: 'prueba', a: 1 };
      await saveStore(t);
      const back = await loadStore();
      if (!back.data.users['0']) throw new Error('ranktest: no se leyo lo escrito');
      await saveStore(orig);
      const fin = await loadStore();
      if (fin.data.users['0']) throw new Error('ranktest: no se restauro');
      console.log('ranktest OK: lectura/escritura/restauracion del almacen privado');
    } else if (mode === 'rankbackfill' || mode === 'rankpreview' || mode === 'rankpublish') {
      const store = await loadStore();
      if (!store.enabled) throw new Error('RANKING_STORE_CHANNEL_ID no configurado');
      if (mode === 'rankbackfill') {
        const ch = process.env.CHANNEL_ID, mid = '1579080526831288342';
        if ((store.data.done || []).includes('2026-12-06')) {
          console.log('rankbackfill: ya aplicado');
        } else {
          const guildId = await guildIdDe(ch);
          for (const aid of [1, 2, 3, 4]) {
            const rr = await fetch(`https://discord.com/api/v10/channels/${ch}/polls/${mid}/answers/${aid}?limit=100`, { headers: botHeaders() });
            let n = -1; try { n = ((await rr.json()).users || []).length; } catch {}
            console.log(`depuracion respuesta ${aid}: status ${rr.status} votantes ${n}`);
          }
          const ids = await pollVoterIds(ch, mid, 2);
          for (const id of ids) {
            const r = store.data.users[id] || (store.data.users[id] = { u: '', a: 0 });
            r.u = await nombreVisible(guildId, id);
            r.a++;
          }
          const msg = await discordREST(`/channels/${ch}/messages/${mid}`);
          const counts = (msg && msg.poll && msg.poll.results && msg.poll.results.answer_counts) || [];
          const tot = counts.reduce((a, c) => a + c.count, 0);
          const ok = (counts.find((c) => c.id === 2) || { count: 0 }).count;
          const ag = store.data.agg || (store.data.agg = { dias: 0, votos: 0, aciertos: 0 });
          ag.dias++; ag.votos += tot; ag.aciertos += ok;
          store.data.done = [...(store.data.done || []), '2026-12-06'];
          await saveStore(store);
          console.log(`rankbackfill: votantes correctos=${ids.length} votos=${tot}`);
        }
      }
      if (mode === 'rankpublish') {
        await updateRankingPin(store);
      } else {
        const hp = { ...botHeaders(), 'Content-Type': 'application/json' };
        const tops = Object.values(store.data.users).filter((x) => x.a > 0).sort((x, y) => y.a - x.a).slice(0, 5).map((x) => ({ username: x.u, aciertos: x.a }));
        const demo = buildRevealEmbed({ answer: 'B', aggregate: { byLetter: { A: 0, B: 3, C: 0, D: 0 }, total: 3, correctCount: 3 }, names: Object.values(store.data.users).map((x) => x.u), top: tops, fuente: 'Pauta: solucionario oficial de PSU Libros — https://psulibros.com/producto/1er-ensayo-nacional-digital/' });
        const f1 = await fetch(`https://discord.com/api/v10/channels/${STORE_CHANNEL_ID}/messages`, { method: 'POST', headers: hp, body: JSON.stringify({ content: 'VISTA PREVIA privada: ranking fijo', embeds: [embedRanking(store)], allowed_mentions: { parse: [] } }) });
        const f2 = await fetch(`https://discord.com/api/v10/channels/${STORE_CHANNEL_ID}/messages`, { method: 'POST', headers: hp, body: JSON.stringify({ content: 'VISTA PREVIA privada: reveal (datos reales del 6 dic)', embeds: [demo], allowed_mentions: { parse: [] } }) });
        console.log('preview POST ' + f1.status + ' ' + f2.status);
        console.log('rankpreview POST ' + f.status);
      }
    } else if (mode === 'auto') {
        await autoRun(client);
      } else if (mode === 'reveal') {
      const state = await loadState();
      await revealPreviousAnswer(client, state);
    } else {
      await postNextChallenge(client);
    }
    console.log(`Modo "${mode}" completado con exito.`);
  } catch (err) {
    console.error(`Error en modo "${mode}":`, err);
    process.exitCode = 1;
  } finally {
    client.destroy();
    process.exit(process.exitCode ?? 0);
  }
});

client.login(process.env.DISCORD_TOKEN);
