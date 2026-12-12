'use strict';
// Pruebas de evolutivo/escenarios_ext.js y evolutivo/fisica_ext.js.
// Uso (desde la raíz del paquete):  node evolutivo/test_escenarios.js

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const X = require('./escenarios_ext.js');
const F = require('./fisica_ext.js');
const FO = require('../sim/fisica.js');
const BAT = require('../sim/bateria.js');
const R = require('../sim/red.js');

const modelo = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'modelo', 'red.json'), 'utf8'));
const capas = R.desaplanar(modelo.arquitectura, modelo.pesos);
const politicaRed = (obs) => R.argmax(R.inferir(capas, obs));

let fallos = 0;
function prueba(nombre, f) {
  try {
    f();
    console.log('OK     ' + nombre);
  } catch (e) {
    fallos++;
    console.log('FALLA  ' + nombre + '\n       ' + e.message);
  }
}

// Replica exacta del muestreo de semillas de sim/entrenar.js (generarEscenarios, pool 40 + val 24).
// Se copia el orden de sorteos para obtener las semillas reales de entrenamiento y validación.
function semillasEntrenoValidacion() {
  const usadas = new Set();
  const out = [];
  function generarSemillas(n, semillaMaestra) {
    const r = FO.mulberry32(semillaMaestra);
    let cuenta = 0;
    while (cuenta < n) {
      const semilla = 100000 + Math.floor(r() * 900000);
      if (usadas.has(semilla)) continue;
      usadas.add(semilla);
      const signo = r() < 0.5 ? -1 : 1;
      const wx = signo * (6 + 8 * r());
      const wy = -6 + 12 * r();
      const turbulencia = 0.3 + 1.7 * r();
      const tasa = r() < 0.3 ? 0 : 0.1 + 0.5 * r();
      const vertical = r() < 0.5;
      const lluvia = r() < 0.4 ? 0 : 0.5 + 0.5 * r();
      out.push(semilla);
      cuenta++;
    }
  }
  generarSemillas(40, 20261204);   // SEMILLA_ENTRENO
  generarSemillas(24, 20261205);   // SEMILLA_VALIDACION
  return out;
}

const bat = X.baterias();
const seedsA = bat.A.map((e) => e.semilla);
const seedsB = bat.B.map((e) => e.semilla);
const seedsC = bat.C.map((e) => e.semilla);
const seedsOriginal = new Set(BAT.ESCENARIOS.map((e) => e.semilla));
const seedsEntreno = new Set(semillasEntrenoValidacion());
const todasBaterias = [...seedsA, ...seedsB, ...seedsC];

prueba('fisica_ext sin perturbación = sim/fisica.js (bit a bit, 30 escenarios originales)', () => {
  for (const esc of BAT.ESCENARIOS) {
    const a = FO.crearSim(esc);
    const b = F.crearSim(esc, undefined, null);
    while (!a.terminado()) {
      assert.strictEqual(b.observar().join(), a.observar().join());
      const act = politicaRed(a.observar());
      a.paso(act);
      b.paso(act);
      const ea = a.estado(), eb = b.estado();
      assert.strictEqual(eb.x, ea.x);
      assert.strictEqual(eb.y, ea.y);
      assert.strictEqual(eb.vx, ea.vx);
      assert.strictEqual(eb.vy, ea.vy);
    }
    assert.ok(b.terminado(), 'el sim extendido debe terminar igual');
  }
});

prueba('batería original con la red = 99,84 % (y coincide con sim/bateria.js por escenario)', () => {
  const ctl = R.crearControlador(modelo);
  const ref = BAT.ejecutarBateria((s) => ctl.decidir(s)).resultados;
  const mia = X.bateriaOriginal(politicaRed);
  assert.strictEqual(mia.length, 30);
  mia.forEach((r, i) => assert.strictEqual(r.pct, ref[i].pct, `escenario ${r.id}`));
  const res = X.resumir(mia);
  assert.strictEqual(Math.round(res.promedio * 100) / 100, 99.84, `promedio ${res.promedio}`);
  assert.strictEqual(res.choques, 0);
});

prueba('baterias(): A, B, C con 10 escenarios de 60 s cada una', () => {
  for (const t of ['A', 'B', 'C']) {
    assert.strictEqual(bat[t].length, 10);
    bat[t].forEach((e) => assert.strictEqual(e.duracion, 60));
  }
});

prueba('baterias() son fijas (dos llamadas dan lo mismo)', () => {
  assert.strictEqual(JSON.stringify(X.baterias()), JSON.stringify(bat));
});

prueba('semillas de baterías: sin repetidos y sin coincidir con sim/bateria.js ni entrenamiento/validación', () => {
  assert.strictEqual(new Set(todasBaterias).size, 30, 'hay semillas repetidas dentro de A/B/C');
  for (const s of todasBaterias) {
    assert.ok(!seedsOriginal.has(s), `semilla ${s} coincide con la batería original`);
    assert.ok(!seedsEntreno.has(s), `semilla ${s} coincide con entrenamiento/validación`);
  }
});

