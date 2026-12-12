/*
 * escenarios_ext.js — escenarios extendidos del dron (UMD, determinista).
 *   A · carga útil: masa +35–50 % y desplazamiento del centro de masa (0.03–0.06 m).
 *   B · motor degradado: empuje y fuerza lateral asimétricos al 60–75 %.
 *   C · sensores: observación retrasada 2–3 decisiones + ruido gaussiano (σ 0.01–0.03).
 *
 * Cada escenario se sortea desde su semilla (mulberry32; ningún generador del sistema). Viento, ráfagas,
 * turbulencia y lluvia base se sortean con los mismos rangos que la batería original
 * (sim/bateria.js) y el generador de entrenamiento (sim/entrenar.js).
 *
 * Física: evolutivo/fisica_ext.js (copia de sim/fisica.js con 4 ganchos; diff en su cabecera).
 * sim/ no se modifica. Detalle de la API en evolutivo/NOTAS_escenarios.md.
 *
 * Node:      const X = require('./escenarios_ext.js');
 * Navegador: <script src="fisica_ext.js"></script><script src="escenarios_ext.js"></script>
 *            → window.DronEscenariosExt
 */
(function (raiz, fabrica) {
  var esNode = (typeof module === 'object' && module && module.exports);
  var F = esNode ? require('./fisica_ext.js') : raiz.DronFisicaExt;
  var api = fabrica(F, esNode);
  if (esNode) {
    module.exports = api;
  } else {
    raiz.DronEscenariosExt = api;
  }
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function (F, esNode) {
  'use strict';

  var CONST = F.CONST;
  var DURACION = 60;                 // s, igual que la batería original
  var OBJETIVO = { x: 0, y: 10 };    // m
  var BRAZO_CM = 0.25;               // m, brazo supuesto para convertir desplazamiento de CM en fuerza lateral
  var TIPOS = ['A', 'B', 'C'];
  var GRUPO = { A: 'carga', B: 'motor', C: 'sensores' };
  var NOMBRE = { A: 'Carga útil', B: 'Motor degradado', C: 'Sensores (retardo + ruido)' };

  // Semillas fijas de las baterías: bloques 5.1M / 5.2M / 5.3M. Batería original: 1037–2110.
  // Entrenamiento/validación: 100000–999999. Muestras para ES: 6000000–6999999.
  var BASE_BATERIA = { A: 5100000, B: 5200000, C: 5300000 };
  var N_BATERIA = 10;

  function clamp(v, a, b) {
    return v < a ? a : (v > b ? b : v);
  }

  // Gaussiana Irwin–Hall (media 0, varianza 1), igual que sim/fisica.js.
  function gaussiana(rng) {
    var s = 0;
    for (var i = 0; i < 12; i++) s += rng();
    return s - 6;
  }

  // Viento, ráfagas, turbulencia y lluvia base (rangos de la batería original y entrenar.js).
  function entornoBase(r) {
    var signo = r() < 0.5 ? -1 : 1;
    var wx = signo * (6 + 8 * r());
    var wy = -6 + 12 * r();
    var turbulencia = 0.3 + 1.7 * r();
    var tasa = r() < 0.3 ? 0 : 0.1 + 0.5 * r();
    var vertical = r() < 0.5;
    var lluvia = r() < 0.4 ? 0 : 0.5 + 0.5 * r();
    return {
      vientoMedio: [wx, wy],
      turbulencia: turbulencia,
      rafagas: { tasa: tasa, ampMin: 5, ampMax: 12, durMin: 0.3, durMax: 3, vertical: vertical },
      lluvia: lluvia
    };
  }

  // generar(tipo, semilla) → escenario. Orden de sorteo fijo: entorno, luego parámetros del tipo.
  function generar(tipo, semilla) {
    if (TIPOS.indexOf(tipo) < 0) throw new Error('generar: tipo desconocido ' + tipo + ' (usa A, B o C)');
    var sem = Math.floor(Number(semilla));
    if (!isFinite(sem)) throw new Error('generar: semilla no numérica');
    var r = F.mulberry32(sem);
    var env = entornoBase(r);
    var perturb = null;
    var sensores = { retardo: 0, ruido: 0 };
    var parametros = {};

    if (tipo === 'A') {
      var masaFactor = 1.35 + 0.15 * r();                          // +35–50 %
      var dcm = (r() < 0.5 ? -1 : 1) * (0.03 + 0.03 * r());        // m, 0.03–0.06 m
      var masaKg = CONST.masa * masaFactor;
      var fxCM = masaKg * CONST.g * dcm / BRAZO_CM;                // N, fuerza lateral constante
      perturb = { masaFactor: masaFactor, fxCM: fxCM };
      parametros = { masaFactor: masaFactor, masaKg: masaKg, desplazamientoCM_m: dcm, fxCM_N: fxCM };
    } else if (tipo === 'B') {
      var lado = r() < 0.5 ? -1 : 1;                                // −1 izquierda, +1 derecha
      var eta = 0.60 + 0.15 * r();                                  // 60–75 %
      perturb = { latSide: lado, latEta: eta, empujeArriba: eta };
      parametros = { ladoDegradado: lado > 0 ? 'derecha' : 'izquierda', eta: eta };
    } else {
      var retardo = r() < 0.5 ? 2 : 3;                              // decisiones (0.2–0.3 s)
      var ruido = 0.01 + 0.02 * r();                                // σ normalizada (0.2–0.6 m, 0.1–0.3 m/s)
      sensores = { retardo: retardo, ruido: ruido };
      parametros = { retardoDecisiones: retardo, ruidoSigma: ruido };
    }

    return {
      id: tipo + '-' + sem,
      tipo: tipo,
      nombre: NOMBRE[tipo] + ' · semilla ' + sem,
      grupo: GRUPO[tipo],
      semilla: sem,
      duracion: DURACION,
      objetivo: { x: OBJETIVO.x, y: OBJETIVO.y },
      vientoMedio: env.vientoMedio,
      turbulencia: env.turbulencia,
      rafagas: env.rafagas,
      lluvia: env.lluvia,
      perturb: perturb,
      sensores: sensores,
      parametros: parametros
    };
  }

  // Muestras de entrenamiento para ES: n escenarios del tipo, semillas sorteadas desde semillaBase.
  function muestrasEntrenamiento(tipo, n, semillaBase) {
    var r = F.mulberry32(Math.floor(Number(semillaBase)));
    var usadas = {};
    var out = [];
    while (out.length < n) {
      var s = 6000000 + Math.floor(r() * 1000000);
      if (usadas[s]) continue;
      usadas[s] = true;
      out.push(generar(tipo, s));
    }
    return out;
  }

  // Baterías fijas: {A, B, C}, cada una con 10 escenarios de 60 s con semillas fijas.
  function baterias() {
    var out = {};
    TIPOS.forEach(function (t) {
      out[t] = [];
      for (var i = 0; i < N_BATERIA; i++) {
        out[t].push(generar(t, BASE_BATERIA[t] + 101 * (i + 1)));
      }
    });
    return out;
  }

  // simular(politica(obs) -> acción 0..4, escenario, opciones) → métricas.
  //   obs = sim.observar() de la decisión, con retardo y ruido de escenario.sensores si existen.
  //   pct: % de decisiones con distancia <= radioExito (medido antes de cada decisión).
  //        Choque o salida: el resto del episodio cuenta como fuera (denominador = duración completa).
  //   accionesHist: fracción de decisiones por acción [mantener, subir, bajar, izquierda, derecha].
  //   errorMedio: distancia media al objetivo (m) en las decisiones medidas.
  //   jitter: fracción de decisiones en que la acción cambia respecto a la anterior.
  function simular(politica, escenario, opciones) {
    if (typeof politica !== 'function') {
      throw new Error('simular: politica debe ser función politica(obs) -> 0..4');
    }
    var sim = F.crearSim(escenario, undefined, escenario.perturb || null);
    var pasosTotal = Math.round(escenario.duracion / CONST.DT_DECISION);
    var R = CONST.radioExito;
    var sens = escenario.sensores || {};
    var retardo = sens.retardo || 0;
    var ruido = sens.ruido || 0;
    var rngRuido = F.mulberry32((Math.floor(escenario.semilla) * 31 + 17) | 0);
    var buffer = [];

    // Observación entregada a la política: la de hace `retardo` decisiones, con ruido en ex, ey, vx, vy.
    function entregar() {
      var real = sim.observar();
      var medida = real;
      if (ruido > 0) {
        medida = real.slice();
        for (var i = 0; i < 4; i++) medida[i] = clamp(real[i] + ruido * gaussiana(rngRuido), -1, 1);
      }
      buffer.push(medida);
      var idx = buffer.length - 1 - retardo;
      return buffer[idx >= 0 ? idx : 0];
    }

    var choque = false, fuera = false;
    var dentro = 0, medidas = 0, distSuma = 0;
    var conteo = [0, 0, 0, 0, 0];
    var decisiones = 0, cambios = 0, previa = -1;

    for (var k = 0; k < pasosTotal; k++) {
      if (sim.terminado()) break;
      var st = sim.estado();
      if (st.choque || st.fuera) {
        choque = !!st.choque;
        fuera = !!st.fuera;
        break;
      }
      var d = sim.distancia();
      medidas++;
      distSuma += d;
      if (d <= R) dentro++;

      var a = politica(entregar());
      if (a !== 0 && a !== 1 && a !== 2 && a !== 3 && a !== 4) {
        throw new Error('simular: la política devolvió una acción no válida: ' + a);
      }
      conteo[a]++;
      decisiones++;
      if (previa >= 0 && a !== previa) cambios++;
      previa = a;
      sim.paso(a);
    }

    var fin = sim.estado();
    if (fin.choque) choque = true;
    if (fin.fuera) fuera = true;

    return {
      id: escenario.id,
      grupo: escenario.grupo,
      pct: pasosTotal > 0 ? (100 * dentro) / pasosTotal : 0,
      choque: choque,
      fuera: fuera,
      pasosDentro: dentro,
      pasosTotal: pasosTotal,
      accionesHist: conteo.map(function (c) { return decisiones > 0 ? c / decisiones : 0; }),
      errorMedio: medidas > 0 ? distSuma / medidas : null,
      jitter: decisiones > 1 ? cambios / (decisiones - 1) : 0
    };
  }

  // Batería original de 30 escenarios (sim/bateria.js) con la misma interfaz que simular().
  // Usa la física extendida sin perturbación (equivalente a sim/fisica.js; verificado en tests).
  function bateriaOriginal(politica, opciones) {
    if (!esNode) throw new Error('bateriaOriginal solo está disponible en Node (lee sim/bateria.js)');
    var bat = require('../sim/bateria.js');
    return bat.ESCENARIOS.map(function (esc) {
      var r = simular(politica, esc, opciones);
      r.nombre = esc.nombre;
      return r;
    });
  }

  // Resumen de una lista de resultados de simular().
  function resumir(resultados) {
    var n = resultados.length;
    if (n === 0) return { n: 0, promedio: null, minimo: null, choques: 0, salidas: 0 };
    var suma = 0, min = Infinity, choques = 0, salidas = 0;
    resultados.forEach(function (r) {
      suma += r.pct;
      if (r.pct < min) min = r.pct;
      if (r.choque) choques++;
      if (r.fuera) salidas++;
    });
    return { n: n, promedio: suma / n, minimo: min, choques: choques, salidas: salidas };
  }

  return {
    TIPOS: TIPOS,
    BASE_BATERIA: BASE_BATERIA,
    N_BATERIA: N_BATERIA,
    generar: generar,
    baterias: baterias,
    muestrasEntrenamiento: muestrasEntrenamiento,
    simular: simular,
    bateriaOriginal: bateriaOriginal,
    resumir: resumir
  };
}));
