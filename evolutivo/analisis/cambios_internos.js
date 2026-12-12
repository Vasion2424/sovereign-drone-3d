'use strict';
/*
 * cambios_internos.js — Parte A de experimento-interno.
 * Cambios internos por pasada frente a modelo/red.json, para el acoplado (red_soberana) y el control.
 *
 *  - ΔW por capa (W1, b1, W2, b2 de las originales; pool aparte): norma L2 y máximo absoluto del cambio,
 *    norma relativa ||Δ||/||W0||, y número de parámetros cambiados (|Δ| > 1e-12).
 *  - Las 10 neuronas originales con más cambio (vector de la neurona: fila de W1, b1 y columna de W2).
 *  - Norma de los pesos del pool: efectiva (solo rutas/nodos vivos) y bruta (todas las entradas guardadas).
 *  - Saturación (|h| > 0,95) y activación media de las ocultas, en dos conjuntos de estados:
 *      on-policy : los estados que vio cada modelo en su propia batería (de cache/eval_*.json).
 *      fijo      : los mismos estados de la batería de red.json (cache/estados_red.json), para comparar
 *                  activaciones con las mismas entradas.
 *  - Histograma de acciones: por batería (media por episodio, como experimento.js) y sobre el conjunto fijo.
 *
 * Salidas: analisis/cambios_internos.json y analisis/cambios_internos.csv (formato largo).
 * Uso: tools/node/node.exe evolutivo/analisis/cambios_internos.js   (después de evaluar_todo.js)
 */
const fs = require('fs');
const path = require('path');
const C = require('./comun.js');

const { NO, NI, NS, N, RED, OFF_B1, OFF_W2, OFF_B2, NPLANO, SAT } = C;
const ACCIONES = ['mantener', 'subir', 'bajar', 'izquierda', 'derecha'];
const BATERIAS = ['original', 'A', 'B', 'C'];

// ---------------------------------------------------------------------------
// Vectores de pesos en el layout de red.json (293) para cada modelo
// ---------------------------------------------------------------------------
// Acoplado: originales (vector de 293 con los valores de las 24 originales; pool excluido) y pool.
function vectoresAcoplado(s) {
  const orig = new Array(NPLANO), pool = { W1: [], b1: [], W2: [] };
  for (let k = 0; k < NO; k++) {
    for (let i = 0; i < NI; i++) orig[k * NI + i] = s.W1[k * NI + i];
    orig[OFF_B1 + k] = s.b1[k];
    for (let j = 0; j < NS; j++) orig[OFF_W2 + j * NO + k] = s.W2[j * N + k];
  }
  for (let j = 0; j < NS; j++) orig[OFF_B2 + j] = s.b2[j];
  for (let k = NO; k < N; k++) {
    for (let i = 0; i < NI; i++) pool.W1.push(s.W1[k * NI + i]);
    pool.b1.push(s.b1[k]);
    for (let j = 0; j < NS; j++) pool.W2.push(s.W2[j * N + k]);
  }
  // Pesos efectivos del pool (nodo vivo y ruta viva), y bruto.
  let normEf = 0, normBruta = 0, nVivosPool = 0, nRutasPool = 0;
  for (let k = NO; k < N; k++) {
    const viva = s.nodeLife[k] > 0;
    if (viva) nVivosPool++;
    for (let i = 0; i < NI; i++) {
      const v = s.W1[k * NI + i];
      normBruta += v * v;
      if (viva && s.lifeIn[k * NI + i] > 0) { normEf += v * v; nRutasPool++; }
    }
    if (viva) normEf += s.b1[k] * s.b1[k];
    normBruta += s.b1[k] * s.b1[k];
    for (let j = 0; j < NS; j++) {
      const v = s.W2[j * N + k];
      normBruta += v * v;
      if (viva && s.lifeOut[j * N + k] > 0) { normEf += v * v; nRutasPool++; }
    }
  }
  return { orig: orig, pool: pool, poolNormEfectiva: Math.sqrt(normEf), poolNormBruta: Math.sqrt(normBruta),
    poolNodosVivos: nVivosPool, poolRutasVivas: nRutasPool };
}

