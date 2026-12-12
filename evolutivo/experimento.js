#!/usr/bin/env node
'use strict';
/*
 * experimento.js — arnés de pasadas P0–P4 para el acople red_soberana.js sobre la red del dron.
 * Tarea experimento-interno · Operación experimento-interno.
 *
 * Uso (desde la carpeta del proyecto):
 *   tools/node/node.exe evolutivo/experimento.js --rapido                  modo rápido (config.modo_rapido)
 *   tools/node/node.exe evolutivo/experimento.js                           modo completo (config.es / config.baterias)
 *   tools/node/node.exe evolutivo/experimento.js [--rapido] --sin-replay   variante sin replay
 *   tools/node/node.exe evolutivo/experimento.js [--rapido] --degradacion  degradación programada de originales (acoplado)
 *   ... [--semilla N]     desplaza semillas.red y semillas.es en N (0 por defecto = sin cambios)
 *   ... [--salida <dir>]  salida en evolutivo/resultados/<dir>/ (BITACORA.md, resumen.json, pasada_*.json, modelos/)
 *   ... [--tarea <ID>]  id de la tarea que ejecuta la corrida; va al campo "tarea" de resumen.json (sin flag: null)
 *
 * Degradación (--degradacion, config.degradacion): desde P2, en cada evaluación se atenúa (×0,5) la original viva de
 * menor utilidad (|w_salida| · media|activación| sobre las baterías de replay). Al bajar de 5 % de su norma inicial
 * se poda con el contador de red_soberana.js. Tope total 6 (25 %), máximo 2 originales distintas por pasada.
 *
 * Pasadas:
 *   P0  evalúa la red original (modelo/red.json) en las 4 baterías: original (30), A, B, C.
 *   P1  entrena en A · P2 en B · P3 en C · P4 vuelve a la original (su distribución de entrenamiento).
 * Modelos (mismas pasadas, mismas semillas de lote y de ES):
 *   acoplado  red_soberana.js: 24 originales + pool crecible; originales protegidas (fase 0) y fases 1-3.
 *   control   los 24 pesos originales (293) en fine-tune directo: sin pool, sin fases, sin poda.
 * Entrenamiento: OpenAI-ES antitético sobre pesos plásticos + Adam (como sim/entrenar.js).
 *   Cada actualización = 1 llamada a ciclo() de SovereignRules (1 ciclo = 1 actualización).
 *   Evaluación periódica (cada es.evalCada generaciones) → historial → consider_growth/crecer.
 *   Replay: REPLAY_RATIO = 0,5 (la mitad de cada generación sale de tareas previas), salvo --sin-replay.
 * Semillas: entrenamiento (lotes y ruido ES) separadas de evaluación (baterías y validación).
 * Sin Math.random: PRNG mulberry32 con semillas fijas. Sin edición de archivos existentes.
 */

const fs = require('fs');
const path = require('path');
const RS = require('./red_soberana.js');
const X = require('./escenarios_ext.js');
const F = require('./fisica_ext.js');
const R = require('../sim/red.js');
const BAT = require('../sim/bateria.js');
const CFG = require('./config.json');
const RED = require('../modelo/red.json');

// ---------------------------------------------------------------------------
// Argumentos y configuración
// ---------------------------------------------------------------------------
const ARGS = process.argv.slice(2);
const CONOCIDOS = ['--rapido', '--sin-replay', '--degradacion'];
const CON_VALOR = ['--semilla', '--salida', '--tarea'];
const VALORES = {};
const SUELTOS = [];
for (let i = 0; i < ARGS.length; i++) {
  const a = ARGS[i];
  const m = /^(--[a-z-]+)=(.*)$/.exec(a);
  if (m && CON_VALOR.indexOf(m[1]) >= 0) { VALORES[m[1]] = m[2]; continue; }
  if (CON_VALOR.indexOf(a) >= 0) {
    if (i + 1 >= ARGS.length) throw new Error(a + ' necesita un valor');
    VALORES[a] = ARGS[++i];
    continue;
  }
  SUELTOS.push(a);
}
const desconocidos = SUELTOS.filter(a => CONOCIDOS.indexOf(a) < 0);
if (desconocidos.length) throw new Error('argumento desconocido: ' + desconocidos.join(' '));
const RAPIDO = SUELTOS.indexOf('--rapido') >= 0;
const SIN_REPLAY = SUELTOS.indexOf('--sin-replay') >= 0;
const DEGRADACION = SUELTOS.indexOf('--degradacion') >= 0;

const REPLAY_RATIO = 0.5;
// --rapido: se aplican los valores de config.modo_rapido (su campo "activo" no se usa; el flag manda).
const ES = Object.assign({}, CFG.es, RAPIDO ? CFG.modo_rapido.es : {});
const DUR = RAPIDO ? CFG.modo_rapido.baterias.duracionSeg : CFG.baterias.duracionSeg;
const K = ES.escenariosPorGeneracion;
const N_REP = SIN_REPLAY ? 0 : Math.round(K * REPLAY_RATIO);
const N_CUR = K - N_REP;
const PENAL = ES.penalizacionChoque;
// --semilla N: desplaza semillas.red y semillas.es en N. Por defecto 0 (sin cambios).
function leerSemilla(s) {
  if (!/^\d+$/.test(s)) throw new Error('--semilla debe ser un entero >= 0');
  const n = Number(s);
  if (n > 1000000) throw new Error('--semilla demasiado grande (máx. 1000000)');
  return n;
}
// --salida <dir>: relativo a evolutivo/resultados/. Rechaza rutas absolutas, '..', la raíz, los directorios
// reservados (rapido, sin_replay) y cualquier destino que ya tenga resumen.json (no sobrescribe).
function resolverSalida(dir) {
  const raiz = path.join(__dirname, 'resultados');
  if (typeof dir !== 'string' || dir.trim() === '') throw new Error('--salida necesita un nombre de directorio');
  if (path.isAbsolute(dir) || path.win32.isAbsolute(dir) || path.posix.isAbsolute(dir) || /^[a-zA-Z]:/.test(dir)) {
    throw new Error('--salida no admite rutas absolutas: ' + dir);
  }
  if (dir.split(/[\\/]+/).indexOf('..') >= 0) throw new Error("--salida no admite '..': " + dir);
  const destino = path.resolve(raiz, dir);
  const rel = path.relative(raiz, destino);
  if (rel === '' || rel === '..' || rel.indexOf('..' + path.sep) === 0 || path.isAbsolute(rel)) {
    throw new Error('--salida debe quedar dentro de evolutivo/resultados/ (no la raíz): ' + dir);
  }
  if (['rapido', 'sin_replay'].indexOf(rel.split(path.sep)[0]) >= 0) {
    throw new Error('--salida no puede usar el nombre reservado "' + rel.split(path.sep)[0] + '"');
  }
  if (fs.existsSync(path.join(destino, 'resumen.json'))) {
    throw new Error('--salida: ya existe ' + rel + '/resumen.json; elige otro nombre (no se sobrescribe)');
  }
  return destino;
}

