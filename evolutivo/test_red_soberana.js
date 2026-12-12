'use strict';
// Tests de evolutivo/red_soberana.js. Ejecutar desde la carpeta del proyecto:
//   tools/node/node.exe evolutivo/test_red_soberana.js
// Sin dependencias. Sale con código 1 si algún test falla.

const assert = require('assert');
const path = require('path');
const RS = require(path.join(__dirname, 'red_soberana.js'));
const cfg = require(path.join(__dirname, 'config.json'));
const red = require(path.join(__dirname, '..', 'modelo', 'red.json'));
const R = require(path.join(__dirname, '..', 'sim', 'red.js'));

const NO = cfg.red.ocultasOriginales;
const NP = cfg.limites.maxNuevas;
const N = NO + NP;
const NI = RS.ENTRADAS, NS = RS.SALIDAS;

// Generador de observaciones deterministas (no usa Math.random).
function generadorObs(semilla) {
  let s = semilla >>> 0;
  return function () {
    s = (s * 16807) % 2147483647;
    return [0, 1, 2, 3, 4, 5].map(function () {
      s = (s * 16807) % 2147483647;
      return (s / 2147483647) * 2 - 1;
    });
  };
}

function observaciones(n, semilla) {
  const g = generadorObs(semilla);
  const out = [];
  for (let t = 0; t < n; t++) out.push(g());
  return out;
}

function salidasBit(pool, obs) {
  const out = [];
  for (const o of obs) {
    const r = pool.forward(o);
    for (const v of r.logits) out.push(v);
  }
  return out;
}

function assertBitIguales(a, b, msg) {
  assert.strictEqual(a.length, b.length, msg + ': longitudes distintas');
  for (let i = 0; i < a.length; i++) {
    if (!Object.is(a[i], b[i])) {
      assert.fail(msg + ': diferencia en el índice ' + i + ' (' + a[i] + ' vs ' + b[i] + ')');
    }
  }
}

// Usos "todo usado": fuerza presión de capacidad y mantiene todas las vidas.
function usosTodoUsado() {
  return {
    entrada: new Array(N * NI).fill(1),
    salida: new Array(NS * N).fill(1),
    nodo: new Array(N).fill(1)
  };
}
function usosNada() {
  return {
    entrada: new Array(N * NI).fill(0),
    salida: new Array(NS * N).fill(0),
    nodo: new Array(N).fill(0)
  };
}

// Historial de meseta: estancado y sin mejora en validación ni en entrenamiento.
function meseta(n) {
  const h = [];
  for (let i = 0; i < n; i++) h.push({ train: 0.5, val: 0.5 });
  return h;
}

// Prepara una instancia con presión de capacidad (todo usado durante 30 ciclos).
function instanciaConPresion(semilla) {
  const p = RS.crear(red, cfg, semilla);
  for (let t = 0; t < 30; t++) p.ciclo(usosTodoUsado());
  return p;
}

let fallidos = 0;
const resultados = [];
function prueba(nombre, fn) {
  try {
    fn();
    resultados.push('PASS  ' + nombre);
  } catch (e) {
    fallidos++;
    resultados.push('FAIL  ' + nombre + '\n      ' + (e && e.message ? e.message : e));
  }
}

// ---------------------------------------------------------------------------
prueba('equivalencia: sin entrenar, la red acoplada da exactamente la salida de sim/red.js (bit a bit)', function () {
  const ref = R.crearControlador(red);
  const p = RS.crear(red, cfg, 1);
  const obs = observaciones(2000, 11);
  for (const o of obs) {
    const a = ref.logits(o);
    const b = p.forward(o).logits;
    assertBitIguales(a, b, 'logits');
    assert.strictEqual(R.argmax(a), p.forward(o).accion, 'acción distinta');
  }
});

prueba('equivalencia: las acciones coinciden con sim/red.js sobre un mapa de observaciones', function () {
  const ref = R.crearControlador(red);
  const p = RS.crear(red, cfg, 1);
  for (const o of observaciones(500, 23)) {
    assert.strictEqual(p.forward(o).accion, R.argmax(ref.logits(o)));
  }
});

prueba('bit a bit antes y después de crecer (4, 8, … 24 neuronas): salida idéntica', function () {
  const p = instanciaConPresion(3);
  const obs = observaciones(300, 5);
  const antes = salidasBit(p, obs);
  let hist = meseta(12);
  for (let etapa = 1; etapa <= NP / cfg.limites.paso; etapa++) {
    const r = p.crecer(hist);
    assert.ok(r.crecio, 'debía crecer en la etapa ' + etapa + ': ' + r.motivo);
    assert.strictEqual(r.creadas, cfg.limites.paso);
    assertBitIguales(antes, salidasBit(p, obs), 'tras crecer etapa ' + etapa);
    // Los pesos de las neuronas nuevas son 0.
    const pesos = p.pesosPlasticos();
    for (let k = NO; k < NO + etapa * cfg.limites.paso; k++) {
      for (let i = 0; i < NI; i++) assert.strictEqual(pesos[k * NI + i], 0, 'peso W1 nuevo distinto de 0');
      assert.strictEqual(pesos[N * NI + k], 0, 'sesgo nuevo distinto de 0');
    }
    hist = hist.concat(meseta(8));
  }
});