// Control: 293 valores en el mismo layout que red.json.
function vectoresControl(theta) { return { orig: theta.slice(), pool: null }; }

// ---------------------------------------------------------------------------
// Métricas de cambio
// ---------------------------------------------------------------------------
function normaL2(v) { let s = 0; for (const x of v) s += x * x; return Math.sqrt(s); }
function maxAbs(v) { let m = 0; for (const x of v) if (Math.abs(x) > m) m = Math.abs(x); return m; }

// Cambio por capa frente a red.json, usando el layout plano de 293.
function cambioPorCapa(vec, ref) {
  const capas = {
    W1: [0, OFF_B1], b1: [OFF_B1, OFF_W2], W2: [OFF_W2, OFF_B2], b2: [OFF_B2, NPLANO]
  };
  const out = {};
  for (const nombre of Object.keys(capas)) {
    const [a, b] = capas[nombre];
    const d = [], r = [];
    for (let p = a; p < b; p++) { d.push(vec[p] - ref[p]); r.push(ref[p]); }
    const nd = normaL2(d), nr = normaL2(r);
    out[nombre] = {
      parametros: b - a,
      deltaL2: nd,
      deltaMaxAbs: maxAbs(d),
      deltaL2Relativa: nr > 0 ? nd / nr : null,
      parametrosCambiados: d.filter(x => Math.abs(x) > 1e-12).length
    };
  }
  let num = 0, den = 0;
  for (let p = 0; p < NPLANO; p++) { const d = vec[p] - ref[p]; num += d * d; den += ref[p] * ref[p]; }
  out.total = { parametros: NPLANO, deltaL2: Math.sqrt(num), deltaMaxAbs: null,
    deltaL2Relativa: Math.sqrt(num) / Math.sqrt(den), parametrosCambiados: null };
  return out;
}

// Cambio de cada neurona original k: fila W1[k,:], b1[k] y columna W2[:,k].
function neuronasConMasCambio(vec, ref) {
  const filas = [];
  for (let k = 0; k < NO; k++) {
    const d = [];
    for (let i = 0; i < NI; i++) d.push(vec[k * NI + i] - ref[k * NI + i]);
    d.push(vec[OFF_B1 + k] - ref[OFF_B1 + k]);
    for (let j = 0; j < NS; j++) d.push(vec[OFF_W2 + j * NO + k] - ref[OFF_W2 + j * NO + k]);
    filas.push({ neurona: k, deltaL2: normaL2(d), deltaMaxAbs: maxAbs(d), w0L2: normaL2(
      [...Array(NI).keys()].map(i => ref[k * NI + i]).concat([ref[OFF_B1 + k]],
        [...Array(NS).keys()].map(j => ref[OFF_W2 + j * NO + k]))) });
  }
  filas.sort((a, b) => b.deltaL2 - a.deltaL2);
  return filas.slice(0, 10).map((f, idx) => Object.assign({ rango: idx + 1 }, f,
    { deltaL2Relativa: f.w0L2 > 0 ? f.deltaL2 / f.w0L2 : null }));
}

// Activaciones sobre un conjunto de estados (obs[]) para el acoplado o el control.
function activacionesSobre(tipo, s, theta, estados) {
  const salida = { neuronas: [], n: estados.length };
  const hMat = [];
  if (tipo === 'acoplado') {
    const h = new Float64Array(N);
    const vivos = [];
    for (let u = 0; u < N; u++) vivos.push(s.nodeLife[u] > 0);
    for (const obs of estados) {
      C.activacionesAcoplado(s, obs, h);
      hMat.push(Array.from(h));
    }
    salida.unidades = vivos.map((v, u) => ({ u: u, vivo: v }));
    salida.vivos = vivos;
  } else {
    const capas = R.desaplanar(R.normalizarArquitectura({ ocultas: [24] }), theta);
    const h = new Float64Array(NO);
    for (const obs of estados) {
      C.activacionesControl(capas[0], obs, h);
      hMat.push(Array.from(h));
    }
    salida.vivos = new Array(NO).fill(true);
  }
  const agg = resumirActivaciones(hMat, salida.vivos, tipo === 'acoplado' ? 'original' : 'original');
  return { agregado: agg, hMat: hMat, vivos: salida.vivos };
}

