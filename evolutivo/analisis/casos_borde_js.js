'use strict';
// Casos borde ejecutados sobre las funciones REALES de experimento.js.
// No se carga experimento.js (su main() escribe resultados); se extrae el texto de cada
// función por nombre y se evalúa aislada. Entradas: resultados/resumen.json.
// Uso: tools/node/node.exe analisis/casos_borde_js.js   → JSON por stdout.
const fs = require('fs');
const path = require('path');

const EVO = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(EVO, 'experimento.js'), 'utf8');

function extrae(nombre) {
  const ini = src.indexOf('function ' + nombre + '(');
  if (ini < 0) throw new Error('función no encontrada en experimento.js: ' + nombre);
  let i = src.indexOf('{', ini);
  let prof = 0;
  for (; i < src.length; i++) {
    if (src[i] === '{') prof++;
    else if (src[i] === '}') { prof--; if (prof === 0) break; }
  }
  return src.slice(ini, i + 1);
}

const TAREAS = ['original', 'A', 'B', 'C'];          // experimento.js:64
const IDX = { original: 0, A: 1, B: 2, C: 3 };        // experimento.js:65
const codigo = ['round', 'mediaArr', 'resumirTarea', 'matrizOlvido', 'metricasModelo'].map(extrae).join('\n');
const F = new Function('TAREAS', 'IDX', codigo +
  '\nreturn { round, mediaArr, resumirTarea, matrizOlvido, metricasModelo };')(TAREAS, IDX);

const RES = JSON.parse(fs.readFileSync(path.join(EVO, 'resultados', 'resumen.json'), 'utf8'));
const R = RES.acoplado.R;
const base = RES.baselineSinControl;
const copia = m => m.map(f => f.slice());
const repl = (k, v) => (typeof v === 'number' && !Number.isFinite(v)) ? String(v) : v;

const out = {};

// CB1: batería A sin datos (n = 0) en la pasada 1 → R[1][A] = null
const f1 = copia(R); f1[1][1] = null;
out.cb1_olvido_fila1 = F.matrizOlvido(f1)[1];
out.cb1_BWT_A = F.metricasModelo(f1, base).BWT_porTarea[0].valor;

// CB2: batería A sin datos en P0 → R[0][A] = null
const f2 = copia(R); f2[0][1] = null;
out.cb2_olvido_fila1 = F.matrizOlvido(f2)[1];

// CB3: resumirTarea sobre lista vacía (n = 0)
out.cb3_resumirTarea_vacia = F.resumirTarea([]);

// CB4: filas degeneradas (todas iguales) y baseline 0
const iguales = [0, 1, 2, 3, 4].map(() => [50, 50, 50, 50]);
const mIg = F.metricasModelo(iguales, { original: 0, A: 0, B: 0, C: 0 });
out.cb4_olvido = mIg.olvido;
out.cb4_BWT = mIg.BWT;
out.cb4_FWT = mIg.FWT;

console.log(JSON.stringify(out, repl, 2));
