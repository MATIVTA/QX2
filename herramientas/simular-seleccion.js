#!/usr/bin/env node
'use strict';
// Simulación en seco de la selección del desafío diario: muestra las próximas
// preguntas que publicaría el bot, sin publicar ni escribir nada.
//
//   node herramientas/simular-seleccion.js [cuántas]
//
// Lee el mismo banco y el mismo orden que usa el bot (banco.js, seleccion.js,
// banco_estado.json), así que lo que imprime es lo que va a salir.
const fs = require('fs');
const path = require('path');
const { loadBankQueue } = require('../banco');
const { siguientePendiente } = require('../seleccion');

const CUANTAS = Number(process.argv[2] || 10);
const RAIZ = path.join(__dirname, '..');

const estado = JSON.parse(fs.readFileSync(path.join(RAIZ, 'banco_estado.json'), 'utf8'));
const banco = loadBankQueue();
const porId = new Map(banco.map((r) => [r.id, r]));
const disponibles = [...porId.keys()];

const publicados = [...(estado.publicados || [])];
const yaPublicadas = publicados.length;
const filas = [];
for (let i = 0; i < CUANTAS; i++) {
  const id = siguientePendiente(estado.orden, publicados, disponibles);
  if (!id) break;
  publicados.push(id);
  filas.push(porId.get(id));
}

console.log(`Preguntas en el banco: ${banco.length}. Ya publicadas: ${yaPublicadas}. Sin publicar: ${banco.length - yaPublicadas}.`);
console.log('');
console.log('  #  id                                            materia             examen                 N°');
for (const [i, r] of filas.entries()) {
  console.log(
    `  ${String(i + 1).padStart(2)}  ${r.id.padEnd(45)} ${String(r.materia).padEnd(19)} ${String(r.examen).padEnd(22)} ${r.numero}`,
  );
}

// Controles que se pueden ver de un vistazo.
const materias = filas.map((r) => r.materia);
const seguidas = materias.filter((m, i) => i > 0 && m === materias[i - 1]).length;
const numeros = filas.map((r) => Number(r.numero));
const distintos = new Set(materias).size;
console.log('');
console.log(`Materias distintas en estas ${filas.length}: ${distintos}. Dos de la misma materia seguidas: ${seguidas}.`);
console.log(`Preguntas N°1 en estas ${filas.length}: ${numeros.filter((n) => n === 1).length}. Números distintos: ${new Set(numeros).size} (${[...new Set(numeros)].sort((a, b) => a - b).join(', ')}).`);
console.log(`Repetidas dentro de la lista: ${filas.length - new Set(filas.map((r) => r.id)).size}.`);