const SEMILLA = VALORES['--semilla'] !== undefined ? leerSemilla(VALORES['--semilla']) : 0;
const SEM_ES = CFG.semillas.es + SEMILLA;
const SEM_RED = CFG.semillas.red + SEMILLA;
const SEM_ENT = CFG.semillas.bateriaEntreno;
const SEM_VAL = CFG.semillas.bateriaValidacion;
const SALIDA_DIR = VALORES['--salida'] !== undefined ? resolverSalida(VALORES['--salida']) : null;
// --tarea <ID>: id de la tarea que ejecuta esta corrida (campo "tarea" de resumen.json). Sin flag, null.
function leerTarea(s) {
  if (!/^[A-Za-z0-9_-]+$/.test(s)) throw new Error('--tarea debe ser un identificador (letras, dígitos, _ o -): ' + s);
  return s;
}
const TAREA_ID = VALORES['--tarea'] !== undefined ? leerTarea(VALORES['--tarea']) : null;

const CARPETA_RES = SALIDA_DIR || path.join(__dirname, 'resultados', ...(RAPIDO ? ['rapido'] : []), ...(SIN_REPLAY ? ['sin_replay'] : []));
const CARPETA_MOD = SALIDA_DIR ? path.join(SALIDA_DIR, 'modelos') : path.join(__dirname, 'modelos', ...(RAPIDO ? ['rapido'] : []), ...(SIN_REPLAY ? ['sin_replay'] : []));
const RUTA_BITACORA = (SALIDA_DIR || RAPIDO || SIN_REPLAY) ? path.join(CARPETA_RES, 'BITACORA.md') : path.join(__dirname, 'BITACORA.md');
fs.mkdirSync(CARPETA_RES, { recursive: true });
fs.mkdirSync(CARPETA_MOD, { recursive: true });

const TAREAS = ['original', 'A', 'B', 'C'];
const IDX = { original: 0, A: 1, B: 2, C: 3 };
const PASADAS = [
  { k: 1, tarea: 'A' },
  { k: 2, tarea: 'B' },
  { k: 3, tarea: 'C' },
  { k: 4, tarea: 'original' }
];
const HIPOTESIS = {
  0: 'Línea base. Con el pool vacío el acople debe dar la red original bit a bit; el control también. Ambas R deben coincidir en P0.',
  1: 'Con las originales protegidas (fase 0, tasa 0) el original no debería cambiar y el pool debería aprender A. El control, que mueve sus 24 neuronas, debería olvidar el original.',
  2: 'Fase 1 (plasticidad 0,1 en originales) con replay: B debería aprenderse con menos olvido de A y del original en el acople que en el control.',
  3: 'Fase 2 (plasticidad 0,25; poda de originales permitida con tope de 6): el acople puede perder en el original pero no más allá del tope. C (sensores) es la tarea más difícil.',
  4: 'Fase 3 (plasticidad 0,5). Volver a la original: se mide cuánto del original se recupera (BWT de original) y cuánto de A/B/C se conserva.'
};

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------
function round(x, d) {
  if (x === null || x === undefined || !isFinite(x)) return x;
  const f = Math.pow(10, d === undefined ? 4 : d);
  return Math.round(x * f) / f;
}
function f2(x) { return (x === null || x === undefined) ? 'n/d' : x.toFixed(2); }
function mediaArr(a) { return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; }
function escribirJSON(ruta, obj) { fs.writeFileSync(ruta, JSON.stringify(obj, null, 2) + '\n', 'utf8'); }
function gaussiana(rng) { let s = 0; for (let i = 0; i < 12; i++) s += rng(); return s - 6; }

// Semilla de PRNG por (pasada, generación, canal). canal 1 = lote de escenarios, 2 = ruido ES.
function semillaGen(k, g, canal) {
  return (SEM_ES * 1000003 + k * 7919 + g * 104729 + canal * 15485863 + 12345) | 0;
}

// Cuenta de episodios y tiempo (para medir y estimar).
const CUENTA = { eps: 0, ms: 0 };
function simular(pol, esc) {
  const t0 = performance.now();
  const r = X.simular(pol, esc);
  CUENTA.ms += performance.now() - t0;
  CUENTA.eps++;
  return r;
}

// Escenario con la duración del modo (60 s completo; 30 s rápido). Sin cambios en el modo completo.
function conDuracion(esc) {
  return esc.duracion === DUR ? esc : Object.assign({}, esc, { duracion: DUR });
}

// ---------------------------------------------------------------------------
// Escenarios de entrenamiento original (misma regla que generarEscenarios() de sim/entrenar.js)
// ---------------------------------------------------------------------------
function generarEntrenoOriginal(n, semillaMaestra, prefijo, usadas) {
  const r = F.mulberry32(semillaMaestra);
  const lista = [];
  while (lista.length < n) {
    const semilla = 100000 + Math.floor(r() * 900000);
    if (usadas.has(semilla)) continue;
    usadas.add(semilla);
    const signo = r() < 0.5 ? -1 : 1;
    const wx = signo * (6 + 8 * r());
    const wy = -6 + 12 * r();
    const turbulencia = 0.3 + 1.7 * r();
    const tasa = r() < 0.3 ? 0 : 0.1 + 0.5 * r();
    const vertical = r() < 0.5;
    const lluvia = r() < 0.4 ? 0 : 0.5 + 0.5 * r();
    const grupo = lluvia > 0 ? 'combinado' : (tasa > 0 ? 'rafagas' : 'viento');
    const i = lista.length + 1;
    lista.push(conDuracion({
      id: prefijo + '-' + i, nombre: prefijo + ' ' + i, grupo: grupo, semilla: semilla, duracion: 60,
      objetivo: { x: 0, y: 10 }, vientoMedio: [wx, wy], turbulencia: turbulencia,
      rafagas: { tasa: tasa, ampMin: 5, ampMax: 12, durMin: 0.3, durMax: 3, vertical: vertical },
      lluvia: lluvia
    }));
  }
  return lista;
}

// ---------------------------------------------------------------------------
// Pools (entrenamiento y validación) y baterías (evaluación)
// ---------------------------------------------------------------------------
const POOLS = {};
const usadasOrig = new Set();
POOLS.original = {
  ent: generarEntrenoOriginal(ES.escenariosEntrenamiento, SEM_ENT, 'ENT', usadasOrig),
  val: generarEntrenoOriginal(ES.escenariosValidacion, SEM_VAL, 'VAL', usadasOrig)
};
['A', 'B', 'C'].forEach((t, i) => {
  POOLS[t] = {
    ent: X.muestrasEntrenamiento(t, ES.escenariosEntrenamiento, SEM_ENT + 1000 * (i + 1)).map(conDuracion),
    val: X.muestrasEntrenamiento(t, ES.escenariosValidacion, SEM_VAL + 1000 * (i + 1)).map(conDuracion)
  };
});
const BATERIAS = X.baterias();
const BAT_ORIG = BAT.ESCENARIOS;

// Comprobación de separación de semillas: entrenamiento/validación no se repiten entre sí ni con evaluación.
(function comprobarSemillas() {
  const entreno = new Set();
  for (const t of TAREAS) {
    for (const e of POOLS[t].ent.concat(POOLS[t].val)) {
      if (entreno.has(e.semilla)) throw new Error('semilla repetida en entrenamiento/validación: ' + e.semilla);
      entreno.add(e.semilla);
    }
  }
  const evaluacion = new Set(BAT_ORIG.map(e => e.semilla));
  ['A', 'B', 'C'].forEach(t => BATERIAS[t].forEach(e => evaluacion.add(e.semilla)));
  for (const s of entreno) {
    if (evaluacion.has(s)) throw new Error('semilla de entrenamiento coincide con una de evaluación: ' + s);
  }
})();