prueba('bit a bit: ciclos con poda del pool (pesos 0) no cambian la salida', function () {
  const p = instanciaConPresion(4);
  assert.ok(p.crecer(meseta(12)).crecio);
  const obs = observaciones(200, 9);
  const antes = salidasBit(p, obs);
  // Sin uso: el pool se poda; las originales (fase 0) no.
  for (let t = 0; t < 1200; t++) p.ciclo(usosNada());
  assertBitIguales(antes, salidasBit(p, obs), 'tras ciclos de poda del pool');
  assert.strictEqual(p.originalesVivas(), NO, 'en fase 0 no debe podarse ninguna original');
});

prueba('límite +24: crece de 4 en 4, total <= 48, y no pasa de 48', function () {
  const p = instanciaConPresion(5);
  let hist = meseta(12);
  let crecimientos = 0;
  for (let i = 0; i < 12; i++) {
    const r = p.crecer(hist);
    if (r.crecio) {
      crecimientos++;
      assert.strictEqual(r.creadas, 4);
    }
    hist = hist.concat(meseta(8));
  }
  assert.strictEqual(crecimientos, NP / 4, 'número de crecimientos');
  const e = p.estado();
  assert.strictEqual(e.poolHabilitado, NP, 'pool habilitado debe ser +24');
  assert.strictEqual(e.totalNeuronas, 48, 'total debe ser 48');
  assert.ok(e.totalNeuronas <= 48);
  const extra = p.crecer(hist.concat(meseta(8)));
  assert.strictEqual(extra.crecio, false, 'no debe crecer más allá de +24');
  assert.strictEqual(p.estado().totalNeuronas, 48);
});

prueba('consider_growth: historial corto, progreso, caída y gracia impiden crecer', function () {
  const p = instanciaConPresion(6);
  assert.strictEqual(p.consider_growth(meseta(3)).permitido, false, 'historial corto');
  // Progreso fuerte: la validación baja cada evaluación.
  const progreso = [];
  for (let i = 0; i < 12; i++) progreso.push({ train: 1 - i * 0.05, val: 1 - i * 0.05 });
  assert.strictEqual(p.consider_growth(progreso).permitido, false, 'progreso no es estancamiento');
  // Caída marcada: la validación sube un 10 % en la última evaluación.
  const caida = meseta(11).concat([{ train: 0.5, val: 0.6 }]);
  assert.strictEqual(p.consider_growth(caida).permitido, false, 'caída marcada');
  // Meseta: permite.
  assert.strictEqual(p.consider_growth(meseta(12)).permitido, true, 'meseta con presión');
  // Tras crecer, la gracia es de 8 evaluaciones.
  const h0 = meseta(12);
  assert.ok(p.crecer(h0).crecio);
  assert.strictEqual(p.consider_growth(h0.concat(meseta(7))).permitido, false, 'gracia: 7 < 8');
  assert.strictEqual(p.consider_growth(h0.concat(meseta(8))).permitido, true, 'gracia cumplida');
});

prueba('sin presión de capacidad no crece con estancamiento corto', function () {
  const p = RS.crear(red, cfg, 7);   // sin ciclos: no hay uso de la ventana
  assert.strictEqual(p.consider_growth(meseta(4)).permitido, false);
});

prueba('tope de poda originales: fase 2, nunca más de 25 % de 24 (6) podadas', function () {
  const p = RS.crear(red, cfg, 8);
  p.avanzarFase(); p.avanzarFase();
  assert.strictEqual(p.estado().fase, 2);
  for (let t = 0; t < 3000; t++) p.ciclo(usosNada());
  const e = p.estado();
  assert.ok(e.podasOriginales <= 6, 'podas originales ' + e.podasOriginales + ' > 6');
  assert.ok(e.podasOriginales >= 1, 'debía podarse alguna original en fase 2');
  assert.strictEqual(NO - p.originalesVivas(), e.podasOriginales, 'originales muertas = podadas');
  assert.ok(e.neuronasActivas >= cfg.reglas.minActive, 'min_active');
});

