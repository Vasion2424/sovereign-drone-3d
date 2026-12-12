/*
 * fisica.js — núcleo de física determinista del simulador de dron (UMD).
 *
 * - Sin dependencias y sin generadores aleatorios del sistema: todo el azar sale de mulberry32(semilla).
 * - Paso fijo DT = 0.02 s. Una decisión = DT_DECISION = 0.1 s = 5 subpasos;
 *   la acción se mantiene durante esos subpasos.
 * - El bucle solo usa + - * / y sqrt (IEEE exacto). No usa exp/log/sin/cos,
 *   así el resultado es idéntico en Node y en el navegador.
 *   El ruido gaussiano es Irwin–Hall (suma de 12 uniformes − 6).
 *
 * Node:      const F = require('./fisica_ext.js');   // { crearSim, CONST, mulberry32 }
 * Navegador: <script src="evolutivo/fisica_ext.js"></script>
 *            → window.DronFisicaExt (lo usa escenarios_ext.js) y window.DronFisica (lo usa sim/bateria.js).
 *            Publicar también DronFisicaExt evita la colisión con sim/fisica.js, que publica DronFisica.
 *
 * ---------------------------------------------------------------------------
 * VERSIÓN EXTENDIDA (evolutivo/fisica_ext.js). Copia de sim/fisica.js con 4 ganchos
 * opcionales en crearSim(escenario, semilla, perturb). Con perturb = null o {} el
 * comportamiento es bit a bit idéntico al original (verificado en test_escenarios.js).
 * Diff exacto respecto a sim/fisica.js (único cambio de código):
 *   1. crearSim: nueva firma con 3er argumento `perturb` y lectura de sus campos:
 *        masaFactor  (×masa en seco; carga útil)
 *        fxCM        (N, fuerza lateral constante por desplazamiento del centro de masa)
 *        latSide     (−1/+1 lado con motor degradado; 0 = sin asimetría lateral)
 *        latEta      (fracción de fuerza lateral en el lado degradado, 0.60–0.75)
 *        empujeArriba(fracción de Δempuje al subir; 1 = original)
 *   2. integrar: m = CONST.masa·masaFactor + agua (antes CONST.masa + agua).
 *   3. integrar: fy usa Δempuje·aY·(aY>0 ? empujeArriba : 1); el término de peso/hover
 *      sigue siendo CONST.masa·g (el empuje nominal no cambia con la carga).
 *   4. integrar: fx = eff·F·aX·gLat + fxCM, con gLat = latEta si aX·latSide > 0, si no 1.
 *   5. estado().masa usa la masa de carga útil.
 * El desplazamiento del CM se modela como fuerza lateral constante fxCM = m·g·(d/BRAZO),
 * con BRAZO = 0.25 m (supuesto del modelo: el dron es masa puntual 2D, no tiene par).
 */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module && module.exports) {
    module.exports = fabrica();
  } else {
    var api = fabrica();
    raiz.DronFisicaExt = api;   // nombre que busca escenarios_ext.js en navegador
    raiz.DronFisica = api;      // nombre que busca sim/bateria.js en navegador (compatibilidad)
  }
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  // ---------------------------------------------------------------------------
  // Constantes (se leen en vivo: al calibrar, cambia aquí y recrea el sim)
  // ---------------------------------------------------------------------------
  var CONST = {
    DT: 0.02,                  // s, paso fijo de integración
    DT_DECISION: 0.1,          // s, intervalo de decisión
    SUBPASOS: 5,               // DT_DECISION / DT
    masa: 1.2,                 // kg, masa en seco
    g: 9.81,                   // m/s²
    deltaEmpuje: 12.0,         // N, empuje vertical ± respecto al hover (m·g)
    fuerzaLateral: 12.0,       // N, fuerza lateral máxima por inclinación (±)
    tauActuador: 0.12,         // s, constante de tiempo del actuador (1er orden)
    arrastreCuadratico: 0.008, // kg/m, F_arrastre = -c·|v−w|·(v−w)
    lluviaPerdidaEmpuje: 0.15, // fracción de empuje perdida con lluvia = 1
    lluviaTasaAgua: 0.005,     // kg/s de agua acumulada con lluvia = 1
    aguaMax: 0.3,              // kg, tope de agua acumulada
    lluviaImpacto: 0.5,        // N, fuerza descendente por impacto con lluvia = 1
    tauViento: 2.0,            // s, tiempo de correlación del OU (turbulencia)
    factorRafagaVertical: 0.5, // una ráfaga vertical usa este factor × amplitud
    objetivo: { x: 0, y: 10 }, // m
    radioExito: 1.5,           // m
    limiteX: 40,               // m, salida si |x| > limiteX
    limiteY: 40,               // m, salida si y > limiteY
    yInicio: 10,               // m
    duracion: 60,              // s
    escalaError: 20,           // m, normalización del error de posición en observar()
    escalaVel: 10              // m/s, normalización de velocidad en observar()
  };

  // ---------------------------------------------------------------------------
  // Utilidades deterministas
  // ---------------------------------------------------------------------------
  function num(v, defecto) {
    return (typeof v === 'number' && isFinite(v)) ? v : defecto;
  }

  function clamp(v, a, b) {
    return v < a ? a : (v > b ? b : v);
  }

  // RNG mulberry32 con semilla (entero de 32 bits).
  function mulberry32(semilla) {
    var a = (semilla | 0);
    return function () {
      var t = a = (a + 0x6D2B79F5) | 0;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Gaussiana aproximada (Irwin–Hall): media 0, varianza 1. Solo sumas.
  function gaussiana(rng) {
    var s = 0;
    for (var i = 0; i < 12; i++) s += rng();
    return s - 6;
  }

  // ---------------------------------------------------------------------------
  // Escenario: rellena valores por defecto de los campos faltantes
  // ---------------------------------------------------------------------------
  function normalizarEscenario(e) {
    e = e || {};
    var r = e.rafagas || {};
    var vm = Array.isArray(e.vientoMedio) ? e.vientoMedio : [0, 0];
    var obj = e.objetivo || {};
    var semilla = (e.semilla === undefined || e.semilla === null) ? 1 : e.semilla;
    return {
      id: e.id || 'sin-id',
      nombre: e.nombre || e.id || 'sin nombre',
      grupo: e.grupo || 'viento',
      semilla: semilla,
      duracion: num(e.duracion, CONST.duracion),
      objetivo: {
        x: num(obj.x, CONST.objetivo.x),
        y: num(obj.y, CONST.objetivo.y)
      },
      vientoMedio: [num(vm[0], 0), num(vm[1], 0)],
      turbulencia: Math.max(0, num(e.turbulencia, 0)),
      rafagas: {
        tasa: Math.max(0, num(r.tasa, 0)),
        ampMin: num(r.ampMin, 5),
        ampMax: num(r.ampMax, 12),
        durMin: num(r.durMin, 0.3),
        durMax: num(r.durMax, 3),
        vertical: !!r.vertical
      },
      lluvia: clamp(num(e.lluvia, 0), 0, 1)
    };
  }

  // Mapa de acciones: 0 mantener, 1 subir, 2 bajar, 3 izquierda, 4 derecha.
  // Valor = comando normalizado [cx, cy] del actuador.
  var MAPA_ACCIONES = {
    0: [0, 0],
    1: [0, 1],
    2: [0, -1],
    3: [-1, 0],
    4: [1, 0]
  };

  // ---------------------------------------------------------------------------
  // Simulador
  // ---------------------------------------------------------------------------
  function crearSim(escenario, semilla, perturb) {
    var esc = normalizarEscenario(escenario);
    var sem = (semilla === undefined || semilla === null) ? esc.semilla : semilla;
    var rng = mulberry32(sem);
    // Ganchos de perturbación (valores neutros = física original).
    var P = perturb || {};
    var pMasa = (typeof P.masaFactor === 'number') ? P.masaFactor : 1;
    var pFxCM = (typeof P.fxCM === 'number') ? P.fxCM : 0;
    var pLatSide = (typeof P.latSide === 'number') ? P.latSide : 0;
    var pLatEta = (typeof P.latEta === 'number') ? P.latEta : 1;
    var pEmpujeArriba = (typeof P.empujeArriba === 'number') ? P.empujeArriba : 1;
    var obj = esc.objetivo;
    var vm = esc.vientoMedio;
    var pasosTotales = Math.round(esc.duracion / CONST.DT);

    var n = 0;                          // número de pasos DT ejecutados
    var x = 0, y = CONST.yInicio;
    var vx = 0, vy = 0;
    var aX = 0, aY = 0;                 // estado del actuador, normalizado [-1, 1]
    var agua = 0;                       // kg acumulados por lluvia
    var choque = false, fuera = false;

    var ruidoX = 0, ruidoY = 0;         // proceso OU (turbulencia)
    var rafagas = [];                   // ráfagas activas
    var w = { wx: vm[0], wy: vm[1], lluvia: esc.lluvia, rafaga: false };

    // Avanza viento un paso DT: OU + ráfagas nuevas/expiradas.
    function actualizarViento() {
      var t = n * CONST.DT;
      var k = CONST.DT / CONST.tauViento;
      var s = esc.turbulencia * Math.sqrt(2 * k);
      ruidoX += -ruidoX * k + s * gaussiana(rng);
      ruidoY += -ruidoY * k + s * gaussiana(rng);

      var R = esc.rafagas;
      if (R.tasa > 0 && rng() < R.tasa * CONST.DT) {
        var amp = R.ampMin + (R.ampMax - R.ampMin) * rng();
        var dur = R.durMin + (R.durMax - R.durMin) * rng();
        var forma = rng() < 0.5 ? 'escalon' : 'rampa';
        var signoMedio = vm[0] >= 0 ? 1 : -1;
        var signo = rng() < 0.75 ? signoMedio : -signoMedio;   // mayormente a favor del viento medio
        var ejeY = R.vertical && rng() < 0.5;
        var signoY = rng() < 0.5 ? 1 : -1;
        rafagas.push({
          t0: t,
          dur: dur,
          forma: forma,
          eje: ejeY ? 'y' : 'x',
          amp: ejeY ? signoY * amp * CONST.factorRafagaVertical : signo * amp
        });
      }

      var gx = 0, gy = 0, activa = false;
      var vivas = [];
      for (var i = 0; i < rafagas.length; i++) {
        var g = rafagas[i];
        var tr = t - g.t0;
        if (tr > g.dur) continue;       // terminada: se descarta
        vivas.push(g);
        if (tr < 0) continue;
        var env = 1;                    // escalón
        if (g.forma === 'rampa') {      // subida y bajada lineales
          var rampa = Math.max(0.01, Math.min(0.5, g.dur / 4));
          env = clamp(Math.min(tr / rampa, (g.dur - tr) / rampa), 0, 1);
        }
        if (env > 0) activa = true;
        if (g.eje === 'x') gx += env * g.amp; else gy += env * g.amp;
      }
      rafagas = vivas;

      w = {
        wx: vm[0] + ruidoX + gx,
        wy: vm[1] + ruidoY + gy,
        lluvia: esc.lluvia,
        rafaga: activa
      };
    }

    // Integración de un subpaso DT con comando del actuador (cx, cy).
    function integrar(cx, cy) {
      var DT = CONST.DT;
      var kA = DT / CONST.tauActuador;
      aX += (cx - aX) * kA;             // actuador de primer orden (Euler exacto-lineal)
      aY += (cy - aY) * kA;

      var L = esc.lluvia;
      var eff = 1 - CONST.lluviaPerdidaEmpuje * L;          // pérdida de eficiencia del empuje
      agua = Math.min(CONST.aguaMax, agua + CONST.lluviaTasaAgua * L * DT);
      var m = CONST.masa * pMasa + agua;

      // Fuerzas propias: empuje vertical ± Δ, lateral ± F por inclinación, peso y lluvia.
      var gLat = (pLatSide !== 0 && aX * pLatSide > 0) ? pLatEta : 1;
      var fx = eff * CONST.fuerzaLateral * aX * gLat + pFxCM;
      var fy = eff * (CONST.masa * CONST.g + CONST.deltaEmpuje * aY * (aY > 0 ? pEmpujeArriba : 1))
             - m * CONST.g
             - L * CONST.lluviaImpacto;                     // impacto descendente

      // Arrastre cuadrático respecto al aire: -c·|v−w|·(v−w).
      var ux = vx - w.wx, uy = vy - w.wy;
      var rel = Math.sqrt(ux * ux + uy * uy);
      fx -= CONST.arrastreCuadratico * rel * ux;
      fy -= CONST.arrastreCuadratico * rel * uy;

      // Euler semi-implícito.
      vx += (fx / m) * DT;
      vy += (fy / m) * DT;
      x += vx * DT;
      y += vy * DT;
      n += 1;

      if (y <= 0) choque = true;
      if (Math.abs(x) > CONST.limiteX || y > CONST.limiteY) fuera = true;
    }

    function terminado() {
      return choque || fuera || n >= pasosTotales;
    }

    function distancia() {
      var dx = x - obj.x, dy = y - obj.y;
      return Math.sqrt(dx * dx + dy * dy);
    }

    return {
      escenario: esc,
      semilla: sem,

      // Avanza un intervalo de decisión completo (5 subpasos) con la acción dada.
      paso: function (accion) {
        var c = MAPA_ACCIONES[accion] || MAPA_ACCIONES[0];
        for (var s = 0; s < CONST.SUBPASOS; s++) {
          if (terminado()) break;
          actualizarViento();
          integrar(c[0], c[1]);
        }
      },

      estado: function () {
        return {
          t: n * CONST.DT,
          x: x,
          y: y,
          vx: vx,
          vy: vy,
          act: { ax: aX, ay: aY },
          masa: CONST.masa * pMasa + agua,
          choque: choque,
          fuera: fuera
        };
      },

      viento: function () {
        return { wx: w.wx, wy: w.wy, lluvia: w.lluvia, rafaga: w.rafaga };
      },

      // Normalizado en [-1, 1]. Error = objetivo − posición. No incluye viento.
      observar: function () {
        return [
          clamp((obj.x - x) / CONST.escalaError, -1, 1),
          clamp((obj.y - y) / CONST.escalaError, -1, 1),
          clamp(vx / CONST.escalaVel, -1, 1),
          clamp(vy / CONST.escalaVel, -1, 1),
          aX,
          aY
        ];
      },

      // Shaping por distancia: +1 en el objetivo, −1 a ≥20 m; bonus en radioExito;
      // penalización si hay choque o salida.
      recompensa: function () {
        var d = distancia();
        var r = 1 - Math.min(d, 20) / 10;
        if (d <= CONST.radioExito) r += 0.5;
        if (choque) r -= 10;
        if (fuera) r -= 10;
        return r;
      },

      terminado: terminado,
      distancia: distancia
    };
  }

  return {
    crearSim: crearSim,
    CONST: CONST,
    mulberry32: mulberry32
  };
}));