// Fuentes de replay para la pasada k: tareas aprendidas antes (la original cuenta como previa), excepto la actual.
function fuentesReplay(k) {
  const previas = ['original'];
  for (let i = 0; i < k - 1; i++) previas.push(PASADAS[i].tarea);
  const actual = PASADAS[k - 1].tarea;
  return Array.from(new Set(previas)).filter(t => t !== actual);
}

// ---------------------------------------------------------------------------
// Muestreo de lotes (cada generación: N_CUR de la tarea actual + N_REP de tareas previas)
// ---------------------------------------------------------------------------
function muestrear(rng, arr, n) {
  if (n <= 0) return [];
  if (n > arr.length) {
    const out = [];
    for (let i = 0; i < n; i++) out.push(arr[Math.floor(rng() * arr.length)]);
    return out;
  }
  const idx = arr.map((_, i) => i);
  for (let i = 0; i < n; i++) {
    const j = i + Math.floor(rng() * (idx.length - i));
    const t = idx[i]; idx[i] = idx[j]; idx[j] = t;
  }
  return idx.slice(0, n).map(i => arr[i]);
}
function seleccionarLote(k, g, poolActual, poolReplay) {
  const rng = F.mulberry32(semillaGen(k, g, 1));
  return muestrear(rng, poolActual, N_CUR).concat(muestrear(rng, poolReplay, N_REP));
}

// ---------------------------------------------------------------------------
// Resúmenes de episodios
// ---------------------------------------------------------------------------
function resumirTarea(res) {
  const n = res.length;
  const pct = res.map(r => r.pct);
  const err = res.map(r => r.errorMedio).filter(v => v !== null);
  const acc = [0, 0, 0, 0, 0];
  res.forEach(r => r.accionesHist.forEach((v, i) => { acc[i] += v; }));
  return {
    n: n,
    pctMedio: round(mediaArr(pct), 4),
    pctMinimo: round(n ? Math.min.apply(null, pct) : null, 4),
    choques: res.filter(r => r.choque).length,
    salidas: res.filter(r => r.fuera).length,
    errorMedio: round(mediaArr(err), 4),
    jitter: round(mediaArr(res.map(r => r.jitter)), 4),
    acciones: acc.map(v => round(n ? v / n : null, 4)),
    porEscenario: pct.map(v => round(v, 2))
  };
}

// Evalúa una política en las 4 baterías (original 30 + A, B, C de 10).
function evaluarBaterias(pol) {
  const out = {};
  out.original = resumirTarea(BAT_ORIG.map(e => simular(pol, conDuracion(e))));
  ['A', 'B', 'C'].forEach(t => { out[t] = resumirTarea(BATERIAS[t].map(e => simular(pol, conDuracion(e)))); });
  return out;
}

// Métrica por lotes para ES: puntuación (pct − penalización por choque/salida) y pct medio.
function evaluarPolitica(pol, lista) {
  let score = 0, pct = 0, choques = 0;
  for (const esc of lista) {
    const r = simular(pol, esc);
    const malo = r.choque || r.fuera;
    if (malo) choques++;
    score += r.pct - (malo ? PENAL : 0);
    pct += r.pct;
  }
  return { score: score / lista.length, pct: pct / lista.length, choques: choques };
}

// ---------------------------------------------------------------------------
// Modelos: acoplado (red_soberana) y control (24 pesos originales, fine-tune directo)
// ---------------------------------------------------------------------------
function crearAcoplado() {
  const rs = RS.crear(RED, CFG, SEM_RED);
  const sc = RS.crear(RED, CFG, SEM_RED);   // copia de trabajo para evaluar candidatos ES
  return {
    nombre: 'acoplado',
    vector: () => rs.pesosPlasticos(),
    tasas: () => rs.tasasPlasticas(),
    fijar: v => { rs.setPesosPlasticos(v); },
    politica: () => (obs => rs.forward(obs).accion),
    preparaCandidatos: () => { sc.cargar(rs.snapshot()); },
    politicaCandidato: v => { sc.setPesosPlasticos(v); return (obs => sc.forward(obs).accion); },
    usoReset: () => { rs.reiniciarUso(); },
    ciclo: () => { rs.ciclo(); },
    considerar: h => rs.consider_growth(h),
    crecer: () => rs.crecer(),
    avanzarFase: () => rs.avanzarFase(),
    estado: () => rs.estado(),
    snapshot: () => rs.snapshot(),
    // Degradación programada (solo se usa con --degradacion; el control no los tiene)
    activaciones: obs => rs.activaciones(obs),
    originalViva: o => rs.originalViva(o),
    normaSalida: o => rs.normaSalidaOriginal(o),
    normaRelativa: o => rs.normaRelativaOriginal(o),
    atenuar: (o, f) => rs.atenuarOriginal(o, f),
    podarOriginal: o => rs.podarOriginal(o)
  };
}

function crearControl() {
  const arq = R.normalizarArquitectura({ ocultas: [24] });
  let theta = RED.pesos.slice();
  if (R.numParametros(arq) !== theta.length) throw new Error('control: 293 parámetros esperados');
  const dist = () => {
    let num = 0, den = 0;
    for (let p = 0; p < theta.length; p++) { const d = theta[p] - RED.pesos[p]; num += d * d; den += RED.pesos[p] * RED.pesos[p]; }
    return Math.sqrt(num) / Math.sqrt(den);
  };
  return {
    nombre: 'control',
    vector: () => theta.slice(),
    tasas: () => new Array(theta.length).fill(1),
    fijar: v => { theta = v.slice(); },
    politica: () => { const capas = R.desaplanar(arq, theta); return (obs => R.argmax(R.inferir(capas, obs))); },
    preparaCandidatos: () => {},
    politicaCandidato: v => { const capas = R.desaplanar(arq, v); return (obs => R.argmax(R.inferir(capas, obs))); },
    usoReset: () => {},
    ciclo: () => {},
    considerar: null,
    crecer: null,
    avanzarFase: null,
    estado: () => ({
      ciclo: null, fase: null, neuronasOriginales: 24, poolHabilitado: 0, totalNeuronas: 24,
      neuronasActivas: 24, originalesVivas: 24, podasOriginales: 0, topePodasOriginales: 0, crecimientos: 0,
      distanciaL2Relativa: dist(),
      contadores: { conservados_nodos: 0, conservados_rutas: 0, podadas_nodos: 0, podadas_rutas: 0,
        creados_nodos: 0, creados_rutas: 0, mutados_nodos: 0, mutados_rutas: 0 }
    }),
    snapshot: () => ({ pesos: theta.slice() })
  };
}

// ---------------------------------------------------------------------------
// Un paso de OpenAI-ES + Adam (una generación) y su ciclo de SovereignRules
// ---------------------------------------------------------------------------
function nuevoAdam(n) { return { t: 0, m: new Array(n).fill(0), v: new Array(n).fill(0) }; }

