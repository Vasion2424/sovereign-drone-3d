#!/usr/bin/env node
'use strict';
/*
 * verify.js · compara numéricamente salida_repro/ (generada por reproduce.js) con los resultados guardados.
 *
 * Uso (desde la raíz del paquete, después de node reproduce.js):
 *   node verify.js        o   npm run verify
 *
 * QUÉ COMPARA, por corrida:
 *   - resumen.json
 *   - pasada_*.json y control_pasada_*.json (acoplado y control, todas las pasadas)
 *   - modelos/pasada_*.json y modelos/control_pasada_*.json (pesos tras cada pasada)
 *   Cada hoja numérica se compara con tolerancia relativa TOL = 1e-9 (|a-b| <= TOL · max(1, |a|, |b|)).
 *   Las cadenas se comparan literalmente, pero sus diferencias se informan sin fallar (son texto, no resultados).
 *
 * QUÉ IGNORA (metadatos que cambian en cada ejecución o dependen de la máquina):
 *   operacion, tiempos, estimacionCompleto, salida, la clave "tarea" de la raíz de resumen.json,
 *   y los tiempos de pared (claves tiempo*, *Ms, ms*: tiempoMs, totalMs, msPorEpisodio, generacionMediaMs).
 *   Son medidas del reloj de la máquina y no son reproducibles; se cuentan aparte.
 * CAMPOS NUEVOS: si salida_repro/ tiene campos que la referencia no tiene (p. ej. FWT_vsP0, R_porEscenario,
 *   degradacion), se informan sin fallar: la referencia es anterior a esos campos. Si la referencia tiene un
 *   campo que salida_repro/ no tiene, es un fallo.
 *
 * REFERENCIAS (en evolutivo/resultados/ y evolutivo/modelos/ del paquete):
 *   rapido               → evolutivo/resultados/rapido            (modelos: evolutivo/modelos/rapido)
 *   rapido_sin_replay    → evolutivo/resultados/rapido/sin_replay (modelos: evolutivo/modelos/rapido/sin_replay)
 *   olvido_aterrizaje_s0/s1/s2 → evolutivo/resultados/<nombre>
 *   completo             → evolutivo/resultados                   (modelos: evolutivo/modelos)
 *   deg0, deg1, sem1, sem2, sem3 → evolutivo/resultados/<nombre>
 * Una corrida que no está en salida_repro/ se marca como OMITIDA (no es un fallo).
 *
 * SALIDA: informe en consola y en salida_repro/verify_informe.txt.
 * Código de salida: 0 si todo lo comparado es igual; 1 si hay diferencias o archivos que faltan; 2 si no hay salida_repro/.
 */

const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const SALIDA = path.join(ROOT, 'salida_repro');
const TOL = 1e-9;
const MAX_LISTADO = 10;
const IGNORAR = new Set(['operacion', 'tiempos', 'estimacionCompleto', 'salida']);
const ES_TIEMPO = (k) => /^tiempo/i.test(k) || /Ms$/.test(k) || /^ms[A-Z]/.test(k);
const PATRON = /^(pasada|control_pasada)_\d+\.json$/;

const CORRIDAS = [
  { nombre: 'rapido', res: 'evolutivo/resultados/rapido', mod: 'evolutivo/modelos/rapido' },
  { nombre: 'rapido_sin_replay', res: 'evolutivo/resultados/rapido/sin_replay', mod: 'evolutivo/modelos/rapido/sin_replay' },
  { nombre: 'olvido_aterrizaje_s0', res: 'evolutivo/resultados/olvido_aterrizaje_s0', mod: 'evolutivo/resultados/olvido_aterrizaje_s0/modelos' },
  { nombre: 'olvido_aterrizaje_s1', res: 'evolutivo/resultados/olvido_aterrizaje_s1', mod: 'evolutivo/resultados/olvido_aterrizaje_s1/modelos' },
  { nombre: 'olvido_aterrizaje_s2', res: 'evolutivo/resultados/olvido_aterrizaje_s2', mod: 'evolutivo/resultados/olvido_aterrizaje_s2/modelos' },
  { nombre: 'completo', res: 'evolutivo/resultados', mod: 'evolutivo/modelos' },
  { nombre: 'deg0', res: 'evolutivo/resultados/deg0', mod: 'evolutivo/resultados/deg0/modelos' },
  { nombre: 'deg1', res: 'evolutivo/resultados/deg1', mod: 'evolutivo/resultados/deg1/modelos' },
  { nombre: 'sem1', res: 'evolutivo/resultados/sem1', mod: 'evolutivo/resultados/sem1/modelos' },
  { nombre: 'sem2', res: 'evolutivo/resultados/sem2', mod: 'evolutivo/resultados/sem2/modelos' },
  { nombre: 'sem3', res: 'evolutivo/resultados/sem3', mod: 'evolutivo/resultados/sem3/modelos' },
];