const R = C.R;
function resumirActivaciones(hMat, vivos, _) {
  // Separa originales (k<24) y pool (k>=24) cuando corresponde.
  const grupos = { original: [], pool: [] };
  const n = hMat.length;
  let satO = 0, cntO = 0, sumO = 0, sumAbsO = 0, satP = 0, cntP = 0, sumP = 0, sumAbsP = 0;
  for (const h of hMat) {
    for (let u = 0; u < h.length; u++) {
      if (!vivos[u]) continue;
      const a = Math.abs(h[u]);
      if (u < NO) { cntO++; sumO += h[u]; sumAbsO += a; if (a > SAT) satO++; }
      else { cntP++; sumP += h[u]; sumAbsP += a; if (a > SAT) satP++; }
    }
  }
  const out = {
    estados: n,
    originales: { unidades: cntO / Math.max(n, 1), saturacion: cntO ? satO / cntO : null,
      activacionMedia: cntO ? sumO / cntO : null, activacionMediaAbs: cntO ? sumAbsO / cntO : null },
    pool: { unidades: cntP / Math.max(n, 1), saturacion: cntP ? satP / cntP : null,
      activacionMedia: cntP ? sumP / cntP : null, activacionMediaAbs: cntP ? sumAbsP / cntP : null }
  };
  return out;
}

// Histograma de acciones (argmax) sobre un conjunto de estados.

function histogramaEstados(estados, tipo, s, theta) {
  const cuenta = [0, 0, 0, 0, 0];
  if (tipo === 'acoplado') {
    const h = new Float64Array(N);
    for (const obs of estados) cuenta[C.activacionesAcoplado(s, obs, h)]++;
  } else {
    const capas = R.desaplanar(R.normalizarArquitectura({ ocultas: [24] }), theta);
    for (const obs of estados) cuenta[R.argmax(R.inferir(capas, obs))]++;
  }
  return cuenta.map(c => c / estados.length);
}

