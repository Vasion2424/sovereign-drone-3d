#!/usr/bin/env node
'use strict';
/*
 * verificar_nodo.js — comprobación del visor sin navegador.
 * Usa los mismos módulos que el visor (simulacion.js, modelos.js, fisica_ext, escenarios_ext, red_soberana,
 * sim/red.js, sim/bateria.js) y recalcula el R de cada escenario de las 4 baterías para los 3 drones y las
 * pasadas P0..P4. Compara con evolutivo/resultados/*.json (bateria.*.porEscenario, a 2 decimales).
 *
 * Uso (desde la carpeta del proyecto):
 *   tools/node/node.exe evolutivo/visor/verificar_nodo.js
 */
const fs = require('fs');
const path = require('path');

const EVO = path.resolve(__dirname, '..');
const RAIZ = path.resolve(EVO, '..');
const F = require(path.join(EVO, 'fisica_ext.js'));
const X = require(path.join(EVO, 'escenarios_ext.js'));
const RS = require(path.join(EVO, 'red_soberana.js'));
const R = require(path.join(RAIZ, 'sim', 'red.js'));
const BAT = require(path.join(RAIZ, 'sim', 'bateria.js'));
const SIM = require(path.join(__dirname, 'simulacion.js'));
const MOD = require(path.join(__dirname, 'modelos.js'));

const CFG = require(path.join(EVO, 'config.json'));
const RED = require(path.join(RAIZ, 'modelo', 'red.json'));
const leer = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

const BATERIAS = { original: BAT.ESCENARIOS, A: null, B: null, C: null };
const B = X.baterias();
BATERIAS.A = B.A; BATERIAS.B = B.B; BATERIAS.C = B.C;
const TIPOS = ['original', 'A', 'B', 'C'];

const TOL = 1e-9;
const redondear2 = (x) => Math.round(x * 100) / 100;

function politicas(k) {
  const pol = {};
  pol.original = MOD.crearPoliticaOriginal(R, RED.arquitectura, RED.pesos);
  const snap = k === 0 ? null : leer(path.join(EVO, 'modelos', `pasada_${k}.json`)).snapshot;
  pol.acoplado = MOD.crearPoliticaAcoplado(RS, CFG, RED, snap, CFG.semillas.red);
  const pesos = k === 0 ? RED.pesos : leer(path.join(EVO, 'modelos', `control_pasada_${k}.json`)).snapshot.pesos;
  pol.control = MOD.crearPoliticaControl(R, RED.arquitectura, pesos);
  return pol;
}

function referencia(k) {
  return {
    original: leer(path.join(EVO, 'resultados', 'pasada_0.json')),
    acoplado: leer(path.join(EVO, 'resultados', `pasada_${k}.json`)),
    control: leer(path.join(EVO, 'resultados', `control_pasada_${k}.json`))
  };
}

const ks = process.argv.slice(2).length ? process.argv.slice(2).map(Number) : [0, 1, 2, 3, 4];
let totalN = 0, totalOk = 0, fallos = 0, minOkGlobal = Infinity;
let discrepancias = 0, decisiones = 0;
const lineas = [];

for (const k of ks) {
  const pol = politicas(k);
  const ref = referencia(k);
  lineas.push(`P${k}`);
  for (const t of TIPOS) {
    for (const m of ['original', 'acoplado', 'control']) {
      const esc = BATERIAS[t];
      const refBat = ref[m].bateria[t];
      let ok = 0, maxDiff = 0, suma = 0, ejemplo = null;
      for (let j = 0; j < esc.length; j++) {
        const pct = SIM.calcularR(F, pol[m].politica, esc[j]).pct;
        const rj = refBat.porEscenario[j];
        const d = Math.abs(pct - rj);
        if (d > maxDiff) maxDiff = d;
        suma += pct;
        const coincide = Math.abs(redondear2(pct) - rj) < TOL;
        if (coincide) ok++;
        if (ejemplo === null || (coincide && !ejemplo.coincide)) ejemplo = { id: esc[j].id, pct, rj, coincide };
      }
      totalN += esc.length; totalOk += ok;
      if (ok < minOkGlobal) minOkGlobal = ok;
      if (ok === 0) fallos++;
      const medio = suma / esc.length;
      const difMedio = Math.abs(redondear2(medio) - refBat.pctMedio);
      lineas.push(`  ${t.padEnd(8)} ${m.padEnd(9)} coinciden ${ok}/${esc.length} · máx|Δ| ${maxDiff.toFixed(4)} pp · ` +
        `R medio visor ${medio.toFixed(4)} · JSON ${refBat.pctMedio.toFixed(4)} · ejemplo ${ejemplo.id}: ` +
        `${ejemplo.pct.toFixed(2)} / ${ejemplo.rj.toFixed(2)}${ejemplo.coincide ? '' : ' (no coincide)'}` +
        (difMedio > 0.0051 ? ` · AVISO media Δ ${difMedio}` : ''));
    }
  }
  if (k > 0) {
    discrepancias += pol.acoplado.info.discrepancias;
    decisiones += pol.acoplado.info.decisiones;
  }
  lineas.push(`  pool habilitado (acoplado): ${pol.acoplado.poolHabilitado}`);
}

console.log(lineas.join('\n'));
console.log('');
console.log(`Total: ${totalOk}/${totalN} escenarios coinciden a 2 decimales (3 drones × 4 baterías por pasada).`);
console.log(`Combinaciones batería×dron sin ninguna coincidencia: ${fallos}. Mínimo de coincidencias en una combinación: ${minOkGlobal}.`);
console.log(`Acción del módulo red_soberana frente al cálculo propio de activaciones: ${discrepancias} discrepancias en ${decisiones} decisiones (P1–P4).`);
const ok = fallos === 0 && totalOk > 0;
console.log(ok ? 'RESULTADO: OK' : 'RESULTADO: FALLO');
process.exitCode = ok ? 0 : 1;
