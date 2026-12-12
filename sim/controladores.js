// Controladores de referencia para el dron.
// Acciones: 0 mantener, 1 subir, 2 bajar, 3 izquierda, 4 derecha.
// UMD: module.exports en Node, window.DronControladores en el navegador.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (typeof window !== 'undefined') {
    window.DronControladores = api;
  }
})(this, function () {
  'use strict';

  var MANTENER = 0, SUBIR = 1, BAJAR = 2, IZQUIERDA = 3, DERECHA = 4;

  // Sin control: siempre mantener.
  var sinControl = {
    nombre: 'sin control',
    decidir: function (sim) { return MANTENER; }
  };

  // Parámetros ajustables del PD discreto.
  //   kp, kd: ganancias por eje (u = kp*err - kd*vel)
  //   banda:  si |u| < banda en el eje priorizado, no actuar (devuelve 0)
  //   pesoX, pesoY: pesos del error para elegir el eje prioritario
  //   objetivo: punto de referencia
  var PARAMS_PD = {
    kpX: 1.2, kdX: 1.0, bandaX: 0.2,
    kpY: 1.2, kdY: 1.0, bandaY: 0.2,
    pesoX: 1.0, pesoY: 1.0,
    objetivo: { x: 0, y: 10 }
  };

  // Crea un controlador PD discreto con parámetros propios (mezcla sobre PARAMS_PD).
  function crearPD(params) {
    var p = {};
    var clave;
    for (clave in PARAMS_PD) {
      if (Object.prototype.hasOwnProperty.call(PARAMS_PD, clave)) p[clave] = PARAMS_PD[clave];
    }
    if (params) {
      for (clave in params) {
        if (Object.prototype.hasOwnProperty.call(params, clave)) p[clave] = params[clave];
      }
    }
    return {
      nombre: 'PD discreto',
      params: p,
      decidir: function (sim) {
        var e = sim.estado();
        var ex = p.objetivo.x - e.x;
        var ey = p.objetivo.y - e.y;
        var uX = p.kpX * ex - p.kdX * e.vx;
        var uY = p.kpY * ey - p.kdY * e.vy;

        // Eje prioritario: mayor error ponderado.
        var errX = Math.abs(ex) * p.pesoX;
        var errY = Math.abs(ey) * p.pesoY;

        if (errX >= errY) {
          if (Math.abs(uX) < p.bandaX) return MANTENER;
          return uX > 0 ? DERECHA : IZQUIERDA;
        }
        if (Math.abs(uY) < p.bandaY) return MANTENER;
        // Eje vertical: u > 0 => y debe subir (error positivo = objetivo por encima).
        return uY > 0 ? SUBIR : BAJAR;
      }
    };
  }

  // Controlador PD con los parámetros por defecto (PARAMS_PD).
  var pdDiscreto = crearPD();

  return {
    sinControl: sinControl,
    pdDiscreto: pdDiscreto,
    crearPD: crearPD,
    PARAMS_PD: PARAMS_PD,
    ACCIONES: { MANTENER: MANTENER, SUBIR: SUBIR, BAJAR: BAJAR, IZQUIERDA: IZQUIERDA, DERECHA: DERECHA }
  };
});
