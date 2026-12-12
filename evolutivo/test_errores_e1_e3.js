'use strict';
// Pruebas de los errores latentes E1–E3 de evolutivo/experimento.js (contraejemplos de evolutivo/analisis/ANALISIS_RED.md, sección 7).
// Los casos "válidos" comprueban que el flujo con datos completos no cambia al corregir.
// Uso (desde la carpeta del proyecto):  tools/node/node.exe evolutivo/test_errores_e1_e3.js

const assert = require('assert');
const X = require('./experimento.js');

// Filas de R: [original, A, B, C] por pasada P0..P4 (la última fila es P4).
function filasBase() {
  return [
    [30, 70, 20, 10],
    [28, 60, 22, 11],
    [27, 55, 25, 12],
    [26, 50, 24, 14],
    [24, 48, 23, 15]
  ];
}
const BASELINE = { A: 50, B: 20, C: 10 };

let fallos = 0;
function prueba(nombre, f) {
  try {
    f();
    console.log('OK     ' + nombre);
  } catch (e) {
    fallos++;
    console.log('FALLA  ' + nombre + '\n       ' + e.message.split('\n')[0]);
  }
}
function aprox(a, b, tol) {
  assert.ok(typeof a === 'number' && Math.abs(a - b) <= (tol === undefined ? 1e-9 : tol), 'esperado ' + b + ', obtenido ' + a);
}

// ---------------------------------------------------------------------------
// E1 · matrizOlvido: un null (sin dato) se resta como 0 o entra como máximo.
// ---------------------------------------------------------------------------
prueba('E1a sin dato en R[1][A] → olvido[1][A] = null (antes 70,15)', () => {
  const filas = [[30, 70.15, 20, 10], [30, null, 20, 10]];
  const o = X.matrizOlvido(filas);
  assert.strictEqual(o[1][1], null, 'olvido[1][A] = ' + o[1][1]);
});

prueba('E1b sin dato en R[0][A] → olvido[1][A] = null (antes −72,18)', () => {
  const filas = [[30, null, 20, 10], [30, 72.18, 20, 10]];
  const o = X.matrizOlvido(filas);
  assert.strictEqual(o[1][1], null, 'olvido[1][A] = ' + o[1][1]);
});

prueba('E1-válido matriz de olvido con datos completos (valores a mano)', () => {
  const filas = [[30, 70, 20, 10], [25, 65, 18, 12], [26, 60, 19, 9]];
  const o = X.matrizOlvido(filas);
  const esperado = [[0, 0, 0, 0], [5, 5, 2, -2], [4, 10, 1, 3]];
  for (let k = 0; k < 3; k++) for (let j = 0; j < 4; j++) aprox(o[k][j], esperado[k][j], 1e-4);
});

// ---------------------------------------------------------------------------
// E2 · BWT y FWT: una resta con null se contamina en silencio.
// ---------------------------------------------------------------------------
prueba('E2a sin dato en R[1][A] → BWT_porTarea[A] y BWT = null (antes 47/3 contaminado)', () => {
  const filas = filasBase();
  filas[1][1] = null;
  const m = X.metricasModelo(filas, BASELINE);
  assert.strictEqual(m.BWT_porTarea[0].valor, null, 'BWT_porTarea A = ' + m.BWT_porTarea[0].valor);
  assert.strictEqual(m.BWT, null, 'BWT = ' + m.BWT);
});

prueba('E2b sin dato en R[1][B] → FWT y FWT_vsP0 = null (antes contaminados)', () => {
  const filas = filasBase();
  filas[1][2] = null;
  const m = X.metricasModelo(filas, BASELINE);
  assert.strictEqual(m.FWT_porTarea[1].valor, null, 'FWT_porTarea B = ' + m.FWT_porTarea[1].valor);
  assert.strictEqual(m.FWT, null, 'FWT = ' + m.FWT);
  assert.strictEqual(m.FWT_vsP0, null, 'FWT_vsP0 = ' + m.FWT_vsP0);
});

prueba('E2-válido BWT, FWT y FWT_vsP0 con datos completos (valores a mano)', () => {
  const m = X.metricasModelo(filasBase(), BASELINE);
  // BWT por tarea: A = 48−60 = −12 · B = 23−25 = −2 · C = 15−14 = 1 → media −13/3
  aprox(m.BWT, -13 / 3, 1e-4);
  // FWT: A = 70−50 = 20 · B = 22−20 = 2 · C = 12−10 = 2 → media 8
  aprox(m.FWT, 8, 1e-4);
  // FWT_vsP0: A = 0 · B = 22−20 = 2 · C = 12−10 = 2 → media 4/3
  aprox(m.FWT_vsP0, 4 / 3, 1e-4);
});

// ---------------------------------------------------------------------------
// E3 · resumirTarea con lista vacía: Math.min() = Infinity y 0/0 = NaN.
// ---------------------------------------------------------------------------
prueba('E3 resumirTarea([]) → pctMinimo = null (antes Infinity)', () => {
  const r = X.resumirTarea([]);
  assert.strictEqual(r.n, 0);
  assert.strictEqual(r.pctMinimo, null, 'pctMinimo = ' + r.pctMinimo);
});

prueba('E3 resumirTarea([]) → acciones = null, sin NaN (antes NaN)', () => {
  const r = X.resumirTarea([]);
  assert.deepStrictEqual(r.acciones, [null, null, null, null, null], 'acciones = ' + JSON.stringify(r.acciones));
  assert.strictEqual(r.pctMedio, null);
});

prueba('E3-válido resumirTarea con episodios (valores a mano)', () => {
  const ep = (pct, idx) => ({
    pct: pct, choque: false, fuera: false, errorMedio: 0.1, jitter: 0.2,
    accionesHist: [0, 0, 0, 0, 0].map((v, i) => (i === idx ? 1 : 0))
  });
  const r = X.resumirTarea([ep(50, 0), ep(30, 1)]);
  assert.strictEqual(r.n, 2);
  aprox(r.pctMinimo, 30, 1e-9);
  aprox(r.pctMedio, 40, 1e-9);
  assert.deepStrictEqual(r.acciones, [0.5, 0.5, 0, 0, 0]);
});

console.log('');
if (fallos === 0) {
  console.log('TODAS LAS PRUEBAS E1–E3 PASAN');
} else {
  console.log(fallos + ' PRUEBA(S) FALLAN');
  process.exitCode = 1;
}
