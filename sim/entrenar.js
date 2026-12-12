'use strict';
// Entrenamiento de la red del dron, desde cero: OpenAI-ES (gradiente estimado con
// muestreo antitético y rangos) + Adam. Sin imitación: el objetivo es el propio fitness.
//
// Uso (desde la carpeta del proyecto):
//   tools/node/node.exe sim/entrenar.js [--gens 50] [--reanudar | --reiniciar]
//       [--salida modelo] [--ocultas 24] [--pob 64] [--sigma 0.1] [--lr 0.02]
//       [--k 10] [--pool 40] [--val 24] [--penal 20] [--semilla 7] [--evalCada 5]
//
// Fitness (por escenario) = % de tiempo dentro de radioExito − penal si hay choque o salida.
// Escenarios de ENTRENAMIENTO: semillas generadas desde SEMILLA_ENTRENO.
// Escenarios de VALIDACIÓN:    semillas generadas desde SEMILLA_VALIDACION (checkpoint del mejor modelo).
// La batería (bateria.js) NO se mide aquí: solo se lee su lista de semillas para la aserción de disjunción.
// Salidas: <salida>/red.json (pesos + metadatos), <salida>/red.js (window.RED_PESOS, mismos pesos),
//          <salida>/checkpoint.json (estado reanudable), <salida>/curva_aprendizaje.json.

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const F = require('./fisica.js');
const bateria = require('./bateria.js');
const R = require('./red.js');
const C = require('./controladores.js');

const RAIZ = path.join(__dirname, '..');
const SEMILLA_ENTRENO = 20261204;
const SEMILLA_VALIDACION = 20261205;

const DEF = {
  gens: 50, pob: 64, sigma: 0.1, lr: 0.02, k: 10, pool: 40, val: 24,
  penal: 20, semilla: 7, evalCada: 5, ocultas: [24], salida: null,
  reanudar: false, reiniciar: false,
  imitacion: 0, epocasImit: 10, lrImit: 0.003
};
const CLAVES_CONGRUENCIA = ['ocultas', 'pob', 'sigma', 'lr', 'k', 'pool', 'val', 'penal', 'semilla', 'evalCada',
  'imitacion', 'epocasImit', 'lrImit'];

// ---------------------------------------------------------------------------
// Argumentos
// ---------------------------------------------------------------------------
function leerArgs(argv) {
  const c = Object.assign({}, DEF);
  const numericas = {
    '--gens': 'gens', '--pob': 'pob', '--sigma': 'sigma', '--lr': 'lr', '--k': 'k',
    '--pool': 'pool', '--val': 'val', '--penal': 'penal', '--semilla': 'semilla', '--evalCada': 'evalCada',
    '--imitacion': 'imitacion', '--epocasImit': 'epocasImit', '--lrImit': 'lrImit'
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (numericas[a]) {
      const v = Number(argv[++i]);
      if (!isFinite(v)) throw new Error(`${a} necesita un número`);
      c[numericas[a]] = v;
    } else if (a === '--ocultas') {
      c.ocultas = String(argv[++i]).split(',').map(Number);
    } else if (a === '--salida') {
      c.salida = argv[++i];
    } else if (a === '--reanudar') {
      c.reanudar = true;
    } else if (a === '--reiniciar') {
      c.reiniciar = true;
    } else {
      throw new Error(`argumento desconocido: ${a}`);
    }
  }
  if (c.reanudar && c.reiniciar) throw new Error('usa --reanudar o --reiniciar, no ambos');
  if (c.pob < 4 || c.pob % 2 !== 0) throw new Error('--pob debe ser par y ≥ 4');
  return c;
}

// ---------------------------------------------------------------------------
// Escenarios de entrenamiento y validación (semillas propias, parámetros aleatorios)
// ---------------------------------------------------------------------------
const SEMILLAS_BATERIA = new Set(bateria.ESCENARIOS.map(function (e) { return e.semilla; }));

