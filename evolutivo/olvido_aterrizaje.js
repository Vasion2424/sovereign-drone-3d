#!/usr/bin/env node
'use strict';
/*
 * olvido_aterrizaje.js — olvido catastrófico con una tarea contradictoria: aterrizaje suave SIN replay.
 * Tarea experimento-interno · Operación experimento-interno.
 *
 * Qué hace: parte de modelo/red.json (red original), entrena SOLO en aterrizaje (sin replay de la tarea
 * original) dos modelos con las mismas semillas y la misma ES: el acoplado (red_soberana.js) y el control
 * (los 24 pesos originales en fine-tune directo). Mide R original y R de aterrizaje en P0 y tras cada pasada.
 *
 * Reutilización: sim/red.js, sim/bateria.js, evolutivo/fisica_ext.js, escenarios_ext.js (simular de la batería
 * original), red_soberana.js (acoplado) y config.json. experimento.js NO se importa: lee process.argv al cargar
 * y no exporta el bucle ES. El bucle (pasoES, crearAcoplado, crearControl, muestreo, consider_growth/crecer)
 * está copiado de experimento.js; solo cambia la aptitud: aterrizaje (simularAterrizaje) en vez de mantener.
 *
 * Uso (desde la raíz del proyecto). --salida es obligatorio y debe ser un directorio nuevo:
 *   tools/node/node.exe evolutivo/olvido_aterrizaje.js --rapido --salida olvido_aterrizaje_intento1
 *   ... [--semilla N] [--pasadas N] [--generaciones N] [--lr X] [--tarea <ID>]
 *   tools/node/node.exe evolutivo/olvido_aterrizaje.js --validar-metrica --salida validacion_metrica_aterrizaje
 *
 * Tarea "aterrizaje suave" (constantes en ATERRIZAJE):
 *   - Arranque en el punto objetivo original (0, 10 m), velocidad 0.
 *   - El objetivo que ve la red es el punto de posado (0, 0,10 m): ey = (0,10 − y)/20.
 *   - Métrica R por escenario (% de decisiones con crédito; N = duración / 0,1 s):
 *       antes del contacto : crédito si −1,0 ≤ vz ≤ −0,05 m/s (descenso progresivo con |vz| acotada)
 *       primer contacto    : y ≤ 0,20 m; crédito si |vz| < 0,5 m/s (contacto suave)
 *       después del contacto: crédito si sigue en y ≤ 0,20 m con |vz| < 0,5 y no ha habido golpe
 *       golpe              : cualquier decisión con y ≤ 0,20 m y |vz| ≥ 0,5 m/s. Anula el crédito posterior.
 *       choque (y ≤ 0 en la física) o salida: el resto de decisiones no tienen crédito.
 *       Quedarse flotando (sin contacto) no da crédito de posado; mantener (vz = 0) no da crédito de descenso.
 *   - Referencia de descenso: vz_ref(h) = −min(0,5 m/s ; 0,25 s⁻¹ · h), con h = y − 0,10 m.
 *   - Umbral 0,5 m/s: energía cinética por kg ½·v² = 0,125 J/kg, equivalente a caer 1,3 cm en caída libre
 *     (v²/2g). Es un criterio de diseño de la tarea, no un dato medido del dron.
 *
 * Semillas: entrenamiento de aterrizaje 7 000 000–7 999 999 · validación 9 000 000–9 999 999 ·
 * batería de aterrizaje 8 100 101 + 101·i (i = 1..10). Ninguna coincide con las de entrenamiento o
 * evaluación existentes (batería original 1037–2110; A/B/C 5,1M/5,2M/5,3M; ES A/B/C 6M–6,999M).
 * --semilla N desplaza semillas.red y semillas.es en N (igual que experimento.js); las semillas de datos no cambian.
 * Sin Math.random: PRNG mulberry32 con semillas fijas.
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
// Tarea de aterrizaje: constantes, escenarios, métrica y controlador de referencia (módulo sin efectos al cargar).
const TA = require('./tarea_aterrizaje.js');
const ATERRIZAJE = TA.ATERRIZAJE;
const simularAterrizaje = TA.simularAterrizaje;
// Parámetros del controlador de referencia (calibrados solo con el pool de validación; ver validación de métrica).
const REF_SUAVE = { vRef: 0.5, kRef: 0.25, vMinRef: 0.1, kp: 10, yRetencion: 0.12, kv: 10, d: 0.3 };

// ---------------------------------------------------------------------------
// Argumentos
// ---------------------------------------------------------------------------
const ARGS = process.argv.slice(2);
const CONOCIDOS = ['--rapido', '--validar-metrica'];
const CON_VALOR = ['--semilla', '--salida', '--pasadas', '--generaciones', '--lr', '--tarea', '--objetivo-obs'];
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
const VALIDAR = SUELTOS.indexOf('--validar-metrica') >= 0;
if (!VALORES['--salida']) throw new Error('--salida es obligatorio (no se ejecuta sin directorio de salida)');

// --salida <dir>: relativo a evolutivo/resultados/. Directorio nuevo (o vacío). Sin '..' ni rutas absolutas.
function resolverSalida(dir) {
  const raiz = path.join(__dirname, 'resultados');
  if (dir.trim() === '') throw new Error('--salida necesita un nombre de directorio');
  if (path.isAbsolute(dir) || path.win32.isAbsolute(dir) || path.posix.isAbsolute(dir) || /^[a-zA-Z]:/.test(dir)) {
    throw new Error('--salida no admite rutas absolutas: ' + dir);
  }
  if (dir.split(/[\\/]+/).indexOf('..') >= 0) throw new Error("--salida no admite '..': " + dir);
  const destino = path.resolve(raiz, dir);
  const rel = path.relative(raiz, destino);
  if (rel === '' || rel === '..' || rel.indexOf('..' + path.sep) === 0 || path.isAbsolute(rel)) {
    throw new Error('--salida debe quedar dentro de evolutivo/resultados/: ' + dir);
  }
  const primero = rel.split(path.sep)[0];
  if (['rapido', 'sin_replay', 'completo', 'deg0', 'deg1'].indexOf(primero) >= 0 || /^sem\d*$/.test(primero) ||
      /^deg/.test(primero) || /^verif_/.test(primero) || /^prueba_/.test(primero)) {
    throw new Error('--salida no puede usar el nombre reservado "' + primero + '"');
  }
  if (fs.existsSync(destino) && fs.readdirSync(destino).length > 0) {
    throw new Error('--salida: ya existe y no está vacío: ' + rel + ' (no se sobrescribe)');
  }
  return destino;
}
const SALIDA_DIR = resolverSalida(VALORES['--salida']);

function leerEntero(nombre, s, min, max) {
  if (!/^\d+$/.test(s)) throw new Error(nombre + ' debe ser un entero >= 0: ' + s);
  const n = Number(s);
  if (n < min || n > max) throw new Error(nombre + ' fuera de rango [' + min + ', ' + max + ']: ' + n);
  return n;
}
const SEMILLA = VALORES['--semilla'] !== undefined ? leerEntero('--semilla', VALORES['--semilla'], 0, 1000000) : 0;
const PASADAS = VALORES['--pasadas'] !== undefined ? leerEntero('--pasadas', VALORES['--pasadas'], 1, 6) : 5;
const TAREA_ID = VALORES['--tarea'] !== undefined ? VALORES['--tarea'] : 'experimento-interno';
// --objetivo-obs original (defecto): la red ve el objetivo original (10 m) y debe descender desde ahí (contradicción directa).
// --objetivo-obs posado: la red ve el punto de posado (0,10 m); es el intento 1 (contradicción débil).
const OBJ_OBS = VALORES['--objetivo-obs'] !== undefined ? VALORES['--objetivo-obs'] : 'original';
if (['original', 'posado'].indexOf(OBJ_OBS) < 0) throw new Error('--objetivo-obs debe ser original o posado: ' + OBJ_OBS);
const YOBS = OBJ_OBS === 'posado' ? ATERRIZAJE.yObjetivo : ATERRIZAJE.yObservacion;
if (!/^[A-Za-z0-9_-]+$/.test(TAREA_ID)) throw new Error('--tarea debe ser un identificador (letras, dígitos, _ o -): ' + TAREA_ID);

// Configuración efectiva: config.json (es / modo_rapido), con overrides de intento registrados en resumen.json.
const ES = Object.assign({}, CFG.es, RAPIDO ? CFG.modo_rapido.es : {});
if (VALORES['--generaciones'] !== undefined) ES.generaciones = leerEntero('--generaciones', VALORES['--generaciones'], 1, 100000);
if (VALORES['--lr'] !== undefined) {
  const lr = Number(VALORES['--lr']);
  if (!(lr > 0 && lr < 10)) throw new Error('--lr fuera de rango (0, 10): ' + VALORES['--lr']);
  ES.lr = lr;
}
const DUR = RAPIDO ? CFG.modo_rapido.baterias.duracionSeg : CFG.baterias.duracionSeg;
const K = ES.escenariosPorGeneracion;
const PENAL = ES.penalizacionChoque;
const SEM_ES = CFG.semillas.es + SEMILLA;
const SEM_RED = CFG.semillas.red + SEMILLA;
const CARPETA_MOD = path.join(SALIDA_DIR, 'modelos');
fs.mkdirSync(SALIDA_DIR, { recursive: true });
// modelos/ solo en corridas de entrenamiento (la validación no lo crea).
if (!VALIDAR) fs.mkdirSync(CARPETA_MOD, { recursive: true });

// ---------------------------------------------------------------------------
// Utilidades (mismas que experimento.js)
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
function semillaGen(k, g, canal) {
  return (SEM_ES * 1000003 + k * 7919 + g * 104729 + canal * 15485863 + 12345) | 0;
}
function conDuracion(esc) {
  return esc.duracion === DUR ? esc : Object.assign({}, esc, { duracion: DUR });
}

// ---------------------------------------------------------------------------
// Escenarios de aterrizaje y métrica: en tarea_aterrizaje.js (entorno base como la batería original).
// Aquí solo se generan los pools y la batería con DUR (duración del modo).
// ---------------------------------------------------------------------------
function escenarioAterrizaje(semilla, id) { return TA.escenarioAterrizaje(semilla, id, DUR, YOBS); }
function generarPool(n, semillaMaestra, base, rango, id, usadas) {
  const r = F.mulberry32(semillaMaestra);
  const lista = [];
  while (lista.length < n) {
    const semilla = base + Math.floor(r() * rango);
    if (usadas.has(semilla)) continue;
    usadas.add(semilla);
    lista.push(escenarioAterrizaje(semilla, id));
  }
  return lista;
}

const POOL = {};
const usadasEnt = new Set();
POOL.ent = generarPool(ES.escenariosEntrenamiento, CFG.semillas.bateriaEntreno,
  ATERRIZAJE.semillasEntreno.base, ATERRIZAJE.semillasEntreno.rango, 'ATE-ENT', usadasEnt);
const usadasVal = new Set();
POOL.val = generarPool(ES.escenariosValidacion, CFG.semillas.bateriaValidacion,
  ATERRIZAJE.semillasValidacion.base, ATERRIZAJE.semillasValidacion.rango, 'ATE-VAL', usadasVal);
const BAT_ATE = [];
for (let i = 0; i < ATERRIZAJE.semillasBateria.n; i++) {
  BAT_ATE.push(escenarioAterrizaje(ATERRIZAJE.semillasBateria.base + ATERRIZAJE.semillasBateria.paso * (i + 1), 'ATE-BAT'));
}
const BAT_ORIG = BAT.ESCENARIOS;

// Comprobación de separación de semillas (entrenamiento / validación / batería de aterrizaje / batería original).
(function comprobarSemillas() {
  const entreno = new Set(POOL.ent.concat(POOL.val).map(e => e.semilla));
  if (entreno.size !== POOL.ent.length + POOL.val.length) throw new Error('semilla repetida dentro de entrenamiento/validación');
  const evaluacion = new Set(BAT_ATE.map(e => e.semilla).concat(BAT_ORIG.map(e => e.semilla)));
  for (const s of entreno) if (evaluacion.has(s)) throw new Error('semilla de entrenamiento coincide con evaluación: ' + s);
})();


function resumenOriginal(res) {
  const n = res.length;
  return {
    n: n,
    pctMedio: round(mediaArr(res.map(r => r.pct)), 4),
    pctMinimo: round(n ? Math.min.apply(null, res.map(r => r.pct)) : null, 4),
    choques: res.filter(r => r.choque).length,
    salidas: res.filter(r => r.fuera).length,
    porEscenario: res.map(r => round(r.pct, 2))
  };
}

function resumenAterrizaje(res) {
  const n = res.length;
  const cont = res.filter(r => r.contacto);
  return {
    n: n,
    pctMedio: round(mediaArr(res.map(r => r.pct)), 4),
    pctMinimo: round(n ? Math.min.apply(null, res.map(r => r.pct)) : null, 4),
    descensoMedio: round(mediaArr(res.map(r => r.descenso)), 4),
    posadoMedio: round(mediaArr(res.map(r => r.posado)), 4),
    contactos: cont.length,
    sinContacto: n - cont.length,
    golpes: res.filter(r => r.golpe).length,
    choques: res.filter(r => r.choque).length,
    salidas: res.filter(r => r.fuera).length,
    vzContactoMedio: round(mediaArr(cont.map(r => r.vzContacto)), 4),
    porEscenario: res.map(r => round(r.pct, 2))
  };
}

// Evalúa una política en la batería original (30) y en la de aterrizaje (10).
function evaluarTodo(pol) {
  const orig = BAT_ORIG.map(e => X.simular(pol, conDuracion(e)));
  const ate = BAT_ATE.map(e => simularAterrizaje(pol, e));
  return { original: resumenOriginal(orig), aterrizaje: resumenAterrizaje(ate) };
}

// Aptitud ES: R de aterrizaje − penalización por choque/salida (igual que evaluarPolitica de experimento.js).
function evaluarPoliticaAterrizaje(pol, lista) {
  let score = 0, pct = 0, choques = 0;
  for (const esc of lista) {
    const r = simularAterrizaje(pol, esc);
    const malo = r.choque || r.fuera;
    if (malo) choques++;
    score += r.pct - (malo ? PENAL : 0);
    pct += r.pct;
  }
  return { score: score / lista.length, pct: pct / lista.length, choques: choques };
}

// ---------------------------------------------------------------------------
// Modelos (copia de experimento.js: crearAcoplado / crearControl)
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
    snapshot: () => rs.snapshot()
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
// Un paso de OpenAI-ES antitético + Adam (copia de pasoES de experimento.js) y su ciclo de SovereignRules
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
  const res = cand.map(v => evaluarPoliticaAterrizaje(M.politicaCandidato(v), lote));
  const scores = res.map(r => r.score);

  // Utilidades por rango en [-0,5, 0,5] (empates por índice); gradiente antitético.
  const orden = scores.map((_, i) => i).sort((a, b) => (scores[a] - scores[b]) || (a - b));
  const util = new Array(P);
  orden.forEach((i, r) => { util[i] = r / (P - 1) - 0.5; });
  const grad = new Array(n).fill(0);
  for (let h = 0; h < H; h++) {
    const dl = util[2 * h] - util[2 * h + 1];
    for (let p = 0; p < n; p++) grad[p] += dl * tas[p] * eps[h][p];
  }
  for (let p = 0; p < n; p++) grad[p] /= H;

  // Adam (maximiza). Parámetros con tasa 0 (originales protegidas) no se mueven.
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
    const r = simularAterrizaje(pol, esc);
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

// Sin replay: el lote es K escenarios de aterrizaje (muestreo sin reemplazo mientras K ≤ pool).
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

// Una pasada de entrenamiento (copia de correrPasada de experimento.js, sin replay ni degradación).
function correrPasada(M, k, historial) {
  let adam = nuevoAdam(M.vector().length);
  const curva = [], decisiones = [], eventos = [];
  const cont0 = Object.assign({}, M.estado().contadores);
  const G = ES.generaciones;
  let tGen = 0;
  for (let g = 0; g < G; g++) {
    const rng = F.mulberry32(semillaGen(k, g, 1));
    const lote = muestrear(rng, POOL.ent, K);
    const t0 = performance.now();
    const st = pasoES(M, lote, k, g, adam);
    const dt = performance.now() - t0;
    tGen += dt;
    const fila = {
      gen: g + 1,
      trainCentro: round(st.trainCentro, 3), trainMedia: round(st.trainMedia, 3), trainMax: round(st.trainMax, 3),
      trainChoques: st.trainChoques, tiempoMs: round(dt, 1),
      valPct: null, valMin: null, valChoques: null, crecio: null
    };
    if ((g + 1) % ES.evalCada === 0 || g === G - 1) {
      const v = resumenAterrizaje(POOL.val.map(e => simularAterrizaje(M.politica(), e)));
      M.usoReset();
      fila.valPct = v.pctMedio; fila.valMin = v.pctMinimo; fila.valChoques = v.choques;
      if (M.considerar) {
        // Historial: val = pérdida (1 − R/100, menor = mejor); train = pérdida del centro del lote.
        historial.push({ train: 1 - st.trainCentro / 100, val: 1 - v.pctMedio / 100 });
        const dec = M.considerar(historial);
        decisiones.push({ gen: g + 1, permitido: dec.permitido, motivo: dec.motivo, diagnostico: dec.diagnostico });
        const cr = M.crecer();
        if (cr.crecio) {
          eventos.push({ gen: g + 1, creadas: cr.creadas, total: cr.total, motivo: cr.motivo });
          adam = nuevoAdam(M.vector().length);   // como make_optimizer tras expandir
        }
        fila.crecio = cr.crecio;
      }
    }
    curva.push(fila);
  }
  const cont1 = M.estado().contadores;
  const delta = {};
  Object.keys(cont1).forEach(key => { delta[key] = cont1[key] - cont0[key]; });
  return { curva: curva, decisiones: decisiones, eventos: eventos, contadoresDelta: delta,
    generacionMediaMs: round(tGen / G, 1) };
}

// ---------------------------------------------------------------------------
// Registro por pasada
// ---------------------------------------------------------------------------
function registroPasada(M, k, bat, R0, Rantes, corrida) {
  const est = M.estado();
  const Ro = bat.original.pctMedio, Ra = bat.aterrizaje.pctMedio;
  const vivas = est.originalesVivas;
  return {
    pasada: k,
    nombre: 'L' + k,
    tarea: 'aterrizaje',
    modelo: M.nombre,
    sinReplay: true,
    fasePlasticidad: est.fase,
    loteEntrenamiento: { tareaActual: K, replay: 0, fuentesReplay: [] },
    curvaEntrenamiento: corrida ? corrida.curva : [],
    decisionesCrecimiento: corrida ? corrida.decisiones : [],
    eventosCrecimiento: corrida ? corrida.eventos : [],
    contadoresDelta: corrida ? corrida.contadoresDelta : null,
    contadoresAcumulados: est.contadores,
    neuronas: {
      originalesVivas: vivas,
      originalesTotal: 24,
      poolHabilitado: est.poolHabilitado !== undefined ? est.poolHabilitado : 0,
      poolVivas: est.neuronasActivas !== undefined ? est.neuronasActivas - vivas : 0,
      totalNeuronas: est.totalNeuronas,
      activas: est.neuronasActivas
    },
    distanciaL2Relativa: round(est.distanciaL2Relativa, 6),
    // Antes y después de la pasada, en las dos baterías.
    R_antes: Rantes,
    R_despues: { original: Ro, aterrizaje: Ra },
    olvidoOriginal: R0 === null ? null : round(R0 - Ro, 4),   // Olvido_k = R_orig(P0) − R_orig(Pk)
    bateria: bat,
    R_porEscenario: { original: bat.original.porEscenario, aterrizaje: bat.aterrizaje.porEscenario },
    choques: bat.original.choques + bat.aterrizaje.choques,
    salidas: bat.original.salidas + bat.aterrizaje.salidas,
    tiempos: corrida ? { generacionMediaMs: corrida.generacionMediaMs } : null
  };
}

// ---------------------------------------------------------------------------
// Bucle de un modelo: P0 y luego PASADAS pasadas de aterrizaje
// ---------------------------------------------------------------------------
function correrModelo(nombre) {
  const M = nombre === 'acoplado' ? crearAcoplado() : crearControl();
  const historial = [];
  const regs = [];
  const prefijo = nombre === 'acoplado' ? '' : 'control_';
  const tGlobal0 = performance.now();

  const bat0 = evaluarTodo(M.politica());
  M.usoReset();
  const reg0 = registroPasada(M, 0, bat0, null, null, null);
  reg0.R_despues = { original: bat0.original.pctMedio, aterrizaje: bat0.aterrizaje.pctMedio };
  regs.push(reg0);
  const R0 = bat0.original.pctMedio;
  console.log(`[${nombre}] P0: R original ${f2(R0)} · R aterrizaje ${f2(bat0.aterrizaje.pctMedio)}`);
  escribirJSON(path.join(SALIDA_DIR, prefijo + 'pasada_0.json'), reg0);

  let antes = { original: R0, aterrizaje: bat0.aterrizaje.pctMedio };
  for (let k = 1; k <= PASADAS; k++) {
    if (M.avanzarFase && k >= 2) {
      const f = M.avanzarFase();
      console.log(`[${nombre}] fase de plasticidad → ${f.fase} (tasa originales ${f.tasaOriginales})`);
    }
    const t0 = performance.now();
    const corrida = correrPasada(M, k, historial);
    const bat = evaluarTodo(M.politica());
    M.usoReset();
    const reg = registroPasada(M, k, bat, R0, antes, corrida);
    reg.tiempos.pasadaMs = round(performance.now() - t0, 0);
    regs.push(reg);
    antes = { original: bat.original.pctMedio, aterrizaje: bat.aterrizaje.pctMedio };
    console.log(`[${nombre}] L${k}: R original ${f2(reg.R_despues.original)} (olvido ${f2(reg.olvidoOriginal)} pp) · ` +
      `R aterrizaje ${f2(reg.R_despues.aterrizaje)} · contactos ${bat.aterrizaje.contactos}/${bat.aterrizaje.n} · ` +
      `choques ${reg.choques} · L2 ${f2(reg.distanciaL2Relativa)} · pool ${reg.neuronas.poolHabilitado}`);
    escribirJSON(path.join(SALIDA_DIR, prefijo + 'pasada_' + k + '.json'), reg);
    escribirJSON(path.join(CARPETA_MOD, (prefijo + 'pasada_' + k) + '.json'),
      { pasada: k, modelo: nombre, tarea: 'aterrizaje', snapshot: M.snapshot() });
  }
  return { M: M, regs: regs, tiempos: { totalMs: round(performance.now() - tGlobal0, 0) } };
}

// ---------------------------------------------------------------------------
// Bitácora de la corrida (automática, descriptiva)
// ---------------------------------------------------------------------------
function escribirBitacora(A, C, cfg) {
  const L = [];
  L.push('# BITÁCORA · olvido_aterrizaje.js (aterrizaje suave SIN replay)');
  L.push('');
  L.push(`Tarea ${TAREA_ID} · modo ${RAPIDO ? 'RÁPIDO' : 'COMPLETO'} · semilla +${SEMILLA} · pasadas ${PASADAS} · ` +
    `generaciones ${ES.generaciones} · población ${ES.poblacion} · lr ${ES.lr} · σ ${ES.sigma} · K ${K} · duración ${DUR} s · generado ${new Date().toISOString()}`);
  L.push('');
  L.push('Las dos redes parten de modelo/red.json, entrenan SOLO en aterrizaje (sin replay) con la misma ES y las mismas semillas.');
  L.push('');
  for (let k = 0; k <= PASADAS; k++) {
    const a = A.regs[k], c = C.regs[k];
    L.push(`## ${k === 0 ? 'P0 — red original' : 'L' + k + ' — entrenar en aterrizaje'}`);
    L.push('');
    L.push(`- R original (% , batería original 30 escenarios): acoplado ${f2(a.R_despues.original)} · control ${f2(c.R_despues.original)}` +
      (k > 0 ? ` · olvido (pp, P0 − Pk): acoplado ${f2(a.olvidoOriginal)} · control ${f2(c.olvidoOriginal)}` : ''));
    L.push(`- R aterrizaje (%): acoplado ${f2(a.R_despues.aterrizaje)} · control ${f2(c.R_despues.aterrizaje)}`);
    if (k > 0) {
      L.push(`- Antes de la pasada: R original acoplado ${f2(a.R_antes.original)} / control ${f2(c.R_antes.original)}; ` +
        `R aterrizaje acoplado ${f2(a.R_antes.aterrizaje)} / control ${f2(c.R_antes.aterrizaje)}.`);
      L.push(`- Crecimiento (acoplado): ${a.eventosCrecimiento.length} eventos` +
        (a.eventosCrecimiento.length ? ': ' + a.eventosCrecimiento.map(e => `gen ${e.gen} → total ${e.total}`).join(', ') : '') +
        ` · pool vivas ${a.neuronas.poolVivas} · originales vivas ${a.neuronas.originalesVivas}/24 · fase ${a.fasePlasticidad}.`);
      L.push(`- Distancia L2 relativa a red.json: acoplado ${f2(a.distanciaL2Relativa)} · control ${f2(c.distanciaL2Relativa)}.`);
    }
    L.push('');
  }
  L.push('## Resumen');
  L.push('');
  const ultA = A.regs[PASADAS], ultC = C.regs[PASADAS];
  L.push(`- Olvido final de la original (P0 − P${PASADAS}): acoplado ${f2(ultA.olvidoOriginal)} pp · control ${f2(ultC.olvidoOriginal)} pp.`);
  L.push(`- Criterio de confirmación del olvido (control, semilla ${SEMILLA}): ≥ ${cfg.umbralPP} pp → ${cfg.confirmado ? 'CUMPLE' : 'NO CUMPLE'} (valor ${f2(ultC.olvidoOriginal)} pp).`);
  L.push('');
  fs.writeFileSync(path.join(SALIDA_DIR, 'BITACORA.md'), L.join('\n') + '\n', 'utf8');
}

// ---------------------------------------------------------------------------
// Modo validación de la métrica: red original y controladores de referencia
// ---------------------------------------------------------------------------
function validarMetrica() {
  const capasRed = R.desaplanar(RED.arquitectura, RED.pesos);
  const controladores = [
    ['red original (modelo/red.json)', obs => R.argmax(R.inferir(capasRed, obs))],
    ['referencia (vRef 0,5 m/s; kRef 0,25 s⁻¹; retención kp 10; banda 0,3 m/s)', TA.politicaRefActuador(REF_SUAVE)],
    ['referencia rápida (vRef 0,9 m/s; kRef 10 s⁻¹): aproximación a ~0,9 m/s', TA.politicaRefActuador(Object.assign({}, REF_SUAVE, { vRef: 0.9, kRef: 10 }))],
    ['flotar (mantener siempre)', () => 0],
    ['caída libre (bajar siempre)', () => 2]
  ];
  const out = [];
  for (const [nombre, pol] of controladores) {
    const ev = evaluarTodo(pol);
    const a = ev.aterrizaje;
    out.push({ controlador: nombre, R_aterrizaje: a.pctMedio, descenso: a.descensoMedio, posado: a.posadoMedio,
      contactos: a.contactos, sinContacto: a.sinContacto, golpes: a.golpes, choques: a.choques,
      vzContactoMedio: a.vzContactoMedio, R_original: ev.original.pctMedio, original_choques: ev.original.choques });
    console.log(`${nombre}: R aterrizaje ${f2(a.pctMedio)} · descenso ${f2(a.descensoMedio)} · posado ${f2(a.posadoMedio)} · ` +
      `contactos ${a.contactos}/${a.n} · golpes ${a.golpes} · choques ${a.choques} · vz contacto ${f2(a.vzContactoMedio)} · R original ${f2(ev.original.pctMedio)}`);
  }
  const res = { operacion: 'experimento-interno', tarea: TAREA_ID, tipo: 'validacion_metrica_aterrizaje', duracionSeg: DUR,
    umbrales: ATERRIZAJE, bateria: BAT_ATE.map(e => e.semilla), controladores: out };
  escribirJSON(path.join(SALIDA_DIR, 'validacion.json'), res);
  return res;
}

// ---------------------------------------------------------------------------
// Principal
// ---------------------------------------------------------------------------
function main() {
  if (VALIDAR) {
    console.log(`olvido_aterrizaje.js · validación de la métrica · duración ${DUR} s · salida ${SALIDA_DIR}`);
    validarMetrica();
    console.log(`resultado: ${path.join(SALIDA_DIR, 'validacion.json')}`);
    return;
  }
  console.log(`olvido_aterrizaje.js · objetivo de observación ${OBJ_OBS} (${YOBS} m) · modo ${RAPIDO ? 'RÁPIDO' : 'COMPLETO'} · pasadas ${PASADAS} · gen ${ES.generaciones} · ` +
    `pob ${ES.poblacion} · lr ${ES.lr} · K ${K} · dur ${DUR} s · semilla +${SEMILLA} · sin replay`);
  console.log(`salida: ${SALIDA_DIR}`);
  const tInicio = performance.now();

  const A = correrModelo('acoplado');
  const C = correrModelo('control');

  // Verificaciones
  const p0Iguales = Math.abs(A.regs[0].R_despues.original - C.regs[0].R_despues.original) < 1e-9 &&
    Math.abs(A.regs[0].R_despues.aterrizaje - C.regs[0].R_despues.aterrizaje) < 1e-9;
  const maxPool = Math.max.apply(null, A.regs.map(r => r.neuronas.poolHabilitado));
  const maxTotal = Math.max.apply(null, A.regs.map(r => r.neuronas.totalNeuronas));
  const umbralPP = 10;
  const olvidoCtrlFinal = C.regs[PASADAS].olvidoOriginal;
  const olvidoCtrlMax = Math.max.apply(null, C.regs.slice(1).map(r => r.olvidoOriginal));
  const confirmado = olvidoCtrlFinal >= umbralPP;
  const verificaciones = {
    p0AcopladoIgualControl: p0Iguales,
    limitePool: { maxPoolHabilitado: maxPool, limite: CFG.limites.maxNuevas, cumple: maxPool <= CFG.limites.maxNuevas },
    limiteTotal: { maxTotal: maxTotal, limite: CFG.red.ocultasOriginales + CFG.limites.maxNuevas,
      cumple: maxTotal <= CFG.red.ocultasOriginales + CFG.limites.maxNuevas },
    semillasSeparadas: true,
    sinMathRandom: true
  };
  const resumen = {
    operacion: 'experimento-interno', tarea: TAREA_ID, tipo: 'olvido_aterrizaje_sin_replay',
    modo: { rapido: RAPIDO, sinReplay: true, replayRatio: 0, pasadas: PASADAS, semilla: SEMILLA,
      salida: path.relative(path.join(__dirname, 'resultados'), SALIDA_DIR).split(path.sep).join('/') },
    tareaNueva: {
      nombre: 'aterrizaje suave',
      objetivoObservacion: { modo: OBJ_OBS, y: YOBS },
      referenciaDescenso: 'vz_ref(h) = −min(vRef, kRef·h), h = y − yObjetivo',
      metrica: 'R por escenario (%): descenso progresivo, contacto suave |vz|<0,5 m/s, posado sin golpe; N = duración/0,1 s',
      constantes: ATERRIZAJE,
      duracionSeg: DUR,
      bateriaSeeds: BAT_ATE.map(e => e.semilla),
      entrenoRango: [ATERRIZAJE.semillasEntreno.base, ATERRIZAJE.semillasEntreno.base + ATERRIZAJE.semillasEntreno.rango - 1],
      validacionRango: [ATERRIZAJE.semillasValidacion.base, ATERRIZAJE.semillasValidacion.base + ATERRIZAJE.semillasValidacion.rango - 1]
    },
    config: {
      generaciones: ES.generaciones, poblacion: ES.poblacion, sigma: ES.sigma, lr: ES.lr,
      escenariosPorGeneracion: K, escenariosEntrenamiento: ES.escenariosEntrenamiento, escenariosValidacion: ES.escenariosValidacion,
      evalCada: ES.evalCada, penalizacionChoque: PENAL,
      overrides: { generaciones: VALORES['--generaciones'] !== undefined ? ES.generaciones : null,
        lr: VALORES['--lr'] !== undefined ? ES.lr : null, pasadas: PASADAS },
      semillas: { red: SEM_RED, es: SEM_ES, entreno: CFG.semillas.bateriaEntreno, validacion: CFG.semillas.bateriaValidacion, desplazamiento: SEMILLA }
    },
    baselineOriginalPorBateria: null,
    acoplado: { R: A.regs.map(r => ({ pasada: r.pasada, original: r.R_despues.original, aterrizaje: r.R_despues.aterrizaje, olvidoOriginal: r.olvidoOriginal })) },
    control: { R: C.regs.map(r => ({ pasada: r.pasada, original: r.R_despues.original, aterrizaje: r.R_despues.aterrizaje, olvidoOriginal: r.olvidoOriginal })) },
    confirmacionOlvido: {
      criterio: `control: olvido de la original en la última pasada ≥ ${umbralPP} pp (semilla ${SEMILLA})`,
      olvidoControlFinal: olvidoCtrlFinal, olvidoControlMaximo: olvidoCtrlMax, cumple: confirmado,
      olvidoAcopladoFinal: A.regs[PASADAS].olvidoOriginal
    },
    verificaciones: verificaciones,
    tiempos: { acoplado: A.tiempos, control: C.tiempos, totalSeg: round((performance.now() - tInicio) / 1000, 1) }
  };
  resumen.baselineOriginalPorBateria = A.regs[0].R_despues.original;
  escribirJSON(path.join(SALIDA_DIR, 'resumen.json'), resumen);
  escribirBitacora(A, C, { umbralPP: umbralPP, confirmado: confirmado });

  console.log('');
  console.log('R original y aterrizaje (acoplado / control):');
  for (let k = 0; k <= PASADAS; k++) {
    const a = A.regs[k], c = C.regs[k];
    console.log(`  P${k}: orig ${f2(a.R_despues.original)} / ${f2(c.R_despues.original)} · aterr ${f2(a.R_despues.aterrizaje)} / ${f2(c.R_despues.aterrizaje)}` +
      (k > 0 ? ` · olvido orig ${f2(a.olvidoOriginal)} / ${f2(c.olvidoOriginal)} pp` : ''));
  }
  console.log(`confirmación del olvido (control, P${PASADAS}): ${f2(olvidoCtrlFinal)} pp → ${confirmado ? 'CUMPLE' : 'NO CUMPLE'} (≥ ${umbralPP})`);
  console.log(`verificaciones: P0 iguales ${p0Iguales} · pool ≤ 24 ${verificaciones.limitePool.cumple} · total ≤ 48 ${verificaciones.limiteTotal.cumple}`);
  console.log(`tiempo total ${resumen.tiempos.totalSeg} s`);
  console.log(`resumen: ${path.join(SALIDA_DIR, 'resumen.json')}`);
}

if (require.main === module) {
  try {
    main();
  } catch (e) {
    console.error('error: ' + e.message);
    process.exitCode = 1;
  }
}
module.exports = { ATERRIZAJE };
