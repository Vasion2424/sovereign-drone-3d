#!/usr/bin/env node
/*
 * generar_paridad.js — escribe modelo/paridad_ref.js con la referencia de paridad.
 *
 * Uso (desde la carpeta del proyecto):
 *   tools\node\node.exe sim\generar_paridad.js              # omite "red" si aún no existe
 *   tools\node\node.exe sim\generar_paridad.js --exigir-red # falla si falta la red
 *
 * Salida: window.PARIDAD_REF = { fisicaHash, casos: [{escenarioId, ctrl, huella, x_final, y_final}] }
 * Determinista: sin fechas ni aleatoriedad; dos corridas producen el mismo archivo.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const RAIZ = path.resolve(__dirname, '..');
const SALIDA = path.join(RAIZ, 'modelo', 'paridad_ref.js');
const RED_MODELO = path.join(RAIZ, 'modelo', 'red.json');
const RED_CODIGO = path.join(__dirname, 'red.js');

// Un escenario por grupo: viento, ráfagas y combinado.
const IDS_REFERENCIA = [1, 11, 21];

const exigirRed = process.argv.includes('--exigir-red');

const paridad = require('./paridad.js');
const bateria = require('./bateria.js');
const controladores = require('./controladores.js');

// Devuelve el controlador de la red, o null si todavía no existe (con aviso).
function cargarControladorRed() {
  const faltan = [];
  if (!fs.existsSync(RED_MODELO)) faltan.push('modelo/red.json');
  if (!fs.existsSync(RED_CODIGO)) faltan.push('sim/red.js');

  if (faltan.length > 0) {
    const msg = 'todavía no existe ' + faltan.join(' ni ') + ' (los está creando otro becario)';
    if (exigirRed) {
      throw new Error('generar_paridad: --exigir-red: ' + msg);
    }
    console.warn('AVISO: se omite el controlador "red": ' + msg + '.');
    return null;
  }

  const red = require(RED_CODIGO);
  if (typeof red.crearControlador !== 'function') {
    throw new Error('generar_paridad: sim/red.js no exporta crearControlador(modelo)');
  }
  const modelo = JSON.parse(fs.readFileSync(RED_MODELO, 'utf8'));
  return red.crearControlador(modelo);
}

function main() {
  const red = cargarControladorRed();

  const casos = [];
  for (const id of IDS_REFERENCIA) {
    const esc = bateria.ESCENARIOS.find((e) => e.id === id);
    if (!esc) throw new Error('generar_paridad: no existe el escenario ' + id + ' en la batería');

    const ctrls = [];
    if (red) ctrls.push(['red', red]);
    ctrls.push(['pd', controladores.pdDiscreto]);
    ctrls.push(['sinControl', controladores.sinControl]);

    for (const [nombre, ctrl] of ctrls) {
      const r = paridad.huella(esc, ctrl);
      casos.push({
        escenarioId: id,
        ctrl: nombre,
        huella: r.huella,
        x_final: r.x_final,
        y_final: r.y_final
      });
      console.log(
        'escenario ' + id + ' ' + nombre.padEnd(10) +
        ' huella=' + r.huella + ' x_final=' + r.x_final + ' y_final=' + r.y_final
      );
    }
  }

  const ref = { fisicaHash: paridad.fisicaHash(), casos: casos };
  const contenido =
    '// Generado por sim/generar_paridad.js. No editar a mano.\n' +
    'window.PARIDAD_REF = ' + JSON.stringify(ref, null, 2) + ';\n';

  fs.mkdirSync(path.dirname(SALIDA), { recursive: true });
  fs.writeFileSync(SALIDA, contenido, 'utf8');
  console.log('Escrito ' + path.relative(RAIZ, SALIDA) + ' (' + casos.length + ' casos, fisicaHash=' + ref.fisicaHash + ')');
}

try {
  main();
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