// ASERCIÓN: ninguna semilla de entrenamiento o validación puede coincidir con la batería.
function afirmarSinSemillasDeBateria(lista, nombre) {
  for (const e of lista) {
    assert.ok(!SEMILLAS_BATERIA.has(e.semilla),
      `ASERCIÓN FALLIDA: la semilla ${e.semilla} del conjunto ${nombre} coincide con una semilla de bateria.js`);
  }
}

// Parámetros aleatorios cubriendo los rangos de la batería:
// viento medio |wx| 6–14 (batería 7–14, signo ±), wy −6…6, turbulencia 0.3–2.0,
// ráfagas 0–0.6 /s (30 % sin ráfagas), vertical al azar, lluvia 0 (40 %) o 0.5–1.
function generarEscenarios(n, semillaMaestra, prefijo, usadas) {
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
    lista.push({
      id: prefijo + '-' + i,
      nombre: prefijo + ' ' + i,
      grupo: grupo,
      semilla: semilla,
      duracion: 60,
      objetivo: { x: 0, y: 10 },
      vientoMedio: [wx, wy],
      turbulencia: turbulencia,
      rafagas: { tasa: tasa, ampMin: 5, ampMax: 12, durMin: 0.3, durMax: 3, vertical: vertical },
      lluvia: lluvia
    });
  }
  return lista;
}

// ---------------------------------------------------------------------------
// Evaluación de un vector de pesos sobre un conjunto de escenarios
// ---------------------------------------------------------------------------
function evaluar(plano, escenarios, cfg) {
  const ctl = R.crearControlador({ arquitectura: cfg.arq, pesos: plano });
  const decidir = function (sim) { return ctl.decidir(sim); };
  let score = 0, pct = 0, min = Infinity, choques = 0;
  for (const esc of escenarios) {
    const r = bateria.correrEpisodio(esc, decidir);
    const malo = !!(r.choque || r.fuera);
    if (malo) choques++;
    score += r.pct - (malo ? cfg.penal : 0);
    pct += r.pct;
    if (r.pct < min) min = r.pct;
  }
  const n = escenarios.length;
  return { score: score / n, pct: pct / n, min: min, choques: choques };
}

// ---------------------------------------------------------------------------
// OpenAI-ES: una generación
// ---------------------------------------------------------------------------
function gaussiana(rng) {
  let s = 0;
  for (let i = 0; i < 12; i++) s += rng();
  return s - 6;
}

function muestrearIndices(rng, n, k) {
  const idx = [];
  for (let i = 0; i < n; i++) idx.push(i);
  for (let i = 0; i < k; i++) {
    const j = i + Math.floor(rng() * (n - i));
    const t = idx[i]; idx[i] = idx[j]; idx[j] = t;
  }
  return idx.slice(0, k).sort(function (a, b) { return a - b; });
}

// El RNG de cada generación depende solo de (semilla, g): reanudar da el mismo resultado.
function generacion(g, st, cfg, pool) {
  const rng = F.mulberry32((cfg.semilla * 1000003 + g * 7919 + 12345) | 0);
  const esc = muestrearIndices(rng, pool.length, Math.min(cfg.k, pool.length)).map(function (i) { return pool[i]; });
  const P = cfg.pob, H = P / 2, n = st.theta.length;

  const eps = [];
  for (let k = 0; k < H; k++) {
    const e = new Array(n);
    for (let p = 0; p < n; p++) e[p] = gaussiana(rng);
    eps.push(e);
  }
  const cand = new Array(P);
  for (let k = 0; k < H; k++) {
    const plus = new Array(n), minus = new Array(n);
    for (let p = 0; p < n; p++) {
      plus[p] = st.theta[p] + cfg.sigma * eps[k][p];
      minus[p] = st.theta[p] - cfg.sigma * eps[k][p];
    }
    cand[2 * k] = plus;
    cand[2 * k + 1] = minus;
  }

  const scores = cand.map(function (c) { return evaluar(c, esc, cfg).score; });

  // Utilidades por rango en [-0.5, 0.5]; empates resueltos por índice (determinista).
  const orden = scores.map(function (s, i) { return i; })
    .sort(function (a, b) { return (scores[a] - scores[b]) || (a - b); });
  const util = new Array(P);
  orden.forEach(function (i, r) { util[i] = r / (P - 1) - 0.5; });

  // Gradiente antitético.
  const grad = new Array(n).fill(0);
  for (let k = 0; k < H; k++) {
    const d = util[2 * k] - util[2 * k + 1];
    for (let p = 0; p < n; p++) grad[p] += d * eps[k][p];
  }
  for (let p = 0; p < n; p++) grad[p] /= H;

  // Adam (maximiza el fitness).
  const b1 = 0.9, b2 = 0.999, epsA = 1e-8;
  st.adamT += 1;
  const t = st.adamT;
  const c1 = 1 - Math.pow(b1, t), c2 = 1 - Math.pow(b2, t);
  for (let p = 0; p < n; p++) {
    st.m[p] = b1 * st.m[p] + (1 - b1) * grad[p];
    st.v[p] = b2 * st.v[p] + (1 - b2) * grad[p] * grad[p];
    const mh = st.m[p] / c1, vh = st.v[p] / c2;
    st.theta[p] += cfg.lr * mh / (Math.sqrt(vh) + epsA);
  }

  let suma = 0, mx = -Infinity, mn = Infinity;
  for (const s of scores) { suma += s; if (s > mx) mx = s; if (s < mn) mn = s; }
  return { gen: g + 1, mediaPob: suma / P, maxPob: mx, minPob: mn };
}