function pasoES(M, lote, k, g, adam) {
  const theta = M.vector();
  const tas = M.tasas();
  const n = theta.length;
  const P = ES.poblacion, H = P / 2, sg = ES.sigma;

  const rngE = F.mulberry32(semillaGen(k, g, 2));
  const eps = [];
  for (let h = 0; h < H; h++) {
    const e = new Array(n);
    for (let p = 0; p < n; p++) e[p] = gaussiana(rngE);
    eps.push(e);
  }
  M.preparaCandidatos();
  const cand = new Array(P);
  for (let h = 0; h < H; h++) {
    const plus = new Array(n), minus = new Array(n);
    for (let p = 0; p < n; p++) {
      const d = sg * tas[p] * eps[h][p];
      plus[p] = theta[p] + d;
      minus[p] = theta[p] - d;
    }
    cand[2 * h] = plus;
    cand[2 * h + 1] = minus;
  }
  const res = cand.map(v => evaluarPolitica(M.politicaCandidato(v), lote));
  const scores = res.map(r => r.score);

  // Utilidades por rango en [-0,5, 0,5] (empates por índice), gradiente antitético (como sim/entrenar.js).
  const orden = scores.map((_, i) => i).sort((a, b) => (scores[a] - scores[b]) || (a - b));
  const util = new Array(P);
  orden.forEach((i, r) => { util[i] = r / (P - 1) - 0.5; });
  const grad = new Array(n).fill(0);
  for (let h = 0; h < H; h++) {
    const dl = util[2 * h] - util[2 * h + 1];
    for (let p = 0; p < n; p++) grad[p] += dl * tas[p] * eps[h][p];
  }
  for (let p = 0; p < n; p++) grad[p] /= H;

  // Adam (maximiza). Los parámetros con tasa 0 (originales protegidas) no se mueven.
  adam.t += 1;
  const c1 = 1 - Math.pow(0.9, adam.t), c2 = 1 - Math.pow(0.999, adam.t);
  const nuevo = theta.slice();
  for (let p = 0; p < n; p++) {
    if (tas[p] === 0) continue;
    adam.m[p] = 0.9 * adam.m[p] + 0.1 * grad[p];
    adam.v[p] = 0.999 * adam.v[p] + 0.001 * grad[p] * grad[p];
    nuevo[p] = theta[p] + ES.lr * (adam.m[p] / c1) / (Math.sqrt(adam.v[p] / c2) + 1e-8);
  }
  M.fijar(nuevo);

  // Una actualización = un ciclo de SovereignRules. El uso se mide con el centro actualizado sobre el lote.
  M.usoReset();
  const pol = M.politica();
  let pctSum = 0, choques = 0;
  for (const esc of lote) {
    const r = simular(pol, esc);
    pctSum += r.pct;
    if (r.choque || r.fuera) choques++;
  }
  M.ciclo();
  const medias = res.map(r => r.pct);
  return {
    trainCentro: pctSum / lote.length,
    trainChoques: choques,
    trainMedia: mediaArr(medias),
    trainMax: Math.max.apply(null, medias)
  };
}

// ---------------------------------------------------------------------------
// Degradación programada de las originales (solo acoplado, con --degradacion)
// ---------------------------------------------------------------------------
const DEG = CFG.degradacion;

// R (%) de la red en la batería original (30 escenarios) con la política actual.
function rOriginal(M) {
  const r = resumirTarea(BAT_ORIG.map(e => simular(M.politica(), conDuracion(e)))).pctMedio;
  M.usoReset();
  return r;
}

// Utilidad de cada original viva = |w_salida| (norma L2 de su columna de salida) · media |activación|, medida
// sobre las baterías de replay de la pasada k (pools de entrenamiento de las tareas previas, no las de evaluación).
function utilidadesOriginales(M, k) {
  const sumAbs = new Array(24).fill(0);
  let nObs = 0;
  const escenarios = fuentesReplay(k).reduce((acc, t) => acc.concat(POOLS[t].ent), []);
  const accion = M.politica();
  const pol = obs => {
    const h = M.activaciones(obs);
    for (let o = 0; o < 24; o++) sumAbs[o] += Math.abs(h[o]);
    nObs++;
    return accion(obs);
  };
  for (const esc of escenarios) simular(pol, esc);
  M.usoReset();
  const util = [];
  for (let o = 0; o < 24; o++) {
    util.push(M.originalViva(o) ? M.normaSalida(o) * (nObs ? sumAbs[o] / nObs : 0) : null);
  }
  return util;
}

// Una evaluación de la degradación: atenúa la original viva de menor utilidad. Como máximo DEG.maxOriginalesPorPasada
// originales distintas por pasada. Si su norma relativa baja del umbral, se poda (contador y tope de red_soberana.js).
function degradarEvaluacion(M, k, gen, tocadas, eventos) {
  const est = M.estado();
  if (est.podasOriginales >= est.topePodasOriginales) return null;
  const util = utilidadesOriginales(M, k);
  const candidatas = [];
  for (let o = 0; o < 24; o++) {
    if (util[o] === null) continue;
    if (tocadas.indexOf(o) >= 0 || tocadas.length < DEG.maxOriginalesPorPasada) candidatas.push(o);
  }
  if (!candidatas.length) return null;
  let elegida = candidatas[0];
  for (const o of candidatas) if (util[o] < util[elegida]) elegida = o;

  const normaAntes = M.normaRelativa(elegida);
  const rAntes = rOriginal(M);
  const normaDesp = M.atenuar(elegida, DEG.factor);
  const rDesp = rOriginal(M);
  if (tocadas.indexOf(elegida) < 0) tocadas.push(elegida);
  let podada = false, rTrasPoda = null;
  if (normaDesp < DEG.umbralNormaRelativa) {
    podada = M.podarOriginal(elegida);
    if (podada) rTrasPoda = rOriginal(M);
  }
  const ev = {
    pasada: k, gen: gen, neurona: elegida, utilidad: round(util[elegida], 6),
    normaRelAntes: round(normaAntes, 6), normaRelDespues: round(normaDesp, 6),
    ROriginalAntes: round(rAntes, 4), ROriginalDespues: round(rDesp, 4),
    podada: podada, ROriginalTrasPoda: round(rTrasPoda, 4)
  };
  eventos.push(ev);
  return ev;
}

