'use strict';
/*
 * evaluar_todo.js — evalúa en las 4 baterías (original 30, A, B, C de 10) todas las configuraciones:
 *   red              : modelo/red.json (= acoplado P0; pool vacío). Guarda también los estados visitados.
 *   acoplado_P{k}    : evolutivo/modelos/pasada_k.json (red_soberana, completo)          k = 1..4
 *   control_P{k}     : evolutivo/modelos/control_pasada_k.json (fine-tune directo)       k = 1..4
 *   P{k}_pool_anulado: acoplado_P{k} con el pool a cero (solo originales cambiadas)     k = 1..4
 *   P{k}_solo_pool   : acoplado_P{k} con las originales congeladas a red.json (pool intacto) k = 1..4
 *
 * Uso (desde la raíz del proyecto):
 *   tools/node/node.exe evolutivo/analisis/evaluar_todo.js            # todo (~1020 episodios de 60 s)
 *   tools/node/node.exe evolutivo/analisis/evaluar_todo.js red P4     # filtro por subcadena
 *
 * Salida: evolutivo/analisis/cache/eval_<nombre>.json y cache/estados_red.json.
 * No escribe nada fuera de evolutivo/analisis/.
 */
const fs = require('fs');
const path = require('path');
const C = require('./comun.js');

const filtros = process.argv.slice(2);
const quiere = nombre => filtros.length === 0 || filtros.some(f => nombre.indexOf(f) >= 0);

function configuraciones() {
  const lista = [];
  lista.push({ nombre: 'red', tipo: 'control', pesos: C.RED.pesos.slice(), guardarEstados: true });
  for (let k = 1; k <= 4; k++) {
    const snap = C.snapshotAcoplado(k);
    lista.push({ nombre: 'acoplado_P' + k, tipo: 'acoplado', snap: snap });
    lista.push({ nombre: 'control_P' + k, tipo: 'control', pesos: C.pesosControl(k) });
    lista.push({ nombre: 'P' + k + '_pool_anulado', tipo: 'acoplado', snap: C.poolAnulado(snap), poolApagado: true });
    lista.push({ nombre: 'P' + k + '_solo_pool', tipo: 'acoplado', snap: C.originalesRed(snap) });
  }
  return lista.filter(c => quiere(c.nombre));
}

function main() {
  fs.mkdirSync(C.CACHE, { recursive: true });
  const t0 = Date.now();
  const resumen = [];
  for (const cfg of configuraciones()) {
    const ti = Date.now();
    const r = C.evaluarConfig(cfg);
    const estados = r.estados;
    delete r.estados;
    C.escribirJSON(path.join(C.CACHE, 'eval_' + cfg.nombre + '.json'), r);
    if (estados) {
      C.escribirJSON(path.join(C.CACHE, 'estados_red.json'), { n: estados.length, obs: estados });
    }
    const b = r.bateria;
    const linea = `${cfg.nombre.padEnd(18)} R: orig ${b.original.pctMedio.toFixed(2)} · A ${b.A.pctMedio.toFixed(2)} · ` +
      `B ${b.B.pctMedio.toFixed(2)} · C ${b.C.pctMedio.toFixed(2)} | choques A/B/C ${b.A.choques}/${b.B.choques}/${b.C.choques} | ` +
      `paridad ${r.paridad.discrepancias}/${r.paridad.decisiones} | ${((Date.now() - ti) / 1000).toFixed(1)} s`;
    console.log(linea);
    resumen.push({ nombre: cfg.nombre, R: [b.original.pctMedio, b.A.pctMedio, b.B.pctMedio, b.C.pctMedio], paridad: r.paridad });
  }
  C.escribirJSON(path.join(C.CACHE, 'resumen_evaluacion.json'), { configuraciones: resumen, segundos: (Date.now() - t0) / 1000 });
  console.log('total ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
}

main();
