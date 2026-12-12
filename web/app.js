/*
 * app.js — interfaz, HUD y bucle del simulador de dron.
 *
 * NO calcula física: crea los sims con DronFisica.crearSim, decide con los controladores
 * y avanza con sim.paso(accion). Solo lee sim.estado(), sim.viento() y sim.distancia() para dibujar.
 *
 * Bucle: requestAnimationFrame + acumulador de tiempo real. Cada 0,1 s de tiempo (x1/x2/x4)
 * se toma una decisión. Entre decisiones se interpola la posición (previa → actual).
 */
(function () {
  'use strict';

  var F = window.DronFisica || null;
  var CONST = (F && F.CONST) || {};
  var DT_DEC = CONST.DT_DECISION || 0.1;                 // s por decisión
  var RADIO = CONST.radioExito || 1.5;                   // m
  var OBJ = CONST.objetivo || { x: 0, y: 10 };           // m
  var MAX_DT_REAL = 0.25;                                // s, tope del dt real por fotograma
  var MAX_ACUM = 0.5;                                    // s, tope del acumulador (sin espirales)
  var NOMBRES = ['mantener', 'subir', 'bajar', 'izquierda', 'derecha'];
  var MODO_DEFECTO_ORDEN = ['red', 'pd', 'sin'];

  // Nombres de controlador usados en la tabla de paridad (paridad_ref.js: 'pd' | 'sinControl').
  var CTRL_PARIDAD = { pd: 'pd', sinControl: 'sin', sin: 'sin', red: 'red' };

  var $ = function (id) { return document.getElementById(id); };

  var el = {};
  var escena = null;
  var ctrl = {};          // modo ('red' | 'sin' | 'pd') -> función decidir(sim) -> acción 0..4
  var S = {
    p: null,              // pista principal
    pF: null,             // pista fantasma (sin control), o null
    acum: 0,              // s de tiempo real pendiente de convertir en decisiones
    vel: 1,
    pausa: false,
    ultimoTs: null,
    dtReal: 0,
    finAvisado: false
  };

  // ---------------------------------------------------------------------------
  // Utilidades
  // ---------------------------------------------------------------------------
  function fmt(v, dec) {
    return (typeof v === 'number' && isFinite(v)) ? v.toFixed(dec).replace('.', ',') : '—';
  }

  function error(e) {
    console.error(e);
    el.mensaje.textContent = 'Error: ' + (e && e.message ? e.message : String(e));
  }

  function avisoGeneral(texto) {
    el.avisoGeneral.textContent = texto;
    el.avisoGeneral.hidden = false;
  }

  function escenarios() {
    return (window.DronBateria && window.DronBateria.ESCENARIOS) || [];
  }

  function buscarEscenario(id) {
    var lista = escenarios();
    for (var i = 0; i < lista.length; i++) {
      if (String(lista[i].id) === String(id)) return lista[i];
    }
    return null;
  }

  function escenarioActual() {
    return buscarEscenario(el.escenario.value);
  }

  // ---------------------------------------------------------------------------
  // Controladores (si falta el módulo, su entrada queda sin definir)
  // ---------------------------------------------------------------------------
  function construirControladores() {
    var C = window.DronControladores;
    if (C && C.sinControl && typeof C.sinControl.decidir === 'function') {
      ctrl.sin = function (sim) { return C.sinControl.decidir(sim); };
    }
    if (C && C.pdDiscreto && typeof C.pdDiscreto.decidir === 'function') {
      ctrl.pd = function (sim) { return C.pdDiscreto.decidir(sim); };
    }
    if (window.DronRed && typeof window.DronRed.crearControlador === 'function' && window.RED_PESOS) {
      try {
        var red = window.DronRed.crearControlador(window.RED_PESOS);
        if (red && typeof red.decidir === 'function') {
          ctrl.red = function (sim) { return red.decidir(sim); };
        }
      } catch (e) {
        console.error(e);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Pistas: un sim + su controlador + lo necesario para interpolar y medir
  // ---------------------------------------------------------------------------
  function nuevaPista(esc, decidir) {
    var sim = F.crearSim(esc);            // semilla = la del escenario (mismo viento en el fantasma)
    var st = sim.estado();
    return {
      sim: sim,
      decidir: decidir,
      prev: { x: st.x, y: st.y },         // posición al inicio de la última decisión
      cur: { x: st.x, y: st.y },          // posición tras la última decisión
      medidas: 0,                         // decisiones medidas (antes de decidir)
      dentro: 0,                          // de ellas, dentro del radio
      accion: -1
    };
  }

  // Un intervalo de decisión: mide, decide y avanza 5 subpasos con la física.
  function avanzar(p) {
    var sim = p.sim;
    if (sim.terminado()) return;
    p.medidas++;
    if (sim.distancia() <= RADIO) p.dentro++;
    var a = p.decidir(sim);
    p.accion = a;
    p.prev = p.cur;
    sim.paso(a);
    var st = sim.estado();
    p.cur = { x: st.x, y: st.y };
  }

  function interpolar(p, alpha) {
    if (p.sim.terminado()) return p.cur;
    return {
      x: p.prev.x + (p.cur.x - p.prev.x) * alpha,
      y: p.prev.y + (p.cur.y - p.prev.y) * alpha
    };
  }

  function porcentaje(p) {
    return p.medidas > 0 ? (100 * p.dentro / p.medidas) : 0;
  }

  // ---------------------------------------------------------------------------
  // Bucle
  // ---------------------------------------------------------------------------
  function bucle(ts) {
    requestAnimationFrame(bucle);
    var dtReal = 0;
    if (S.ultimoTs !== null) {
      dtReal = Math.min(MAX_DT_REAL, Math.max(0, (ts - S.ultimoTs) / 1000));
    }
    S.ultimoTs = ts;
    S.dtReal = dtReal;

    if (S.p && !S.pausa) {
      S.acum += dtReal * S.vel;
      var n = 0;
      while (S.acum >= DT_DEC && n < 100) {
        var hayP = !S.p.sim.terminado();
        var hayF = !!S.pF && !S.pF.sim.terminado();
        if (!hayP && !hayF) { S.acum = 0; break; }
        try {
          if (hayP) avanzar(S.p);
          if (hayF) avanzar(S.pF);
        } catch (e) {
          S.pausa = true;
          actualizarBotones();
          error(e);
          break;
        }
        S.acum -= DT_DEC;
        n++;
      }
      if (S.acum > MAX_ACUM) S.acum = MAX_ACUM;
    }

    if (S.p) render();
  }

  function render() {
    var p = S.p;
    var st = p.sim.estado();
    var vi = p.sim.viento();
    var alpha = p.sim.terminado() ? 1 : Math.min(1, S.acum / DT_DEC);
    var pos = interpolar(p, alpha);

    var frame = {
      dron: { x: pos.x, y: pos.y, ax: st.act.ax, ay: st.act.ay, dentro: p.sim.distancia() <= RADIO },
      fantasma: null,
      viento: { wx: vi.wx, wy: vi.wy, lluvia: vi.lluvia, rafaga: vi.rafaga },
      dt: S.dtReal,
      objetivo: { x: OBJ.x, y: OBJ.y, radio: RADIO },
      estado: st.choque ? 'choque' : (st.fuera ? 'fuera' : 'ok')
    };

    if (S.pF) {
      var pf = interpolar(S.pF, alpha);
      var stF = S.pF.sim.estado();
      frame.fantasma = { x: pf.x, y: pf.y, ax: stF.act.ax, ay: stF.act.ay };
    }

    if (escena) {
      try {
        escena.dibujar(frame);
      } catch (e) {
        escena = null;
        avisoEscena('Error al dibujar la escena: ' + (e && e.message ? e.message : e));
        console.error(e);
      }
    }

    actualizarHud(p, st, vi);
  }

  // ---------------------------------------------------------------------------
  // HUD
  // ---------------------------------------------------------------------------
  function textoEstado(st) {
    if (st.choque) return 'choque';
    if (st.fuera) return 'fuera';
    return 'ok';
  }

  function claseEstado(st) {
    if (st.choque) return 'malo';
    if (st.fuera) return 'malo';
    return 'bueno';
  }

  function actualizarHud(p, st, vi) {
    el.tiempo.textContent = fmt(st.t, 1) + ' s';
    el.dist.textContent = fmt(p.sim.distancia(), 2) + ' m';
    el.pct.textContent = fmt(porcentaje(p), 1) + ' %';
    el.accion.textContent = (p.accion >= 0 && NOMBRES[p.accion]) ? NOMBRES[p.accion] : '—';
    el.viento.textContent = 'wx ' + fmt(vi.wx, 1) + ' m/s · wy ' + fmt(vi.wy, 1) + ' m/s';
    el.lluvia.textContent = Math.round(vi.lluvia * 100) + ' %';
    el.rafaga.textContent = vi.rafaga ? 'activa' : 'no';
    el.estado.textContent = textoEstado(st);
    el.estado.className = claseEstado(st);

    if (S.pF) {
      var stF = S.pF.sim.estado();
      el.fDist.textContent = fmt(S.pF.sim.distancia(), 2) + ' m';
      el.fPct.textContent = fmt(porcentaje(S.pF), 1) + ' %';
      el.fEstado.textContent = textoEstado(stF);
      el.fEstado.className = claseEstado(stF);
    }

    if (p.sim.terminado() && !S.finAvisado) {
      S.finAvisado = true;
      var motivo = st.choque ? 'choque contra el suelo'
        : (st.fuera ? 'salida del volumen de vuelo' : 'duración completa');
      el.mensaje.textContent = 'Episodio terminado: ' + motivo + '.';
    }
  }

  function avisoEscena(texto) {
    el.avisoEscena.textContent = texto;
    el.avisoEscena.hidden = false;
  }

  // ---------------------------------------------------------------------------
  // Reinicio y controles
  // ---------------------------------------------------------------------------
  function reiniciar() {
    if (!F) return;
    var esc = escenarioActual();
    var dec = ctrl[el.modo.value];
    if (!esc || !dec) {
      el.mensaje.textContent = 'No hay escenario o controlador disponible.';
      S.p = null;
      return;
    }
    try {
      S.p = nuevaPista(esc, dec);
      S.pF = (el.comparar.checked && ctrl.sin) ? nuevaPista(esc, ctrl.sin) : null;
    } catch (e) {
      S.p = null;
      S.pF = null;
      error(e);
      return;
    }
    S.acum = 0;
    S.ultimoTs = null;
    S.finAvisado = false;
    el.mensaje.textContent = '';
    el.seccionFantasma.hidden = !S.pF;
    if (escena && typeof escena.reiniciar === 'function') {
      try { escena.reiniciar(); } catch (e) { console.error(e); }
    }
    render();
  }

  function actualizarBotones() {
    el.pausa.textContent = S.pausa ? 'Reanudar' : 'Pausa';
    el.pausa.setAttribute('aria-pressed', S.pausa ? 'true' : 'false');
    el.velBotones.forEach(function (b) {
      b.setAttribute('aria-pressed', Number(b.getAttribute('data-vel')) === S.vel ? 'true' : 'false');
    });
  }

  function poblarEscenarios() {
    var lista = escenarios();
    el.escenario.innerHTML = '';
    lista.forEach(function (e) {
      var o = document.createElement('option');
      o.value = String(e.id);
      o.textContent = e.nombre || ('Escenario ' + e.id);
      el.escenario.appendChild(o);
    });
    if (lista.length === 0) {
      var vacio = document.createElement('option');
      vacio.value = '';
      vacio.textContent = 'Batería no disponible';
      el.escenario.appendChild(vacio);
      el.escenario.disabled = true;
    }
  }

  function configurarModos() {
    var opRed = el.modo.querySelector('option[value="red"]');
    var opSin = el.modo.querySelector('option[value="sin"]');
    var opPd = el.modo.querySelector('option[value="pd"]');
    if (!ctrl.red) {
      opRed.disabled = true;
      el.notaModelo.hidden = false;
    }
    if (!ctrl.sin) opSin.disabled = true;
    if (!ctrl.pd) opPd.disabled = true;

    var elegido = null;
    for (var i = 0; i < MODO_DEFECTO_ORDEN.length; i++) {
      if (ctrl[MODO_DEFECTO_ORDEN[i]]) { elegido = MODO_DEFECTO_ORDEN[i]; break; }
    }
    if (elegido) el.modo.value = elegido;
    el.modo.disabled = !elegido;

    el.comparar.disabled = !ctrl.sin;
    if (!ctrl.sin) el.comparar.checked = false;
  }

  // ---------------------------------------------------------------------------
  // Paridad
  // ---------------------------------------------------------------------------
  function resumirHuella(v) {
    return (v === undefined || v === null) ? '—' : String(v);
  }

  function verificarParidad() {
    var P = window.DronParidad;
    var R = window.PARIDAD_REF;
    el.paridadCuerpo.innerHTML = '';
    el.paridadMsg.textContent = '';
    if (!P || typeof P.huella !== 'function' || !R || !Array.isArray(R.casos)) {
      el.paridadMsg.textContent = 'modelo no disponible';
      el.paridadTabla.hidden = true;
      return;
    }

    try {
      var hashLocal = P.fisicaHash ? P.fisicaHash() : null;
      if (R.fisicaHash !== undefined && hashLocal !== null) {
        el.paridadMsg.textContent = (hashLocal === R.fisicaHash)
          ? 'Constantes de física: coinciden con la referencia.'
          : 'Constantes de física: NO coinciden con la referencia (los resultados no son comparables).';
      }
    } catch (e) {
      console.error(e);
    }

    R.casos.forEach(function (c) {
      var fila = document.createElement('tr');
      var nombre = 'esc ' + c.escenarioId + ' · ' + c.ctrl;
      var obtenida = '—';
      var resultado = 'FALLO';
      var clase = 'fallo';
      try {
        var esc = buscarEscenario(c.escenarioId);
        if (!esc) throw new Error('escenario ' + c.escenarioId + ' no existe');
        var clave = CTRL_PARIDAD[c.ctrl] || c.ctrl;
        var dec = ctrl[clave];
        if (!dec) throw new Error('controlador ' + c.ctrl + ' no disponible');
        var r = P.huella(esc, dec);
        obtenida = resumirHuella(r && r.huella);
        if (r && r.huella === c.huella) {
          resultado = 'OK';
          clase = 'bueno';
        }
      } catch (e) {
        obtenida = e && e.message ? e.message : String(e);
        console.error(e);
      }

      [nombre, resumirHuella(c.huella), obtenida, resultado].forEach(function (texto, i) {
        var td = document.createElement('td');
        td.textContent = texto;
        if (i === 3) {
          td.className = clase;
          td.textContent = resultado;
        }
        fila.appendChild(td);
      });
      el.paridadCuerpo.appendChild(fila);
    });

    el.paridadTabla.hidden = false;
  }

  // ---------------------------------------------------------------------------
  // Arranque
  // ---------------------------------------------------------------------------
  function iniciarEscena() {
    var contenedor = $('escena');
    if (window.DronEscena && typeof window.DronEscena.crear === 'function') {
      try {
        escena = window.DronEscena.crear(contenedor);
      } catch (e) {
        console.error(e);
        escena = null;
      }
    }
    if (!escena) avisoEscena('Escena 3D no disponible (web/escena.js).');
  }

  function enlazarEventos() {
    el.escenario.addEventListener('change', reiniciar);
    el.modo.addEventListener('change', reiniciar);
    el.comparar.addEventListener('change', reiniciar);
    el.reiniciar.addEventListener('click', reiniciar);
    el.pausa.addEventListener('click', function () {
      S.pausa = !S.pausa;
      actualizarBotones();
    });
    el.velBotones.forEach(function (b) {
      b.addEventListener('click', function () {
        S.vel = Number(b.getAttribute('data-vel')) || 1;
        actualizarBotones();
      });
    });
    el.paridad.addEventListener('click', verificarParidad);
    window.addEventListener('resize', function () {
      if (escena && typeof escena.redimensionar === 'function') {
        try { escena.redimensionar(); } catch (e) { console.error(e); }
      }
    });
  }

  function init() {
    el.escenario = $('escenario');
    el.modo = $('modo');
    el.notaModelo = $('nota-modelo');
    el.comparar = $('comparar');
    el.reiniciar = $('reiniciar');
    el.pausa = $('pausa');
    el.velBotones = Array.prototype.slice.call(document.querySelectorAll('[data-vel]'));
    el.paridad = $('paridad');
    el.paridadMsg = $('paridad-msg');
    el.paridadTabla = $('paridad-tabla');
    el.paridadCuerpo = $('paridad-cuerpo');
    el.tiempo = $('h-tiempo');
    el.dist = $('h-dist');
    el.pct = $('h-pct');
    el.accion = $('h-accion');
    el.viento = $('h-viento');
    el.lluvia = $('h-lluvia');
    el.rafaga = $('h-rafaga');
    el.estado = $('h-estado');
    el.seccionFantasma = $('seccion-fantasma');
    el.fDist = $('h-f-dist');
    el.fPct = $('h-f-pct');
    el.fEstado = $('h-f-estado');
    el.mensaje = $('mensaje');
    el.avisoEscena = $('aviso-escena');
    el.avisoGeneral = $('aviso-general');

    construirControladores();

    if (!F) {
      avisoGeneral('Física no disponible (falta sim/fisica.js): los controles están desactivados.');
      el.escenario.disabled = true;
      el.modo.disabled = true;
      el.comparar.disabled = true;
      el.reiniciar.disabled = true;
      el.pausa.disabled = true;
      el.velBotones.forEach(function (b) { b.disabled = true; });
    } else {
      poblarEscenarios();
      configurarModos();
    }

    // Paridad: necesita el módulo de paridad, la referencia y el modelo de red.
    if (!window.DronParidad || !window.PARIDAD_REF || !ctrl.red) {
      el.paridad.disabled = true;
      el.paridadMsg.textContent = 'modelo no disponible';
    }

    iniciarEscena();
    enlazarEventos();
    actualizarBotones();
    reiniciar();
    requestAnimationFrame(bucle);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