const lineas = [];
function out(texto) {
  console.log(texto);
  lineas.push(texto);
}

function nuevoAcc() {
  return { numeros: 0, maxDif: 0, difNum: [], estructura: [], ausentes: [], anadidos: [], textos: [], tiemposIgnorados: 0 };
}

function comparar(a, b, ruta, prof, acc) {
  if (typeof a === 'number' && typeof b === 'number') {
    acc.numeros++;
    if (Number.isNaN(a) && Number.isNaN(b)) return;
    if (Number.isNaN(a) || Number.isNaN(b)) {
      acc.maxDif = Infinity;
      acc.difNum.push({ ruta, a, b });
      return;
    }
    const d = Math.abs(a - b);
    const escala = Math.max(1, Math.abs(a), Math.abs(b));
    if (d > acc.maxDif) acc.maxDif = d;
    if (d > TOL * escala) acc.difNum.push({ ruta, a, b });
    return;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) acc.estructura.push(ruta + ' (longitud ' + a.length + ' vs ' + b.length + ')');
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) comparar(a[i], b[i], ruta + '[' + i + ']', prof + 1, acc);
    return;
  }
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    const claves = new Set(Object.keys(a).concat(Object.keys(b)));
    for (const k of claves) {
      if (IGNORAR.has(k)) continue;
      if (prof === 0 && k === 'tarea') continue;
      if (ES_TIEMPO(k)) {
        acc.tiemposIgnorados++;
        continue;
      }
      if (!(k in b)) {
        acc.ausentes.push(ruta + '.' + k + ' (falta en salida_repro/)');
        continue;
      }
      if (!(k in a)) {
        acc.anadidos.push(ruta + '.' + k);
        continue;
      }
      comparar(a[k], b[k], ruta + '.' + k, prof + 1, acc);
    }
    return;
  }
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    if (typeof a === 'string' && typeof b === 'string') acc.textos.push(ruta);
    else acc.estructura.push(ruta + ' (tipo o valor distinto)');
  }
}

function archivosPatron(dir) {
  if (!fs.existsSync(dir)) return null;
  return fs.readdirSync(dir).filter((f) => PATRON.test(f)).sort();
}

function compararArchivo(refAbs, reproAbs, etiqueta, acc, informe) {
  let a, b;
  try {
    a = JSON.parse(fs.readFileSync(refAbs, 'utf8'));
    b = JSON.parse(fs.readFileSync(reproAbs, 'utf8'));
  } catch (e) {
    acc.estructura.push(etiqueta + ' (no se pudo leer: ' + e.message + ')');
    return;
  }
  const antes = acc.difNum.length + acc.estructura.length;
  comparar(a, b, etiqueta, 0, acc);
  informe.push(etiqueta + ': ' + (acc.difNum.length + acc.estructura.length === antes ? 'igual' : 'DIFERENTE'));
}

