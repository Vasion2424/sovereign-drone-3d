'use strict';
/*
 * preservacion.js — verificación independiente de la preservación funcional al crecer.
 * Tarea experimento-interno (becario-interno).
 *
 * Ejecutar (desde cualquier carpeta):
 *   tools/node/node.exe evolutivo/analisis/preservacion.js
 *
 * Lee (solo lectura): modelo/red.json, evolutivo/config.json, evolutivo/red_soberana.js,
 *   sim/red.js, evolutivo/modelos/*.json y, si existe, evolutivo/analisis/preservacion_z3.json.
 * Escribe: evolutivo/analisis/preservacion.json y evolutivo/analisis/preservacion.md.
 *
 * Qué comprueba:
 *   1) Con pool vacío, logits y acción de red_soberana = forward independiente de modelo/red.json
 *      = sim/red.js, bit a bit, en 100 000 entradas aleatorias (semilla fija) y casos borde.
 *   2) Tras crecer() (pool con pesos 0 y sesgo 0), logits y acción = los de antes de crecer, bit a bit,
 *      para red.json, los 4 controles, los 4 snapshots acoplados y 3 redes sintéticas.
 *   3) Sensibilidad: un peso no nulo en una neurona nueva SÍ debe cambiar la salida (si no, la prueba es ciega).
 *
 * Igualdad bit a bit = Object.is en cada logit (distingue +0 de −0). NaN se cuenta aparte.
 */
const fs = require('fs');
const path = require('path');

const AQUI = __dirname;
const EVO = path.join(AQUI, '..');
const RAIZ = path.join(EVO, '..');

const RS = require(path.join(EVO, 'red_soberana.js'));
const SIMRED = require(path.join(RAIZ, 'sim', 'red.js'));
const red = JSON.parse(fs.readFileSync(path.join(RAIZ, 'modelo', 'red.json'), 'utf8'));
const cfg = JSON.parse(fs.readFileSync(path.join(EVO, 'config.json'), 'utf8'));