// ---------------------------------------------------------------------------
// Programa principal
// ---------------------------------------------------------------------------
function main() {
  const estadosRed = C.leerJSON(path.join(C.CACHE, 'estados_red.json')).obs;
  const evalRed = C.leerJSON(path.join(C.CACHE, 'eval_red.json'));
  const refVec = RED.pesos.slice();

  // Modelos a analizar: red.json (P0), acoplado y control de P1..P4.
  const modelos = [{ nombre: 'red', tipo: 'control', pasada: 0, theta: refVec, snap: null }];
  for (let k = 1; k <= 4; k++) {
    const snap = C.snapshotAcoplado(k);
    modelos.push({ nombre: 'acoplado_P' + k, tipo: 'acoplado', pasada: k, snap: snap });
    modelos.push({ nombre: 'control_P' + k, tipo: 'control', pasada: k, theta: C.pesosControl(k) });
  }

  // Comprobación: W0 del snapshot coincide con red.json.
  const maxDifW0 = Math.max(...C.snapshotAcoplado(1).W0.map((v, p) => Math.abs(v - RED.pesos[p])));

  const informe = {
    operacion: 'experimento-interno',
    tarea: 'experimento-interno',
    parte: 'A · cambios internos por pasada',
    referencia: 'modelo/red.json (293 parámetros; layout W1 24×6 | b1 24 | W2 5×24 | b2 5)',
    comprobaciones: { maxDiferenciaW0VsRedJson: maxDifW0, estadosFijos: estadosRed.length,
      notas: 'Estados on-policy de cada modelo: cache/eval_*.json. Estados fijos: los de la batería de red.json.' },
    modelos: {}
  };
  const filas = [];
  const push = (modelo, pasada, seccion, elemento, metrica, valor) => filas.push({ modelo, pasada, seccion, elemento, metrica, valor });

  // Distancia L2 relativa de las originales frente a la del experimento (para cruzar con resultados/).
  for (const m of modelos) {
    const evalM = C.leerJSON(path.join(C.CACHE, 'eval_' + m.nombre + '.json'));
    let vec, pool = null, ef = null;
    if (m.tipo === 'acoplado') {
      ef = vectoresAcoplado(m.snap);
      vec = ef.orig;
      pool = ef;
    } else {
      vec = vectoresControl(m.theta).orig;
    }
    const cambios = cambioPorCapa(vec, refVec);
    const top = neuronasConMasCambio(vec, refVec);
    const bloque = {
      tipo: m.tipo,
      pasada: m.pasada,
      cambioPorCapa: cambios,
      neuronasConMasCambio: top
    };
    if (m.tipo === 'acoplado') {
      bloque.originalesVivas = m.snap.nodeLife.slice(0, NO).filter(v => v > 0).length;
      bloque.poolNodosVivos = pool.poolNodosVivos;
      bloque.poolRutasVivas = pool.poolRutasVivas;
      bloque.poolNormaEfectiva = pool.poolNormEfectiva;
      bloque.poolNormaBruta = pool.poolNormBruta;
      bloque.fase = m.snap.fase;
      bloque.tasaOriginales = [0, 0.1, 0.25, 0.5][m.snap.fase];
      bloque.crecimientos = m.snap.crecimientos;
      bloque.podasOriginales = m.snap.podasOrig;
    }
    // Activaciones on-policy (cache de evaluación) y sobre estados fijos.
    const on = evalM.activaciones;
    const onAgg = resumirOnPolicy(on);
    const fijo = activacionesSobre(m.tipo, m.snap ? m.snap : null, m.theta || null, estadosRed);
    bloque.activacion = { onPolicy: onAgg, estadosFijos: fijo.agregado };
    bloque.histogramaAcciones = {
      bateriasMediaPorEpisodio: {},
      estadosFijosArgmax: histogramaEstados(estadosRed, m.tipo, m.snap || null, m.theta || null)
    };
    for (const t of BATERIAS) bloque.histogramaAcciones.bateriasMediaPorEpisodio[t] = evalM.bateria[t].acciones;
    informe.modelos[m.nombre] = bloque;

    // Filas para CSV (formato largo).
    for (const [capa, c] of Object.entries(cambios)) {
      push(m.nombre, m.pasada, 'cambio_capa', capa, 'deltaL2', c.deltaL2);
      push(m.nombre, m.pasada, 'cambio_capa', capa, 'deltaMaxAbs', c.deltaMaxAbs);
      push(m.nombre, m.pasada, 'cambio_capa', capa, 'deltaL2Relativa', c.deltaL2Relativa);
      push(m.nombre, m.pasada, 'cambio_capa', capa, 'parametrosCambiados', c.parametrosCambiados);
    }
    for (const f of top) {
      push(m.nombre, m.pasada, 'neurona_top10', 'n' + f.neurona, 'rango', f.rango);
      push(m.nombre, m.pasada, 'neurona_top10', 'n' + f.neurona, 'deltaL2', f.deltaL2);
      push(m.nombre, m.pasada, 'neurona_top10', 'n' + f.neurona, 'deltaMaxAbs', f.deltaMaxAbs);
    }
    if (pool) {
      push(m.nombre, m.pasada, 'pool', 'efectiva', 'normaL2', pool.poolNormEfectiva);
      push(m.nombre, m.pasada, 'pool', 'bruta', 'normaL2', pool.poolNormBruta);
      push(m.nombre, m.pasada, 'pool', 'nodos', 'vivos', pool.poolNodosVivos);
    }
    for (const sub of ['original', 'pool']) {
      const a = fijo.agregado[sub === 'original' ? 'originales' : 'pool'];
      push(m.nombre, m.pasada, 'activacion_fijo', sub, 'saturacion', a.saturacion);
      push(m.nombre, m.pasada, 'activacion_fijo', sub, 'activacionMedia', a.activacionMedia);
      push(m.nombre, m.pasada, 'activacion_fijo', sub, 'activacionMediaAbs', a.activacionMediaAbs);
      const b = onAgg[sub === 'original' ? 'originales' : 'pool'];
      push(m.nombre, m.pasada, 'activacion_onpolicy', sub, 'saturacion', b.saturacion);
      push(m.nombre, m.pasada, 'activacion_onpolicy', sub, 'activacionMedia', b.activacionMedia);
    }
    BATERIAS.forEach(t => ACCIONES.forEach((acc, i) => {
      push(m.nombre, m.pasada, 'histograma_bateria', t + ':' + acc, 'fraccion', evalM.bateria[t].acciones[i]);
    }));
    ACCIONES.forEach((acc, i) => push(m.nombre, m.pasada, 'histograma_estados_fijos', acc, 'fraccion', bloque.histogramaAcciones.estadosFijosArgmax[i]));
  }

  // Cruce con resultados/ (distanciaL2Relativa y olvido de la red_soberana del experimento).
  informe.cruceConResultados = {};
  for (let k = 1; k <= 4; k++) {
    const ra = C.leerJSON(path.join(C.RES, 'pasada_' + k + '.json'));
    const rc = C.leerJSON(path.join(C.RES, 'control_pasada_' + k + '.json'));
    informe.cruceConResultados['P' + k] = {
      distanciaL2Relativa_experimento_acoplado: ra.distanciaL2Relativa,
      distanciaL2Relativa_calculada_acoplado: informe.modelos['acoplado_P' + k].cambioPorCapa.total.deltaL2Relativa,
      distanciaL2Relativa_experimento_control: rc.distanciaL2Relativa,
      distanciaL2Relativa_calculada_control: informe.modelos['control_P' + k].cambioPorCapa.total.deltaL2Relativa,
      neuronas_experimento: ra.neuronas
    };
  }

  C.escribirJSON(path.join(C.ANALISIS, 'cambios_internos.json'), informe);
  const cab = 'modelo,pasada,seccion,elemento,metrica,valor';
  const csv = [cab].concat(filas.map(f => [f.modelo, f.pasada, f.seccion, f.elemento, f.metrica,
    (f.valor === null || f.valor === undefined) ? '' : (typeof f.valor === 'number' ? Number(f.valor).toPrecision(8) : f.valor)].join(','))).join('\n') + '\n';
  fs.writeFileSync(path.join(C.ANALISIS, 'cambios_internos.csv'), csv, 'utf8');
  console.log('cambios_internos.json y cambios_internos.csv escritos (' + filas.length + ' filas CSV).');
  console.log('max |W0 snapshot - red.json| = ' + maxDifW0);
}

function resumirOnPolicy(on) {
  const sub = (idxs) => {
    let cnt = 0, sat = 0, sumH = 0, sumAbs = 0;
    for (const u of idxs) {
      if (!on.vivas[u]) continue;
      cnt += on.cnt[u]; sat += on.sat[u]; sumH += on.sumH[u]; sumAbs += on.sumAbs[u];
    }
    return { paresEstadoNeurona: cnt, saturacion: cnt ? sat / cnt : null, activacionMedia: cnt ? sumH / cnt : null,
      activacionMediaAbs: cnt ? sumAbs / cnt : null };
  };
  const origs = Array.from({ length: NO }, (_, i) => i);
  const pools = Array.from({ length: N - NO }, (_, i) => NO + i);
  return { originales: sub(origs), pool: sub(pools) };
}

main();
