/*
 * paridad.js — huella de paridad entre la física de Node y la del navegador.
 *
 * Corre un episodio completo con crearSim de fisica.js y calcula dos hashes FNV-1a de 32 bits:
 *   - huella:      sobre las posiciones x,y de cada paso de decisión (serializadas con String()).
 *   - huellaFinal: sobre los valores finales (x, y, vx, vy, t, choque, fuera).
 * fisicaHash() es un hash de las constantes CONST de fisica.js: si cambia una constante, cambia.
 *
 * Node:      const P = require('./paridad.js');   // { huella, fisicaHash, fnv1a, ... }
 * Navegador: <script src="sim/fisica.js"></script> <script src="sim/paridad.js"></script>
 *            → window.DronParidad
 */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module && module.exports) {
    module.exports = fabrica();
  } else {
    raiz.DronParidad = fabrica();
  }
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  // Node: require. Navegador (o vm con window): window.DronFisica.
  function obtenerFisica() {
    if (typeof module === 'object' && module && module.exports && typeof require === 'function') {
      return require('./fisica.js');
    }
    if (typeof window !== 'undefined' && window.DronFisica) {
      return window.DronFisica;
    }
    throw new Error('paridad.js: no se encuentra la física (fisica.js)');
  }

  // FNV-1a de 32 bits sobre las unidades de código UTF-16 del texto.
  var FNV_OFFSET = 0x811c9dc5;
  var FNV_PRIMO = 0x01000193;
  function fnv1a(texto) {
    var h = FNV_OFFSET;
    for (var i = 0; i < texto.length; i++) {
      h ^= texto.charCodeAt(i);
      h = Math.imul(h, FNV_PRIMO);
    }
    return h >>> 0;
  }

  // Serialización estable: claves ordenadas, números con String() (precisión completa).
  function serializarValor(v) {
    if (v !== null && typeof v === 'object') {
      if (Array.isArray(v)) {
        return '[' + v.map(serializarValor).join(',') + ']';
      }
      return '{' + Object.keys(v).sort().map(function (k) {
        return k + ':' + serializarValor(v[k]);
      }).join(',') + '}';
    }
    return String(v);
  }

  // Hash de las constantes de la física. Sirve para detectar desajustes entre entornos.
  function fisicaHash() {
    return fnv1a(serializarValor(obtenerFisica().CONST));
  }

  // Acepta una función decidir(sim) o un objeto con método decidir(sim).
  function aFuncion(decidir) {
    if (typeof decidir === 'function') return decidir;
    if (decidir && typeof decidir.decidir === 'function') {
      return function (sim) { return decidir.decidir(sim); };
    }
    throw new Error('paridad.js: decidir debe ser función u objeto con decidir(sim)');
  }

  // Corre el episodio completo y devuelve la huella.
  // Las posiciones se registran antes de cada decisión, igual que correrEpisodio de bateria.js.
  function huella(escenario, decidir) {
    var F = obtenerFisica();
    var accion = aFuncion(decidir);
    var sim = F.crearSim(escenario);
    var maxPasos = Math.round(sim.escenario.duracion / F.CONST.DT_DECISION);

    var posiciones = [];
    var pasos = 0;
    while (pasos < maxPasos && !sim.terminado()) {
      var e = sim.estado();
      posiciones.push(String(e.x) + ',' + String(e.y));
      sim.paso(accion(sim));
      pasos++;
    }

    var fin = sim.estado();
    var finales = [fin.x, fin.y, fin.vx, fin.vy, fin.t, fin.choque, fin.fuera];

    return {
      huella: fnv1a(posiciones.join(';')),
      huellaFinal: fnv1a(serializarValor(finales)),
      x_final: fin.x,
      y_final: fin.y,
      pasos: pasos,
      t: fin.t,
      choque: fin.choque,
      fuera: fin.fuera
    };
  }

  return {
    huella: huella,
    fisicaHash: fisicaHash,
    fnv1a: fnv1a,
    serializarValor: serializarValor
  };
}));
