/*
 * escena.js · Escena 3D (three.js r152) del simulador de dron.
 *
 * Solo DIBUJA lo que recibe en cada frame. No integra posición ni velocidad.
 * Expone window.DronEscena.crear(contenedor) -> { dibujar(frame), reiniciar(), redimensionar() }
 *
 * Mapeo: x del simulador -> X de three, y del simulador -> Y de three (arriba), Z = profundidad.
 */
(function () {
  'use strict';

  var TRAYECTORIA_N = 900;   // puntos de la estela (buffer circular)
  var LLUVIA_N = 1200;       // gotas máximas
  var VIENTO_N = 180;        // líneas de viento máximas
  var CAJA = 30;             // semiancho de la caja visual para lluvia y viento
  var ALTURA_CAJA = 40;      // altura de la caja visual para lluvia y viento
  var COLOR_FONDO = 0x141c26;
  var COLOR_RAFAGA = 0x4a5a70;
  var VERDE = 0x33ff66;
  var ROJO = 0xff3333;

  function clamp(v, a, b) {
    return v < a ? a : (v > b ? b : v);
  }

  function num(v, def) {
    return (typeof v === 'number' && isFinite(v)) ? v : def;
  }

  // Envuelve v dentro del intervalo [a, a+len)
  function envolver(v, a, len) {
    var r = (v - a) % len;
    if (r < 0) r += len;
    return a + r;
  }

  function vistaVacia() {
    return {
      dibujar: function () {},
      reiniciar: function () {},
      redimensionar: function () {}
    };
  }

  function avisoEn(contenedor, texto) {
    var div = document.createElement('div');
    div.textContent = texto;
    div.style.cssText = 'padding:12px;color:#ffb4a8;font:14px sans-serif;' +
      'background:#1a1010;border:1px solid #803030;';
    contenedor.appendChild(div);
  }

  // Quadrotor hecho con primitivas. Devuelve { grupo, helices }.
  function construirDron(colorCuerpo, transparente, opacidad) {
    var opc = { transparent: transparente, opacity: opacidad, depthWrite: !transparente };
    var matCuerpo = new THREE.MeshLambertMaterial(Object.assign({ color: colorCuerpo }, opc));
    var matBrazo = new THREE.MeshLambertMaterial(Object.assign({ color: 0x222831 }, opc));
    var matHelice = new THREE.MeshLambertMaterial(Object.assign({ color: 0xdddddd }, opc));

    var grupo = new THREE.Group();
    grupo.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.5), matCuerpo));

    var geoBrazo = new THREE.BoxGeometry(0.6, 0.05, 0.07);
    var geoMotor = new THREE.CylinderGeometry(0.07, 0.07, 0.12, 12);
    var geoPala = new THREE.BoxGeometry(0.46, 0.01, 0.05);

    var esquinas = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
    var helices = [];
    for (var i = 0; i < esquinas.length; i++) {
      var sx = esquinas[i][0];
      var sz = esquinas[i][1];
      var dir = new THREE.Vector3(sx, 0, sz).normalize();

      var brazo = new THREE.Mesh(geoBrazo, matBrazo);
      brazo.position.copy(dir).multiplyScalar(0.3);
      brazo.rotation.y = -Math.atan2(sz, sx);
      grupo.add(brazo);

      var motor = new THREE.Mesh(geoMotor, matBrazo);
      motor.position.copy(dir).multiplyScalar(0.6);
      motor.position.y = 0.07;
      grupo.add(motor);

      var rotor = new THREE.Group();
      rotor.position.copy(dir).multiplyScalar(0.6);
      rotor.position.y = 0.15;
      rotor.add(new THREE.Mesh(geoPala, matHelice));
      grupo.add(rotor);

      helices.push({ obj: rotor, sentido: (i % 2 === 0) ? 1 : -1 });
    }

    return { grupo: grupo, helices: helices };
  }

  function girarHelices(dron, velocidad, dt) {
    for (var i = 0; i < dron.helices.length; i++) {
      var h = dron.helices[i];
      h.obj.rotation.y += h.sentido * velocidad * dt;
    }
  }

  function crear(contenedor) {
    if (!contenedor) return vistaVacia();

    if (typeof THREE === 'undefined') {
      avisoEn(contenedor, 'No se pudo cargar three.js (web/vendor/three.min.js). ' +
        'La vista 3D no está disponible.');
      return vistaVacia();
    }

    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch (e) {
      avisoEn(contenedor, 'WebGL no está disponible en este navegador, así que no se puede ' +
        'mostrar la vista 3D. Detalle: ' + (e && e.message ? e.message : e));
      return vistaVacia();
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    var canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    contenedor.appendChild(canvas);

    // ---- Escena, luces y suelo -------------------------------------------
    var escena = new THREE.Scene();
    var colorFondo = new THREE.Color(COLOR_FONDO);
    var colorRafaga = new THREE.Color(COLOR_RAFAGA);
    escena.background = new THREE.Color(COLOR_FONDO);

    var camara = new THREE.PerspectiveCamera(50, 1, 0.1, 500);

    escena.add(new THREE.AmbientLight(0xffffff, 0.6));
    var sol = new THREE.DirectionalLight(0xffffff, 0.8);
    sol.position.set(10, 25, 15);
    escena.add(sol);

    escena.add(new THREE.GridHelper(80, 80, 0x4f7090, 0x243446));

    // ---- Objetivo (esfera translúcida) -----------------------------------
    var matEsfera = new THREE.MeshBasicMaterial({
      color: VERDE, transparent: true, opacity: 0.22, depthWrite: false
    });
    var esfera = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), matEsfera);
    esfera.position.set(0, 10, 0);
    esfera.scale.setScalar(1.5);
    escena.add(esfera);

    // ---- Drones -----------------------------------------------------------
    var dron = construirDron(0x3a7bd5, false, 1);
    escena.add(dron.grupo);
    var fantasma = construirDron(0x9aa0a6, true, 0.35);
    fantasma.grupo.visible = false;
    escena.add(fantasma.grupo);

    // ---- Estela (buffer circular) ----------------------------------------
    var estelaCruda = new Float32Array(TRAYECTORIA_N * 3);
    var estelaOrdenada = new Float32Array(TRAYECTORIA_N * 3);
    var estelaCabeza = 0;
    var estelaCuenta = 0;
    var geoEstela = new THREE.BufferGeometry();
    var attrEstela = new THREE.BufferAttribute(estelaOrdenada, 3);
    geoEstela.setAttribute('position', attrEstela);
    geoEstela.setDrawRange(0, 0);
    var estela = new THREE.Line(geoEstela, new THREE.LineBasicMaterial({ color: 0x66ddff }));
    estela.frustumCulled = false;
    escena.add(estela);

    function estelaAñadir(x, y) {
      var k = estelaCabeza * 3;
      estelaCruda[k] = x;
      estelaCruda[k + 1] = y;
      estelaCruda[k + 2] = 0;
      estelaCabeza = (estelaCabeza + 1) % TRAYECTORIA_N;
      if (estelaCuenta < TRAYECTORIA_N) estelaCuenta++;
    }

    function estelaActualizar() {
      var inicio = (estelaCabeza - estelaCuenta + TRAYECTORIA_N) % TRAYECTORIA_N;
      for (var i = 0; i < estelaCuenta; i++) {
        var src = ((inicio + i) % TRAYECTORIA_N) * 3;
        estelaOrdenada[i * 3] = estelaCruda[src];
        estelaOrdenada[i * 3 + 1] = estelaCruda[src + 1];
        estelaOrdenada[i * 3 + 2] = estelaCruda[src + 2];
      }
      attrEstela.needsUpdate = true;
      geoEstela.setDrawRange(0, estelaCuenta);
    }

    // ---- Lluvia (LineSegments inclinadas) --------------------------------
    var lluviaPos = new Float32Array(LLUVIA_N * 2 * 3);
    var lluviaGota = new Float32Array(LLUVIA_N * 3);
    for (var g = 0; g < LLUVIA_N; g++) {
      // Solo visual: Math.random no afecta a la física
      lluviaGota[g * 3] = (Math.random() * 2 - 1) * CAJA;
      lluviaGota[g * 3 + 1] = Math.random() * ALTURA_CAJA;
      lluviaGota[g * 3 + 2] = (Math.random() * 2 - 1) * CAJA;
    }
    var geoLluvia = new THREE.BufferGeometry();
    geoLluvia.setAttribute('position', new THREE.BufferAttribute(lluviaPos, 3));
    geoLluvia.setDrawRange(0, 0);
    var lluvia = new THREE.LineSegments(geoLluvia, new THREE.LineBasicMaterial({
      color: 0x9fc8ff, transparent: true, opacity: 0.5
    }));
    lluvia.frustumCulled = false;
    escena.add(lluvia);

    // ---- Viento (líneas que se mueven con wx/wy) ------------------------
    var vientoPos = new Float32Array(VIENTO_N * 3);
    var vientoSeg = new Float32Array(VIENTO_N * 2 * 3);
    for (var v = 0; v < VIENTO_N; v++) {
      vientoPos[v * 3] = (Math.random() * 2 - 1) * CAJA;
      vientoPos[v * 3 + 1] = Math.random() * ALTURA_CAJA;
      vientoPos[v * 3 + 2] = (Math.random() * 2 - 1) * CAJA;
    }
    var geoViento = new THREE.BufferGeometry();
    geoViento.setAttribute('position', new THREE.BufferAttribute(vientoSeg, 3));
    var matViento = new THREE.LineBasicMaterial({
      color: 0xbfe3ff, transparent: true, opacity: 0.2
    });
    var viento = new THREE.LineSegments(geoViento, matViento);
    viento.frustumCulled = false;
    escena.add(viento);

    // ---- Órbita de cámara propia (esférica, ratón/rueda y táctil) --------
    var orb = { theta: 0.5, phi: 1.15, radio: 34 };
    var objetivoCamara = new THREE.Vector3(0, 6, 0);

    function actualizarCamara() {
      var s = Math.sin(orb.phi);
      camara.position.set(
        objetivoCamara.x + orb.radio * s * Math.cos(orb.theta),
        objetivoCamara.y + orb.radio * Math.cos(orb.phi),
        objetivoCamara.z + orb.radio * s * Math.sin(orb.theta)
      );
      camara.lookAt(objetivoCamara);
    }

    var punteros = new Map();
    var distPinza = 0;

    function distanciaPinza() {
      var it = punteros.values();
      var a = it.next().value;
      var b = it.next().value;
      return Math.hypot(a.x - b.x, a.y - b.y);
    }

    canvas.addEventListener('pointerdown', function (e) {
      canvas.setPointerCapture(e.pointerId);
      punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (punteros.size === 2) distPinza = distanciaPinza();
    });

    canvas.addEventListener('pointermove', function (e) {
      var p = punteros.get(e.pointerId);
      if (!p) return;
      var dx = e.clientX - p.x;
      var dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (punteros.size === 1) {
        orb.theta -= dx * 0.008;
        orb.phi = clamp(orb.phi - dy * 0.008, 0.05, 1.55);
      } else if (punteros.size === 2) {
        var d = distanciaPinza();
        if (d > 1 && distPinza > 1) {
          orb.radio = clamp(orb.radio * distPinza / d, 4, 150);
        }
        distPinza = d;
      }
    });

    function soltar(e) {
      punteros.delete(e.pointerId);
      if (punteros.size === 2) distPinza = distanciaPinza();
    }
    canvas.addEventListener('pointerup', soltar);
    canvas.addEventListener('pointercancel', soltar);

    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      orb.radio = clamp(orb.radio * Math.exp(e.deltaY * 0.001), 4, 150);
    }, { passive: false });

    // ---- Tamaño -----------------------------------------------------------
    function redimensionar() {
      var w = contenedor.clientWidth || 640;
      var h = contenedor.clientHeight || 360;
      renderer.setSize(w, h);
      camara.aspect = w / h;
      camara.updateProjectionMatrix();
    }
    redimensionar();
    window.addEventListener('resize', redimensionar);

    // ---- Bucle de render (la órbita necesita render aunque no llegue frame) --
    var flash = 0;
    function bucle() {
      if (!canvas.isConnected) return; // el contenedor fue retirado del DOM
      actualizarCamara();
      renderer.render(escena, camara);
      requestAnimationFrame(bucle);
    }
    actualizarCamara();
    requestAnimationFrame(bucle);

    // ---- API pública ------------------------------------------------------
    function dibujar(frame) {
      if (!frame || !frame.dron) return;

      var dt = clamp(num(frame.dt, 1 / 60), 0, 0.1);

      // Dron real
      var d = frame.dron;
      var x = num(d.x, 0);
      var y = num(d.y, 0);
      var ax = num(d.ax, 0);
      var ay = num(d.ay, 0);
      dron.grupo.position.set(x, y, 0);
      dron.grupo.rotation.set(0, 0, clamp(-ax * 0.03, -0.5, 0.5)); // inclina hacia ax
      girarHelices(dron, clamp(14 + ay * 1.2, 6, 26), dt);         // ay varía la velocidad

      // Dron fantasma
      if (frame.fantasma) {
        var f = frame.fantasma;
        var fax = num(f.ax, 0);
        var fay = num(f.ay, 0);
        fantasma.grupo.visible = true;
        fantasma.grupo.position.set(num(f.x, 0), num(f.y, 0), 0);
        fantasma.grupo.rotation.set(0, 0, clamp(-fax * 0.03, -0.5, 0.5));
        girarHelices(fantasma, clamp(14 + fay * 1.2, 6, 26), dt);
      } else {
        fantasma.grupo.visible = false;
      }

      // Estela
      estelaAñadir(x, y);
      estelaActualizar();

      // Objetivo
      var obj = frame.objetivo || {};
      esfera.position.set(num(obj.x, 0), num(obj.y, 10), 0);
      esfera.scale.setScalar(num(obj.radio, 1.5));
      matEsfera.color.setHex(d.dentro ? VERDE : ROJO);

      // Viento
      var vw = frame.viento || {};
      var wx = num(vw.wx, 0);
      var wy = num(vw.wy, 0);
      var lluviaFuerza = clamp(num(vw.lluvia, 0), 0, 1);
      var rafaga = vw.rafaga === true;

      // Destello de fondo en ráfagas
      if (rafaga) flash = 1;
      else flash *= Math.exp(-4 * dt);
      escena.background.copy(colorFondo).lerp(colorRafaga, flash * 0.6);

      // Lluvia: densidad proporcional a lluvia, inclinada según wx
      var nGotas = Math.round(lluviaFuerza * LLUVIA_N);
      geoLluvia.setDrawRange(0, nGotas * 2);
      var inclinacion = clamp(wx * 0.03, -0.6, 0.6);
      for (var i = 0; i < LLUVIA_N; i++) {
        var k = i * 3;
        lluviaGota[k + 1] -= 22 * dt;
        lluviaGota[k] = envolver(lluviaGota[k] + wx * 0.5 * dt, -CAJA, 2 * CAJA);
        if (lluviaGota[k + 1] < 0) lluviaGota[k + 1] += ALTURA_CAJA;
        var px = lluviaGota[k], py = lluviaGota[k + 1], pz = lluviaGota[k + 2];
        var o = i * 6;
        lluviaPos[o] = px;
        lluviaPos[o + 1] = py;
        lluviaPos[o + 2] = pz;
        lluviaPos[o + 3] = px - inclinacion;
        lluviaPos[o + 4] = py + 0.8;
        lluviaPos[o + 5] = pz;
      }
      geoLluvia.attributes.position.needsUpdate = true;

      // Viento: líneas que avanzan con (wx, wy)
      var vx = clamp(wx, -40, 40);
      var vy = clamp(wy, -40, 40);
      var mag = Math.hypot(vx, vy);
      var len = 0.5 + Math.min(mag, 30) * 0.05;
      var ux = mag > 1e-6 ? vx / mag : 1;
      var uy = mag > 1e-6 ? vy / mag : 0;
      matViento.opacity = clamp(0.1 + mag * 0.03, 0, 0.6);
      for (var j = 0; j < VIENTO_N; j++) {
        var q = j * 3;
        vientoPos[q] = envolver(vientoPos[q] + vx * dt, -CAJA, 2 * CAJA);
        vientoPos[q + 1] = envolver(vientoPos[q + 1] + vy * dt, 0, ALTURA_CAJA);
        vientoPos[q + 2] = envolver(vientoPos[q + 2], -CAJA, 2 * CAJA);
        var s = j * 6;
        vientoSeg[s] = vientoPos[q] - ux * len;
        vientoSeg[s + 1] = vientoPos[q + 1] - uy * len;
        vientoSeg[s + 2] = vientoPos[q + 2];
        vientoSeg[s + 3] = vientoPos[q];
        vientoSeg[s + 4] = vientoPos[q + 1];
        vientoSeg[s + 5] = vientoPos[q + 2];
      }
      geoViento.attributes.position.needsUpdate = true;
    }

    function reiniciar() {
      estelaCabeza = 0;
      estelaCuenta = 0;
      estelaActualizar();
      flash = 0;
    }

    return {
      dibujar: dibujar,
      reiniciar: reiniciar,
      redimensionar: redimensionar
    };
  }

  window.DronEscena = { crear: crear };
})();