// ---------------------------------------------------------------------------
// Una pasada de entrenamiento (P1..P4) para un modelo
// ---------------------------------------------------------------------------
function correrPasada(M, pas, historial) {
  const k = pas.k;
  const pool = POOLS[pas.tarea];
  const fuentes = fuentesReplay(k);
  const poolRep = fuentes.reduce((acc, t) => acc.concat(POOLS[t].ent), []);
  let adam = nuevoAdam(M.vector().length);
  const curva = [], decisiones = [], eventos = [];
  const tocadasPasada = [], eventosDeg = [];
  const cont0 = Object.assign({}, M.estado().contadores);
  const G = ES.generaciones;
  let tGen = 0;

  for (let g = 0; g < G; g++) {
    const lote = seleccionarLote(k, g, pool.ent, poolRep);
    const t0 = performance.now();
    const st = pasoES(M, lote, k, g, adam);
    const dt = performance.now() - t0;
    tGen += dt;
    const fila = {
      gen: g + 1,
      trainCentro: round(st.trainCentro, 3), trainMedia: round(st.trainMedia, 3), trainMax: round(st.trainMax, 3),
      trainChoques: st.trainChoques, tiempoMs: round(dt, 1),
      valPct: null, valMin: null, valChoques: null
    };
    if ((g + 1) % ES.evalCada === 0 || g === G - 1) {
      const v = resumirTarea(pool.val.map(e => simular(M.politica(), e)));
      M.usoReset();
      fila.valPct = v.pctMedio; fila.valMin = v.pctMinimo; fila.valChoques = v.choques;
      fila.valJitter = v.jitter;
      if (M.considerar) {
        // Historial del acople: val = pérdida (1 − pct/100, menor = mejor), train = pérdida del centro en el lote.
        historial.push({ train: 1 - st.trainCentro / 100, val: 1 - v.pctMedio / 100 });
        const dec = M.considerar(historial);
        decisiones.push({ gen: g + 1, permitido: dec.permitido, motivo: dec.motivo, diagnostico: dec.diagnostico });
        const cr = M.crecer();
        if (cr.crecio) {
          eventos.push({ gen: g + 1, creadas: cr.creadas, total: cr.total, motivo: cr.motivo });
          adam = nuevoAdam(M.vector().length);   // como make_optimizer tras expandir (sgs L1514)
        }
        fila.crecio = cr.crecio;
      }
      if (DEGRADACION && M.atenuar && pas.k >= DEG.desdePasada) {
        const ev = degradarEvaluacion(M, pas.k, g + 1, tocadasPasada, eventosDeg);
        fila.degradacion = ev ? ev.neurona : null;
      }
    }
    curva.push(fila);
  }

  const cont1 = M.estado().contadores;
  const delta = {};
  Object.keys(cont1).forEach(key => { delta[key] = cont1[key] - cont0[key]; });
  const degradacion = (DEGRADACION && M.atenuar) ? {
    activa: pas.k >= DEG.desdePasada, tocadas: tocadasPasada.slice(), eventos: eventosDeg,
    podadasEnPasada: eventosDeg.filter(e => e.podada).length
  } : null;
  return { curva: curva, decisiones: decisiones, eventos: eventos, contadoresDelta: delta,
    generacionMediaMs: round(tGen / G, 1), fuentesReplay: fuentes, degradacion: degradacion };
}

// ---------------------------------------------------------------------------
// Métricas de olvido, BWT y FWT
// ---------------------------------------------------------------------------
// olvido[k][j] = max_{i<k} R[i][j] − R[k][j]  (k = 0 → 0)
// Sin dato (null, undefined, NaN) no se resta como 0 ni entra como máximo: el resultado es null (E1, E2).
function esNumero(x) { return typeof x === 'number' && isFinite(x); }
function restaOrNull(a, b) { return esNumero(a) && esNumero(b) ? a - b : null; }
function matrizOlvido(filas) {
  return filas.map((fila, k) => TAREAS.map((t, j) => {
    if (k === 0) return 0;
    const previas = filas.slice(0, k).map(f => f[j]);
    if (!previas.every(esNumero)) return null;
    return round(restaOrNull(Math.max.apply(null, previas), fila[j]), 4);
  }));
}

// BWT sobre las tareas nuevas (A, B, C): R[4][j] − R[k_j][j]. FWT: R[k_j−1][j] − b_j (b = sin control).
function metricasModelo(filas, baseline) {
  const kTarea = { A: 1, B: 2, C: 3, original: 4 };
  const bwtTareas = ['A', 'B', 'C'];
  // Cada término es null si le falta un dato; la media solo se calcula si están todos (no se promedia en silencio).
  const bwtPor = bwtTareas.map(t => restaOrNull(filas[4][IDX[t]], filas[kTarea[t]][IDX[t]]));
  const bwt = bwtPor.every(esNumero) ? mediaArr(bwtPor) : null;
  const fwtTareas = ['A', 'B', 'C'];
  const fwtPor = fwtTareas.map(t => restaOrNull(filas[kTarea[t] - 1][IDX[t]], baseline[t]));
  const fwt = fwtPor.every(esNumero) ? mediaArr(fwtPor) : null;
  // FWT_vsP0: R antes de entrenar la tarea j (fila k_j − 1) frente a R0 de la red original (fila P0 del mismo modelo).
  const fwtVsP0 = fwtTareas.map(t => restaOrNull(filas[kTarea[t] - 1][IDX[t]], filas[0][IDX[t]]));
  const fwtVsP0Media = fwtVsP0.every(esNumero) ? mediaArr(fwtVsP0) : null;
  return {
    R: filas.map(f => f.map(v => round(v, 4))),
    olvido: matrizOlvido(filas),
    BWT: round(bwt, 4),
    BWT_porTarea: bwtTareas.map((t, i) => ({ tarea: t, valor: round(bwtPor[i], 4) })),
    BWT_original_recuperacion: round(restaOrNull(filas[4][0], filas[0][0]), 4),
    FWT: round(fwt, 4),
    FWT_porTarea: fwtTareas.map((t, i) => ({ tarea: t, valor: round(fwtPor[i], 4) })),
    referenciaFWT: 'b_j = % del tiempo a ≤1,5 m con sin control (mantener siempre), por batería',
    FWT_vsP0: round(fwtVsP0Media, 4),
    FWT_vsP0_porTarea: fwtTareas.map((t, i) => ({
      tarea: t, antesDeEntrenar: round(filas[kTarea[t] - 1][IDX[t]], 4), R0: round(filas[0][IDX[t]], 4), valor: round(fwtVsP0[i], 4)
    })),
    referenciaFWT_vsP0: 'R0 = R de la red original en P0 (mismo modelo), en la batería de la tarea'
  };
}

// ---------------------------------------------------------------------------
// Registro por pasada
// ---------------------------------------------------------------------------
function registroPasada(M, k, bat, filasPrevias, pasInfo, corrida) {
  const est = M.estado();
  const fila = TAREAS.map(t => bat[t].pctMedio);
  const olvidoRow = matrizOlvido(filasPrevias.concat([fila]))[k];
  const todos = TAREAS.reduce((acc, t) => acc.concat(bat[t].porEscenario.map((v, i) => ({ v: v }))), []);
  const nTot = TAREAS.reduce((s, t) => s + bat[t].n, 0);
  const pesoMedia = (campo) => {
    let s = 0, w = 0;
    TAREAS.forEach(t => { if (bat[t][campo] !== null) { s += bat[t][campo] * bat[t].n; w += bat[t].n; } });
    return w ? round(s / w, 4) : null;
  };
  const acciones = [0, 0, 0, 0, 0];
  TAREAS.forEach(t => bat[t].acciones.forEach((v, i) => { acciones[i] += v * bat[t].n; }));
  const vivas = est.originalesVivas;
  const reg = {
    pasada: k,
    nombre: 'P' + k,
    tarea: pasInfo.tarea,
    modelo: M.nombre,
    rapido: RAPIDO,
    sinReplay: SIN_REPLAY,
    hipotesis: HIPOTESIS[k],
    fasePlasticidad: est.fase,
    tasaOriginales: est.tasaOriginales !== undefined ? est.tasaOriginales : null,
    loteEntrenamiento: { tareaActual: N_CUR, replay: N_REP, fuentesReplay: corrida ? corrida.fuentesReplay : [] },
    curvaEntrenamiento: corrida ? corrida.curva : [],
    decisionesCrecimiento: corrida ? corrida.decisiones : [],
    eventosCrecimiento: corrida ? corrida.eventos : [],
    contadoresDelta: corrida ? corrida.contadoresDelta : null,
    contadoresAcumulados: est.contadores,
    neuronas: {
      originalesVivas: vivas,
      originalesTotal: 24,
      poolHabilitado: est.poolHabilitado,
      poolVivas: est.neuronasActivas !== undefined ? est.neuronasActivas - vivas : 0,
      totalNeuronas: est.totalNeuronas,
      activas: est.neuronasActivas
    },
    podasOriginales: est.podasOriginales,
    topePodasOriginales: est.topePodasOriginales,
    distanciaL2Relativa: round(est.distanciaL2Relativa, 6),
    histogramaAcciones: acciones.map(v => round(v / nTot, 4)),
    histogramaAccionesNombres: ['mantener', 'subir', 'bajar', 'izquierda', 'derecha'],
    choques: TAREAS.reduce((s, t) => s + bat[t].choques, 0),
    salidas: TAREAS.reduce((s, t) => s + bat[t].salidas, 0),
    errorMedioSimulacion: pesoMedia('errorMedio'),
    jitterSimulacion: pesoMedia('jitter'),
    R: fila.map(v => round(v, 4)),
    olvidoTrasPasada: olvidoRow.map(v => v),
    bateria: bat,
    // R por escenario: arreglo por batería (30 de original, 10 de A, B y C), para acoplado y control.
    R_porEscenario: { original: bat.original.porEscenario, A: bat.A.porEscenario, B: bat.B.porEscenario, C: bat.C.porEscenario },
    degradacion: corrida && corrida.degradacion ? corrida.degradacion : null,
    tiempos: corrida ? { generacionMediaMs: corrida.generacionMediaMs } : null
  };
  return reg;
}

