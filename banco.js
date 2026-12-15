'use strict';
// Banco de preguntas del desafío diario: lectura y escritura de bank_queue_NNN.csv.
//
// Vive aparte de index.js porque lo usan los dos lados: el bot al publicar y la
// simulación en seco (herramientas/simular-seleccion.js), que tiene que leer el
// banco exactamente igual que producción.
const fs = require('fs');
const path = require('path');

const BANK_HEADER = ['id','materia','proceso','examen','numero','alternativas','respuesta','fuente_nombre','doc_url','pagina_url','rects'];
const BANK_CHUNK_COUNT = 28;

// Mini-parser CSV con soporte de comillas (el campo rects lleva JSON con comas)
function parseCSV(text) {
  const rows = [];
  let row = [], field = '', inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

function toCSV(rows) {
  return rows.map((r) => r.map((f) => {
    f = String(f ?? '');
    return /[",\n]/.test(f) ? '"' + f.replace(/"/g, '""') + '"' : f;
  }).join(',')).join('\n') + '\n';
}

// bank_queue_NNN.csv: el banco (DEMRE + fuentes con permiso), dividido en trozos
// para poder editarlo desde la web de GitHub. El orden de publicación no es el
// de estos archivos: lo fija banco_estado.json (ver seleccion.js).
function bankQueueFiles() {
  return fs.readdirSync(__dirname).filter((f) => /^bank_queue_\d+\.csv$/.test(f)).sort();
}

function loadBankQueue() {
  const items = [];
  for (const f of bankQueueFiles()) {
    const rows = parseCSV(fs.readFileSync(path.join(__dirname, f), 'utf8'));
    if (rows.length < 2) continue;
    const header = rows[0];
    for (const r of rows.slice(1)) {
      if (r.length !== header.length) continue;
      const obj = {};
      header.forEach((h, i) => { obj[h] = r[i]; });
      items.push(obj);
    }
  }
  return items;
}

function saveBankQueue(items) {
  const perChunk = Math.max(1, Math.ceil(Math.max(items.length, 1) / BANK_CHUNK_COUNT));
  for (let c = 0; c < BANK_CHUNK_COUNT; c++) {
    const slice = items.slice(c * perChunk, (c + 1) * perChunk);
    const fname = path.join(__dirname, `bank_queue_${String(c + 1).padStart(3, '0')}.csv`);
    fs.writeFileSync(fname, toCSV([BANK_HEADER, ...slice.map((i) => BANK_HEADER.map((h) => i[h]))]));
  }
}

module.exports = { BANK_HEADER, BANK_CHUNK_COUNT, parseCSV, toCSV, bankQueueFiles, loadBankQueue, saveBankQueue };
