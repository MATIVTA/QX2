// Tareas internas del servidor PAES X. Solo imprime conteos agregados (los logs de Actions son publicos): nada de nombres, ids ni mensajes.
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const API = 'https://discord.com/api/v10';
const H = { Authorization: `Bot ${process.env.DISCORD_TOKEN}`, 'Content-Type': 'application/json' };
const GUILD = '1520940076614553650';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function rest(p, method = 'GET', body) {
  for (let i = 0; i < 6; i++) {
    const r = await fetch(API + p, { method, headers: H, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 429) { const j = await r.json().catch(() => ({})); await sleep(((j.retry_after || 1) + 0.3) * 1000); continue; }
    const data = r.status === 204 ? null : await r.json().catch(() => null);
    return { status: r.status, data };
  }
  return { status: 429, data: null };
}
async function todosMiembros() {
  let after = '0'; const out = [];
  for (;;) {
    const r = await rest(`/guilds/${GUILD}/members?limit=1000&after=${after}`);
    if (r.status !== 200) throw new Error('listar miembros: ' + r.status);
    if (!r.data.length) break;
    out.push(...r.data); after = r.data[r.data.length - 1].user.id;
    if (r.data.length < 1000) break;
  }
  return out;
}
const limpio = (n) => n.replace(/[^\p{L}\p{N} ()]/gu, '').trim().toLowerCase();
async function roles(aplicar) {
  const rr = await rest(`/guilds/${GUILD}/roles`);
  if (rr.status !== 200) throw new Error('roles ' + rr.status);
  const por = (re) => rr.data.find((r) => re.test(limpio(r.name)));
  const R = { E: por(/^egresado paes/), c4: por(/^4to medio/), c3: por(/^3ro medio/), c2: por(/^2do medio/), c1: por(/^1ro medio/) };
  for (const k of Object.keys(R)) if (!R[k]) throw new Error('falta rol ' + k);
  const u = await rest('/users/@me'); const yo = await rest(`/guilds/${GUILD}/members/${u.data.id}`);
  const mis = rr.data.filter((r) => yo.data.roles.includes(r.id));
  const miPos = Math.max(...mis.map((r) => r.position));
  const perms = mis.reduce((a, r) => a | BigInt(r.permissions), 0n);
  console.log(`bot manage_roles=${Boolean(perms & 0x10000000n) || Boolean(perms & 0x8n)} pos_bot=${miPos} pos_egresado=${R.E.position} pos_4to=${R.c4.position} pos_1ro=${R.c1.position}`);
  const ms = (await todosMiembros()).filter((m) => !m.user.bot);
  const sig = { [R.c4.id]: R.E.id, [R.c3.id]: R.c4.id, [R.c2.id]: R.c3.id, [R.c1.id]: R.c2.id, [R.E.id]: R.E.id };
  const grades = Object.keys(sig);
  const antes = {}; const trans = { '4to->Egresado': 0, '3ro->4to': 0, '2do->3ro': 0, '1ro->2do': 0 };
  const nombre = { [R.E.id]: 'E', [R.c4.id]: '4', [R.c3.id]: '3', [R.c2.id]: '2', [R.c1.id]: '1' };
  const cambios = [];
  for (const m of ms) {
    const held = m.roles.filter((x) => grades.includes(x));
    if (!held.length) continue;
    const fin = new Set(held.map((x) => sig[x]));
    const add = [...fin].filter((x) => !m.roles.includes(x));
    const rem = held.filter((x) => !fin.has(x));
    if (held.includes(R.c4.id)) trans['4to->Egresado']++;
    if (held.includes(R.c3.id)) trans['3ro->4to']++;
    if (held.includes(R.c2.id)) trans['2do->3ro']++;
    if (held.includes(R.c1.id)) trans['1ro->2do']++;
    if (add.length || rem.length) cambios.push({ id: m.user.id, add, rem });
  }
  console.log('humanos=' + ms.length, JSON.stringify(trans), 'miembros_con_cambios=' + cambios.length);
  if (!aplicar) { console.log('simulacro: no se cambio nada'); return; }
  let ok = 0, fallos = 0, codigos = {};
  for (const c of cambios) {
    let bien = true;
    for (const a of c.add) { const r = await rest(`/guilds/${GUILD}/members/${c.id}/roles/${a}`, 'PUT'); if (r.status !== 204) { bien = false; codigos[r.status] = (codigos[r.status] || 0) + 1; } await sleep(300); }
    if (bien) for (const d of c.rem) { const r = await rest(`/guilds/${GUILD}/members/${c.id}/roles/${d}`, 'DELETE'); if (r.status !== 204) { bien = false; codigos[r.status] = (codigos[r.status] || 0) + 1; } await sleep(300); }
    if (bien) ok++; else fallos++;
  }
  console.log(`aplicado: ok=${ok} fallos=${fallos} codigos=${JSON.stringify(codigos)}`);
}
async function stats(dias) {
  const rr = await rest(`/guilds/${GUILD}/roles`);
  const por = (re) => rr.data.find((r) => re.test(limpio(r.name)));
  const nivel = [['Egresado', por(/^egresado paes/)], ['4to Medio', por(/^4to medio/)], ['3ro Medio', por(/^3ro medio/)], ['2do Medio', por(/^2do medio/)], ['1ro Medio', por(/^1ro medio/)], ['Basica', por(/^ensenanza basica|^enseñanza básica/)]].filter((x) => x[1]);
  const ms = (await todosMiembros()).filter((m) => !m.user.bot);
  const grupo = (m) => { for (const [n, r] of nivel) if (m.roles.includes(r.id)) return n; return 'Sin nivel'; };
  const gDe = {}; const tam = {};
  for (const m of ms) { const g = grupo(m); gDe[m.user.id] = g; tam[g] = (tam[g] || 0) + 1; }
  const ch = await rest(`/guilds/${GUILD}/channels`);
  const th = await rest(`/guilds/${GUILD}/threads/active`);
  const lista = ch.data.filter((c) => c.type === 0 || c.type === 5).map((c) => ({ id: c.id, name: c.name, tipo: 'texto' }));
  if (th.status === 200) for (const t of th.data.threads || []) lista.push({ id: t.id, name: t.name, tipo: 'hilo' });
  const desde = Date.now() - dias * 86400000;
  const porCanal = {}, porGrupo = {}, hora = Array(24).fill(0), dia = Array(7).fill(0), porSemana = {};
  const activos = new Set(); const totalAut = {};
  let ilegibles = 0;
  for (const c of lista) {
    let before; let n = 0; const aut = new Set(); let cont = true;
    while (cont) {
      const r = await rest(`/channels/${c.id}/messages?limit=100` + (before ? `&before=${before}` : ''));
      if (r.status !== 200) { if (!n) ilegibles++; break; }
      if (!r.data.length) break;
      for (const m of r.data) {
        const t = new Date(m.timestamp).getTime();
        if (t < desde) { cont = false; break; }
        if (m.author.bot || m.webhook_id) continue;
        n++; aut.add(m.author.id); activos.add(m.author.id);
        const g = gDe[m.author.id] || 'Ya no esta o sin datos';
        porGrupo[g] = porGrupo[g] || { mensajes: 0, personas: new Set() }; porGrupo[g].mensajes++; porGrupo[g].personas.add(m.author.id);
        const loc = new Date(t - 3 * 3600000); hora[loc.getUTCHours()]++; dia[loc.getUTCDay()]++;
        const wk = new Date(loc.getTime() - loc.getUTCDay() * 86400000).toISOString().slice(0, 10); porSemana[wk] = (porSemana[wk] || 0) + 1;
        totalAut[m.author.id] = (totalAut[m.author.id] || 0) + 1;
      }
      before = r.data[r.data.length - 1].id; if (r.data.length < 100) break; await sleep(150);
    }
    if (n) porCanal[c.name + (c.tipo === 'hilo' ? ' (hilo)' : '')] = { mensajes: n, personas: aut.size };
    await sleep(100);
  }
  console.log('ventana_dias=' + dias + ' miembros_humanos=' + ms.length + ' canales_revisados=' + lista.length + ' sin_acceso=' + ilegibles);
  console.log('miembros_por_nivel=' + JSON.stringify(tam));
  console.log('personas_activas=' + activos.size + ' (' + Math.round(100 * activos.size / ms.length) + '% de los miembros)');
  const v = Object.values(totalAut).sort((a, b) => b - a); const tot = v.reduce((a, b) => a + b, 0);
  console.log('mensajes_total=' + tot + ' top1pct_aporta=' + Math.round(100 * v.slice(0, Math.max(1, Math.round(v.length * 0.1))).reduce((a, b) => a + b, 0) / Math.max(1, tot)) + '%_(top10%_de_activos) personas_con_1_solo_mensaje=' + v.filter((x) => x === 1).length);
  const g = {}; for (const [k, x] of Object.entries(porGrupo)) g[k] = { mensajes: x.mensajes, personas: x.personas.size, de_miembros: tam[k] || null };
  console.log('por_nivel=' + JSON.stringify(g));
  console.log('por_canal=' + JSON.stringify(Object.entries(porCanal).sort((a, b) => b[1].mensajes - a[1].mensajes)));
  console.log('canales_sin_mensajes=' + JSON.stringify(lista.filter((c) => !porCanal[c.name + (c.tipo === 'hilo' ? ' (hilo)' : '')]).map((c) => c.name)));
  console.log('por_hora_UTC-3=' + JSON.stringify(hora));
  console.log('por_dia_(dom..sab)=' + JSON.stringify(dia));
  console.log('por_semana=' + JSON.stringify(porSemana));
}
async function publicar(a) {
  const FOOT = 'PAES X \u2022 Tu esfuerzo de hoy es tu cupo de ma\u00f1ana.';
  const body = { allowed_mentions: { parse: [] } };
  if (a.mencion) {
    const rr = await rest(`/guilds/${GUILD}/roles`); const m = rr.data && Array.isArray(rr.data) ? rr.data.find((x) => x.name === 'Miembro') : null;
    if (m) { body.content = `<@&${m.id}>`; body.allowed_mentions = { roles: [m.id] }; }
    console.log('mencion_rol_miembro', m ? 'ok' : 'no encontrado');
  }
  if (a.embed) body.embeds = [{ title: a.embed.title, description: a.embed.description, color: a.embed.color || 8141549, footer: { text: FOOT } }];
  if (a.poll) body.poll = a.poll;
  let r;
  if (a.imagenes && a.imagenes.length && a.embed) {
    const url = a.embed.url || 'https://mativta.github.io/QX2/herramientas/arcade.html';
    body.embeds[0].url = url; body.embeds[0].image = { url: 'attachment://' + a.imagenes[0] };
    for (let i = 1; i < a.imagenes.length; i++) body.embeds.push({ url, image: { url: 'attachment://' + a.imagenes[i] } });
    body.attachments = a.imagenes.map((n, i) => ({ id: i, filename: n }));
    const fd = new FormData(); fd.append('payload_json', JSON.stringify(body));
    a.imagenes.forEach((n, i) => fd.append('files[' + i + ']', new Blob([Buffer.from(fs.readFileSync(path.join(__dirname, 'comunidad-envio', 'img', n + '.b64'), 'utf8'), 'base64')], { type: 'image/jpeg' }), n));
    const resp = await fetch(API + `/channels/${a.canal}/messages`, { method: 'POST', headers: { Authorization: H.Authorization }, body: fd });
    r = { status: resp.status, data: await resp.json().catch(() => null) };
  } else r = await rest(`/channels/${a.canal}/messages`, 'POST', body);
  console.log('publicar', r.status, r.data && r.data.id ? 'id=' + r.data.id : JSON.stringify(r.data).slice(0, 200));
  if (r.status === 200 && true) { await sleep(500); const e = await rest(`/channels/${a.canal}/messages/${r.data.id}/reactions/${encodeURIComponent(a.reaccion || '\u{1F44D}')}/@me`, 'PUT'); console.log('reaccion', e.status); }
}
async function editar(a) {
  const ms = await rest(`/channels/${a.canal}/messages?limit=100`);
  const m = (ms.data || []).find((x) => x.author && x.author.bot && (x.embeds || []).some((e) => e.title === a.titulo));
  if (!m) { console.log('editar: mensaje no encontrado'); return; }
  const e = m.embeds[0];
  const emb = { title: e.title, description: a.descripcion, color: e.color, footer: e.footer ? { text: e.footer.text } : undefined };
  const body = { embeds: [emb], allowed_mentions: { parse: [] } };
  if (a.quitar_botones) body.components = [];
  const r = await rest(`/channels/${a.canal}/messages/${m.id}`, 'PATCH', body);
  console.log('editar', r.status, 'id=' + m.id);
}
async function reaccionar(a) {
  const ms = await rest(`/channels/${a.canal}/messages?limit=100`);
  for (const it of a.items) {
    const m = (ms.data || []).find((x) => x.author && x.author.bot && (x.embeds || []).some((e) => e.title === it.titulo));
    if (!m) { console.log('reaccionar: no encontrado'); continue; }
    const e = await rest(`/channels/${a.canal}/messages/${m.id}/reactions/${encodeURIComponent(it.emoji)}/@me`, 'PUT');
    console.log('reaccionar', e.status, 'id=' + m.id); await sleep(500);
  }
}
(async () => {
  const nuevos = execSync('git diff --name-only --diff-filter=A HEAD~1 HEAD', { encoding: 'utf8' }).split('\n').filter((f) => /^comunidad-envio\/.*\.json$/.test(f));
  for (const f of nuevos) {
    const a = JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8'));
    console.log('tarea', f, a.tarea);
    if (a.tarea === 'roles_simulacro') await roles(false);
    else if (a.tarea === 'roles_aplicar') await roles(true);
    else if (a.tarea === 'stats') await stats(a.dias || 60);
    else if (a.tarea === 'publicar') await publicar(a);
    else if (a.tarea === 'editar') await editar(a);
    else if (a.tarea === 'reaccionar') await reaccionar(a);
    else console.log('tarea desconocida');
  }
})().catch((e) => { console.log('error:', e.message); process.exit(1); });