// ---------------------------------------------------------------------------
// Arranque por imitación (opcional, --imitacion N): DAgger con el PD como profesor.
// Solo sirve para arrancar la ES; el objetivo final sigue siendo el fitness de la batería de entrenamiento.
// ---------------------------------------------------------------------------
// Derivada exacta de activar(x) = x(27+x²)/(27+9x²) con recorte en ±3 (0 fuera del recorte).
function dActivar(x) {
  if (x > 3 || x < -3) return 0;
  const x2 = x * x, d = 27 + 9 * x2, t = x2 - 9;
  return 9 * t * t / (d * d);
}

// Offsets de cada capa dentro del arreglo plano (mismo orden que red.js).
function offsetsCapas(arq) {
  const t = [6].concat(arq.ocultas, [5]);
  const offs = [];
  let p = 0;
  for (let l = 0; l < t.length - 1; l++) {
    offs.push({ inicio: p, nIn: t[l], nOut: t[l + 1], bInicio: p + t[l] * t[l + 1] });
    p += t[l] * t[l + 1] + t[l + 1];
  }
  return offs;
}

// Gradiente de la entropía cruzada (softmax) de un ejemplo, acumulado en grad.
function gradEjemplo(capas, offs, x, y, grad) {
  const L = capas.length;
  const A = [x], Z = [];
  let a = x;
  for (let l = 0; l < L; l++) {
    const c = capas[l], z = new Array(c.nOut);
    for (let j = 0; j < c.nOut; j++) {
      let s = c.b[j];
      for (let i = 0; i < c.nIn; i++) s += c.W[j * c.nIn + i] * a[i];
      z[j] = s;
    }
    Z.push(z);
    a = (l < L - 1) ? z.map(R.activar) : z;
    A.push(a);
  }
  const logits = Z[L - 1];
  let mx = logits[0];
  for (let j = 1; j < logits.length; j++) if (logits[j] > mx) mx = logits[j];
  const ex = logits.map(function (v) { return Math.exp(v - mx); });
  let se = 0;
  for (const e of ex) se += e;
  const p = ex.map(function (e) { return e / se; });
  const loss = -Math.log(p[y] + 1e-12);
  let dz = p.slice();
  dz[y] -= 1;
  for (let l = L - 1; l >= 0; l--) {
    const c = capas[l], o = offs[l], aPrev = A[l];
    for (let j = 0; j < c.nOut; j++) {
      grad[o.bInicio + j] += dz[j];
      for (let i = 0; i < c.nIn; i++) grad[o.inicio + j * c.nIn + i] += dz[j] * aPrev[i];
    }
    if (l > 0) {
      const da = new Array(c.nIn).fill(0);
      for (let j = 0; j < c.nOut; j++) {
        for (let i = 0; i < c.nIn; i++) da[i] += c.W[j * c.nIn + i] * dz[j];
      }
      const zPrev = Z[l - 1];
      dz = da.map(function (v, i) { return v * dActivar(zPrev[i]); });
    }
  }
  return loss;
}

