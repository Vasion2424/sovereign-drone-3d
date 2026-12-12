'use strict';
/*
 * comun.js — utilidades compartidas del análisis experimento-interno (solo lectura del proyecto).
 *
 * Carga modelos (red.json, snapshots de evolutivo/modelos/), construye las variantes de ablación
 * y evalúa una política en las 4 baterías (original 30 + A, B, C de 10) con la misma API que
 * evolutivo/experimento.js (X.simular, conDuracion, mismas semillas y escenarios).
 *
 * Layout de pesos de red.json (293): W1 (24×6) | b1 (24) | W2 (5×24) | b2 (5).
 * Layout interno de red_soberana (N = 48): W1[k*6+i], b1[k], W2[j*48+k], b2[j].
 */
const fs = require('fs');
const path = require('path');

const ANALISIS = __dirname;
const EV = path.resolve(__dirname, '..');            // evolutivo/
const ROOT = path.resolve(__dirname, '..', '..');    // raíz del proyecto

const RS = require(path.join(EV, 'red_soberana.js'));
const X = require(path.join(EV, 'escenarios_ext.js'));
const R = require(path.join(ROOT, 'sim', 'red.js'));
const BAT = require(path.join(ROOT, 'sim', 'bateria.js'));
const CFG = require(path.join(EV, 'config.json'));
const RED = require(path.join(ROOT, 'modelo', 'red.json'));

const NO = 24, NI = 6, NS = 5, N = 48;
const OFF_B1 = NO * NI;            // 144
const OFF_W2 = OFF_B1 + NO;        // 168
const OFF_B2 = OFF_W2 + NS * NO;   // 288
const NPLANO = OFF_B2 + NS;        // 293
const DUR = CFG.baterias.duracionSeg;   // 60 (modo completo, como experimento.js)
const SAT = 0.95;                       // umbral de saturación |tanh| > 0,95

const CACHE = path.join(ANALISIS, 'cache');
const MOD = path.join(EV, 'modelos');
const RES = path.join(EV, 'resultados');

function leerJSON(ruta) { return JSON.parse(fs.readFileSync(ruta, 'utf8')); }
function escribirJSON(ruta, obj) { fs.writeFileSync(ruta, JSON.stringify(obj, null, 2) + '\n', 'utf8'); }
function round(x, d) {
  if (x === null || x === undefined || !isFinite(x)) return x;
  const f = Math.pow(10, d === undefined ? 4 : d);
  return Math.round(x * f) / f;
}
function media(a) { return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; }

// ---------------------------------------------------------------------------
// Modelos
// ---------------------------------------------------------------------------
function snapshotAcoplado(k) { return leerJSON(path.join(MOD, 'pasada_' + k + '.json')).snapshot; }
function pesosControl(k) { return leerJSON(path.join(MOD, 'control_pasada_' + k + '.json')).snapshot.pesos; }

function clonar(s) { return JSON.parse(JSON.stringify(s)); }

// Ablación "pool anulado": pesos y sesgos de las neuronas 24..47 a 0 (activar(0) = 0 → no aportan).
function poolAnulado(snap) {
  const t = clonar(snap);
  for (let k = NO; k < N; k++) {
    t.b1[k] = 0;
    for (let i = 0; i < NI; i++) t.W1[k * NI + i] = 0;
    for (let j = 0; j < NS; j++) t.W2[j * N + k] = 0;
  }
  return t;
}

// Ablación "solo pool": originales (W1, b1, W2 de las 24 originales y b2) congeladas a red.json; pool intacto.
function originalesRed(snap) {
  const t = clonar(snap);
  for (let k = 0; k < NO; k++) {
    for (let i = 0; i < NI; i++) t.W1[k * NI + i] = RED.pesos[k * NI + i];
    t.b1[k] = RED.pesos[OFF_B1 + k];
    for (let j = 0; j < NS; j++) t.W2[j * N + k] = RED.pesos[OFF_W2 + j * NO + k];
  }
  for (let j = 0; j < NS; j++) t.b2[j] = RED.pesos[OFF_B2 + j];
  return t;
}

// Política acoplada: el propio red_soberana.js (la misma que usa experimento.js).
function rsDesde(snap) {
  const rs = RS.crear(RED, CFG, CFG.semillas.red);
  rs.cargar(snap);
  return rs;
}

// Activaciones ocultas del acoplado, replicando forward() de red_soberana.js (mismo orden de suma).
// Devuelve h[48] (0 para neuronas muertas) y la acción que sale de esas mismas activaciones.
function activacionesAcoplado(s, obs, h) {
  for (let kk = 0; kk < N; kk++) {
    if (s.nodeLife[kk] <= 0) { h[kk] = 0; continue; }
    let z = s.b1[kk];
    const base = kk * NI;
    for (let i = 0; i < NI; i++) if (s.lifeIn[base + i] > 0) z += s.W1[base + i] * obs[i];
    h[kk] = RS.activar(z);
  }
  let mejor = 0, mejorV = -Infinity;
  for (let j = 0; j < NS; j++) {
    let z = s.b2[j];
    const bj = j * N;
    for (let kk = 0; kk < N; kk++) {
      if (s.nodeLife[kk] > 0 && s.lifeOut[bj + kk] > 0) z += s.W2[bj + kk] * h[kk];
    }
    if (j === 0 || z > mejorV) { mejorV = z; mejor = j; }
  }
  return mejor;
}

// Activaciones ocultas del control (24 neuronas) con el mismo orden de suma que sim/red.js.
function activacionesControl(capa0, obs, h) {
  const W = capa0.W, b = capa0.b, nIn = capa0.nIn;
  for (let j = 0; j < capa0.nOut; j++) {
    let z = b[j];
    const base = j * nIn;
    for (let i = 0; i < nIn; i++) z += W[base + i] * obs[i];
    h[j] = RS.activar(z);
  }
}