// ---------------------------------------------------------------------------
// Bitácora
// ---------------------------------------------------------------------------
function lineaR(f) { return `original ${f2(f[0])} · A ${f2(f[1])} · B ${f2(f[2])} · C ${f2(f[3])}`; }

function conclusion(regA, regC, k) {
  if (k === 0) {
    const igual = regA.R.every((v, j) => Math.abs(v - regC.R[j]) < 1e-9);
    return `Acoplado y control coinciden en P0: ${igual ? 'sí' : 'NO'}. Referencia original: ${lineaR(regA.R)}.`;
  }
  const t = PASADAS[k - 1].tarea;
  const j = IDX[t];
  const oA = regA.olvidoTrasPasada, oC = regC.olvidoTrasPasada;
  return `Tarea ${t}: acoplado ${f2(regA.R[j])} % frente a control ${f2(regC.R[j])} %. ` +
    `Olvido (pp) acoplado / control — original ${f2(oA[0])} / ${f2(oC[0])}; A ${f2(oA[1])} / ${f2(oC[1])}; B ${f2(oA[2])} / ${f2(oC[2])}; C ${f2(oA[3])} / ${f2(oC[3])}. ` +
    `Crecimientos en la pasada: ${regA.eventosCrecimiento.length} (neuronas totales ${regA.neuronas.totalNeuronas}/48). ` +
    `Podas de originales: ${regA.podasOriginales}/${regA.topePodasOriginales}.`;
}

function escribirBitacora(regsA, regsC, resumen) {
  const L = [];
  L.push('# BITÁCORA · experimento.js (acople red_soberana sobre la red del dron)');
  L.push('');
  L.push(`Modo: ${RAPIDO ? 'RÁPIDO (config.modo_rapido)' : 'COMPLETO'} · replay: ${SIN_REPLAY ? 'no' : 'sí (50 %)'} · generado ${new Date().toISOString()}`);
  L.push(`Generaciones por pasada: ${ES.generaciones} · población ${ES.poblacion} · escenarios/generación ${K} (${N_CUR} actuales + ${N_REP} de replay) · duración ${DUR} s · evaluación cada ${ES.evalCada} generaciones.`);
  if (SEMILLA !== 0) L.push(`Desplazamiento de semillas: +${SEMILLA} (red ${SEM_RED}, ES ${SEM_ES}).`);
  if (DEGRADACION) {
    L.push(`Degradación de originales (solo acoplado): desde P${DEG.desdePasada}, factor ${DEG.factor} por evaluación, poda al bajar de ${DEG.umbralNormaRelativa} de la norma inicial de salida, máx. ${DEG.maxOriginalesPorPasada} originales por pasada, tope total ${Math.floor(CFG.fases.topeOriginalesPodadasFrac * 24)} (25 %).`);
  }
  L.push('');
  L.push('Línea base sin control (mantener siempre), por batería: ' +
    TAREAS.map(t => `${t} ${f2(resumen.baselineSinControl[t])}`).join(' · ') + '.');
  L.push('');
  for (let k = 0; k <= PASADAS.length; k++) {
    const A = regsA[k], C = regsC[k];
    const nombre = k === 0 ? 'P0 — evaluación inicial (red original)' : `P${k} — entrenar en ${PASADAS[k - 1].tarea}`;
    L.push(`## ${nombre}`);
    L.push('');
    L.push(`**Hipótesis:** ${HIPOTESIS[k]}`);
    L.push('');
    if (k === 0) {
      L.push('**Qué se hizo:** evaluación de la red original (red.json) en las 4 baterías, en el acople (pool vacío) y en el control.');
    } else {
      const ex = A.loteEntrenamiento;
      L.push(`**Qué se hizo:** ${ES.generaciones} generaciones de OpenAI-ES antitético + Adam sobre pesos plásticos. ` +
        `Lote: ${ex.tareaActual} de ${PASADAS[k - 1].tarea} + ${ex.replay} de replay (${ex.fuentesReplay.join(', ') || 'ninguna'}). ` +
        `Fase de plasticidad del acople: ${A.fasePlasticidad}. Mismas semillas de lote y ruido en el control.`);
    }
    L.push('');
    L.push(`**Resultado (R = % del tiempo a ≤1,5 m, media por batería):**`);
    L.push(`- Acoplado: ${lineaR(A.R)}`);
    L.push(`- Control: ${lineaR(C.R)}`);
    if (k > 0) {
      L.push(`- Olvido tras la pasada (pp), acoplado: ${A.olvidoTrasPasada.map((v, j) => `${TAREAS[j]} ${f2(v)}`).join(' · ')}`);
      L.push(`- Olvido tras la pasada (pp), control: ${C.olvidoTrasPasada.map((v, j) => `${TAREAS[j]} ${f2(v)}`).join(' · ')}`);
      L.push(`- Crecimiento (acoplado): ${A.eventosCrecimiento.length} eventos; ` +
        A.eventosCrecimiento.map(e => `gen ${e.gen} → total ${e.total}`).join(', ') + ` · neuronas originales vivas ${A.neuronas.originalesVivas}/24, pool vivas ${A.neuronas.poolVivas} (habilitado ${A.neuronas.poolHabilitado}).`);
      L.push(`- Poda/conservación/creación (acoplado, esta pasada): podas nodos ${A.contadoresDelta.podadas_nodos}, podas rutas ${A.contadoresDelta.podadas_rutas}, conservados ${A.contadoresDelta.conservados_nodos}/${A.contadoresDelta.conservados_rutas}, creados ${A.contadoresDelta.creados_nodos}.`);
      L.push(`- Podas de originales: ${A.podasOriginales}/${A.topePodasOriginales} (tope 25 % = 6).`);
      if (PASADAS[k - 1].tarea !== 'original') {
        const tk = PASADAS[k - 1].tarea, jj = IDX[tk];
        const pa = regsA[k - 1].R[jj], p0a = regsA[0].R[jj], pc = regsC[k - 1].R[jj], p0c = regsC[0].R[jj];
        L.push(`- FWT_vsP0 (tarea ${tk}, R antes de entrenarla = fila P${k - 1}): acoplado ${f2(pa)} % frente a R0 ${f2(p0a)} % → ${f2(pa - p0a)} pp · control ${f2(pc)} % frente a R0 ${f2(p0c)} % → ${f2(pc - p0c)} pp.`);
      }
      if (A.degradacion && A.degradacion.activa) {
        const dg = A.degradacion;
        L.push(`- Degradación (acoplado): ${dg.eventos.length} atenuaciones; originales tocadas [${dg.tocadas.join(', ') || 'ninguna'}]; podadas en esta pasada ${dg.podadasEnPasada}; podas acumuladas ${A.podasOriginales}/${A.topePodasOriginales}.`);
        dg.eventos.forEach(e => L.push(`  - gen ${e.gen}: original ${e.neurona} (utilidad ${e.utilidad}), norma relativa ${e.normaRelAntes} → ${e.normaRelDespues}; R original ${f2(e.ROriginalAntes)} % → ${f2(e.ROriginalDespues)} %` + (e.podada ? `; PODADA, R original tras poda ${f2(e.ROriginalTrasPoda)} %` : '') + '.'));
        L.push(`- R original al final de la pasada (acoplado): ${f2(A.R[0])} % (antes de la pasada: ${f2(regsA[k - 1].R[0])} %).`);
      }
      L.push(`- Distancia L2 relativa a red.json: acoplado ${f2(A.distanciaL2Relativa)} · control ${f2(C.distanciaL2Relativa)}.`);
    } else {
      L.push(`- Distancia L2 relativa a red.json: 0 (acoplado y control).`);
    }
    L.push(`- Choques (60 episodios): acoplado ${A.choques} · control ${C.choques}. Error medio (m): ${f2(A.errorMedioSimulacion)} / ${f2(C.errorMedioSimulacion)}. Jitter: ${f2(A.jitterSimulacion)} / ${f2(C.jitterSimulacion)}.`);
    L.push(`- Histograma acciones (acoplado) [mantener, subir, bajar, izq., der.]: ${A.histogramaAcciones.map(v => f2(v)).join(', ')}.`);
    if (k > 0) L.push(`- Tiempo medio por generación: ${A.tiempos.generacionMediaMs} ms (acoplado), ${C.tiempos.generacionMediaMs} ms (control).`);
    L.push('');
    L.push(`**Conclusión (automática, descriptiva):** ${conclusion(A, C, k)}`);
    L.push('');
  }
  L.push('## Resumen BWT / FWT');
  L.push('');
  L.push(`- Acoplado: BWT ${f2(resumen.acoplado.BWT)} pp · FWT ${f2(resumen.acoplado.FWT)} pp · recuperación del original ${f2(resumen.acoplado.BWT_original_recuperacion)} pp.`);
  L.push(`- Control: BWT ${f2(resumen.control.BWT)} pp · FWT ${f2(resumen.control.FWT)} pp · recuperación del original ${f2(resumen.control.BWT_original_recuperacion)} pp.`);
  L.push(`- FWT_vsP0 (R antes de entrenar frente a R0 de la original): acoplado ${f2(resumen.acoplado.FWT_vsP0)} pp · control ${f2(resumen.control.FWT_vsP0)} pp.`);
  L.push('');
  fs.writeFileSync(RUTA_BITACORA, L.join('\n') + '\n', 'utf8');
}