prueba('muestrasEntrenamiento(tipo, n, semillaBase): n escenarios, sin coincidir con baterías ni con sim/', () => {
  for (const t of ['A', 'B', 'C']) {
    const m = X.muestrasEntrenamiento(t, 20, 777);
    assert.strictEqual(m.length, 20);
    const s = m.map((e) => e.semilla);
    assert.strictEqual(new Set(s).size, 20, 'semillas repetidas');
    for (const x of s) {
      assert.ok(!seedsOriginal.has(x) && !seedsEntreno.has(x) && !todasBaterias.includes(x), `semilla ${x} colisiona`);
    }
    // Determinismo.
    assert.strictEqual(JSON.stringify(X.muestrasEntrenamiento(t, 20, 777)), JSON.stringify(m));
  }
});

prueba('rangos de generar() sobre 300 semillas por tipo', () => {
  for (let s = 1; s <= 300; s++) {
    const a = X.generar('A', 9000000 + s);
    assert.ok(a.perturb.masaFactor >= 1.35 && a.perturb.masaFactor <= 1.5, 'masa fuera de +35–50 %');
    const dcm = Math.abs(a.parametros.desplazamientoCM_m);
    assert.ok(dcm >= 0.03 && dcm <= 0.06, 'desplazamiento CM fuera de 0.03–0.06 m');

    const b = X.generar('B', 9000000 + s);
    assert.ok(b.perturb.latEta >= 0.6 && b.perturb.latEta <= 0.75, 'η fuera de 60–75 %');
    assert.strictEqual(b.perturb.empujeArriba, b.perturb.latEta);
    assert.ok(b.perturb.latSide === -1 || b.perturb.latSide === 1);

    const c = X.generar('C', 9000000 + s);
    assert.ok(c.sensores.retardo === 2 || c.sensores.retardo === 3, 'retardo fuera de 2–3');
    assert.ok(c.sensores.ruido >= 0.01 && c.sensores.ruido <= 0.03, 'ruido fuera de rango');

    for (const e of [a, b, c]) {
      assert.ok(Math.abs(e.vientoMedio[0]) >= 6 && Math.abs(e.vientoMedio[0]) <= 14, 'viento medio fuera de rango');
      assert.ok(e.lluvia === 0 || (e.lluvia >= 0.5 && e.lluvia <= 1), 'lluvia fuera de rango');
      assert.ok(e.rafagas.tasa === 0 || (e.rafagas.tasa >= 0.1 && e.rafagas.tasa <= 0.6), 'tasa fuera de rango');
    }
  }
});

prueba('retardo de sensores: la política recibe la observación de hace D decisiones', () => {
  const esc = Object.assign(X.generar('C', 5300101), { sensores: { retardo: 2, ruido: 0 } });
  const entregadas = [];
  const acciones = [];
  const resultado = X.simular((obs) => {
    entregadas.push(obs.slice());
    const a = politicaRed(obs);
    acciones.push(a);
    return a;
  }, esc);
  // Reproducción de la trayectoria real con las mismas acciones.
  const rep = F.crearSim(esc, undefined, esc.perturb);
  const reales = [];
  for (let k = 0; k < acciones.length; k++) {
    reales.push(rep.observar());
    rep.paso(acciones[k]);
  }
  for (let k = 0; k < entregadas.length; k++) {
    const esperada = reales[Math.max(0, k - 2)];
    assert.strictEqual(entregadas[k].join(), esperada.join(), `decisión ${k}`);
  }
  assert.ok(resultado.pct >= 0);
});

prueba('ruido de sensores: desviación media pequeña y distinta de cero', () => {
  const esc = Object.assign(X.generar('C', 5300202), { sensores: { retardo: 0, ruido: 0.02 } });
  const entregadas = [];
  const acciones = [];
  X.simular((obs) => {
    entregadas.push(obs.slice());
    const a = politicaRed(obs);
    acciones.push(a);
    return a;
  }, esc);
  // Misma trayectoria: se reproduce con las acciones registradas y se compara con el estado real.
  const rep = F.crearSim(esc, undefined, esc.perturb);
  const reales = [];
  for (let k = 0; k < acciones.length; k++) {
    reales.push(rep.observar());
    rep.paso(acciones[k]);
  }
  let suma = 0, n = 0;
  for (let k = 0; k < entregadas.length; k++) {
    for (let i = 0; i < 4; i++) { suma += Math.abs(entregadas[k][i] - reales[k][i]); n++; }
  }
  const media = suma / n;
  assert.ok(media > 0.005 && media < 0.05, `desviación media ${media}`);
});

prueba('carga útil: masa del estado = masaFactor × 1.2 kg (sin lluvia ni agua)', () => {
  const esc = { id: 'x', grupo: 'carga', semilla: 1, duracion: 60, objetivo: { x: 0, y: 10 },
    vientoMedio: [0, 0], turbulencia: 0, rafagas: { tasa: 0 }, lluvia: 0 };
  const sim = F.crearSim(esc, undefined, { masaFactor: 1.4 });
  assert.ok(Math.abs(sim.estado().masa - 1.2 * 1.4) < 1e-12);
});

