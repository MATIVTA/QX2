'use strict';
// Cómo se elige la pregunta del desafío diario.
//
// El orden se sortea UNA sola vez y queda guardado en banco_estado.json: así el
// desafío sale al azar, cada pregunta sale una sola vez y ninguna se repite hasta
// agotar el banco. Antes se tomaba la primera fila de bank_queue_*.csv, que está
// ordenada por nombre de archivo y número de pregunta, y por eso los primeros
// desafíos (6 al 14 de diciembre) salieron todos con la pregunta N°1.

// Fisher-Yates sobre una copia: no toca el arreglo original.
function barajar(items, azar = Math.random) {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

// Reordena para que no salgan dos preguntas de la misma materia seguidas, sin
// cambiar la proporción del banco (una materia con el 22% de las preguntas sale
// cerca del 22% de los días, no la mitad). En cada paso toma la materia que va más
// atrasada respecto de su tamaño original, nunca la última usada; si hay empate,
// prefiere un examen distinto al anterior. No pierde ni agrega preguntas.
function intercalar(items) {
  const porMateria = new Map();
  for (const it of items) {
    const k = it.materia || '';
    if (!porMateria.has(k)) porMateria.set(k, []);
    porMateria.get(k).push(it);
  }
  const total = new Map([...porMateria.entries()].map(([k, l]) => [k, l.length]));
  const out = [];
  let ultimaMateria = null;
  let ultimoExamen = null;
  while (out.length < items.length) {
    const libres = [...porMateria.entries()].filter(([, lista]) => lista.length);
    const distintas = libres.filter(([k]) => k !== ultimaMateria);
    const pool = (distintas.length ? distintas : libres).sort((a, b) => {
      const ra = a[1].length / total.get(a[0]);
      const rb = b[1].length / total.get(b[0]);
      if (rb !== ra) return rb - ra;     // primero la materia más atrasada
      const ea = a[1][0].examen === ultimoExamen ? 1 : 0;
      const eb = b[1][0].examen === ultimoExamen ? 1 : 0;
      if (ea !== eb) return ea - eb;     // después, el examen distinto al anterior
      return b[1].length - a[1].length;
    });
    const [k, lista] = pool[0];
    const it = lista.shift();
    out.push(it);
    ultimaMateria = k;
    ultimoExamen = it.examen || null;
  }
  return out;
}

// Orden definitivo del banco: barajado y después intercalado por materia.
function ordenAleatorio(items, azar = Math.random) {
  return intercalar(barajar(items, azar));
}

// Pone el orden al día cuando el banco cambia: descarta los ids que ya no están
// y agrega al final los nuevos, también al azar. `descartados` son los ids que se
// colapsaron en otro por ser la misma pregunta: no se vuelven a agregar nunca.
// Devuelve { orden, cambio, nuevas }.
function completarOrden(orden, banco, descartados = [], ordenarNuevas = ordenAleatorio) {
  const previo = orden || [];
  const conocidos = new Set(previo.concat(descartados || []));
  const hay = new Set(banco.map((r) => r.id));
  const vigentes = previo.filter((id) => hay.has(id));
  const nuevas = banco.filter((r) => !conocidos.has(r.id));
  const alFinal = nuevas.length ? ordenarNuevas(nuevas).map((r) => r.id) : [];
  return { orden: vigentes.concat(alFinal), cambio: nuevas.length > 0 || vigentes.length !== previo.length, nuevas: nuevas.length };
}

// La próxima pregunta: la primera del orden que todavía no salió. `disponibles`
// son los ids que hoy están en el banco (si el orden trae un id que ya no está,
// se saltea).
function siguientePendiente(orden, publicados, disponibles) {
  const yaSalio = new Set(publicados || []);
  const hay = disponibles ? new Set(disponibles) : null;
  for (const id of orden || []) {
    if (yaSalio.has(id)) continue;
    if (hay && !hay.has(id)) continue;
    return id;
  }
  return null;
}

module.exports = { barajar, intercalar, ordenAleatorio, completarOrden, siguientePendiente };
