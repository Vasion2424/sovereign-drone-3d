/*
 * app.js — lógica del visor comparativo (original · acoplado · control).
 *
 * Carga por fetch (hay que servir el proyecto con visor/servir.js; file:// no permite fetch).
 *   ../config.json, ../../modelo/red.json, ../modelos/pasada_k.json, ../modelos/control_pasada_k.json,
 *   ../resultados/pasada_k.json, ../resultados/control_pasada_k.json   (k = 0..4)
 *
 * Los tres drones comparten escenario (misma semilla de viento y ruido de sensores) y avanzan una decisión
 * por tick. Cada uno tiene su propio episodio (DronVisorSim.crearEpisodio) y su política (DronVisorModelos).
 */
(function () {
  'use strict';

  var DT_DEC = 0.1;                       // s por decisión (CONST.DT_DECISION)
  var OBJ = { x: 0, y: 10 };              // m
  var RADIO = 1.5;                        // m
  var MODELOS = ['original', 'acoplado', 'control'];
  var ACCIONES = ['mantener', 'subir', 'bajar', 'izquierda', 'derecha'];
  var BATERIAS = ['original', 'A', 'B', 'C'];
  var NOMBRE_BAT = { original: 'Original (30)', A: 'A · carga útil (10)', B: 'B · motor degradado (10)', C: 'C · sensores (10)' };
  var NOMBRE_MOD = { original: 'Original', acoplado: 'Acoplado', control: 'Control' };
  var TOL = 1e-9;

  var S = {
    cfg: null,
    red: null,
    snap: {},          // k -> snapshot de red_soberana (pasada k)
    ctrl: {},          // k -> pesos planos del control (pasada k)
    resAc: {},         // k -> JSON de resultados/pasada_k.json
    resCtrl: {},       // k -> JSON de resultados/control_pasada_k.json
    escenarios: null,  // { original: [...30], A: [...10], B: [...10], C: [...10] }
    bateria: 'original',
    idx: 0,
    k: 4,
    velocidad: 1,
    reproduciendo: false,
    politicas: {},     // modelo -> objeto de crearPoliticaAcoplado/… (con .politica)
    ep: {},            // modelo -> episodio animado
    finales: {},       // modelo -> resumen al terminar
    dentro: {},        // modelo -> decisiones dentro del radio
    ultimo: {},        // modelo -> último frame (o instantánea inicial)
    escenas: {},       // modelo -> DronEscena
    verifHecha: false
  };

  var M = null;        // DronVisorModelos
  var SIM = null;      // DronVisorSim

  // ---------------------------------------------------------------------------
  // Utilidades de DOM y carga
  // ---------------------------------------------------------------------------
  function $(sel, raiz) { return (raiz || document).querySelector(sel); }
  function $$(sel, raiz) { return Array.prototype.slice.call((raiz || document).querySelectorAll(sel)); }

  function mostrarAviso(msg) {
    var a = $('#aviso');
    if (!msg) { a.hidden = true; a.textContent = ''; return; }
    a.hidden = false;
    a.textContent = msg;
  }

  function cargarJSON(ruta) {
    return fetch(ruta).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).catch(function (e) {
      var pista = (location.protocol === 'file:')
        ? ' Abre el visor a través de visor/servir.js (ver LEEME.md); file:// no permite fetch.'
        : '';
      throw new Error('no se pudo cargar ' + ruta + ' (' + e.message + ').' + pista);
    });
  }

  function cargarDatos() {
    var rutas = { cfg: '../config.json', red: '../../modelo/red.json' };
    var k;
    for (k = 0; k <= 4; k++) {
      rutas['res' + k] = '../resultados/pasada_' + k + '.json';
      rutas['resC' + k] = '../resultados/control_pasada_' + k + '.json';
    }
    for (k = 1; k <= 4; k++) {
      rutas['mod' + k] = '../modelos/pasada_' + k + '.json';
      rutas['modC' + k] = '../modelos/control_pasada_' + k + '.json';
    }
    var claves = Object.keys(rutas);
    return Promise.all(claves.map(function (c) { return cargarJSON(rutas[c]); })).then(function (vals) {
      var D = {};
      claves.forEach(function (c, i) { D[c] = vals[i]; });
      return D;
    });
  }

  function comprobarModulos() {
    var faltan = [];
    if (!window.DronFisicaExt) faltan.push('DronFisicaExt (fisica_ext.js + puente.js)');
    if (!window.DronEscenariosExt) faltan.push('DronEscenariosExt (escenarios_ext.js)');
    if (!window.DronBateria) faltan.push('DronBateria (sim/bateria.js)');
    if (!window.DronRed) faltan.push('DronRed (sim/red.js)');
    if (!window.DronRedSoberana) faltan.push('DronRedSoberana (red_soberana.js)');
    if (!window.DronEscena) faltan.push('DronEscena (web/escena.js)');
    if (!window.DronVisorSim) faltan.push('DronVisorSim (simulacion.js)');
    if (!window.DronVisorModelos) faltan.push('DronVisorModelos (modelos.js)');
    if (faltan.length) throw new Error('módulos no cargados en el navegador: ' + faltan.join(', '));
  }

  function construirEscenarios() {
    var B = window.DronEscenariosExt.baterias();
    return { original: window.DronBateria.ESCENARIOS, A: B.A, B: B.B, C: B.C };
  }

  // ---------------------------------------------------------------------------
  // Políticas y episodios
  // ---------------------------------------------------------------------------
  function construirPolitica(modelo, k) {
    var cfg = S.cfg, red = S.red;
    if (modelo === 'original') {
      return M.crearPoliticaOriginal(window.DronRed, red.arquitectura, red.pesos);
    }
    if (modelo === 'acoplado') {
      var snap = (k === 0) ? null : S.snap[k];   // P0: pool vacío (= original, bit a bit)
      return M.crearPoliticaAcoplado(window.DronRedSoberana, cfg, red, snap, cfg.semillas.red);
    }
    var pesos = (k === 0) ? red.pesos : S.ctrl[k];
    return M.crearPoliticaControl(window.DronRed, red.arquitectura, pesos);
  }

  function escenarioActual() {
    return S.escenarios[S.bateria][S.idx];
  }

  function reiniciarEpisodios() {
    var esc = escenarioActual();
    S.ep = {}; S.finales = {}; S.dentro = {}; S.ultimo = {};
    MODELOS.forEach(function (m) {
      var pol = S.politicas[m];
      S.ep[m] = SIM.crearEpisodio(window.DronFisicaExt, pol.politica, esc);
      S.dentro[m] = 0;
      S.ultimo[m] = S.ep[m].instantanea();
      S.escenas[m].reiniciar();
      pintarCeldas(m, null);
    });
    S.reproduciendo = false;
    actualizarBotonReproducir();
    pintarTodo(0);
  }

  function avanzarUno(m) {
    var ep = S.ep[m];
    if (!ep || ep.fin) return;
    var f = ep.avanzar();
    if (f.fin) {
      S.finales[m] = f.resumen;
      return;
    }
    if (f.dentro) S.dentro[m]++;
    S.ultimo[m] = f;
    if (f.h) pintarCeldas(m, f.h);
  }

  function todosFin() {
    return MODELOS.every(function (m) { return S.ep[m] && S.ep[m].fin; });
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  function estadoTexto(m) {
    var f = S.ultimo[m];
    var ep = S.ep[m];
    if (ep && ep.fin) {
      var r = S.finales[m];
      if (r && r.choque) return 'choque';
      if (r && r.fuera) return 'salió del área';
      return 'episodio terminado';
    }
    if (f && f.choque) return 'choque';
    if (f && f.fuera) return 'salió del área';
    if (f && f.dentro) return 'dentro del radio';
    return 'en vuelo';
  }

  function pintarHud(m) {
    var art = $('.dron-panel[data-modelo="' + m + '"]');
    var f = S.ultimo[m];
    if (!art || !f) return;
    var ep = S.ep[m];
    var pasos = ep ? ep.pasosTotal : 0;
    var pct = pasos > 0 ? (100 * S.dentro[m]) / pasos : 0;
    $('[data-campo="distancia"]', art).textContent = (f.distancia).toFixed(2) + ' m';
    $('[data-campo="accion"]', art).textContent = (f.accion !== undefined) ? ACCIONES[f.accion] : '—';
    $('[data-campo="pct"]', art).textContent = pct.toFixed(1) + ' %';
    $('[data-campo="estado"]', art).textContent = estadoTexto(m);
  }

  function pintarTodo(dt) {
    MODELOS.forEach(function (m) {
      var f = S.ultimo[m];
      if (!f) return;
      S.escenas[m].dibujar({
        dt: dt,
        dron: { x: f.dron.x, y: f.dron.y, ax: f.dron.ax, ay: f.dron.ay, dentro: !!f.dentro },
        objetivo: { x: OBJ.x, y: OBJ.y, radio: RADIO },
        viento: { wx: f.viento.wx, wy: f.viento.wy, lluvia: f.viento.lluvia, rafaga: f.viento.rafaga }
      });
      pintarHud(m);
    });
  }

  // Mapa de calor: una celda por neurona. Acoplado: 24 originales + 24 del pool.
  function construirCeldas(m, n, vivas) {
    var cont = $('[data-celdas="' + m + '"]');
    cont.innerHTML = '';
    for (var i = 0; i < n; i++) {
      var c = document.createElement('div');
      c.className = 'celda';
      if (m === 'acoplado' && i === 24) c.classList.add('pool-sep');
      var viva = vivas ? vivas[i] : true;
      if (!viva) c.classList.add('muerta');
      c.setAttribute('title', (m === 'acoplado' && i >= 24 ? 'pool ' + (i - 24) : 'neurona ' + i) + ': —');
      cont.appendChild(c);
    }
  }

  function colorDe(v) {
    var a = Math.min(1, Math.abs(v));
    return v >= 0 ? 'rgba(255,140,60,' + a.toFixed(3) + ')' : 'rgba(80,150,255,' + a.toFixed(3) + ')';
  }

  function pintarCeldas(m, h) {
    var cont = $('[data-celdas="' + m + '"]');
    if (!cont) return;
    var celdas = cont.children;
    for (var i = 0; i < celdas.length; i++) {
      var c = celdas[i];
      // Sin valor, o neurona no viva: el fondo lo pone la clase CSS (rayado en las no vivas).
      if (!h || h[i] === undefined || c.classList.contains('muerta')) {
        c.style.background = '';
        c.setAttribute('title', (m === 'acoplado' && i >= 24 ? 'pool ' + (i - 24) : 'neurona ' + i) +
          (c.classList.contains('muerta') ? ': no viva' : ': —'));
        continue;
      }
      c.style.background = colorDe(h[i]);
      c.setAttribute('title', (m === 'acoplado' && i >= 24 ? 'pool ' + (i - 24) : 'neurona ' + i) + ': ' + h[i].toFixed(3));
    }
  }

  function pintarCabeceraModelos() {
    $('#k-acoplado').textContent = String(S.k);
    $('#k-control').textContent = String(S.k);
    var p = S.politicas.acoplado;
    $('#pool-hab').textContent = p ? (p.poolHabilitado + ' de 24') : '—';
  }

  function poblarEscenarios() {
    var sel = $('#escenario');
    sel.innerHTML = '';
    S.escenarios[S.bateria].forEach(function (e, i) {
      var o = document.createElement('option');
      o.value = String(i);
      o.textContent = (i + 1) + '. ' + e.nombre;
      sel.appendChild(o);
    });
    sel.value = String(S.idx);
  }

  function actualizarBotonReproducir() {
    var b = $('#reproducir');
    b.textContent = S.reproduciendo ? 'Pausa' : 'Reproducir';
    b.setAttribute('aria-pressed', S.reproduciendo ? 'true' : 'false');
  }

  // ---------------------------------------------------------------------------
  // Cambios de modelo y de selección
  // ---------------------------------------------------------------------------
  function fijarModelos() {
    S.politicas = {};
    MODELOS.forEach(function (m) { S.politicas[m] = construirPolitica(m, S.k); });
    MODELOS.forEach(function (m) {
      var p = S.politicas[m];
      var n = (m === 'acoplado') ? 48 : 24;
      construirCeldas(m, n, m === 'acoplado' ? p.vivas : null);
    });
    pintarCabeceraModelos();
  }

  // ---------------------------------------------------------------------------
  // Comprobación de R frente al JSON
  // ---------------------------------------------------------------------------
  function redondear2(x) { return Math.round(x * 100) / 100; }

  function refDe(m, k, t) {
    // Original: P0 (pasada_0.json). Acoplado: pasada_k.json. Control: control_pasada_k.json.
    if (m === 'original') return S.resAc[0].bateria[t];
    if (m === 'acoplado') return S.resAc[k].bateria[t];
    return S.resCtrl[k].bateria[t];
  }

  function verificar() {
    var k = S.k;
    var estado = $('#verif-estado');
    var veredicto = $('#veredicto');
    var tabla = $('#tabla-verif');
    var cuerpo = $('#tabla-verif-cuerpo');
    cuerpo.innerHTML = '';
    tabla.hidden = true;
    veredicto.className = 'veredicto pendiente';
    veredicto.textContent = 'Calculando…';

    // Políticas propias para la comprobación (no comparten contadores con la animación).
    var pol = {};
    MODELOS.forEach(function (m) { pol[m] = construirPolitica(m, k); });

    var filas = [];
    var tareas = [];
    BATERIAS.forEach(function (t) {
      MODELOS.forEach(function (m) { tareas.push({ t: t, m: m }); });
    });

    var i = 0;
    function siguiente() {
      if (i >= tareas.length) return terminar();
      var tk = tareas[i++];
      estado.textContent = 'Calculando ' + tk.t + ' · ' + NOMBRE_MOD[tk.m] + ' (' + i + '/' + tareas.length + ')…';
      var esc = S.escenarios[tk.t];
      var ref = refDe(tk.m, k, tk.t);
      var fila = { t: tk.t, m: tk.m, n: esc.length, coinciden: 0, maxDiff: 0, sumaVisor: 0,
        ejemploId: null, ejemploVisor: null, ejemploRef: null, ref: ref };
      for (var j = 0; j < esc.length; j++) {
        var pct = SIM.calcularR(window.DronFisicaExt, pol[tk.m].politica, esc[j]).pct;
        var rj = ref.porEscenario[j];
        var d = Math.abs(pct - rj);
        if (d > fila.maxDiff) fila.maxDiff = d;
        fila.sumaVisor += pct;
        var coincide = Math.abs(redondear2(pct) - rj) < TOL;
        if (coincide) fila.coinciden++;
        // Ejemplo a mostrar: el primer escenario que coincide; si ninguno, el primero.
        if (!fila.ejemploCoincide && (coincide || fila.ejemploId === null)) {
          fila.ejemploId = esc[j].id;
          fila.ejemploVisor = pct;
          fila.ejemploRef = rj;
          fila.ejemploCoincide = coincide;
        }
      }
      filas.push(fila);
      setTimeout(siguiente, 0);
    }

    function terminar() {
      var totalN = 0, totalOk = 0, minOk = Infinity, minFila = null;
      filas.forEach(function (f) {
        totalN += f.n; totalOk += f.coinciden;
        if (f.coinciden < minOk) { minOk = f.coinciden; minFila = f; }
        var tr = document.createElement('tr');
        var medioVisor = f.sumaVisor / f.n;
        var celdas = [
          NOMBRE_BAT[f.t],
          NOMBRE_MOD[f.m],
          String(f.n),
          f.coinciden + ' / ' + f.n,
          f.maxDiff.toFixed(4),
          medioVisor.toFixed(4) + ' %',
          f.ref.pctMedio.toFixed(4) + ' %',
          f.ejemploId + ': ' + (f.ejemploVisor !== null ? f.ejemploVisor.toFixed(2) : '—') + ' / ' + (f.ejemploRef !== null ? f.ejemploRef.toFixed(2) : '—')
        ];
        celdas.forEach(function (txt, idx) {
          var td = document.createElement('td');
          td.textContent = txt;
          if (idx === 3) td.className = f.coinciden > 0 ? 'bien' : 'mal';
          tr.appendChild(td);
        });
        cuerpo.appendChild(tr);
      });
      tabla.hidden = false;

      var minimoOk = minOk >= 1;
      var completo = totalOk === totalN;
      if (completo) {
        veredicto.className = 'veredicto ok';
        veredicto.textContent = 'OK · P' + k + ': R del visor coincide con el JSON en ' + totalOk + ' de ' + totalN +
          ' escenarios (3 drones × 4 baterías), a 2 decimales.';
      } else if (minimoOk) {
        veredicto.className = 'veredicto ok';
        veredicto.textContent = 'OK · P' + k + ': coincidencia en ' + totalOk + ' de ' + totalN + ' escenarios; ' +
          'al menos un escenario por batería y dron.';
      } else {
        veredicto.className = 'veredicto fallo';
        veredicto.textContent = 'FALLO · P' + k + ': hay una batería y dron sin ningún escenario coincidente (' +
          minFila.t + ' · ' + NOMBRE_MOD[minFila.m] + ').';
      }
      var pAc = pol.acoplado.info;
      $('#nota-discrepancias').textContent = 'Acciones del módulo red_soberana frente al cálculo propio del visor ' +
        '(activaciones de las 48 neuronas): ' + pAc.discrepancias + ' discrepancias en ' + pAc.decisiones +
        ' decisiones.';
      estado.textContent = 'Comprobación terminada.';
      S.verifHecha = true;
    }

    siguiente();
  }

  // ---------------------------------------------------------------------------
  // Bucle de animación
  // ---------------------------------------------------------------------------
  var acumulado = 0;
  var tAnterior = null;

  function bucle(t) {
    var dt = (tAnterior === null) ? 0 : Math.min(0.1, (t - tAnterior) / 1000);
    tAnterior = t;
    if (S.reproduciendo && S.ep.original) {
      acumulado += dt * S.velocidad;
      while (acumulado >= DT_DEC) {
        acumulado -= DT_DEC;
        MODELOS.forEach(avanzarUno);
        if (todosFin()) {
          S.reproduciendo = false;
          acumulado = 0;
          actualizarBotonReproducir();
          break;
        }
      }
    } else {
      acumulado = 0;
    }
    pintarTodo(S.reproduciendo ? dt : 0);
    requestAnimationFrame(bucle);
  }

  // ---------------------------------------------------------------------------
  // Eventos
  // ---------------------------------------------------------------------------
  function enlazarEventos() {
    $('#bateria').addEventListener('change', function (e) {
      S.bateria = e.target.value;
      S.idx = 0;
      poblarEscenarios();
      reiniciarEpisodios();
    });
    $('#escenario').addEventListener('change', function (e) {
      S.idx = parseInt(e.target.value, 10) || 0;
      reiniciarEpisodios();
    });
    $('#pasada').addEventListener('change', function (e) {
      S.k = parseInt(e.target.value, 10);
      fijarModelos();
      reiniciarEpisodios();
      verificar();
    });
    $('#reproducir').addEventListener('click', function () {
      if (todosFin()) reiniciarEpisodios();
      S.reproduciendo = !S.reproduciendo;
      actualizarBotonReproducir();
    });
    $('#reiniciar').addEventListener('click', function () {
      reiniciarEpisodios();
    });
    $$('.velocidad button').forEach(function (b) {
      b.addEventListener('click', function () {
        S.velocidad = parseInt(b.getAttribute('data-vel'), 10) || 1;
        $$('.velocidad button').forEach(function (o) {
          o.setAttribute('aria-pressed', o === b ? 'true' : 'false');
        });
      });
    });
    $('#verificar').addEventListener('click', verificar);
  }

  // ---------------------------------------------------------------------------
  // Arranque
  // ---------------------------------------------------------------------------
  function arrancar() {
    comprobarModulos();
    M = window.DronVisorModelos;
    SIM = window.DronVisorSim;

    return cargarDatos().then(function (D) {
      S.cfg = D.cfg;
      S.red = D.red;
      for (var k = 0; k <= 4; k++) {
        S.resAc[k] = D['res' + k];
        S.resCtrl[k] = D['resC' + k];
      }
      for (k = 1; k <= 4; k++) {
        S.snap[k] = D['mod' + k].snapshot;
        S.ctrl[k] = D['modC' + k].snapshot.pesos;
      }
      S.escenarios = construirEscenarios();

      MODELOS.forEach(function (m) {
        S.escenas[m] = window.DronEscena.crear(document.getElementById('escena-' + m));
      });

      // Selectores
      $('#bateria').value = S.bateria;
      poblarEscenarios();
      $('#pasada').value = String(S.k);
      fijarModelos();
      reiniciarEpisodios();
      enlazarEventos();
      requestAnimationFrame(bucle);
      verificar();
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    arrancar().catch(function (e) {
      mostrarAviso('Error del visor: ' + (e && e.message ? e.message : e));
      $('#veredicto').className = 'veredicto fallo';
      $('#veredicto').textContent = 'No se pudo iniciar el visor.';
    });
  });
})();