// ---------------------------------------------------------------------------
// Baterías (mismas que experimento.js: BAT.ESCENARIOS + X.baterias(), duración del modo completo)
// ---------------------------------------------------------------------------
let BATS_MEMO = null;
function bateriasEval() {
  if (BATS_MEMO) return BATS_MEMO;
  const conDur = e => (e.duracion === DUR ? e : Object.assign({}, e, { duracion: DUR }));
  const b = X.baterias();
  BATS_MEMO = {
    original: BAT.ESCENARIOS.map(conDur),
    A: b.A.map(conDur),
    B: b.B.map(conDur),
    C: b.C.map(conDur)
  };
  return BATS_MEMO;
}

// Resumen igual que resumirTarea() de experimento.js.
function resumir(res) {
  const n = res.length;
  const pct = res.map(r => r.pct);
  const err = res.map(r => r.errorMedio).filter(v => v !== null);
  const acc = [0, 0, 0, 0, 0];
  res.forEach(r => r.accionesHist.forEach((v, i) => { acc[i] += v; }));
  return {
    n: n,
    pctMedio: round(media(pct), 4),
    pctMinimo: round(Math.min.apply(null, pct), 4),
    choques: res.filter(r => r.choque).length,
    salidas: res.filter(r => r.fuera).length,
    errorMedio: round(media(err), 4),
    jitter: round(media(res.map(r => r.jitter)), 4),
    acciones: acc.map(v => round(v / n, 4)),
    porEscenario: pct.map(v => round(v, 2)),
    pctEscenario: pct
  };
}

// Acumula estadísticas de activación por neurona (solo neuronas vivas).
function nuevaAcum(n) {
  return { cnt: new Float64Array(n), sumH: new Float64Array(n), sumAbs: new Float64Array(n), sat: new Float64Array(n) };
}
function acumular(acc, h, vivos) {
  for (let u = 0; u < acc.cnt.length; u++) {
    if (!vivos[u]) continue;
    const v = h[u], a = Math.abs(v);
    acc.cnt[u]++; acc.sumH[u] += v; acc.sumAbs[u] += a;
    if (a > SAT) acc.sat[u]++;
  }
}

// Evalúa una configuración en las 4 baterías.
//   tipo 'acoplado': snap = snapshot de red_soberana (puede estar ablacionado; poolApagado marca el pool como no vivo).
//   tipo 'control' : pesos = 293 valores en layout de red.json.
// Registra: resultados por episodio, paridad de la acción (red_soberana / sim-red frente a la
// reimplementación de activaciones) y estadísticas de activación on-policy por neurona.
// Con guardarEstados devuelve además las observaciones que vio la política.
function evaluarConfig(opts) {
  const bats = bateriasEval();
  let acum, vivos, h, decide;
  let discrepancias = 0, decisiones = 0;
  const estados = opts.guardarEstados ? [] : null;

  if (opts.tipo === 'acoplado') {
    const snap = opts.snap;
    const rs = rsDesde(snap);
    vivos = [];
    for (let u = 0; u < N; u++) vivos.push(snap.nodeLife[u] > 0 && !(opts.poolApagado && u >= NO));
    acum = nuevaAcum(N);
    h = new Float64Array(N);
    decide = obs => {
      const accion = rs.forward(obs).accion;
      const mine = activacionesAcoplado(snap, obs, h);
      if (mine !== accion) discrepancias++;
      acumular(acum, h, vivos);
      return accion;
    };
  } else {
    const capas = R.desaplanar(R.normalizarArquitectura({ ocultas: [24] }), opts.pesos);
    vivos = new Array(NO).fill(true);
    acum = nuevaAcum(NO);
    h = new Float64Array(NO);
    decide = obs => {
      const accion = R.argmax(R.inferir(capas, obs));
      activacionesControl(capas[0], obs, h);
      acumular(acum, h, vivos);
      return accion;
    };
  }

  const politica = obs => {
    decisiones++;
    if (estados) estados.push(Array.prototype.slice.call(obs));
    return decide(obs);
  };

  const bateria = {};
  const episodios = {};
  ['original', 'A', 'B', 'C'].forEach(t => {
    const res = bats[t].map(e => {
      const r = X.simular(politica, e);
      return {
        id: r.id, grupo: r.grupo, pct: r.pct, choque: r.choque, fuera: r.fuera,
        accionesHist: r.accionesHist, errorMedio: r.errorMedio, jitter: r.jitter,
        pasosDentro: r.pasosDentro, pasosTotal: r.pasosTotal
      };
    });
    episodios[t] = res;
    bateria[t] = resumir(res);
  });

  return {
    nombre: opts.nombre,
    tipo: opts.tipo,
    bateria: bateria,
    episodios: episodios,
    paridad: { decisiones: decisiones, discrepancias: discrepancias },
    activaciones: {
      neuronas: acum.cnt.length,
      vivas: vivos.map(v => !!v),
      cnt: Array.from(acum.cnt),
      sumH: Array.from(acum.sumH),
      sumAbs: Array.from(acum.sumAbs),
      sat: Array.from(acum.sat)
    },
    estados: estados
  };
}

module.exports = {
  ANALISIS, EV, ROOT, CACHE, MOD, RES,
  RS, X, R, BAT, CFG, RED,
  NO, NI, NS, N, NPLANO, OFF_B1, OFF_W2, OFF_B2, DUR, SAT,
  leerJSON, escribirJSON, round, media,
  snapshotAcoplado, pesosControl, poolAnulado, originalesRed, rsDesde,
  bateriasEval, resumir, evaluarConfig, activacionesAcoplado, activacionesControl
};