prueba('originales protegidas en fase 0 y 1: no se podan', function () {
  for (const f of [0, 1]) {
    const p = RS.crear(red, cfg, 9);
    for (let i = 0; i < f; i++) p.avanzarFase();
    for (let t = 0; t < 3000; t++) p.ciclo(usosNada());
    assert.strictEqual(p.estado().podasOriginales, 0, 'fase ' + f);
    assert.strictEqual(p.originalesVivas(), NO, 'fase ' + f);
  }
});

prueba('determinismo: misma semilla y misma secuencia dan el mismo estado y salida', function () {
  function correr(semilla) {
    const p = RS.crear(red, cfg, semilla);
    const obs = observaciones(80, 2);
    let salida = [];
    for (let t = 0; t < 400; t++) {
      if (t === 100) p.crecer(meseta(12));
      if (t === 200) p.avanzarFase();
      if (t % 3 === 0) p.ciclo(usosNada());
      else p.ciclo();
      p.forward(obs[t % obs.length]);
    }
    for (const o of obs) salida = salida.concat(p.forward(o).logits);
    return { salida: salida, estado: JSON.stringify(p.snapshot()) };
  }
  const a = correr(42), b = correr(42);
  assertBitIguales(a.salida, b.salida, 'salida');
  assert.strictEqual(a.estado, b.estado, 'snapshot');
});

prueba('snapshot / cargar: restaura el estado y el comportamiento posterior', function () {
  const p = instanciaConPresion(10);
  assert.ok(p.crecer(meseta(12)).crecio);
  for (let t = 0; t < 120; t++) p.ciclo(usosNada());
  const snap = JSON.parse(JSON.stringify(p.snapshot()));
  const q = RS.crear(red, cfg, 999);
  q.cargar(snap);
  assert.strictEqual(JSON.stringify(q.snapshot()), JSON.stringify(snap), 'snapshot tras cargar');
  for (let t = 0; t < 200; t++) { p.ciclo(usosNada()); q.ciclo(usosNada()); }
  assert.strictEqual(JSON.stringify(q.snapshot()), JSON.stringify(p.snapshot()), 'evolución tras cargar');
});

prueba('vector plástico: 581 parámetros, tasas por fase, set ignora tasa 0', function () {
  const p = RS.crear(red, cfg, 12);
  assert.strictEqual(p.longitudPlasticos, 581);
  const tasas0 = p.tasasPlasticas();
  assert.ok(tasas0.slice(0, NO * NI).every(function (t) { return t === 0; }), 'fase 0: originales a tasa 0');
  const v = p.pesosPlasticos().map(function (x) { return x + 1; });
  const aplicados = p.setPesosPlasticos(v);
  assert.strictEqual(aplicados, 0, 'fase 0: no debe aplicar cambios a originales ni a pool muerto');
  assert.strictEqual(p.distanciaOriginales(), 0, 'la distancia no cambia en fase 0');
  p.avanzarFase();
  const tasas1 = p.tasasPlasticas();
  assert.strictEqual(tasas1[0], cfg.tasas.pool * cfg.tasas.originalesPorFase[1], 'fase 1: 0,1 del pool');
  const aplic1 = p.setPesosPlasticos(v);
  assert.ok(aplic1 > 0, 'fase 1 debe aplicar cambios a originales');
  assert.ok(p.distanciaOriginales() > 0, 'la distancia L2 sube al modificar originales');
});

prueba('distancia L2 relativa: 0 al inicio y pesos del pool no la cambian', function () {
  const p = instanciaConPresion(13);
  assert.strictEqual(p.distanciaOriginales(), 0);
  assert.ok(p.crecer(meseta(12)).crecio);
  const v = p.pesosPlasticos();
  for (let k = NO; k < N; k++) for (let i = 0; i < NI; i++) v[k * NI + i] = 0.3;
  p.setPesosPlasticos(v);
  assert.strictEqual(p.distanciaOriginales(), 0, 'pool no entra en la distancia de originales');
  assert.ok(p.forward([0.1, 0.2, 0, 0, 0, 0]).logits.length === NS);
});

prueba('usos mal formados se rechazan', function () {
  const p = RS.crear(red, cfg, 14);
  assert.throws(function () { p.ciclo({ entrada: [1], salida: [1], nodo: [1] }); }, /usos mal formados/);
});

prueba('config incompleta se rechaza', function () {
  const malo = JSON.parse(JSON.stringify(cfg));
  delete malo.crecimiento.graciaTrasCrecer;
  assert.throws(function () { RS.crear(red, malo, 1); }, /falta cfg\.crecimiento\.graciaTrasCrecer/);
});

// ---------------------------------------------------------------------------
console.log(resultados.join('\n'));
console.log(fallidos === 0 ? '\nTodos los tests pasan (' + resultados.length + ').' : '\n' + fallidos + ' test(s) fallan.');
process.exitCode = fallidos === 0 ? 0 : 1;