prueba('motor degradado: subir con η=0.6 da menos vertical que bajar (ratio ≈ η)', () => {
  const esc = { id: 'x', grupo: 'motor', semilla: 1, duracion: 60, objetivo: { x: 0, y: 10 },
    vientoMedio: [0, 0], turbulencia: 0, rafagas: { tasa: 0 }, lluvia: 0 };
  const up = F.crearSim(esc, undefined, { empujeArriba: 0.6 });
  const dn = F.crearSim(esc, undefined, { empujeArriba: 0.6 });
  up.paso(1);
  dn.paso(2);
  const ratio = Math.abs(up.estado().vy) / Math.abs(dn.estado().vy);
  assert.ok(ratio > 0.55 && ratio < 0.65, `ratio ${ratio}`);
});

prueba('motor degradado: lateral hacia el lado degradado (derecha, η=0.6) es más débil', () => {
  const esc = { id: 'x', grupo: 'motor', semilla: 1, duracion: 60, objetivo: { x: 0, y: 10 },
    vientoMedio: [0, 0], turbulencia: 0, rafagas: { tasa: 0 }, lluvia: 0 };
  const der = F.crearSim(esc, undefined, { latSide: 1, latEta: 0.6 });
  const izq = F.crearSim(esc, undefined, { latSide: 1, latEta: 0.6 });
  der.paso(4);
  izq.paso(3);
  const ratio = Math.abs(der.estado().vx) / Math.abs(izq.estado().vx);
  assert.ok(ratio > 0.55 && ratio < 0.65, `ratio ${ratio}`);
});

prueba('desplazamiento de CM: fuerza lateral constante empuja en su sentido', () => {
  const esc = { id: 'x', grupo: 'carga', semilla: 1, duracion: 60, objetivo: { x: 0, y: 10 },
    vientoMedio: [0, 0], turbulencia: 0, rafagas: { tasa: 0 }, lluvia: 0 };
  const sim = F.crearSim(esc, undefined, { fxCM: 1.0 });
  sim.paso(0);
  assert.ok(sim.estado().vx > 0);
});

prueba('no hay Math.random en los módulos nuevos', () => {
  for (const f of ['escenarios_ext.js', 'fisica_ext.js']) {
    const src = fs.readFileSync(path.join(__dirname, f), 'utf8');
    assert.ok(!/Math\.random/.test(src), `${f} usa Math.random`);
  }
});

prueba('simular() es determinista (dos ejecuciones idénticas)', () => {
  const r1 = X.simular(politicaRed, bat.B[3]);
  const r2 = X.simular(politicaRed, bat.B[3]);
  assert.strictEqual(JSON.stringify(r1), JSON.stringify(r2));
});

// ---------------------------------------------------------------------------
// Resultados de las baterías con la red (no son pruebas de umbral: se muestran para revisar).
// ---------------------------------------------------------------------------
console.log('');
console.log('Resultados con la red de modelo/red.json (y referencia sinControl):');
const sinControl = () => 0;
for (const t of ['A', 'B', 'C']) {
  const red = bat[t].map((e) => X.simular(politicaRed, e));
  const ref = bat[t].map((e) => X.simular(sinControl, e));
  const rr = X.resumir(red), rs = X.resumir(ref);
  const nombres = { A: 'carga útil', B: 'motor degradado', C: 'sensores con retardo y ruido' };
  console.log(`\nBatería ${t} (${nombres[t]}):`);
  console.log('  id          %red    %sinControl  choque  salida  error.med(m)  jitter');
  red.forEach((r, i) => {
    console.log(`  ${String(r.id).padEnd(11)} ${r.pct.toFixed(2).padStart(6)}  ${ref[i].pct.toFixed(2).padStart(10)}  ${String(r.choque).padEnd(6)}  ${String(r.fuera).padEnd(6)}  ${r.errorMedio === null ? '-' : r.errorMedio.toFixed(2).padStart(12)}  ${r.jitter.toFixed(3)}`);
  });
  console.log(`  promedio red ${rr.promedio.toFixed(2)} %   mínimo ${rr.minimo.toFixed(2)} %   choques ${rr.choques}   salidas ${rr.salidas}`);
  console.log(`  promedio sinControl ${rs.promedio.toFixed(2)} %`);

  prueba(`batería ${t}: métricas finitas, en rango y no degeneradas`, () => {
    for (const r of red) {
      assert.ok(Number.isFinite(r.pct) && r.pct >= 0 && r.pct <= 100, 'pct fuera de [0,100]');
      const suma = r.accionesHist.reduce((p, q) => p + q, 0);
      assert.ok(Math.abs(suma - 1) < 1e-9, 'accionesHist no suma 1');
    }
    const valores = new Set(red.map((r) => r.pct.toFixed(4)));
    assert.ok(valores.size > 1, 'todos los escenarios dan el mismo pct');
    assert.ok(!(rr.promedio === 0 || rr.promedio === 100), 'promedio degenerado (0 o 100)');
  });
}

console.log('');
if (fallos === 0) {
  console.log('TODAS LAS PRUEBAS PASAN');
} else {
  console.log(`${fallos} PRUEBA(S) FALLAN`);
  process.exitCode = 1;
}