// Entrenamiento supervisado (Adam, minibatch). Devuelve el nuevo arreglo plano.
function entrenarSupervisado(arq, theta, X, Y, epocas, lr, rng) {
  const offs = offsetsCapas(arq);
  const n = theta.length;
  const w = theta.slice();
  const m = new Array(n).fill(0), v = new Array(n).fill(0);
  const B = 128;
  let t = 0;
  const idx = X.map(function (_, i) { return i; });
  for (let ep = 0; ep < epocas; ep++) {
    for (let i = idx.length - 1; i > 0; i--) {   // barajado Fisher–Yates
      const j = Math.floor(rng() * (i + 1));
      const tmp = idx[i]; idx[i] = idx[j]; idx[j] = tmp;
    }
    for (let s = 0; s < idx.length; s += B) {
      const grad = new Array(n).fill(0);
      const fin = Math.min(s + B, idx.length);
      const capas = R.desaplanar(arq, w);
      for (let q = s; q < fin; q++) gradEjemplo(capas, offs, X[idx[q]], Y[idx[q]], grad);
      t++;
      const c1 = 1 - Math.pow(0.9, t), c2 = 1 - Math.pow(0.999, t);
      const nb = fin - s;
      for (let p = 0; p < n; p++) {
        const g = grad[p] / nb;
        m[p] = 0.9 * m[p] + 0.1 * g;
        v[p] = 0.999 * v[p] + 0.001 * g * g;
        w[p] -= lr * (m[p] / c1) / (Math.sqrt(v[p] / c2) + 1e-8);
      }
    }
  }
  return w;
}

// DAgger: iteración 0 = profesor puro; iteraciones siguientes mezclan con la red (β = 0.5^it).
function dagger(arq, cfg, pool, val, rng) {
  const pd = C.pdDiscreto;
  let theta = R.inicializar(arq, F.mulberry32(cfg.semilla));
  const X = [], Y = [];
  const log = [];
  for (let it = 0; it <= cfg.imitacion; it++) {
    const beta = it === 0 ? 1 : Math.pow(0.5, it);
    const capas = R.desaplanar(arq, theta);
    for (const esc of pool) {
      const sim = F.crearSim(esc);
      while (!sim.terminado()) {
        const obs = sim.observar();
        const etiqueta = pd.decidir(sim);
        X.push(obs);
        Y.push(etiqueta);
        const a = (it === 0 || rng() < beta) ? etiqueta : R.argmax(R.inferir(capas, obs));
        sim.paso(a);
      }
    }
    theta = entrenarSupervisado(arq, theta, X, Y, cfg.epocasImit, cfg.lrImit, rng);
    // Acuerdo con el profesor sobre el propio conjunto y rendimiento en validación.
    const capasNuevas = R.desaplanar(arq, theta);
    let ok = 0;
    for (let q = 0; q < X.length; q++) if (R.argmax(R.inferir(capasNuevas, X[q])) === Y[q]) ok++;
    const v = evaluar(theta, val, cfg);
    const fila = { iter: it, beta: beta, muestras: X.length, acuerdo: round4(ok / X.length),
      valPctMedio: round4(v.pct), valPctMinimo: round4(v.min), valChoques: v.choques };
    log.push(fila);
    console.log(`imitación it ${it}: β=${round4(beta)} muestras ${X.length} · acuerdo con PD ${fila.acuerdo} · val pct ${fila.valPctMedio} min ${fila.valPctMinimo} choques ${v.choques}`);
  }
  return { theta: theta, log: log };
}

// ---------------------------------------------------------------------------
// Persistencia
// ---------------------------------------------------------------------------
function cfgGuardada(cfg) {
  const o = {};
  CLAVES_CONGRUENCIA.forEach(function (k) { o[k] = cfg[k]; });
  return o;
}

