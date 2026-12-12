/*
 * simulacion.js — episodio paso a paso del visor (UMD).
 *
 * Replica, decisión a decisión, el bucle de escenarios_ext.js simular() (mismo orden de comprobaciones,
 * mismo retardo y ruido de sensores, misma semilla de ruido). Así el visor puede animar cada dron y, a la
 * vez, calcular el R del escenario (% del tiempo a <= radioExito antes de cada decisión), que debe coincidir
 * con el de simular() y con el JSON de la pasada.
 *
 *   crearEpisodio(F, politica, escenario) -> { avanzar(), resumen(), fin }
 *     F          = DronFisicaExt (fisica_ext.js): crearSim, CONST, mulberry32
 *     politica   = function(obs) -> número 0..4  o  { accion: 0..4, h: [activaciones] }
 *     avanzar()  -> frame de una decisión, o { fin: true, resumen } al terminar.
 *
 * Navegador: window.DronVisorSim.   Node: require('./simulacion.js').
 */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module && module.exports) {
    module.exports = fabrica();
  } else {
    raiz.DronVisorSim = fabrica();
  }
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  // Gaussiana Irwin–Hall, igual que escenarios_ext.js.
  function gaussiana(rng) {
    var s = 0;
    for (var i = 0; i < 12; i++) s += rng();
    return s - 6;
  }

  function crearEpisodio(F, politica, escenario) {
    if (typeof politica !== 'function') throw new Error('crearEpisodio: politica debe ser función');
    var CONST = F.CONST;
    var sim = F.crearSim(escenario, undefined, escenario.perturb || null);
    var pasosTotal = Math.round(escenario.duracion / CONST.DT_DECISION);
    var R = CONST.radioExito;
    var sens = escenario.sensores || {};
    var retardo = sens.retardo || 0;
    var ruido = sens.ruido || 0;
    var rngRuido = F.mulberry32((Math.floor(escenario.semilla) * 31 + 17) | 0);
    var buffer = [];

    var k = 0;                 // decisiones tomadas
    var dentro = 0, medidas = 0, distSuma = 0;
    var choque = false, fuera = false;
    var conteo = [0, 0, 0, 0, 0], decisiones = 0, cambios = 0, previa = -1;
    var fin = false;
    var resultado = null;

    // Observación entregada a la política (con retardo y ruido de escenario.sensores).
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

    function resumen() {
      var n = decisiones;
      return {
        id: escenario.id,
        grupo: escenario.grupo,
        pct: pasosTotal > 0 ? (100 * dentro) / pasosTotal : 0,
        choque: choque,
        fuera: fuera,
        pasosDentro: dentro,
        pasosTotal: pasosTotal,
        accionesHist: conteo.map(function (c) { return n > 0 ? c / n : 0; }),
        errorMedio: medidas > 0 ? distSuma / medidas : null,
        jitter: n > 1 ? cambios / (n - 1) : 0
      };
    }

    function cerrar() {
      var st = sim.estado();
      if (st.choque) choque = true;
      if (st.fuera) fuera = true;
      fin = true;
      resultado = resumen();
      return { fin: true, resumen: resultado };
    }

    function avanzar() {
      if (fin) return { fin: true, resumen: resultado };
      if (k >= pasosTotal || sim.terminado()) return cerrar();
      var st = sim.estado();
      if (st.choque || st.fuera) {
        choque = !!st.choque;
        fuera = !!st.fuera;
        return cerrar();
      }

      var dAntes = sim.distancia();
      medidas++;
      distSuma += dAntes;
      var dentroAhora = dAntes <= R;
      if (dentroAhora) dentro++;

      var obs = entregar();
      var salida = politica(obs);
      var a = (typeof salida === 'number') ? salida : salida.accion;
      if (a !== 0 && a !== 1 && a !== 2 && a !== 3 && a !== 4) {
        throw new Error('crearEpisodio: la política devolvió una acción no válida: ' + a);
      }
      var h = (salida && typeof salida === 'object' && salida.h) ? salida.h : null;

      conteo[a]++;
      decisiones++;
      if (previa >= 0 && a !== previa) cambios++;
      previa = a;
      sim.paso(a);
      k++;

      var despues = sim.estado();
      return {
        fin: false,
        t: despues.t,
        k: k,
        accion: a,
        distanciaAntes: dAntes,
        distancia: sim.distancia(),
        dentro: dentroAhora,
        dron: { x: despues.x, y: despues.y, vx: despues.vx, vy: despues.vy, ax: despues.act.ax, ay: despues.act.ay },
        viento: sim.viento(),
        obs: obs,
        h: h,
        choque: despues.choque,
        fuera: despues.fuera
      };
    }

    // Estado actual sin avanzar (para dibujar el dron antes de la primera decisión).
    function instantanea() {
      var st = sim.estado();
      var d = sim.distancia();
      return {
        fin: fin,
        t: st.t,
        k: k,
        distancia: d,
        dentro: d <= R,
        dron: { x: st.x, y: st.y, vx: st.vx, vy: st.vy, ax: st.act.ax, ay: st.act.ay },
        viento: sim.viento(),
        choque: st.choque,
        fuera: st.fuera
      };
    }

    return {
      avanzar: avanzar,
      instantanea: instantanea,
      resumen: function () { return fin ? resultado : resumen(); },
      get fin() { return fin; },
      pasosTotal: pasosTotal
    };
  }

  // R (%) de un escenario con una política, sin animación. Equivale a X.simular(politica, esc).pct.
  function calcularR(F, politica, escenario) {
    var ep = crearEpisodio(F, politica, escenario);
    var r = ep.avanzar();
    while (!r.fin) r = ep.avanzar();
    return r.resumen;
  }

  return {
    crearEpisodio: crearEpisodio,
    calcularR: calcularR
  };
}));
