/*
 * red.js — red neuronal del controlador del dron (MLP, UMD).
 *
 * - Entradas: sim.observar() = [ex, ey, vx, vy, ax, ay] (6 valores en [-1, 1]).
 * - Salidas: 5 logits. Acción = argmax (0 mantener, 1 subir, 2 bajar, 3 izquierda, 4 derecha).
 *   Empates: gana el índice menor (determinista).
 * - Activación oculta: tanh racional  x·(27 + x²) / (27 + 9x²)  con x recortado a [-3, 3].
 *   Solo + − × ÷: sin Math.tanh ni exp, así el resultado es bit a bit igual en Node y en el navegador.
 * - Pesos: un único arreglo plano. Por capa l: W (salidas × entradas, por filas) y luego b (salidas).
 *
 * Node:      const R = require('./red.js');   // { crearControlador, ... }
 * Navegador: <script src="sim/red.js"></script> → window.DronRed
 *            (el modelo llega como window.RED_PESOS, desde modelo/red.js)
 */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module && module.exports) {
    module.exports = fabrica();
  } else {
    raiz.DronRed = fabrica();
  }
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  var ENTRADAS = 6;
  var SALIDAS = 5;
  var ACTIVACION = 'tanh_racional';

  // tanh racional (aproximación de Padé). Con x = ±3 vale exactamente ±1.
  function activar(x) {
    if (x > 3) x = 3;
    else if (x < -3) x = -3;
    return x * (27 + x * x) / (27 + 9 * x * x);
  }

  // Arquitectura válida: 6 entradas, 1 o 2 capas ocultas de 16–32 neuronas, 5 salidas.
  function normalizarArquitectura(arq) {
    if (!arq || !Array.isArray(arq.ocultas)) {
      throw new Error('arquitectura inválida: falta ocultas[]');
    }
    if (arq.ocultas.length < 1 || arq.ocultas.length > 2) {
      throw new Error('arquitectura inválida: se admiten 1 o 2 capas ocultas');
    }
    arq.ocultas.forEach(function (n) {
      if (!(n >= 16 && n <= 32 && Math.floor(n) === n)) {
        throw new Error('arquitectura inválida: cada capa oculta debe tener 16–32 neuronas');
      }
    });
    if (arq.entradas !== undefined && arq.entradas !== ENTRADAS) {
      throw new Error('arquitectura inválida: entradas debe ser 6');
    }
    if (arq.salidas !== undefined && arq.salidas !== SALIDAS) {
      throw new Error('arquitectura inválida: salidas debe ser 5');
    }
    return {
      entradas: ENTRADAS,
      ocultas: arq.ocultas.slice(),
      salidas: SALIDAS,
      activacion: ACTIVACION
    };
  }

  function tamanos(arq) {
    return [arq.entradas].concat(arq.ocultas, [arq.salidas]);
  }

  function numParametros(arq) {
    var t = tamanos(normalizarArquitectura(arq));
    var n = 0;
    for (var l = 0; l < t.length - 1; l++) n += t[l + 1] * t[l] + t[l + 1];
    return n;
  }

  // Arreglo plano -> capas [{nIn, nOut, W, b}].
  function desaplanar(arq, plano) {
    var a = normalizarArquitectura(arq);
    if (!Array.isArray(plano) || plano.length !== numParametros(a)) {
      throw new Error('pesos inválidos: longitud ' + (plano ? plano.length : 'nula') +
        ', se esperaba ' + numParametros(a));
    }
    var t = tamanos(a);
    var capas = [];
    var p = 0;
    for (var l = 0; l < t.length - 1; l++) {
      var nIn = t[l], nOut = t[l + 1];
      var W = new Array(nOut * nIn);
      var b = new Array(nOut);
      for (var i = 0; i < nOut * nIn; i++) W[i] = plano[p++];
      for (var j = 0; j < nOut; j++) b[j] = plano[p++];
      capas.push({ nIn: nIn, nOut: nOut, W: W, b: b });
    }
    return capas;
  }

  // Capas -> arreglo plano (mismo orden que desaplanar).
  function aplanar(capas) {
    var plano = [];
    for (var l = 0; l < capas.length; l++) {
      var c = capas[l];
      for (var i = 0; i < c.W.length; i++) plano.push(c.W[i]);
      for (var j = 0; j < c.b.length; j++) plano.push(c.b[j]);
    }
    return plano;
  }

  // Inicialización Xavier uniforme. rng() debe devolver valores en [0, 1).
  function inicializar(arq, rng) {
    var a = normalizarArquitectura(arq);
    var t = tamanos(a);
    var plano = [];
    for (var l = 0; l < t.length - 1; l++) {
      var nIn = t[l], nOut = t[l + 1];
      var lim = Math.sqrt(6 / (nIn + nOut));
      for (var i = 0; i < nIn * nOut; i++) plano.push((2 * rng() - 1) * lim);
      for (var j = 0; j < nOut; j++) plano.push(0);
    }
    return plano;
  }

  // Propagación hacia delante. Devuelve los 5 logits.
  function inferir(capas, entrada) {
    var a = entrada;
    for (var l = 0; l < capas.length; l++) {
      var c = capas[l];
      var z = new Array(c.nOut);
      for (var j = 0; j < c.nOut; j++) {
        var s = c.b[j];
        var base = j * c.nIn;
        for (var i = 0; i < c.nIn; i++) s += c.W[base + i] * a[i];
        z[j] = s;
      }
      if (l < capas.length - 1) {
        for (var k = 0; k < c.nOut; k++) z[k] = activar(z[k]);
      }
      a = z;
    }
    return a;
  }

  // Índice del máximo; empate -> el menor índice.
  function argmax(v) {
    var mejor = 0;
    for (var i = 1; i < v.length; i++) {
      if (v[i] > v[mejor]) mejor = i;
    }
    return mejor;
  }

  // modelo = { arquitectura: {ocultas: [...]}, pesos: [...] }
  // Devuelve { decidir(sim) -> 0..4, logits(obs) }.
  function crearControlador(modelo) {
    if (!modelo || !modelo.arquitectura || !Array.isArray(modelo.pesos)) {
      throw new Error('modelo inválido: se necesitan arquitectura y pesos');
    }
    var capas = desaplanar(modelo.arquitectura, modelo.pesos);
    return {
      nombre: 'red neuronal',
      logits: function (obs) { return inferir(capas, obs); },
      decidir: function (sim) { return argmax(inferir(capas, sim.observar())); }
    };
  }

  return {
    ENTRADAS: ENTRADAS,
    SALIDAS: SALIDAS,
    ACTIVACION: ACTIVACION,
    activar: activar,
    normalizarArquitectura: normalizarArquitectura,
    numParametros: numParametros,
    desaplanar: desaplanar,
    aplanar: aplanar,
    inicializar: inicializar,
    inferir: inferir,
    argmax: argmax,
    crearControlador: crearControlador
  };
}));