function guardarJSON(ruta, obj) {
  fs.writeFileSync(ruta, JSON.stringify(obj, null, 2) + '\n', 'utf8');
}

function escribirModelo(salida, modelo) {
  const texto = JSON.stringify(modelo, null, 2);
  fs.writeFileSync(path.join(salida, 'red.json'), texto + '\n', 'utf8');
  const cabecera = '// Generado por sim/entrenar.js. No editar a mano.\n' +
    '// Mismos pesos que red.json en esta carpeta. Carga: <script src="modelo/red.js"></script>\n';
  fs.writeFileSync(path.join(salida, 'red.js'), cabecera + 'window.RED_PESOS = ' + texto + ';\n', 'utf8');
}

// Comprueba que red.json y red.js contienen exactamente los mismos pesos y arquitectura.
function verificarModelo(salida) {
  const json = JSON.parse(fs.readFileSync(path.join(salida, 'red.json'), 'utf8'));
  const vm = require('vm');
  const ventana = {};
  ventana.window = ventana;
  vm.createContext(ventana);
  vm.runInContext(fs.readFileSync(path.join(salida, 'red.js'), 'utf8'), ventana);
  // Se compara serializado: el objeto de vm pertenece a otro realm y deepStrictEqual fallaría por prototipo.
  assert.strictEqual(JSON.stringify(ventana.RED_PESOS), JSON.stringify(json), 'red.json y red.js no coinciden');
  return json;
}