const NO = 24, NI = 6, NS = 5;
const SEMILLA_MUESTRA = 12345;
const N_ALEATORIAS = 100000;
const SEMILLA_CRECER = 999;
const N_CRECER = 20000;
const PASOS_CRECER = 6;          // 6 × paso 4 = 24 neuronas del pool (tope)
const LARGO_PLATEAU = 8;         // historial plano: fuerza el camino de plateau persistente

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------
function mulberry32(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// tanh racional de sim/red.js (recorte en ±3). Mismo orden de operaciones.
function activarRef(x) {
  if (x > 3) x = 3;
  else if (x < -3) x = -3;
  return x * (27 + x * x) / (27 + 9 * x * x);
}

// Forward independiente desde el arreglo plano de modelo/red.json.
// Layout: W1[k*6+i] | b1[k] | W2[j*24+k] | b2[j]. Suma en orden: sesgo, luego i (o k) ascendente.
function logitsRef(pesos, x) {
  const oB1 = NO * NI, oW2 = oB1 + NO, oB2 = oW2 + NS * NO;
  const h = new Array(NO);
  for (let k = 0; k < NO; k++) {
    let s = pesos[oB1 + k];
    for (let i = 0; i < NI; i++) s += pesos[k * NI + i] * x[i];
    h[k] = activarRef(s);
  }
  const z = new Array(NS);
  for (let j = 0; j < NS; j++) {
    let s = pesos[oB2 + j];
    for (let k = 0; k < NO; k++) s += pesos[oW2 + j * NO + k] * h[k];
    z[j] = s;
  }
  return z;
}

function accion(z) {               // empate -> índice menor
  let m = 0;
  for (let i = 1; i < z.length; i++) if (z[i] > z[m]) m = i;
  return m;
}

// Compara dos logits: bits distintos, máximo error absoluto, NaN aparte.
function comparar(a, b) {
  let difBits = 0, maxAbs = 0, nan = false;
  for (let j = 0; j < NS; j++) {
    if (!Object.is(a[j], b[j])) difBits++;
    const d = Math.abs(a[j] - b[j]);
    if (Number.isNaN(d)) nan = true;
    else if (d > maxAbs) maxAbs = d;
  }
  return { difBits, maxAbs, nan };
}

// Mide dos funciones sobre un conjunto de entradas.
function medir(entradas, fA, fB, nA, nB) {
  const r = {
    n: entradas.length, logitsConDiferenciaDeBits: 0, accionesDistintas: 0,
    maxAbsError: 0, casosConNaN: 0, contraejemplos: []
  };
  for (const x of entradas) {
    const A = fA(x), B = fB(x);
    const c = comparar(A, B);
    if (c.difBits > 0) {
      r.logitsConDiferenciaDeBits++;
      if (r.contraejemplos.length < 3) {
        const ej = { entrada: x }; ej[nA] = A; ej[nB] = B; r.contraejemplos.push(ej);
      }
    }
    if (accion(A) !== accion(B)) r.accionesDistintas++;
    if (c.nan) r.casosConNaN++;
    else if (c.maxAbs > r.maxAbsError) r.maxAbsError = c.maxAbs;
  }
  return r;
}

function aleatorias(n, seed) {
  const rng = mulberry32(seed);
  const out = [];
  for (let t = 0; t < n; t++) {
    const x = new Array(NI);
    for (let i = 0; i < NI; i++) x[i] = 2 * rng() - 1;
    out.push(x);
  }
  return out;
}

// Casos borde: escalas extremas, ceros con signo, unitarios, combinaciones y clamp de ±3.
function casosBorde() {
  const v = [];
  const escalas = [0, -0, 1, -1, 0.5, -0.5, 2.9999999, 3, -3, 3.0000001, -3.0000001,
    1e-300, -1e-300, 5e-324, -5e-324, 1e-12, 1e6, -1e6, 1e100, -1e100, 1e300, -1e300,
    Number.MAX_VALUE, -Number.MAX_VALUE];
  for (const a of escalas) v.push(new Array(NI).fill(a));
  for (const a of escalas) for (let i = 0; i < NI; i++) {
    const x = new Array(NI).fill(0); x[i] = a; v.push(x);
  }
  const combos = (vals) => {
    const out = [];
    const rec = (pref) => {
      if (pref.length === NI) { out.push(pref.slice()); return; }
      for (const a of vals) { pref.push(a); rec(pref); pref.pop(); }
    };
    rec([]);
    return out;
  };
  for (const c of combos([-1, 0, 1])) v.push(c);          // 729
  for (const c of combos([-3, 0, 3])) v.push(c);          // 729
  for (const c of combos([-1e300, -1, -0, 0, 1, 1e300])) v.push(c); // 46656
  return v;
}

// ---------------------------------------------------------------------------
// Prueba 1: pool vacío = red.json
// ---------------------------------------------------------------------------
function prueba1() {
  const inst = RS.crear(red, cfg, cfg.semillas.red);       // poolInicial = 0
  const sim = SIMRED.crearControlador(red);
  const fSob = (x) => inst.forward(x).logits;
  const fRef = (x) => logitsRef(red.pesos, x);
  const fSim = (x) => sim.logits(x);

  const alea = aleatorias(N_ALEATORIAS, SEMILLA_MUESTRA);
  const borde = casosBorde();
  const tam = { aleatorias: alea.length, borde: borde.length };

  return {
    entradas: tam,
    poolInicial: cfg.red.poolInicial,
    aleatorias: {
      sobVsRef: medir(alea, fSob, fRef, 'soberana', 'referencia'),
      sobVsSimRed: medir(alea, fSob, fSim, 'soberana', 'sim_red')
    },
    borde: {
      sobVsRef: medir(borde, fSob, fRef, 'soberana', 'referencia'),
      sobVsSimRed: medir(borde, fSob, fSim, 'soberana', 'sim_red')
    },
    refVsSimRed: medir(alea, fRef, fSim, 'referencia', 'sim_red')
  };
}

// ---------------------------------------------------------------------------
// Prueba 2: crecimiento
// ---------------------------------------------------------------------------
// Historial plano: no empeora (caidaValMax/caidaTrainMax OK), estancado y plateau persistente.
function historialPlano(n) {
  const h = [];
  for (let t = 0; t < n; t++) h.push({ train: 0.5, val: 0.5 });
  return h;
}

function ejecutarCrecimiento(nombre, redJson, snapshot, entradas) {
  const inst = RS.crear(redJson, cfg, cfg.semillas.red);
  if (snapshot) inst.cargar(snapshot);
  const pre = entradas.map((x) => inst.forward(x).logits.slice());

  // desde = n − longAlCrecer >= graciaTrasCrecer (8). Sin crecimiento previo: n = 8 basta.
  const lAl = snapshot ? snapshot.longAlCrecer : null;
  let n = (lAl === null || lAl === undefined) ? LARGO_PLATEAU : Math.max(LARGO_PLATEAU, lAl + LARGO_PLATEAU);

  const pasos = [];
  for (let g = 0; g < PASOS_CRECER; g++) {
    const r = inst.crecer(historialPlano(n));
    if (r.crecio) n += LARGO_PLATEAU;
    let conDif = 0, maxAbs = 0, nan = 0, ej = null;
    entradas.forEach((x, t) => {
      const post = inst.forward(x).logits;
      const c = comparar(pre[t], post);
      if (c.difBits > 0) {
        conDif++;
        if (!ej) ej = { entrada: x, esperada_antes_de_crecer: pre[t], obtenida_tras_crecer: post, paso: g + 1 };
      }
      if (c.nan) nan++; else if (c.maxAbs > maxAbs) maxAbs = c.maxAbs;
    });
    pasos.push({
      paso: g + 1, crecio: r.crecio, creadas: r.creadas, total: r.total, motivo: r.motivo,
      entradasConDiferenciaDeBits: conDif, maxAbsError: maxAbs, casosConNaN: nan, contraejemplo: ej
    });
  }
  const est = inst.estado();
  return {
    modelo: nombre,
    creceronAlgunaVez: pasos.some((p) => p.crecio),
    pasos,
    estadoFinal: {
      totalNeuronas: est.totalNeuronas, poolHabilitado: est.poolHabilitado,
      crecimientos: est.crecimientos, distanciaL2Relativa: est.distanciaL2Relativa
    },
    inst
  };
}

function prueba2(entradas) {
  const modelos = [];
  modelos.push(ejecutarCrecimiento('modelo/red.json (crear fresco)', red, null, entradas));
  for (let k = 1; k <= 4; k++) {
    const snap = JSON.parse(fs.readFileSync(path.join(EVO, 'modelos', `control_pasada_${k}.json`), 'utf8'));
    const rj = { arquitectura: red.arquitectura, pesos: snap.snapshot.pesos };
    modelos.push(ejecutarCrecimiento(`evolutivo/modelos/control_pasada_${k}.json (pesos, crear fresco)`, rj, null, entradas));
  }
  for (let k = 1; k <= 4; k++) {
    const snap = JSON.parse(fs.readFileSync(path.join(EVO, 'modelos', `pasada_${k}.json`), 'utf8'));
    modelos.push(ejecutarCrecimiento(`evolutivo/modelos/pasada_${k}.json (snapshot acoplado)`, red, snap.snapshot, entradas));
  }
  for (let s = 1; s <= 3; s++) {
    const rng = mulberry32(1000 + s);
    const plano = SIMRED.inicializar({ entradas: NI, ocultas: [NO], salidas: NS }, rng);
    const rj = { arquitectura: { entradas: NI, ocultas: [NO], salidas: NS, activacion: 'tanh_racional' }, pesos: plano };
    modelos.push(ejecutarCrecimiento(`sintetica_${s} (Xavier, semilla ${1000 + s})`, rj, null, entradas));
  }

  // Sensibilidad: peso de salida no nulo (j=0, neurona del pool k=24) tras crecer del modelo fresco.
  const sens = ejecutarCrecimiento('sensibilidad', red, null, []);
  const inst = sens.inst;
  const N = inst.dimensiones.totalMax;                // 48
  // Una neurona del pool con W1 = 0 y b1 = 0 vale activar(0) = 0: su peso de salida no se nota.
  // Hay que mover también sus pesos de entrada (W1[24, 0]) para que el control sea sensible.
  const vec = inst.pesosPlasticos();
  const idxW1 = NO * NI;                              // W1[24, entrada 0]
  const idxW2 = N * NI + N + 0 * N + NO;              // W2[salida 0, neurona 24]
  vec[idxW1] = 0.5;
  vec[idxW2] = 1e-3;
  inst.setPesosPlasticos(vec);
  let difSens = 0, maxSens = 0;
  const base = ejecutarCrecimiento('base', red, null, []).inst;
  for (let i = 0; i < 6; i++) base.crecer(historialPlano(LARGO_PLATEAU + LARGO_PLATEAU * i));
  for (const x of entradas) {
    const a = base.forward(x).logits, b = inst.forward(x).logits;
    const c = comparar(a, b);
    if (c.difBits > 0) difSens++;
    if (c.maxAbs > maxSens) maxSens = c.maxAbs;
  }
  return {
    modelos,
    sensibilidad: {
      descripcion: 'Neurona del pool 24 con W1[0]=0.5 y W2[0]=1e-3 tras crecer; debe cambiar la salida.',
      entradasConDiferencia: difSens, maxAbsCambio: maxSens, detecta: difSens > 0
    }
  };
}

// ---------------------------------------------------------------------------
// Ejecución y veredicto
// ---------------------------------------------------------------------------
const t0 = Date.now();
const p1 = prueba1();
const entradasCrecer = aleatorias(N_CRECER, SEMILLA_CRECER).concat(
  casosBorde().filter((_, i) => i < 729 + 22 + 6 * 24));   // escalas, unitarios y combos {-1,0,1},{-3,0,3}
const p2 = prueba2(entradasCrecer);

const t1ok = p1.aleatorias.sobVsRef.logitsConDiferenciaDeBits === 0 &&
  p1.aleatorias.sobVsRef.accionesDistintas === 0 &&
  p1.borde.sobVsRef.logitsConDiferenciaDeBits === 0 &&
  p1.borde.sobVsRef.accionesDistintas === 0 &&
  p1.aleatorias.sobVsSimRed.logitsConDiferenciaDeBits === 0 &&
  p1.borde.sobVsSimRed.logitsConDiferenciaDeBits === 0;
const t2ok = p2.modelos.every((m) => m.pasos.every((s) => s.entradasConDiferenciaDeBits === 0)) &&
  p2.modelos.every((m) => m.creceronAlgunaVez);
const sensOk = p2.sensibilidad.detecta;

let z3 = null;
const rutaZ3 = path.join(AQUI, 'preservacion_z3.json');
if (fs.existsSync(rutaZ3)) z3 = JSON.parse(fs.readFileSync(rutaZ3, 'utf8'));
const t3ok = z3 ? z3.todoCorrecto === true : null;

let veredicto;
if (!sensOk) veredicto = 'no concluyente';            // la prueba no detecta un cambio real: no vale
else if (t1ok && t2ok && t3ok !== false) veredicto = 'correcto';
else veredicto = 'incorrecto';

const resultado = {
  tarea: 'experimento-interno',
  veredicto,
  veredictoAlcance: 'Dentro de los límites listados abajo; no es una demostración general.',
  segundos: (Date.now() - t0) / 1000,
  prueba1_poolVacio: p1,
  prueba2_crecimiento: {
    entradas: entradasCrecer.length,
    modelos: p2.modelos.map((m) => ({ modelo: m.modelo, creceronAlgunaVez: m.creceronAlgunaVez, pasos: m.pasos, estadoFinal: m.estadoFinal })),
    sensibilidad: p2.sensibilidad
  },
  prueba3_z3: z3,
  criterios: { t1_poolVacioBitABit: t1ok, t2_crecerBitABit: t2ok, sensibilidadDetecta: sensOk, t3_z3: t3ok },
  limites: [
    'Solo se verifica forward (logits y acción). ciclo() (conservación, poda, mutación, creación) cambia pesos y vidas y NO está cubierto por "crecer preserva".',
    'Crecimiento forzado con historial plano (plateau persistente). No se ejerce el camino de presión de capacidad por uso ni los rechazos reales por caída de métricas.',
    'Entradas finitas. NaN e Infinity quedan fuera (0·Inf = NaN). Los casos Number.MAX_VALUE pueden producir NaN; se cuentan aparte.',
    'Igualdad bit a bit en IEEE-754 doble (Node 22 / V8). Object.is distingue +0 de −0.',
    'El orden de suma replica el de sim/red.js (imprescindible para bit a bit); la independencia es de implementación, no de orden.',
    'Pool vacío probado con config.json (poolInicial = 0). Pesos del pool nuevos = 0 por diseño de red_soberana.js.'
  ]
};

fs.writeFileSync(path.join(AQUI, 'preservacion.json'), JSON.stringify(resultado, null, 2) + '\n', 'utf8');

// ---------------------------------------------------------------------------
// Informe Markdown
// ---------------------------------------------------------------------------
const f = (x) => (typeof x === 'number' ? x.toExponential(3) : String(x));
const L = [];
L.push('# Preservación funcional al crecer — experimento-interno');
L.push('');
L.push(`**Veredicto: ${veredicto.toUpperCase()}**`);
L.push('');
L.push('Script reproducible: `tools/node/node.exe evolutivo/analisis/preservacion.js` (y, para la parte Z3, `py -3.13 evolutivo/analisis/preservacion_z3.py`). Salidas: `preservacion.json`, `preservacion.md`.');
L.push('');
L.push('## 1. Pool vacío = modelo/red.json');
L.push('');
L.push(`Entradas: ${p1.entradas.aleatorias} aleatorias en [-1,1]^6 (semilla ${SEMILLA_MUESTRA}) y ${p1.entradas.borde} casos borde.`);
L.push('');
L.push('| Comparación | Entradas | Logits con bits distintos | Acciones distintas | Error máx. absoluto |');
L.push('|---|---|---|---|---|');
const fila = (nombre, r) => `| ${nombre} | ${r.n} | ${r.logitsConDiferenciaDeBits} | ${r.accionesDistintas} | ${f(r.maxAbsError)} |`;
L.push(fila('acoplada vs forward independiente, aleatorias', p1.aleatorias.sobVsRef));
L.push(fila('acoplada vs forward independiente, borde', p1.borde.sobVsRef));
L.push(fila('acoplada vs sim/red.js, aleatorias', p1.aleatorias.sobVsSimRed));
L.push(fila('acoplada vs sim/red.js, borde', p1.borde.sobVsSimRed));
L.push(fila('forward independiente vs sim/red.js, aleatorias', p1.refVsSimRed));
L.push('');
L.push(`Resultado: ${t1ok ? 'bit a bit idéntico en todos los casos.' : 'HAY diferencias; ver contraejemplos en preservacion.json.'}`);
L.push('');
L.push('## 2. Tras crecer, la salida no cambia');
L.push('');
L.push(`Entradas: ${resultado.prueba2_crecimiento.entradas} (aleatorias + casos borde {-1,0,1}, {-3,0,3} y escalas). Cada modelo crece en 6 pasos de 4 neuronas, hasta 24 del pool.`);
L.push('');
L.push('| Modelo | ¿Creció? | Pasos que cambiaron la salida (bits) | Máx. error absoluto | Neuronas totales al final | Distancia L2 relativa a red.json |');
L.push('|---|---|---|---|---|---|');
for (const m of resultado.prueba2_crecimiento.modelos) {
  const difPasos = m.pasos.filter((s) => s.entradasConDiferenciaDeBits > 0).length;
  const maxE = Math.max(...m.pasos.map((s) => s.maxAbsError));
  L.push(`| ${m.modelo} | ${m.creceronAlgunaVez ? 'sí' : 'no'} | ${difPasos}/6 | ${f(maxE)} | ${m.estadoFinal.totalNeuronas} | ${f(m.estadoFinal.distanciaL2Relativa)} |`);
}
L.push('');
const s = resultado.prueba2_crecimiento.sensibilidad;
L.push(`**Sensibilidad:** ${s.descripcion} Entradas con cambio: ${s.entradasConDiferencia}/${entradasCrecer.length}, máx. cambio ${f(s.maxAbsCambio)}. ${s.detecta ? 'La prueba detecta el cambio.' : 'La prueba NO detecta el cambio: resultado no concluyente.'}`);
L.push('');
L.push('## 3. Comprobación Z3 / exacta');
L.push('');
if (z3) {
  L.push(`Resumen: ${z3.resumen}`);
  L.push('');
  for (const c of z3.comprobaciones) L.push(`- ${c.nombre}: **${c.resultado}** — ${c.nota}`);
} else {
  L.push('No se generó `preservacion_z3.json`. Estado: no concluyente para esta parte.');
}
L.push('');
L.push('## 4. Límites de lo comprobado');
L.push('');
for (const t of resultado.limites) L.push(`- ${t}`);
L.push('');
L.push('## 5. Contraejemplos');
L.push('');
const contra = [];
for (const [nombre, r] of [['prueba 1, aleatorias vs ref', p1.aleatorias.sobVsRef], ['prueba 1, borde vs ref', p1.borde.sobVsRef]]) {
  for (const c of r.contraejemplos) contra.push({ nombre, c });
}
for (const m of resultado.prueba2_crecimiento.modelos) if (m.pasos.some((p) => p.contraejemplo)) contra.push({ nombre: m.modelo, c: m.pasos.find((p) => p.contraejemplo).contraejemplo });
if (contra.length === 0) L.push('Ninguno. Todo lo medido es bit a bit idéntico.');
else for (const { nombre, c } of contra) L.push(`- ${nombre}: ${JSON.stringify(c)}`);
L.push('');
fs.writeFileSync(path.join(AQUI, 'preservacion.md'), L.join('\n') + '\n', 'utf8');

console.log(`veredicto: ${veredicto} | t1 ${t1ok} | t2 ${t2ok} | sensibilidad ${sensOk} | z3 ${t3ok}`);
console.log(`prueba 1: aleatorias ${p1.aleatorias.sobVsRef.logitsConDiferenciaDeBits} dif. bits, borde ${p1.borde.sobVsRef.logitsConDiferenciaDeBits}`);
console.log(`prueba 2: ${resultado.prueba2_crecimiento.modelos.length} modelos, dif. por modelo: ` +
  resultado.prueba2_crecimiento.modelos.map((m) => m.pasos.reduce((a, p) => a + p.entradasConDiferenciaDeBits, 0)).join(','));