// ---------------------------------------------------------------------------
// Principal
// ---------------------------------------------------------------------------
function correrModelo(nombre, baseline) {
  const M = nombre === 'acoplado' ? crearAcoplado() : crearControl();
  const historial = [];
  const regs = [];
  const filas = [];
  const cu0 = { eps: CUENTA.eps, ms: CUENTA.ms };
  const tGlobal0 = performance.now();

  // P0
  const bat0 = evaluarBaterias(M.politica());
  M.usoReset();
  const reg0 = registroPasada(M, 0, bat0, filas, { tarea: null }, null);
  filas.push(reg0.R);
  regs.push(reg0);
  console.log(`[${nombre}] P0: ${lineaR(reg0.R)}`);

  for (const pas of PASADAS) {
    if (M.avanzarFase && pas.k >= 2) {
      const f = M.avanzarFase();
      console.log(`[${nombre}] fase de plasticidad → ${f.fase} (tasa originales ${f.tasaOriginales})`);
    }
    const t0 = performance.now();
    const corrida = correrPasada(M, pas, historial);
    const bat = evaluarBaterias(M.politica());
    M.usoReset();
    const reg = registroPasada(M, pas.k, bat, filas, pas, corrida);
    reg.tiempos.pasadaMs = round(performance.now() - t0, 0);
    filas.push(reg.R);
    regs.push(reg);
    console.log(`[${nombre}] P${pas.k} (${pas.tarea}) · ${lineaR(reg.R)} · choques ${reg.choques} · L2 ${f2(reg.distanciaL2Relativa)} · pool ${reg.neuronas.poolHabilitado}`);
    console.log(`[${nombre}] P${pas.k} tiempo ${round((performance.now() - t0) / 1000, 1)} s`);
    const prefijo = nombre === 'acoplado' ? 'pasada_' : 'control_pasada_';
    escribirJSON(path.join(CARPETA_RES, `${prefijo}${pas.k}.json`), reg);
    const snapRuta = path.join(CARPETA_MOD, nombre === 'acoplado' ? `pasada_${pas.k}.json` : `control_pasada_${pas.k}.json`);
    escribirJSON(snapRuta, { pasada: pas.k, modelo: nombre, snapshot: M.snapshot() });
  }
  escribirJSON(path.join(CARPETA_RES, `${nombre === 'acoplado' ? 'pasada_0' : 'control_pasada_0'}.json`), reg0);

  const m = metricasModelo(filas, baseline);
  return {
    M: M, regs: regs, filas: filas, metricas: m,
    tiempos: {
      totalMs: round(performance.now() - tGlobal0, 0),
      episodios: CUENTA.eps - cu0.eps,
      msPorEpisodio: round((CUENTA.ms - cu0.ms) / Math.max(1, CUENTA.eps - cu0.eps), 3),
      generacionMediaMs: round(mediaArr(regs.slice(1).map(r => r.tiempos.generacionMediaMs)), 1)
    }
  };
}