// ---------------------------------------------------------------------------
// Principal
// ---------------------------------------------------------------------------
function main() {
  const cfg = leerArgs(process.argv.slice(2));
  cfg.arq = R.normalizarArquitectura({ ocultas: cfg.ocultas });
  const salida = cfg.salida ? path.resolve(cfg.salida) : path.join(RAIZ, 'modelo');
  fs.mkdirSync(salida, { recursive: true });
  const ruta = path.join(salida, 'checkpoint.json');

  const usadas = new Set();
  const pool = generarEscenarios(cfg.pool, SEMILLA_ENTRENO, 'ENT', usadas);
  const val = generarEscenarios(cfg.val, SEMILLA_VALIDACION, 'VAL', usadas);
  afirmarSinSemillasDeBateria(pool, 'entrenamiento');
  afirmarSinSemillasDeBateria(val, 'validación');
  const semillasPool = new Set(pool.map(function (e) { return e.semilla; }));
  for (const v of val) {
    assert.ok(!semillasPool.has(v.semilla), `ASERCIÓN FALLIDA: semilla ${v.semilla} repetida entre entrenamiento y validación`);
  }

  let st;
  if (fs.existsSync(ruta) && cfg.reanudar) {
    st = JSON.parse(fs.readFileSync(ruta, 'utf8'));
    const ahora = JSON.stringify(cfgGuardada(cfg)), antes = JSON.stringify(st.cfg);
    if (ahora !== antes) {
      throw new Error(`la configuración no coincide con el checkpoint.\n  guardada: ${antes}\n  actual:   ${ahora}`);
    }
  } else if (fs.existsSync(ruta) && !cfg.reiniciar) {
    throw new Error(`ya existe ${ruta}. Usa --reanudar para continuar o --reiniciar para empezar de cero.`);
  } else {
    const n = R.numParametros(cfg.arq);
    let theta0, imitLog = null;
    if (cfg.imitacion > 0) {
      const d = dagger(cfg.arq, cfg, pool, val, F.mulberry32(cfg.semilla + 99));
      theta0 = d.theta;
      imitLog = d.log;
    } else {
      theta0 = R.inicializar(cfg.arq, F.mulberry32(cfg.semilla));
    }
    st = {
      gen: 0,
      theta: theta0,
      m: new Array(n).fill(0),
      v: new Array(n).fill(0),
      adamT: 0,
      mejor: null,
      curva: [],
      imitLog: imitLog,
      cfg: cfgGuardada(cfg)
    };
  }

  console.log(`arquitectura: 6-${cfg.ocultas.join('-')}-5 · parámetros: ${st.theta.length} · salida: ${salida}`);
  console.log(`entrenamiento: ${pool.length} escenarios · validación: ${val.length} · k/gen: ${cfg.k} · pob: ${cfg.pob} · σ=${cfg.sigma} · lr=${cfg.lr}`);

  const inicioGen = st.gen;
  for (let i = 0; i < cfg.gens; i++) {
    const t0 = Date.now();
    const rec = generacion(st.gen, st, cfg, pool);
    const ultima = (i === cfg.gens - 1);
    if (rec.gen % cfg.evalCada === 0 || ultima) {
      const v = evaluar(st.theta, val, cfg);
      const fila = {
        gen: rec.gen,
        trainMedia: round4(rec.mediaPob), trainMax: round4(rec.maxPob), trainMin: round4(rec.minPob),
        valPuntuacion: round4(v.score), valPctMedio: round4(v.pct), valPctMinimo: round4(v.min), valChoques: v.choques
      };
      st.curva.push(fila);
      if (!st.mejor || v.score > st.mejor.puntuacion) {
        st.mejor = { gen: rec.gen, puntuacion: v.score, pctMedio: v.pct, pctMinimo: v.min, choques: v.choques, theta: st.theta.slice() };
      }
      console.log(`gen ${rec.gen}: train media ${fila.trainMedia} max ${fila.trainMax} | val pct ${fila.valPctMedio} min ${fila.valPctMinimo} choques ${v.choques} | mejor gen ${st.mejor.gen} (${round4(st.mejor.puntuacion)}) | ${(Date.now() - t0)} ms`);
      st.gen = rec.gen;
      guardarJSON(ruta, st);
    } else {
      st.gen = rec.gen;
      if (rec.gen % 10 === 0) console.log(`gen ${rec.gen}: train media ${round4(rec.mediaPob)} max ${round4(rec.maxPob)} (${Date.now() - t0} ms)`);
    }
  }
  guardarJSON(ruta, st);
  guardarJSON(path.join(salida, 'curva_aprendizaje.json'), st.curva);

  if (!st.mejor) {
    console.log('sin evaluaciones de validación todavía: no se escribe modelo');
    return;
  }
  const modelo = {
    arquitectura: { entradas: 6, ocultas: cfg.arq.ocultas.slice(), salidas: 5, activacion: R.ACTIVACION },
    pesos: st.mejor.theta,
    metadatos: {
      semilla: cfg.semilla,
      algoritmo: 'OpenAI-ES (muestreo antitético) + Adam, desde cero',
      hiperparametros: {
        poblacion: cfg.pob, sigma: cfg.sigma, lr: cfg.lr, escenariosPorGeneracion: cfg.k,
        escenariosEntrenamiento: cfg.pool, escenariosValidacion: cfg.val, penalizacionChoque: cfg.penal,
        semillaEscenariosEntrenamiento: SEMILLA_ENTRENO, semillaEscenariosValidacion: SEMILLA_VALIDACION,
        imitacionDAgger: cfg.imitacion, epocasImit: cfg.epocasImit, lrImit: cfg.lrImit
      },
      arranque: st.imitLog ? 'imitación DAgger del PD + ES' : 'aleatorio (Xavier) + ES',
      imitacion: st.imitLog,
      generacionMejor: st.mejor.gen,
      generacionesTotales: st.gen,
      fitnessValidacion: {
        puntuacion: round4(st.mejor.puntuacion), pctMedio: round4(st.mejor.pctMedio),
        pctMinimo: round4(st.mejor.pctMinimo), choques: st.mejor.choques
      },
      numParametros: st.theta.length
    }
  };
  escribirModelo(salida, modelo);
  verificarModelo(salida);
  console.log(`modelo escrito (gen ${st.mejor.gen}, validación pct medio ${round4(st.mejor.pctMedio)}, mínimo ${round4(st.mejor.pctMinimo)}, choques ${st.mejor.choques}); red.json y red.js verificados.`);
  console.log(`generaciones en esta tanda: ${st.gen - inicioGen} · total: ${st.gen}`);
}

function round4(x) { return Math.round(x * 10000) / 10000; }

try {
  main();
} catch (e) {
  console.error(`error: ${e.message}`);
  process.exitCode = 1;
}
