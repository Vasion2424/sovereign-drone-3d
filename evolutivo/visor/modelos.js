/*
 * modelos.js — políticas de los tres drones del visor (UMD).
 *
 *   original   modelo/red.json (293 pesos) evaluado con sim/red.js (DronRed).
 *   acoplado   red_soberana.js (DronRedSoberana) restaurado desde evolutivo/modelos/pasada_k.json.
 *   control    293 pesos de evolutivo/modelos/control_pasada_k.json con sim/red.js.
 *
 * La acción sale siempre del módulo oficial (RS.forward / R.inferir + R.argmax), igual que experimento.js.
 * Además se calculan las activaciones ocultas (24 originales + pool) leyendo los arrays del snapshot, para
 * el mapa de calor. Con cada decisión se compara la acción propia con la del módulo (contador de discrepancias).
 *
 *   crearPoliticaOriginal(R, arq, pesos)
 *   crearPoliticaControl(R, arq, pesos)                  (control y original: mismo formato plano)
 *   crearPoliticaAcoplado(RS, cfg, red, snapshot, semilla)
 *   activacionesPlanas(pesos, obs)                      -> { h: [24], logits: [5] }
 *
 * Navegador: window.DronVisorModelos. Node: require('./modelos.js').
 */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module && module.exports) {
    module.exports = fabrica();
  } else {
    raiz.DronVisorModelos = fabrica();
  }
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  var ENTRADAS = 6, NO = 24, SALIDAS = 5;

  // tanh racional idéntica a sim/red.js y red_soberana.js.
  function activar(x) {
    if (x > 3) x = 3;
    else if (x < -3) x = -3;
    return x * (27 + x * x) / (27 + 9 * x * x);
  }

  function argmax(v) {
    var mejor = 0;
    for (var i = 1; i < v.length; i++) if (v[i] > v[mejor]) mejor = i;
    return mejor;
  }

  // Layout plano de red.json: W1 (24×6) | b1 (24) | W2 (5×24) | b2 (5).
  function activacionesPlanas(p, obs) {
    var OFF_B1 = NO * ENTRADAS, OFF_W2 = OFF_B1 + NO, OFF_B2 = OFF_W2 + SALIDAS * NO;
    var h = new Array(NO);
    for (var k = 0; k < NO; k++) {
      var s = p[OFF_B1 + k];
      for (var i = 0; i < ENTRADAS; i++) s += p[k * ENTRADAS + i] * obs[i];
      h[k] = activar(s);
    }
    var logits = new Array(SALIDAS);
    for (var j = 0; j < SALIDAS; j++) {
      var s2 = p[OFF_B2 + j];
      for (var kk = 0; kk < NO; kk++) s2 += p[OFF_W2 + j * NO + kk] * h[kk];
      logits[j] = s2;
    }
    return { h: h, logits: logits };
  }

  // Original y control: sim/red.js con la arquitectura de red.json.
  // Devuelve { politica, info, vivas, poolHabilitado } con la misma forma que el acoplado.
  function crearPoliticaPlana(R, arq, pesos) {
    var capas = R.desaplanar(arq, pesos.slice());
    var politica = function (obs) {
      return { accion: R.argmax(R.inferir(capas, obs)), h: activacionesPlanas(pesos, obs).h };
    };
    return {
      politica: politica,
      info: { discrepancias: 0, decisiones: 0 },
      vivas: null,
      poolHabilitado: 0
    };
  }

  function crearPoliticaOriginal(R, arq, pesos) { return crearPoliticaPlana(R, arq, pesos); }
  function crearPoliticaControl(R, arq, pesos) { return crearPoliticaPlana(R, arq, pesos); }

  // Acoplado: pool crecible restaurado desde el snapshot de la pasada.
  // Devuelve { politica, rs, info } con info.discrepancias contando acciones distintas entre módulo y cálculo propio.
  function crearPoliticaAcoplado(RS, cfg, red, snapshot, semilla) {
    var rs = RS.crear(red, cfg, semilla === undefined ? cfg.semillas.red : semilla);
    if (snapshot) rs.cargar(snapshot);
    var sn = snapshot || rs.snapshot();
    var NOr = sn.dims.NO, N = sn.dims.N;
    var info = { discrepancias: 0, decisiones: 0 };
    var vivas = [];
    for (var v = 0; v < N; v++) vivas.push(sn.nodeLife[v] > 0);

    // Activaciones de las N neuronas (originales 0..23, pool 24..N-1); las no vivas valen 0 (como forward()).
    function hidden(obs) {
      var h = new Array(N);
      for (var kk = 0; kk < N; kk++) {
        if (sn.nodeLife[kk] <= 0) { h[kk] = 0; continue; }
        var s = sn.b1[kk], base = kk * ENTRADAS;
        for (var ii = 0; ii < ENTRADAS; ii++) {
          if (sn.lifeIn[base + ii] > 0) s += sn.W1[base + ii] * obs[ii];
        }
        h[kk] = activar(s);
      }
      return h;
    }

    function logitsPropios(h) {
      var logits = new Array(SALIDAS);
      for (var jj = 0; jj < SALIDAS; jj++) {
        var s2 = sn.b2[jj], bj = jj * N;
        for (var kk = 0; kk < N; kk++) {
          if (sn.nodeLife[kk] > 0 && sn.lifeOut[bj + kk] > 0) s2 += sn.W2[bj + kk] * h[kk];
        }
        logits[jj] = s2;
      }
      return logits;
    }

    var politica = function (obs) {
      var accionModulo = rs.forward(obs).accion;
      var h = hidden(obs);
      var accionPropia = argmax(logitsPropios(h));
      info.decisiones++;
      if (accionPropia !== accionModulo) info.discrepancias++;
      return { accion: accionModulo, h: h };
    };

    return { politica: politica, rs: rs, info: info, NO: NOr, N: N, vivas: vivas, poolHabilitado: sn.poolHab };
  }

  return {
    activar: activar,
    activacionesPlanas: activacionesPlanas,
    crearPoliticaOriginal: crearPoliticaOriginal,
    crearPoliticaControl: crearPoliticaControl,
    crearPoliticaAcoplado: crearPoliticaAcoplado
  };
}));