function main() {
  console.log(`experimento.js · modo ${RAPIDO ? 'RÁPIDO' : 'COMPLETO'} · replay ${SIN_REPLAY ? 'NO' : 'SÍ'} · ` +
    `gen ${ES.generaciones} · pob ${ES.poblacion} · K ${K} (${N_CUR}+${N_REP}) · dur ${DUR} s`);
  console.log(`salida: ${CARPETA_RES}`);
  const tInicio = performance.now();

  // Baseline sin control (para FWT)
  const baseline = {};
  const bs = evaluarBaterias(() => 0);
  TAREAS.forEach(t => { baseline[t] = bs[t].pctMedio; });

  const A = correrModelo('acoplado', baseline);
  const C = correrModelo('control', baseline);

  // Verificaciones
  const igualesP0 = TAREAS.every((t, j) => Math.abs(A.filas[0][j] - C.filas[0][j]) < 1e-9);
  const maxPool = Math.max.apply(null, A.regs.map(r => r.neuronas.poolHabilitado));
  const maxTotal = Math.max.apply(null, A.regs.map(r => r.neuronas.totalNeuronas));
  const maxPodas = Math.max.apply(null, A.regs.map(r => r.podasOriginales));
  const verificaciones = {
    p0AcopladoIgualControl: igualesP0,
    limiteNuevas: { maxPoolHabilitado: maxPool, limite: CFG.limites.maxNuevas, cumple: maxPool <= CFG.limites.maxNuevas },
    limiteTotal: { maxTotal: maxTotal, limite: CFG.red.ocultasOriginales + CFG.limites.maxNuevas, cumple: maxTotal <= CFG.red.ocultasOriginales + CFG.limites.maxNuevas },
    topePoda: { maxPodasOriginales: maxPodas, tope: A.regs[0].topePodasOriginales, cumple: maxPodas <= A.regs[0].topePodasOriginales },
    sinMathRandom: true
  };
  if (DEGRADACION) {
    const evs = A.regs.reduce((acc, r) => acc.concat(r.degradacion ? r.degradacion.eventos : []), []);
    const podadas = evs.filter(e => e.podada);
    // Gradual: cada original podada tuvo antes al menos una atenuación (aquí, 5 con factor 0,5 y umbral 5 %).
    const detalle = podadas.map(p => ({
      neurona: p.neurona, pasada: p.pasada, gen: p.gen,
      atenuacionesHastaPoda: evs.filter(e => e.neurona === p.neurona && (e.pasada < p.pasada || (e.pasada === p.pasada && e.gen <= p.gen))).length
    }));
    verificaciones.degradacion = {
      atenuaciones: evs.length, podadas: podadas.length, tope: A.regs[0].topePodasOriginales,
      cumpleTope: podadas.length <= A.regs[0].topePodasOriginales,
      podadasGradual: detalle.every(d => d.atenuacionesHastaPoda >= 2),
      detallePodas: detalle
    };
  }

  const resumen = {
    operacion: 'experimento-interno', tarea: TAREA_ID,
    modo: { rapido: RAPIDO, sinReplay: SIN_REPLAY, replayRatio: SIN_REPLAY ? 0 : REPLAY_RATIO,
      degradacion: DEGRADACION, salida: SALIDA_DIR ? path.relative(__dirname, SALIDA_DIR).split(path.sep).join('/') : null },
    config: {
      generaciones: ES.generaciones, poblacion: ES.poblacion, sigma: ES.sigma, lr: ES.lr,
      escenariosPorGeneracion: K, escenariosActuales: N_CUR, escenariosReplay: N_REP,
      escenariosEntrenamiento: ES.escenariosEntrenamiento, escenariosValidacion: ES.escenariosValidacion,
      evalCada: ES.evalCada, duracionSeg: DUR, penalizacionChoque: PENAL,
      semillas: { red: SEM_RED, es: SEM_ES, entreno: SEM_ENT, validacion: SEM_VAL, desplazamiento: SEMILLA }
    },
    pasadas: [{ k: 0, tarea: null }].concat(PASADAS),
    tareas: TAREAS,
    baselineSinControl: baseline,
    acoplado: A.metricas,
    control: C.metricas,
    verificaciones: verificaciones,
    tiempos: {
      acoplado: A.tiempos, control: C.tiempos,
      totalMs: round(performance.now() - tInicio, 0),
      totalSeg: round((performance.now() - tInicio) / 1000, 1)
    }
  };

  // Estimación del modo completo a partir de episodios medidos (rápido) y de la duración (30 s → 60 s).
  if (RAPIDO) {
    const G = CFG.es.generaciones, P = CFG.es.poblacion, Kc = CFG.es.escenariosPorGeneracion;
    const nVal = CFG.es.escenariosValidacion, evalCada = CFG.es.evalCada;
    const episodiosPorModelo = 60 + 4 * (G * (P * Kc + Kc) + Math.ceil(G / evalCada) * nVal + 60);
    const factorDur = CFG.baterias.duracionSeg / CFG.modo_rapido.baterias.duracionSeg;
    const estim = (tm) => ({
      episodiosCompleto: episodiosPorModelo,
      msPorEpisodioRapido: tm.msPorEpisodio,
      estimadoMinutos: round(episodiosPorModelo * tm.msPorEpisodio * factorDur / 60000, 1)
    });
    const estA = estim(A.tiempos), estC = estim(C.tiempos);
    resumen.estimacionCompleto = {
      nota: 'Estimación: episodios del modo completo × ms/episodio medido en rápido × (60 s / 30 s).',
      acoplado: estA, control: estC,
      totalMinutos: round(estA.estimadoMinutos + estC.estimadoMinutos, 1),
      totalHoras: round((estA.estimadoMinutos + estC.estimadoMinutos) / 60, 2)
    };
  }

  resumen.baselineSinControl = baseline;
  escribirJSON(path.join(CARPETA_RES, 'resumen.json'), resumen);
  escribirBitacora(A.regs, C.regs, resumen);

  console.log('');
  console.log('Matriz R (acoplado) — filas P0..P4, columnas original, A, B, C:');
  A.filas.forEach((f, k) => console.log(`  P${k}: ${f.map(v => f2(v)).join('  ')}`));
  console.log('Matriz R (control):');
  C.filas.forEach((f, k) => console.log(`  P${k}: ${f.map(v => f2(v)).join('  ')}`));
  console.log(`BWT acoplado ${f2(A.metricas.BWT)} · control ${f2(C.metricas.BWT)} | FWT acoplado ${f2(A.metricas.FWT)} · control ${f2(C.metricas.FWT)}`);
  console.log(`FWT_vsP0 acoplado ${f2(A.metricas.FWT_vsP0)} · control ${f2(C.metricas.FWT_vsP0)}`);
  if (DEGRADACION) console.log(`degradación: atenuaciones ${verificaciones.degradacion.atenuaciones} · podas ${verificaciones.degradacion.podadas}/${verificaciones.degradacion.tope} · gradual ${verificaciones.degradacion.podadasGradual}`);
  console.log(`verificaciones: P0 iguales ${igualesP0} · pool ≤ 24 ${verificaciones.limiteNuevas.cumple} · total ≤ 48 ${verificaciones.limiteTotal.cumple} · podas ≤ tope ${verificaciones.topePoda.cumple}`);
  console.log(`tiempo total ${resumen.tiempos.totalSeg} s`);
  if (RAPIDO) console.log(`estimación completo: ${resumen.estimacionCompleto.totalMinutos} min (${resumen.estimacionCompleto.totalHoras} h)`);
  console.log(`resumen: ${path.join(CARPETA_RES, 'resumen.json')}`);
  console.log(`bitácora: ${RUTA_BITACORA}`);
}

// Los pools y baterías se construyen al cargar; el arnés solo corre al ejecutarlo.
// Al hacer require (tests) no se ejecuta main(); las funciones de métricas se exportan para test_errores_e1_e3.js.
if (require.main === module) {
  try {
    main();
  } catch (e) {
    console.error('error: ' + e.message);
    process.exitCode = 1;
  }
}
module.exports = { matrizOlvido, metricasModelo, resumirTarea };
