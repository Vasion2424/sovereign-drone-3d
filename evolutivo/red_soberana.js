/*
 * red_soberana.js — pool de neuronas crecible acoplado a la red entrenada del dron (UMD, determinista).
 *
 * Origen de las reglas: sovereign_growing_subword.py
 *   SovereignFFN (216-327), SovereignRules (648-979), consider_growth (1394-1520).
 *
 * Estructura:
 *   - BLOQUE ORIGINAL: las 24 neuronas ocultas de modelo/red.json (una capa, tanh racional, 5 logits).
 *     Se evalúan exactamente como sim/red.js: s = sesgo + Σ w·a en orden de índice, luego activar(s).
 *   - POOL: neuronas ocultas en PARALELO al bloque original. Leen las 6 entradas y escriben a las 5 salidas.
 *     Hasta 24 neuronas (total <= 48). Cada neurona y cada ruta del pool tiene "vida"; vida <= 0 = desactivada.
 *     Toda neurona o ruta nueva nace con peso 0 y sesgo 0 → la salida no cambia al crecer, bit a bit
 *     (activar(0) = +0, y +0·x = +0 no altera la suma).
 *   - CRECIMIENTO: crecer() añade 4 neuronas del pool, solo si consider_growth(historial) lo permite
 *     (estancamiento de 4 evaluaciones con presión de capacidad, o plateau persistente de 8;
 *     gracia de 8 evaluaciones tras cada crecimiento).
 *   - DEGRADACIÓN GRADUAL: las originales empiezan protegidas (tasa 0). Su plasticidad sube por fases
 *     0 → 0,1 → 0,25 → 0,5 de la tasa del pool (cfg.tasas). Solo desde la fase 2 (cfg.reglas.poda.desdeFase)
 *     pueden podarse nodos originales, y como máximo floor(0,25 · 24) = 6 en total.
 *
 * Equivalencia de "ciclo" con la py: 1 ciclo = 1 llamada a ciclo() = 1 actualización de entrenamiento
 * (la py avanza 1 ciclo por paso de entrenamiento; aquí, por actualización del optimizador ES).
 *   - Ventana de uso = 200 ciclos (WINDOW).
 *   - Conservación cada 10 ciclos (CONSERVE_INTERVAL): uso >= 8 en los últimos 10 → vida +1.
 *   - Poda probabilística (PRUNE_PROBABILITY = 0,25) de rutas y nodos sin uso en esos 10 ciclos: vida −1.
 *   - Mutación cada 200 ciclos: uso >= 120 en la ventana → vida +30 (nodo) / +60 (ruta), una sola vez.
 *   - Creación periódica cada 50 ciclos (CREATE_INTERVAL): revive un nodo del pool ya habilitado.
 *   - min_active = 4: no se poda ningún nodo si quedan <= 4 activos.
 *
 * Diferencias deliberadas con la py (también en NOTAS_red.md):
 *   - Pesos nuevos = 0 (la py usa normal(0, 0.18)). Así la salida no cambia al crecer.
 *   - Crecimiento y creación periódica toman el uso de la ventana (la py usa el ciclo actual).
 *   - La creación periódica no abre capacidad nueva; la capacidad solo sube con crecer().
 *   - Las rutas de las originales no se podan: solo sus nodos, con tope (ver arriba).
 *
 * Determinismo: solo + - * / sqrt y la tanh racional de sim/red.js. PRNG mulberry32 con semilla.
 * No usa Math.random, exp ni log.
 *
 * Node:      const RS = require('./red_soberana.js');   // { crear, activar, ENTRADAS, SALIDAS }
 * Navegador: <script src="evolutivo/red_soberana.js"></script> → window.DronRedSoberana
 */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module && module.exports) {
    module.exports = fabrica();
  } else {
    raiz.DronRedSoberana = fabrica();
  }
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  var ENTRADAS = 6;
  var SALIDAS = 5;

  // tanh racional idéntica a sim/red.js (recorte en ±3).
  function activar(x) {
    if (x > 3) x = 3;
    else if (x < -3) x = -3;
    return x * (27 + x * x) / (27 + 9 * x * x);
  }

  function fallo(msg) { return new Error('red_soberana: ' + msg); }
  function mod(a, m) { return ((a % m) + m) % m; }
  function zeros(n) { return new Array(n).fill(0); }

  function argmax(v) {
    var mejor = 0;
    for (var i = 1; i < v.length; i++) if (v[i] > v[mejor]) mejor = i;
    return mejor;
  }

  function maxAbs(a) {
    var m = 0;
    for (var i = 0; i < a.length; i++) { var v = Math.abs(a[i]); if (v > m) m = v; }
    return m;
  }

  // Claves obligatorias de config.json (ruta con puntos).
  var CLAVES_CFG = [
    'red.ocultasOriginales', 'red.poolInicial',
    'limites.maxNuevas', 'limites.paso',
    'reglas.ventana', 'reglas.umbralUsoRelativo', 'reglas.minActive',
    'reglas.conservacion.intervalo', 'reglas.conservacion.usosMinimos',
    'reglas.poda.probabilidad', 'reglas.poda.desdeFase',
    'reglas.creacion.intervalo', 'reglas.creacion.vidaNodo', 'reglas.creacion.vidaRuta',
    'reglas.vidaInicial.nodoOriginal', 'reglas.vidaInicial.rutaOriginal',
    'reglas.mutacion.activa', 'reglas.mutacion.umbralUsos', 'reglas.mutacion.bonoNodo', 'reglas.mutacion.bonoRuta',
    'crecimiento.estancamientoEvals', 'crecimiento.toleranciaPlateau', 'crecimiento.plateauLargo',
    'crecimiento.graciaTrasCrecer', 'crecimiento.caidaValMax', 'crecimiento.caidaTrainMax',
    'crecimiento.brechaAviso', 'crecimiento.umbralActivo', 'crecimiento.umbralUsado',
    'fases.faseInicial', 'fases.topeOriginalesPodadasFrac',
    'tasas.pool', 'tasas.originalesPorFase',
    'semillas.red', 'semillas.offsetReglas'
  ];

  function leerRuta(obj, ruta) {
    var cur = obj, partes = ruta.split('.');
    for (var i = 0; i < partes.length; i++) {
      if (cur === null || typeof cur !== 'object' || !(partes[i] in cur)) throw fallo('falta cfg.' + ruta);
      cur = cur[partes[i]];
    }
    return cur;
  }

  function validarCfg(cfg) {
    if (!cfg || typeof cfg !== 'object') throw fallo('cfg es obligatorio (contenido de config.json)');
    CLAVES_CFG.forEach(function (r) { leerRuta(cfg, r); });
    var c = cfg;
    if (c.limites.maxNuevas < 0 || c.limites.paso < 1 || c.limites.maxNuevas % c.limites.paso !== 0) {
      throw fallo('limites: maxNuevas debe ser múltiplo de paso');
    }
    if (c.red.poolInicial < 0 || c.red.poolInicial > c.limites.maxNuevas) throw fallo('red.poolInicial fuera de rango');
    if (c.reglas.ventana < c.reglas.conservacion.intervalo) throw fallo('ventana debe ser >= intervalo de conservación');
    if (c.reglas.poda.probabilidad < 0 || c.reglas.poda.probabilidad > 1) throw fallo('probabilidad de poda fuera de [0,1]');
    if (!Array.isArray(c.tasas.originalesPorFase) || c.tasas.originalesPorFase.length < 1) throw fallo('tasas.originalesPorFase vacío');
    if (c.fases.faseInicial < 0 || c.fases.faseInicial > c.tasas.originalesPorFase.length - 1) throw fallo('fases.faseInicial fuera de rango');
  }

  function normalizarHistorial(h) {
    if (!Array.isArray(h)) throw fallo('el historial debe ser un array de {train, val}');
    return h.map(function (e, idx) {
      if (!e || typeof e.train !== 'number' || typeof e.val !== 'number' || !isFinite(e.train) || !isFinite(e.val)) {
        throw fallo('historial[' + idx + '] necesita train y val numéricos (val: pérdida, menor = mejor)');
      }
      return { train: e.train, val: e.val };
    });
  }

  // ---------------------------------------------------------------------------
  // crear(redJson, cfg, semilla)
  // ---------------------------------------------------------------------------
  function crear(redJson, cfg, semilla) {
    validarCfg(cfg);
    var NO = cfg.red.ocultasOriginales;
    var NP = cfg.limites.maxNuevas;
    var N = NO + NP;                       // neuronas ocultas totales posibles (<= 48)
    var NI = ENTRADAS, NS = SALIDAS;
    var NPLANO = NO * NI + NO + NS * NO + NS;

    var arq = redJson && redJson.arquitectura;
    if (!arq || !Array.isArray(arq.ocultas) || arq.ocultas.length !== 1 || arq.ocultas[0] !== NO) {
      throw fallo('redJson debe tener una sola capa oculta de ' + NO + ' neuronas');
    }
    if (!Array.isArray(redJson.pesos) || redJson.pesos.length !== NPLANO) {
      throw fallo('redJson.pesos debe tener ' + NPLANO + ' valores');
    }
    if (semilla === undefined || semilla === null) semilla = cfg.semillas.red;

    // Pesos de red.json (layout plano): W1 (24×6) | b1 (24) | W2 (5×24) | b2 (5)
    var W0 = redJson.pesos.slice();
    var OFF_B1 = NO * NI, OFF_W2 = OFF_B1 + NO, OFF_B2 = OFF_W2 + NS * NO;

    // Layout interno (N = 48 como máximo):
    //   W1[k*6+i]  entrada i → neurona k        b1[k]
    //   W2[j*N+k]  neurona k → salida j         b2[j]
    var W1 = zeros(N * NI), b1 = zeros(N), W2 = zeros(NS * N), b2 = zeros(NS);
    var k, i, j, p, q;
    for (k = 0; k < NO; k++) {
      for (i = 0; i < NI; i++) W1[k * NI + i] = W0[k * NI + i];
      b1[k] = W0[OFF_B1 + k];
      for (j = 0; j < NS; j++) W2[j * N + k] = W0[OFF_W2 + j * NO + k];
    }
    for (j = 0; j < NS; j++) b2[j] = W0[OFF_B2 + j];

    // Vidas (lifeIn/lifeOut = vida de ruta; nodeLife = vida de nodo). Máscara = vida > 0.
    var rs = (semilla + cfg.semillas.offsetReglas) | 0;   // mismo offset que rng de la py (seed + 77777)
    var lifeIn = zeros(N * NI), lifeOut = zeros(NS * N), nodeLife = zeros(N);
    var inMut = zeros(N * NI), outMut = zeros(NS * N), nodeMut = zeros(N);
    var vIni = cfg.reglas.vidaInicial;
    for (k = 0; k < NO; k++) {
      nodeLife[k] = vIni.nodoOriginal;
      for (i = 0; i < NI; i++) lifeIn[k * NI + i] = vIni.rutaOriginal;
      for (j = 0; j < NS; j++) lifeOut[j * N + k] = vIni.rutaOriginal;
    }

    var poolHab = 0;                       // neuronas del pool habilitadas (crecen de 4 en 4)
    var cicloN = 0;
    var fase = cfg.fases.faseInicial;
    var podasOrig = 0;                     // nodos originales podados (tope)
    var topeOrig = Math.floor(cfg.fases.topeOriginalesPodadasFrac * NO);
    var crecimientos = 0;
    var longAlCrecer = null;               // longitud del historial en el último crecimiento
    var ultimoHistorial = [];

    // Ventana de uso (como usage_in / usage_out / usage_node de la py): una fila por ciclo.
    var V = cfg.reglas.ventana;
    var usoIn = [], usoOut = [], usoNodo = [];
    for (var s = 0; s < V; s++) { usoIn.push(zeros(N * NI)); usoOut.push(zeros(NS * N)); usoNodo.push(zeros(N)); }
    // Acumuladores del forward (media por ciclo cuando ciclo() no recibe usos explícitos).
    var accIn = zeros(N * NI), accOut = zeros(NS * N), accNodo = zeros(N), accN = 0;

    var cont = {
      conservados_nodos: 0, conservados_rutas: 0,
      podadas_nodos: 0, podadas_rutas: 0,
      creados_nodos: 0, creados_rutas: 0,
      mutados_nodos: 0, mutados_rutas: 0
    };

    // --- PRNG mulberry32 (estado entero, reanudable con snapshot) ----------
    function rand() {
      rs = (rs + 0x6D2B79F5) | 0;
      var t = rs;
      t = Math.imul(t ^ (t >>> 15), 1 | t);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    // --- Utilidades de estado ---------------------------------------------
    function countActivos() {
      var c = 0;
      for (var k = 0; k < N; k++) if (nodeLife[k] > 0) c++;
      return c;
    }
    function originalesVivas() {
      var c = 0;
      for (var k = 0; k < NO; k++) if (nodeLife[k] > 0) c++;
      return c;
    }
    function tasaOrig() { return cfg.tasas.pool * cfg.tasas.originalesPorFase[fase]; }
    function tasaNeurona(kk) {
      if (kk < NO) return tasaOrig();
      return nodeLife[kk] > 0 ? cfg.tasas.pool : 0;
    }

    // Deja la neurona h con pesos 0, sesgo 0 y sin vidas ni marcas de mutación.
    function nuevaNeurona(h) {
      for (var ii = 0; ii < NI; ii++) { W1[h * NI + ii] = 0; lifeIn[h * NI + ii] = 0; inMut[h * NI + ii] = 0; }
      b1[h] = 0; nodeMut[h] = 0; nodeLife[h] = 0;
      for (var jj = 0; jj < NS; jj++) { W2[jj * N + h] = 0; lifeOut[jj * N + h] = 0; outMut[jj * N + h] = 0; }
    }

    // Habilita n neuronas del pool con vida de nodo y de ruta (todas las rutas de entrada y salida), pesos 0.
    function activarNuevas(n) {
      var R = cfg.reglas.creacion;
      for (var t = 0; t < n; t++) {
        var h = NO + poolHab;
        nuevaNeurona(h);
        nodeLife[h] = R.vidaNodo;
        for (var ii = 0; ii < NI; ii++) lifeIn[h * NI + ii] = R.vidaRuta;
        for (var jj = 0; jj < NS; jj++) lifeOut[jj * N + h] = R.vidaRuta;
        poolHab++;
        cont.creados_nodos++;
        cont.creados_rutas += NI + NS;
      }
    }

    // --- Forward ------------------------------------------------------------
    // Igual que sim/red.js para las originales (mismo orden de suma, misma activación).
    // Las neuronas/rutas del pool con vida <= 0 no aportan.
    function forward(obs) {
      if (!obs || obs.length !== NI) throw fallo('obs debe tener ' + NI + ' valores');
      var h = zeros(N);
      var kk, ii, jj;
      for (kk = 0; kk < N; kk++) {
        if (nodeLife[kk] <= 0) continue;
        var s = b1[kk], base = kk * NI;
        for (ii = 0; ii < NI; ii++) {
          if (lifeIn[base + ii] > 0) s += W1[base + ii] * obs[ii];
        }
        h[kk] = activar(s);
      }
      var logits = new Array(NS);
      for (jj = 0; jj < NS; jj++) {
        var s2 = b2[jj], bj = jj * N;
        for (kk = 0; kk < N; kk++) {
          if (nodeLife[kk] > 0 && lifeOut[bj + kk] > 0) s2 += W2[bj + kk] * h[kk];
        }
        logits[jj] = s2;
      }
      // Acumulación de uso (|x·w| y |h·w| como en la py); se usa en ciclo() sin argumento.
      accN++;
      for (kk = 0; kk < N; kk++) {
        if (nodeLife[kk] <= 0) continue;
        accNodo[kk] += Math.abs(h[kk]);
        for (ii = 0; ii < NI; ii++) {
          if (lifeIn[kk * NI + ii] > 0) accIn[kk * NI + ii] += Math.abs(obs[ii] * W1[kk * NI + ii]);
        }
      }
      for (jj = 0; jj < NS; jj++) {
        for (kk = 0; kk < N; kk++) {
          if (nodeLife[kk] > 0 && lifeOut[jj * N + kk] > 0) accOut[jj * N + kk] += Math.abs(h[kk] * W2[jj * N + kk]);
        }
      }
      return { logits: logits, accion: argmax(logits) };
    }

    function reiniciarUso() {
      accIn.fill(0); accOut.fill(0); accNodo.fill(0); accN = 0;
    }

    // --- Ciclo (1 actualización de entrenamiento) ----------------------------
    function sumar(filas, tam, ids) {
      var r = zeros(tam);
      for (var t = 0; t < ids.length; t++) {
        var a = filas[ids[t]];
        for (var q2 = 0; q2 < tam; q2++) r[q2] += a[q2];
      }
      return r;
    }
    function idsTodos() {
      var ids = [];
      for (var t = 0; t < V; t++) ids.push(t);
      return ids;
    }

    // usos (opcional): { entrada: N*6, salida: 5*N, nodo: N } con uso medio por ciclo.
    // Sin argumento: usa la media de los forward() desde el ciclo anterior.
    function ciclo(usos) {
      var u;
      if (usos !== undefined && usos !== null) {
        if (!usos.entrada || !usos.salida || !usos.nodo ||
            usos.entrada.length !== N * NI || usos.salida.length !== NS * N || usos.nodo.length !== N) {
          throw fallo('usos mal formados: entrada[' + (N * NI) + '], salida[' + (NS * N) + '], nodo[' + N + ']');
        }
        u = usos;
      } else {
        u = {
          entrada: accIn.map(function (v) { return accN ? v / accN : 0; }),
          salida: accOut.map(function (v) { return accN ? v / accN : 0; }),
          nodo: accNodo.map(function (v) { return accN ? v / accN : 0; })
        };
        reiniciarUso();
      }
      cicloN++;
      var c = cicloN, slot = mod(c, V), R = cfg.reglas;
      var prob = R.poda.probabilidad;

      // Máscaras al inicio del ciclo (como mask_in / mask_out de la py).
      var mN = zeros(N), mIn = zeros(N * NI), mOut = zeros(NS * N);
      for (k = 0; k < N; k++) mN[k] = nodeLife[k] > 0 ? 1 : 0;
      for (p = 0; p < N * NI; p++) mIn[p] = (lifeIn[p] > 0 && mN[Math.floor(p / NI)]) ? 1 : 0;
      for (q = 0; q < NS * N; q++) mOut[q] = (lifeOut[q] > 0 && mN[q % N]) ? 1 : 0;

      // Umbrales relativos al máximo del ciclo (tx = max(máx·0,10, 1e-12) en la py).
      var um = R.umbralUsoRelativo;
      var tx = Math.max(maxAbs(u.entrada) * um, 1e-12);
      var ty = Math.max(maxAbs(u.salida) * um, 1e-12);
      var tn = Math.max(maxAbs(u.nodo) * um, 1e-12);
      var uI = usoIn[slot], uO = usoOut[slot], uN = usoNodo[slot];
      for (p = 0; p < N * NI; p++) uI[p] = (u.entrada[p] > tx && mIn[p]) ? 1 : 0;
      for (q = 0; q < NS * N; q++) uO[q] = (u.salida[q] > ty && mOut[q]) ? 1 : 0;
      for (k = 0; k < N; k++) uN[k] = (u.nodo[k] > tn && mN[k]) ? 1 : 0;

      // --- CONSERVACIÓN Y PODA (cada CONSERVE_INTERVAL ciclos) -----------
      var CI = R.conservacion.intervalo, UMC = R.conservacion.usosMinimos;
      if (c % CI === 0) {
        var ids = [];
        for (var kk = 0; kk < CI; kk++) ids.push(mod(c - kk, V));
        var cN = sumar(usoNodo, N, ids), cI = sumar(usoIn, N * NI, ids), cO = sumar(usoOut, NS * N, ids);

        for (k = 0; k < N; k++) if (cN[k] >= UMC && mN[k]) { nodeLife[k] += 1; cont.conservados_nodos++; }
        for (p = 0; p < N * NI; p++) if (cI[p] >= UMC && mIn[p]) { lifeIn[p] += 1; cont.conservados_rutas++; }
        for (q = 0; q < NS * N; q++) if (cO[q] >= UMC && mOut[q]) { lifeOut[q] += 1; cont.conservados_rutas++; }

        // Poda de rutas del pool (las rutas de las originales no se podan).
        for (p = NO * NI; p < N * NI; p++) {
          if (lifeIn[p] > 0 && cI[p] === 0 && rand() < prob) {
            lifeIn[p] -= 1;
            if (lifeIn[p] === 0) cont.podadas_rutas++;
          }
        }
        for (q = 0; q < NS * N; q++) {
          if ((q % N) >= NO && lifeOut[q] > 0 && cO[q] === 0 && rand() < prob) {
            lifeOut[q] -= 1;
            if (lifeOut[q] === 0) cont.podadas_rutas++;
          }
        }

        // Poda de nodos. min_active: no se poda si quedan <= minActive activos.
        // Originales: solo desde desdeFase y con tope de podas (25 % de 24).
        for (k = 0; k < N; k++) {
          if (nodeLife[k] > 0 && cN[k] === 0) {
            if (countActivos() <= R.minActive) break;
            if (k < NO && (fase < R.poda.desdeFase || podasOrig >= topeOrig)) continue;
            if (rand() < prob) {
              nodeLife[k] -= 1;
              if (nodeLife[k] === 0) {
                cont.podadas_nodos++;
                if (k < NO) podasOrig++;
              }
            }
          }
        }
      }

      // --- MUTACIÓN (cada ventana ciclos) ---------------------------------
      if (R.mutacion.activa && c % V === 0) {
        var todos = idsTodos();
        var tN = sumar(usoNodo, N, todos), tI = sumar(usoIn, N * NI, todos), tO = sumar(usoOut, NS * N, todos);
        var UMM = R.mutacion.umbralUsos;
        for (k = 0; k < N; k++) {
          if (tN[k] >= UMM && nodeLife[k] > 0 && !nodeMut[k]) {
            nodeMut[k] = 1; nodeLife[k] += R.mutacion.bonoNodo; cont.mutados_nodos++;
          }
        }
        for (p = 0; p < N * NI; p++) {
          if (tI[p] >= UMM && lifeIn[p] > 0 && !inMut[p]) {
            inMut[p] = 1; lifeIn[p] += R.mutacion.bonoRuta; cont.mutados_rutas++;
          }
        }
        for (q = 0; q < NS * N; q++) {
          if (tO[q] >= UMM && lifeOut[q] > 0 && !outMut[q]) {
            outMut[q] = 1; lifeOut[q] += R.mutacion.bonoRuta; cont.mutados_rutas++;
          }
        }
      }

      // --- CREACIÓN PERIÓDICA (cada CREATE_INTERVAL ciclos) ---------------
      // Revive un nodo del pool ya habilitado, con pesos 0 y una ruta de entrada y una de salida
      // (las de mayor uso en la ventana, como en la py).
      if (c % R.creacion.intervalo === 0) {
        var reserva = [];
        for (k = NO; k < NO + poolHab; k++) if (nodeLife[k] <= 0) reserva.push(k);
        if (reserva.length > 0) {
          var h = reserva[reserva.length - 1];
          var todos2 = idsTodos();
          var tI2 = sumar(usoIn, N * NI, todos2), tO2 = sumar(usoOut, NS * N, todos2);
          var porEntrada = zeros(NI), porSalida = zeros(NS);
          for (p = 0; p < N * NI; p++) porEntrada[p % NI] += tI2[p];
          for (q = 0; q < NS * N; q++) porSalida[Math.floor(q / N)] += tO2[q];
          var xIdx = argmax(porEntrada), yIdx = argmax(porSalida);
          nuevaNeurona(h);
          nodeLife[h] = R.creacion.vidaNodo;
          lifeIn[h * NI + xIdx] = R.creacion.vidaRuta;
          lifeOut[yIdx * N + h] = R.creacion.vidaRuta;
          cont.creados_nodos++;
          cont.creados_rutas += 2;
        }
      }
      return cicloN;
    }

    // --- Consider_growth y crecimiento -------------------------------------
    function presionCapacidad() {
      var C = cfg.crecimiento;
      var total = NO + poolHab, act = 0, usados = 0;
      for (var kk = 0; kk < total; kk++) {
        if (nodeLife[kk] > 0) {
          act++;
          for (var t = 0; t < V; t++) if (usoNodo[t][kk]) { usados++; break; }
        }
      }
      return (act / total) >= C.umbralActivo && (usados / total) >= C.umbralUsado;
    }

    function considerar(hist) {
      var C = cfg.crecimiento, E = C.estancamientoEvals, tol = C.toleranciaPlateau;
      var n = hist.length;
      var desde = longAlCrecer === null ? 999999 : n - longAlCrecer;
      if (n < E) {
        return { permitido: false, motivo: 'historial corto (' + n + '/' + E + ')', diagnostico: null };
      }
      var oldV = hist[n - E].val, newV = hist[n - 1].val;
      var oldT = hist[n - E].train, newT = hist[n - 1].train;
      var mV = (oldV - newV) / Math.max(Math.abs(oldV), 1e-8);
      var mT = (oldT - newT) / Math.max(Math.abs(oldT), 1e-8);
      var brecha = (newV - newT) / Math.max(Math.abs(newT), 1e-8);
      var diag = {
        mejoraVal: mV, mejoraTrain: mT, brecha: brecha,
        brechaAlta: brecha > C.brechaAviso, evalsDesdeCrecer: desde
      };
      if (mV < C.caidaValMax || mT < C.caidaTrainMax) {
        return { permitido: false, motivo: 'posponer: las métricas empeoraron de forma marcada', diagnostico: diag };
      }
      var estancado = mV < tol && mT < tol;
      var persistente = false;
      var L = C.plateauLargo;
      if (n >= L) {
        var lV = (hist[n - L].val - newV) / Math.max(Math.abs(hist[n - L].val), 1e-8);
        var lT = (hist[n - L].train - newT) / Math.max(Math.abs(hist[n - L].train), 1e-8);
        diag.mejoraValLarga = lV; diag.mejoraTrainLarga = lT;
        persistente = lV < tol && lT < tol;
      }
      var presion = presionCapacidad();
      diag.estancado = estancado; diag.presion = presion; diag.plateauPersistente = persistente;
      if (!(estancado && presion) && !persistente) {
        return { permitido: false, motivo: 'mantener estructura: hay progreso o el estancamiento es reciente', diagnostico: diag };
      }
      if (desde < C.graciaTrasCrecer) {
        return { permitido: false, motivo: 'gracia tras crecer: ' + desde + '/' + C.graciaTrasCrecer, diagnostico: diag };
      }
      return {
        permitido: true,
        motivo: presion ? 'estancamiento con presión de capacidad' : 'estancamiento prolongado sin saturación: expansión exploratoria',
        diagnostico: diag
      };
    }

    // consider_growth(historial): historial = [{train, val}, ...] en orden de evaluación.
    // val = pérdida (menor = mejor). Para fitness ES maximizado, pasa val = 1 − pctMedio, por ejemplo.
    function consider_growth(historial) {
      ultimoHistorial = normalizarHistorial(historial);
      return considerar(ultimoHistorial);
    }

    // crecer(historial?): añade 4 neuronas del pool solo si consider_growth lo permite (y hay tope).
    function crecer(historial) {
      if (historial !== undefined && historial !== null) ultimoHistorial = normalizarHistorial(historial);
      var dec = considerar(ultimoHistorial);
      var total = NO + poolHab;
      if (!dec.permitido) return { crecio: false, creadas: 0, total: total, motivo: dec.motivo };
      var paso = cfg.limites.paso;
      if (poolHab + paso > NP) {
        return { crecio: false, creadas: 0, total: total, motivo: 'tope de crecimiento alcanzado (+' + NP + ')' };
      }
      activarNuevas(paso);
      crecimientos++;
      longAlCrecer = ultimoHistorial.length;
      return { crecio: true, creadas: paso, total: NO + poolHab, motivo: dec.motivo };
    }

    // --- Fases de degradación -----------------------------------------------
    function avanzarFase() {
      var avanzo = fase < cfg.tasas.originalesPorFase.length - 1;
      if (avanzo) fase++;
      return { fase: fase, avanzo: avanzo, tasaOriginales: tasaOrig() };
    }

    // --- Vector de pesos plásticos ------------------------------------------
    // Orden: W1 (48×6), b1 (48), W2 (5×48), b2 (5). Longitud = 581 con N = 48.
    // Tasa por parámetro: originales = tasaOrig() (fase); pool = tasas.pool si vivo; 0 si no.
    // b2 sigue la fase de las originales.
    var LONG_PLAS = N * NI + N + NS * N + NS;
    function mapaPlasticos(fn) {
      var qq = 0, kk, jj;
      for (var pp = 0; pp < N * NI; pp++) fn(qq++, W1, pp, tasaNeurona(Math.floor(pp / NI)));
      for (kk = 0; kk < N; kk++) fn(qq++, b1, kk, tasaNeurona(kk));
      for (jj = 0; jj < NS; jj++) for (kk = 0; kk < N; kk++) fn(qq++, W2, jj * N + kk, tasaNeurona(kk));
      for (jj = 0; jj < NS; jj++) fn(qq++, b2, jj, tasaOrig());
    }
    function pesosPlasticos() {
      var v = new Array(LONG_PLAS);
      mapaPlasticos(function (qq, arr, idx) { v[qq] = arr[idx]; });
      return v;
    }
    function tasasPlasticas() {
      var v = new Array(LONG_PLAS);
      mapaPlasticos(function (qq, arr, idx, rate) { v[qq] = rate; });
      return v;
    }
    // Aplica solo los parámetros con tasa > 0 (las originales en fase 0 no cambian). Devuelve cuántos aplicó.
    function setPesosPlasticos(vec) {
      if (!Array.isArray(vec) || vec.length !== LONG_PLAS) throw fallo('vector plástico de longitud ' + LONG_PLAS + ' esperado');
      var aplicados = 0;
      mapaPlasticos(function (qq, arr, idx, rate) {
        if (rate > 0) { arr[idx] = vec[qq]; aplicados++; }
      });
      return aplicados;
    }

    // Distancia L2 relativa de los pesos originales frente a red.json.
    function distanciaOriginales() {
      var num = 0, den = 0, d, idx, kk2, jj2;
      for (kk2 = 0; kk2 < NO; kk2++) {
        for (var ii2 = 0; ii2 < NI; ii2++) {
          idx = kk2 * NI + ii2;
          d = W1[idx] - W0[idx]; num += d * d; den += W0[idx] * W0[idx];
        }
        d = b1[kk2] - W0[OFF_B1 + kk2]; num += d * d; den += W0[OFF_B1 + kk2] * W0[OFF_B1 + kk2];
      }
      for (jj2 = 0; jj2 < NS; jj2++) {
        for (kk2 = 0; kk2 < NO; kk2++) {
          idx = OFF_W2 + jj2 * NO + kk2;
          d = W2[jj2 * N + kk2] - W0[idx]; num += d * d; den += W0[idx] * W0[idx];
        }
        idx = OFF_B2 + jj2;
        d = b2[jj2] - W0[idx]; num += d * d; den += W0[idx] * W0[idx];
      }
      return Math.sqrt(num) / Math.sqrt(den);
    }

    // --- Estado, snapshot y restauración -------------------------------------
    function estado() {
      return {
        ciclo: cicloN,
        fase: fase,
        tasaOriginales: tasaOrig(),
        tasaPool: cfg.tasas.pool,
        neuronasOriginales: NO,
        poolHabilitado: poolHab,
        poolMax: NP,
        totalNeuronas: NO + poolHab,
        totalMax: N,
        neuronasActivas: countActivos(),
        originalesVivas: originalesVivas(),
        podasOriginales: podasOrig,
        topePodasOriginales: topeOrig,
        crecimientos: crecimientos,
        distanciaL2Relativa: distanciaOriginales(),
        contadores: Object.assign({}, cont)
      };
    }

    function snapshot() {
      return {
        version: 1,
        dims: { NO: NO, NP: NP, N: N, V: V },
        ciclo: cicloN, fase: fase, poolHab: poolHab, podasOrig: podasOrig, crecimientos: crecimientos,
        longAlCrecer: longAlCrecer,
        ultimoHistorial: ultimoHistorial.map(function (e) { return { train: e.train, val: e.val }; }),
        rs: rs,
        contadores: Object.assign({}, cont),
        W0: W0.slice(), W1: W1.slice(), b1: b1.slice(), W2: W2.slice(), b2: b2.slice(),
        lifeIn: lifeIn.slice(), lifeOut: lifeOut.slice(), nodeLife: nodeLife.slice(),
        inMut: inMut.slice(), outMut: outMut.slice(), nodeMut: nodeMut.slice(),
        usoIn: usoIn.map(function (a) { return a.slice(); }),
        usoOut: usoOut.map(function (a) { return a.slice(); }),
        usoNodo: usoNodo.map(function (a) { return a.slice(); }),
        accIn: accIn.slice(), accOut: accOut.slice(), accNodo: accNodo.slice(), accN: accN
      };
    }

    function cargar(s) {
      if (!s || s.version !== 1 || !s.dims || s.dims.NO !== NO || s.dims.NP !== NP || s.dims.V !== V) {
        throw fallo('snapshot incompatible con esta configuración');
      }
      cicloN = s.ciclo; fase = s.fase; poolHab = s.poolHab; podasOrig = s.podasOrig; crecimientos = s.crecimientos;
      longAlCrecer = s.longAlCrecer;
      ultimoHistorial = normalizarHistorial(s.ultimoHistorial);
      rs = s.rs | 0;
      cont = Object.assign({}, s.contadores);
      W0 = s.W0.slice(); W1 = s.W1.slice(); b1 = s.b1.slice(); W2 = s.W2.slice(); b2 = s.b2.slice();
      lifeIn = s.lifeIn.slice(); lifeOut = s.lifeOut.slice(); nodeLife = s.nodeLife.slice();
      inMut = s.inMut.slice(); outMut = s.outMut.slice(); nodeMut = s.nodeMut.slice();
      usoIn = s.usoIn.map(function (a) { return a.slice(); });
      usoOut = s.usoOut.map(function (a) { return a.slice(); });
      usoNodo = s.usoNodo.map(function (a) { return a.slice(); });
      accIn = s.accIn.slice(); accOut = s.accOut.slice(); accNodo = s.accNodo.slice(); accN = s.accN;
    }

    // --- Degradación programada de originales (aditivo) -----------------------
    // Métodos nuevos: no cambian forward() ni ciclo(). Solo los usa experimento.js con --degradacion.
    function originalViva(kk) {
      if (kk < 0 || kk >= NO) throw fallo('original fuera de rango: ' + kk);
      return nodeLife[kk] > 0;
    }

    // Activación de todas las neuronas (originales y pool) para una observación. No acumula uso.
    function activaciones(obs) {
      if (!obs || obs.length !== NI) throw fallo('obs debe tener ' + NI + ' valores');
      var h = zeros(N);
      for (var kk = 0; kk < N; kk++) {
        if (nodeLife[kk] <= 0) continue;
        var s = b1[kk], base = kk * NI;
        for (var ii = 0; ii < NI; ii++) {
          if (lifeIn[base + ii] > 0) s += W1[base + ii] * obs[ii];
        }
        h[kk] = activar(s);
      }
      return h;
    }

    // Norma L2 de los pesos de salida de la original kk (columna kk de W2), actual e inicial (red.json).
    function normaSalidaOriginal(kk) {
      if (kk < 0 || kk >= NO) throw fallo('original fuera de rango: ' + kk);
      var s = 0;
      for (var jj = 0; jj < NS; jj++) s += W2[jj * N + kk] * W2[jj * N + kk];
      return Math.sqrt(s);
    }
    function normaSalidaInicial(kk) {
      var s = 0;
      for (var jj = 0; jj < NS; jj++) s += W0[OFF_W2 + jj * NO + kk] * W0[OFF_W2 + jj * NO + kk];
      return Math.sqrt(s);
    }
    function normaRelativaOriginal(kk) {
      var n0 = normaSalidaInicial(kk);
      return n0 > 0 ? normaSalidaOriginal(kk) / n0 : 0;
    }

    // Multiplica por factor los pesos de salida de la original viva kk. Devuelve su norma relativa.
    function atenuarOriginal(kk, factor) {
      if (kk < 0 || kk >= NO) throw fallo('original fuera de rango: ' + kk);
      if (nodeLife[kk] <= 0) throw fallo('original ' + kk + ' ya podada: no se atenúa');
      if (!(factor > 0 && factor <= 1)) throw fallo('factor de atenuación fuera de (0, 1]');
      for (var jj = 0; jj < NS; jj++) W2[jj * N + kk] *= factor;
      return normaRelativaOriginal(kk);
    }

    // Poda de una original con el mismo contador (podasOrig) y tope que la poda de ciclo().
    // Devuelve false si no se puede podar (ya podada, tope alcanzado o min_active).
    function podarOriginal(kk) {
      if (kk < 0 || kk >= NO) throw fallo('original fuera de rango: ' + kk);
      if (nodeLife[kk] <= 0) return false;
      if (podasOrig >= topeOrig) return false;
      if (countActivos() <= cfg.reglas.minActive) return false;
      nodeLife[kk] = 0;
      podasOrig++;
      cont.podadas_nodos++;
      return true;
    }

    // Inicialización: pool inicial (0 por defecto) con pesos 0.
    if (cfg.red.poolInicial > 0) activarNuevas(cfg.red.poolInicial);

    return {
      forward: forward,
      ciclo: ciclo,
      crecer: crecer,
      consider_growth: consider_growth,
      avanzarFase: avanzarFase,
      pesosPlasticos: pesosPlasticos,
      tasasPlasticas: tasasPlasticas,
      setPesosPlasticos: setPesosPlasticos,
      longitudPlasticos: LONG_PLAS,
      distanciaOriginales: distanciaOriginales,
      originalesVivas: originalesVivas,
      estado: estado,
      snapshot: snapshot,
      cargar: cargar,
      reiniciarUso: reiniciarUso,
      activaciones: activaciones,
      originalViva: originalViva,
      normaSalidaOriginal: normaSalidaOriginal,
      normaRelativaOriginal: normaRelativaOriginal,
      atenuarOriginal: atenuarOriginal,
      podarOriginal: podarOriginal,
      dimensiones: { entradas: NI, salidas: NS, originales: NO, maxNuevas: NP, totalMax: N }
    };
  }

  return {
    ENTRADAS: ENTRADAS,
    SALIDAS: SALIDAS,
    activar: activar,
    crear: crear
  };
}));
