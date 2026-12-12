#!/usr/bin/env node
'use strict';
/*
 * reproduce.js · relanza los tests y las corridas de evolutivo/ y deja la salida en salida_repro/.
 *
 * Uso (desde la raíz del paquete, con el Node de tools/node o el de .nvmrc, v22.23.5):
 *   node reproduce.js              modo rápido: tests + 5 corridas rápidas (≈ 9 min, medido el 2026-12-12)
 *   node reproduce.js --completo   además 6 corridas completas (≈ 33-48 min cada una, ≈ 4 h en total; tiempos de CORRIDAS.md)
 *   npm run reproduce              equivale a node reproduce.js
 *
 * SEMILLAS Y FLAGS (fijados en config.json y en los argumentos; el código no usa Math.random):
 *   semillas.red = 42, semillas.es = 7 (config.json). --semilla N los desplaza en N (red = 42+N, es = 7+N).
 *   semillas de datos: entreno = 20261204, validación = 20261205 (no se desplazan con --semilla).
 *   olvido_aterrizaje: semillasEntreno.base = 7000000 (config.json); --semilla N desplaza red y es, no los datos.
 *   --rapido          aplica config.modo_rapido (generaciones 10, población 16, 2+2 escenarios de replay/actuales).
 *   --sin-replay      sin replay de tareas previas (REPLAY_RATIO = 0).
 *   --degradacion     solo acoplado: atenúa ×0,5 la original viva de menor utilidad desde P2 (tope 6 podas).
 *   --pasadas 5 --generaciones 40  olvido_aterrizaje (5 pasadas, 40 generaciones).
 *
 * CORRIDAS (nombre → comando; salida en salida_repro/<nombre>/; referencia guardada en evolutivo/resultados/):
 *   rapido               experimento.js --rapido                              ref: evolutivo/resultados/rapido/
 *   rapido_sin_replay    experimento.js --rapido --sin-replay                 ref: evolutivo/resultados/rapido/sin_replay/
 *   olvido_aterrizaje_s0 olvido_aterrizaje.js --rapido --pasadas 5 --generaciones 40 --semilla 0   ref: .../olvido_aterrizaje_s0/
 *   olvido_aterrizaje_s1 olvido_aterrizaje.js (igual) --semilla 1                                  ref: .../olvido_aterrizaje_s1/
 *   olvido_aterrizaje_s2 olvido_aterrizaje.js (igual) --semilla 2                                  ref: .../olvido_aterrizaje_s2/
 *   Solo con --completo:
 *   completo             experimento.js                                       ref: evolutivo/resultados/ (raíz)
 *   deg0                 experimento.js --degradacion                         ref: evolutivo/resultados/deg0/
 *   deg1                 experimento.js --degradacion --semilla 1             ref: evolutivo/resultados/deg1/
 *   sem1 / sem2 / sem3   experimento.js --semilla 1 / 2 / 3                   ref: evolutivo/resultados/sem1..3/
 *   Ambas redes (crecimiento acoplado y control convencional) salen en cada corrida; la matriz R, el olvido,
 *   BWT/FWT y el control sin acople están en resumen.json y en pasada_*.json / control_pasada_*.json.
 *
 * TESTS (sin dependencias, código de salida 1 si falla algo):
 *   evolutivo/test_red_soberana.js (15 pruebas), evolutivo/test_escenarios.js (18), evolutivo/test_errores_e1_e3.js (9).
 *
 * MECÁNICA: los scripts solo escriben dentro de evolutivo/resultados/ (--salida es relativo a esa carpeta).
 * Cada corrida escribe en evolutivo/resultados/_repro_tmp_<nombre>/ y al terminar se mueve a salida_repro/<nombre>/,
 * así que evolutivo/resultados/ del paquete no cambia.
 *
 * SALIDA:
 *   salida_repro/tests/<test>.log      salida de cada test
 *   salida_repro/logs/<nombre>.log     consola de cada corrida (se escribe en vivo)
 *   salida_repro/<nombre>/             resumen.json, pasada_*.json, control_pasada_*.json, BITACORA.md, modelos/
 *   salida_repro/manifest.json         comandos, códigos de salida, tiempos, versión de Node
 * Después: node verify.js  (compara salida_repro/ con los resultados guardados).
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = __dirname;
const SALIDA = path.join(ROOT, 'salida_repro');
const RES_BASE = path.join(ROOT, 'evolutivo', 'resultados');
const VERSION_ESPERADA = 'v22.23.5';

const args = process.argv.slice(2);
const COMPLETO = args.indexOf('--completo') >= 0;
const extra = args.filter((a) => a !== '--completo');
if (extra.length) {
  console.error('Argumento no reconocido: ' + extra.join(' ') + '\nUso: node reproduce.js [--completo]');
  process.exit(2);
}

const TESTS = [
  'evolutivo/test_red_soberana.js',
  'evolutivo/test_escenarios.js',
  'evolutivo/test_errores_e1_e3.js',
];

const OLVIDO_BASE = ['--rapido', '--pasadas', '5', '--generaciones', '40'];
const CORRIDAS_RAPIDAS = [
  { nombre: 'rapido', script: 'evolutivo/experimento.js', args: ['--rapido'] },
  { nombre: 'rapido_sin_replay', script: 'evolutivo/experimento.js', args: ['--rapido', '--sin-replay'] },
  { nombre: 'olvido_aterrizaje_s0', script: 'evolutivo/olvido_aterrizaje.js', args: OLVIDO_BASE.concat(['--semilla', '0']) },
  { nombre: 'olvido_aterrizaje_s1', script: 'evolutivo/olvido_aterrizaje.js', args: OLVIDO_BASE.concat(['--semilla', '1']) },
  { nombre: 'olvido_aterrizaje_s2', script: 'evolutivo/olvido_aterrizaje.js', args: OLVIDO_BASE.concat(['--semilla', '2']) },
];
const CORRIDAS_COMPLETAS = [
  { nombre: 'completo', script: 'evolutivo/experimento.js', args: [] },
  { nombre: 'deg0', script: 'evolutivo/experimento.js', args: ['--degradacion'] },
  { nombre: 'deg1', script: 'evolutivo/experimento.js', args: ['--degradacion', '--semilla', '1'] },
  { nombre: 'sem1', script: 'evolutivo/experimento.js', args: ['--semilla', '1'] },
  { nombre: 'sem2', script: 'evolutivo/experimento.js', args: ['--semilla', '2'] },
  { nombre: 'sem3', script: 'evolutivo/experimento.js', args: ['--semilla', '3'] },
];
const CORRIDAS = COMPLETO ? CORRIDAS_RAPIDAS.concat(CORRIDAS_COMPLETAS) : CORRIDAS_RAPIDAS;

function asegurarDir(d) {
  fs.mkdirSync(d, { recursive: true });
}

function moverDir(origen, destino) {
  try {
    fs.renameSync(origen, destino);
  } catch (e) {
    fs.cpSync(origen, destino, { recursive: true });
    fs.rmSync(origen, { recursive: true, force: true });
  }
}

// Ejecuta un script con el mismo Node que ejecuta este archivo. stdout y stderr van a un log en vivo.
function ejecutar(scriptRel, argumentos, logAbs) {
  asegurarDir(path.dirname(logAbs));
  const fd = fs.openSync(logAbs, 'w');
  const inicio = Date.now();
  const r = spawnSync(process.execPath, [path.join(ROOT, scriptRel)].concat(argumentos), {
    cwd: ROOT,
    stdio: ['ignore', fd, fd],
  });
  fs.closeSync(fd);
  return {
    codigo: r.status === null ? 'señal ' + r.signal : r.status,
    segundos: Math.round((Date.now() - inicio) / 100) / 10,
    error: r.error ? String(r.error.message) : null,
  };
}

function limpiarSalida() {
  fs.rmSync(SALIDA, { recursive: true, force: true });
  if (fs.existsSync(RES_BASE)) {
    for (const f of fs.readdirSync(RES_BASE)) {
      if (f.indexOf('_repro_tmp_') === 0) fs.rmSync(path.join(RES_BASE, f), { recursive: true, force: true });
    }
  }
  asegurarDir(SALIDA);
}

function main() {
  const versionNode = process.version;
  if (versionNode !== VERSION_ESPERADA) {
    console.warn('AVISO: Node ' + versionNode + ' en uso; los resultados guardados son de ' + VERSION_ESPERADA +
      ' (ver .nvmrc). Usa tools/node/node.exe o nvm para reproducir fielmente.');
  }
  console.log('reproduce.js · modo ' + (COMPLETO ? 'completo' : 'rápido') + ' · Node ' + versionNode);
  limpiarSalida();

  const manifest = {
    generado: new Date().toISOString(),
    node: versionNode,
    plataforma: process.platform + ' ' + process.arch,
    modo: COMPLETO ? 'completo' : 'rapido',
    tests: [],
    corridas: [],
  };

  let fallos = 0;

  console.log('\n== Tests');
  for (const t of TESTS) {
    const nombre = path.basename(t, '.js');
    process.stdout.write('  ' + nombre + ' ... ');
    const r = ejecutar(t, [], path.join(SALIDA, 'tests', nombre + '.log'));
    manifest.tests.push({ archivo: t, codigoSalida: r.codigo, segundos: r.segundos });
    if (r.codigo !== 0) fallos++;
    console.log(r.codigo === 0 ? 'OK' : 'FALLA (código ' + r.codigo + ')');
  }

  console.log('\n== Corridas (' + CORRIDAS.length + ')');
  for (const c of CORRIDAS) {
    const tmpNombre = '_repro_tmp_' + c.nombre;
    const tmpAbs = path.join(RES_BASE, tmpNombre);
    const destino = path.join(SALIDA, c.nombre);
    const argumentos = c.args.concat(['--salida', tmpNombre]);
    const comando = c.script + ' ' + argumentos.join(' ');
    process.stdout.write('  ' + c.nombre + ' (' + comando + ') ... ');
    const r = ejecutar(c.script, argumentos, path.join(SALIDA, 'logs', c.nombre + '.log'));
    const resumenOk = fs.existsSync(path.join(tmpAbs, 'resumen.json'));
    if (fs.existsSync(tmpAbs)) moverDir(tmpAbs, destino);
    const ok = r.codigo === 0 && resumenOk;
    if (!ok) fallos++;
    manifest.corridas.push({
      nombre: c.nombre,
      comando: 'node ' + comando,
      salidaDir: 'salida_repro/' + c.nombre,
      codigoSalida: r.codigo,
      resumenGenerado: resumenOk,
      segundos: r.segundos,
      error: r.error,
    });
    console.log(ok ? 'OK (' + r.segundos + ' s)' : 'FALLA (código ' + r.codigo + ', resumen ' + (resumenOk ? 'sí' : 'no') + ')');
  }

  manifest.fallos = fallos;
  fs.writeFileSync(path.join(SALIDA, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log('\nSalida en salida_repro/ · manifest.json escrito · fallos: ' + fallos);
  console.log('Siguiente paso: node verify.js');
  process.exitCode = fallos ? 1 : 0;
}

main();
