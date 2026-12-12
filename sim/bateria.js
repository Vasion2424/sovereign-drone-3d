// Batería fija de 30 escenarios de prueba y evaluación del dron.
// UMD: module.exports en Node, window.DronBateria en el navegador.
// Ids 1-10: viento; 11-20: ráfagas; 21-30: combinados con lluvia.
// La física (crearSim, CONST) se toma de sim/fisica.js.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (typeof window !== 'undefined') {
    window.DronBateria = api;
  }
})(this, function () {
  'use strict';

  // Tabla fija de parámetros por escenario.
  // [id, vientoMedio [wx, wy] m/s, turbulencia, tasa ráfagas /s, vertical, lluvia]
  var TABLA = [
    // ---- viento (1-10): sin ráfagas ni lluvia ----
    [1,  [10, 0],   0.5, 0,    false, 0],
    [2,  [-12, 0],  1.0, 0,    false, 0],
    [3,  [9, 2],    1.5, 0,    false, 0],
    [4,  [-11, -3], 0.8, 0,    false, 0],
    [5,  [13, -4],  1.2, 0,    false, 0],
    [6,  [-8, 3],   0.3, 0,    false, 0],
    [7,  [12, 5],   1.8, 0,    false, 0],
    [8,  [-14, 2],  0.6, 0,    false, 0],
    [9,  [9, -6],   1.4, 0,    false, 0],
    [10, [-10, 4],  2.0, 0,    false, 0],
    // ---- ráfagas (11-20): viento medio + ráfagas bruscas, sin lluvia ----
    [11, [8, 0],    0.5, 0.15, false, 0],
    [12, [-10, 2],  0.9, 0.30, false, 0],
    [13, [12, -3],  1.1, 0.50, true,  0],
    [14, [-9, -5],  0.7, 0.20, false, 0],
    [15, [11, 4],   1.6, 0.40, true,  0],
    [16, [-13, 0],  0.4, 0.10, false, 0],
    [17, [7, 6],    1.3, 0.60, false, 0],
    [18, [-8, -8],  1.9, 0.25, true,  0],
    [19, [14, -2],  0.8, 0.35, false, 0],
    [20, [-11, 6],  1.0, 0.45, false, 0],
    // ---- combinados (21-30): viento + ráfagas + lluvia 0.6-1.0 ----
    [21, [9, 0],    1.0, 0.20, false, 0.6],
    [22, [-11, 3],  0.6, 0.30, false, 0.7],
    [23, [13, -4],  1.5, 0.40, true,  0.8],
    [24, [-9, -6],  1.8, 0.25, false, 0.9],
    [25, [10, 5],   0.4, 0.55, true,  1.0],
    [26, [-14, 1],  1.2, 0.15, false, 0.6],
    [27, [8, -7],   2.0, 0.50, false, 0.8],
    [28, [-12, -2], 0.9, 0.35, true,  0.7],
    [29, [11, 2],   1.4, 0.45, false, 0.9],
    [30, [-10, 6],  0.7, 0.60, true,  1.0]
  ];

  function grupoDe(id) {
    if (id <= 10) return 'viento';
    if (id <= 20) return 'rafagas';
    return 'combinado';
  }

  // Semillas fijas y distintas: 1000 + 37 * id.
  var ESCENARIOS = TABLA.map(function (fila) {
    var id = fila[0];
    return {
      id: id,
      nombre: 'Escenario ' + id + ' (' + grupoDe(id) + ')',
      grupo: grupoDe(id),
      semilla: 1000 + 37 * id,
      duracion: 60,
      objetivo: { x: 0, y: 10 },
      vientoMedio: [fila[1][0], fila[1][1]],
      turbulencia: fila[2],
      rafagas: {
        tasa: fila[3],
        ampMin: 5,
        ampMax: 12,
        durMin: 0.3,
        durMax: 3,
        vertical: fila[4]
      },
      lluvia: fila[5]
    };
  });

  function obtenerFisica() {
    if (typeof module === 'object' && module.exports && typeof require === 'function') {
      return require('./fisica.js');
    }
    if (typeof window !== 'undefined' && window.DronFisica) {
      return window.DronFisica;
    }
    throw new Error('bateria.js: no se encuentra la física (fisica.js)');
  }

  // Acepta una función decidir(sim) o un objeto con método decidir(sim).
  function aFuncion(decidir) {
    if (typeof decidir === 'function') return decidir;
    if (decidir && typeof decidir.decidir === 'function') {
      return function (sim) { return decidir.decidir(sim); };
    }
    throw new Error('bateria.js: decidir debe ser función u objeto con decidir(sim)');
  }

  // Corre un episodio completo y devuelve la métrica.
  // Métrica: % de decisiones con distancia <= radioExito, medido antes de cada decisión.
  // Choque o salida => fuera durante el resto del episodio. El denominador es siempre
  // la duración completa (duracion / DT_DECISION decisiones).
  // opts.trayectoria = true añade [t, x, y] por decisión medida.
  function correrEpisodio(escenario, decidir, opts) {
    opts = opts || {};
    var accion = aFuncion(decidir);
    var F = obtenerFisica();
    var CONST = F.CONST;
    var dt = CONST.DT_DECISION;
    var radio = CONST.radioExito;
    var sim = F.crearSim(escenario);
    var pasosTotal = Math.round(escenario.duracion / dt);

    var roto = false;
    var choque = false;
    var fuera = false;
    var pasosDentro = 0;
    var medidas = 0;
    var distSuma = 0;
    var distMax = 0;
    var traj = [];

    for (var k = 0; k < pasosTotal; k++) {
      if (sim.terminado()) break;
      var st = sim.estado();
      if (st.choque || st.fuera) {
        roto = true;
        choque = !!st.choque;
        fuera = !!st.fuera;
        break;
      }
      var d = (typeof sim.distancia === 'function')
        ? sim.distancia()
        : Math.hypot(st.x - escenario.objetivo.x, st.y - escenario.objetivo.y);
      medidas++;
      distSuma += d;
      if (d > distMax) distMax = d;
      if (d <= radio) pasosDentro++;
      if (opts.trayectoria) traj.push([st.t, st.x, st.y]);
      sim.paso(accion(sim));
    }

    if (!roto) {
      var fin = sim.estado();
      if (fin.choque) choque = true;
      if (fin.fuera) fuera = true;
    }

    var res = {
      id: escenario.id,
      grupo: escenario.grupo,
      pct: pasosTotal > 0 ? (100 * pasosDentro) / pasosTotal : 0,
      choque: choque,
      fuera: fuera,
      pasosDentro: pasosDentro,
      pasosTotal: pasosTotal,
      distMedia: medidas > 0 ? distSuma / medidas : null,
      distMax: medidas > 0 ? distMax : null
    };
    if (opts.trayectoria) res.trayectoria = traj;
    return res;
  }

  // Resume una lista de resultados (cada uno con grupo y pct, choque).
  // Acepta también {escenario: {grupo}, ...} como forma alternativa.
  function resumen(resultados) {
    function bloque(lista) {
      if (lista.length === 0) {
        return { n: 0, promedio: null, minimo: null, choques: 0 };
      }
      var suma = 0;
      var min = Infinity;
      var choques = 0;
      lista.forEach(function (r) {
        suma += r.pct;
        if (r.pct < min) min = r.pct;
        if (r.choque) choques++;
      });
      return { n: lista.length, promedio: suma / lista.length, minimo: min, choques: choques };
    }
    var grupos = {};
    ['viento', 'rafagas', 'combinado'].forEach(function (g) {
      grupos[g] = bloque(resultados.filter(function (r) {
        return (r.grupo || (r.escenario && r.escenario.grupo)) === g;
      }));
    });
    var global = bloque(resultados);
    return {
      n: global.n,
      promedio: global.promedio,
      minimo: global.minimo,
      choques: global.choques,
      porGrupo: grupos
    };
  }

  // Corre la batería completa (30 escenarios) con un controlador.
  function ejecutarBateria(decidir, opts) {
    var resultados = ESCENARIOS.map(function (esc) {
      var r = correrEpisodio(esc, decidir, opts);
      r.nombre = esc.nombre;
      return r;
    });
    return { resultados: resultados, resumen: resumen(resultados) };
  }

  return {
    ESCENARIOS: ESCENARIOS,
    correrEpisodio: correrEpisodio,
    resumen: resumen,
    ejecutarBateria: ejecutarBateria
  };
});