function verificarCorrida(c, informeGlobal) {
  const reproRes = path.join(SALIDA, c.nombre);
  if (!fs.existsSync(reproRes)) {
    out('\n== ' + c.nombre + ': OMITIDA (no está en salida_repro/; ejecuta reproduce.js' + (c.nombre === 'completo' || /^(deg|sem)/.test(c.nombre) ? ' --completo' : '') + ')');
    informeGlobal.omitidas.push(c.nombre);
    return;
  }
  const acc = nuevoAcc();
  const detalles = [];

  const manifestPath = path.join(SALIDA, 'manifest.json');
  if (fs.existsSync(manifestPath)) {
    const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const r = (m.corridas || []).find((x) => x.nombre === c.nombre);
    if (r && r.codigoSalida !== 0) acc.estructura.push('la corrida terminó con código ' + r.codigoSalida + ' en reproduce.js');
  }

  // 1) resumen y pasadas en la carpeta de resultados
  const refRes = path.join(ROOT, c.res);
  const refArchivos = archivosPatron(refRes) || [];
  const reproArchivos = archivosPatron(reproRes) || [];
  const faltan = refArchivos.filter((f) => reproArchivos.indexOf(f) < 0);
  const sobran = reproArchivos.filter((f) => refArchivos.indexOf(f) < 0);
  faltan.forEach((f) => acc.estructura.push('falta en salida_repro: ' + f));
  sobran.forEach((f) => acc.estructura.push('sobra en salida_repro (no hay referencia): ' + f));
  if (!fs.existsSync(path.join(reproRes, 'resumen.json'))) acc.estructura.push('falta resumen.json');
  else compararArchivo(path.join(refRes, 'resumen.json'), path.join(reproRes, 'resumen.json'), 'resumen.json', acc, detalles);
  refArchivos.filter((f) => reproArchivos.indexOf(f) >= 0).forEach((f) => {
    compararArchivo(path.join(refRes, f), path.join(reproRes, f), f, acc, detalles);
  });

  // 2) modelos tras cada pasada
  const refMod = path.join(ROOT, c.mod);
  const reproMod = path.join(reproRes, 'modelos');
  const refModArch = archivosPatron(refMod) || [];
  const reproModArch = archivosPatron(reproMod) || [];
  refModArch.filter((f) => reproModArch.indexOf(f) < 0).forEach((f) => acc.estructura.push('modelos: falta ' + f));
  reproModArch.filter((f) => refModArch.indexOf(f) < 0).forEach((f) => acc.estructura.push('modelos: sobra ' + f));
  refModArch.filter((f) => reproModArch.indexOf(f) >= 0).forEach((f) => {
    compararArchivo(path.join(refMod, f), path.join(reproMod, f), 'modelos/' + f, acc, detalles);
  });

  const ok = acc.difNum.length === 0 && acc.estructura.length === 0 && acc.ausentes.length === 0;
  out('\n== ' + c.nombre + ': ' + (ok ? 'IGUAL' : 'DIFERENCIAS'));
  out('   referencia: ' + c.res + (c.mod ? ' · modelos: ' + c.mod : ''));
  out('   archivos comparados: ' + (refArchivos.length + refModArch.length + (fs.existsSync(path.join(reproRes, 'resumen.json')) ? 1 : 0)) +
    ' · hojas numéricas: ' + acc.numeros + ' · máx |Δ|: ' + acc.maxDif + ' · tolerancia relativa ' + TOL);
  out('   tiempos de pared ignorados (no reproducibles): ' + acc.tiemposIgnorados);
  if (acc.difNum.length) {
    out('   valores fuera de tolerancia: ' + acc.difNum.length);
    acc.difNum.slice(0, MAX_LISTADO).forEach((d) => out('     ' + d.ruta + ': ref=' + d.a + ' repro=' + d.b));
  }
  if (acc.ausentes.length || acc.estructura.length) {
    out('   faltantes o estructura distinta: ' + (acc.ausentes.length + acc.estructura.length));
    acc.ausentes.concat(acc.estructura).slice(0, MAX_LISTADO).forEach((e) => out('     ' + e));
  }
  if (acc.anadidos.length) {
    const grupos = {};
    acc.anadidos.forEach((r) => { const k = r.replace(/\[\d+\]/g, '[]').split('.').slice(-1)[0]; grupos[k] = (grupos[k] || 0) + 1; });
    out('   campos nuevos en salida_repro/ (la referencia no los tiene; informativo): ' + Object.keys(grupos).map((k) => k + ' x' + grupos[k]).join(', '));
  }
  if (acc.textos.length) out('   textos distintos (informativo): ' + acc.textos.length + ' (ej. ' + acc.textos.slice(0, 3).join(', ') + ')');

  informeGlobal.comparadas.push(c.nombre);
  if (!ok) informeGlobal.conDiferencias.push(c.nombre);
  informeGlobal.totalNumeros += acc.numeros;
  if (acc.maxDif > informeGlobal.maxDif) informeGlobal.maxDif = acc.maxDif;
}

function main() {
  if (!fs.existsSync(SALIDA)) {
    console.error('No existe salida_repro/. Ejecuta primero: node reproduce.js');
    process.exitCode = 2;
    return;
  }
  out('verify.js · comparación de salida_repro/ con los resultados guardados · tolerancia relativa ' + TOL);
  const g = { comparadas: [], omitidas: [], conDiferencias: [], totalNumeros: 0, maxDif: 0 };
  for (const c of CORRIDAS) verificarCorrida(c, g);

  out('\n== Resumen');
  out('   comparadas: ' + (g.comparadas.join(', ') || 'ninguna'));
  out('   omitidas (no ejecutadas): ' + (g.omitidas.join(', ') || 'ninguna'));
  out('   hojas numéricas comparadas: ' + g.totalNumeros + ' · máx |Δ| global: ' + g.maxDif);
  if (g.comparadas.length === 0) out('   VEREDICTO: no hay nada que comparar');
  else if (g.conDiferencias.length) out('   VEREDICTO: DIFERENCIAS en ' + g.conDiferencias.join(', '));
  else out('   VEREDICTO: todo lo comparado es igual dentro de la tolerancia');

  fs.writeFileSync(path.join(SALIDA, 'verify_informe.txt'), lineas.join('\n') + '\n', 'utf8');
  process.exitCode = (g.comparadas.length === 0 || g.conDiferencias.length) ? 1 : 0;
}

main();
