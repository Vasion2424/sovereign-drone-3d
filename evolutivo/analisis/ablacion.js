'use strict';
/*
 * ablacion.js — Parte B de experimento-interno.
 * Ablación sobre los acoplados P1..P4, evaluados en las 4 baterías (original 30, A, B, C de 10).
 *
 * Diseño 2×2 (pool × originales) más la referencia red.json:
 *   (i)   completo            : pool cambiado + originales cambiadas     (= acoplado_Pk)
 *   (ii)  pool_anulado        : pool a cero   + originales cambiadas     (solo las originales cambiadas)
 *   (iii) solo_pool           : pool cambiado + originales = red.json    (pool más originales congeladas)
 *   ref   red.json            : pool vacío    + originales = red.json    (= P0)
 *
 * Efectos (puntos porcentuales de % medio de tiempo a <= 1,5 m):
 *   aporte_pool (dado originales cambiadas)       = (i) − (ii)
 *   aporte_pool (dado originales de red.json)     = (iii) − ref
 *   aporte_originales (dado pool)                 = (i) − (iii)
 *   aporte_originales (sin pool)                  = (ii) − ref
 *   interacción                                    = (i) − (ii) − (iii) + ref
 *
 * Las evaluaciones salen de cache/eval_*.json (generadas por evaluar_todo.js, que usa los snapshots de
 * evolutivo/modelos/). Se comprueba que (i) y ref reproducen R de evolutivo/resultados/.
 *
 * Salidas: analisis/ablacion.json y analisis/ablacion.csv (formato largo).
 * Uso: tools/node/node.exe evolutivo/analisis/ablacion.js
 */
const fs = require('fs');
const path = require('path');
const C = require('./comun.js');

const BATERIAS = ['original', 'A', 'B', 'C'];
const r2 = x => Math.round(x * 10000) / 10000;

function cargarEval(nombre) { return C.leerJSON(path.join(C.CACHE, 'eval_' + nombre + '.json')); }

function celda(ev) {
  const out = {};
  for (const t of BATERIAS) {
    const b = ev.bateria[t];
    out[t] = {
      pctMedio: b.pctMedio, pctMinimo: b.pctMinimo, choques: b.choques, salidas: b.salidas,
      acciones: b.acciones, porEscenario: b.porEscenario
    };
  }
  return out;
}

function diferencia(a, b) { return a === null || b === null ? null : r2(a - b); }

function main() {
  const ref = cargarEval('red');
  const informe = {
    operacion: 'experimento-interno',
    tarea: 'experimento-interno',
    parte: 'B · ablación pool / originales (acoplados P1–P4, 4 baterías, 3 condiciones + referencia red.json)',
    definiciones: {
      completo: 'pool cambiado + originales cambiadas (acoplado_Pk)',
      pool_anulado: 'pool a cero (pesos y sesgos de neuronas 24..47 a 0) + originales cambiadas',
      solo_pool: 'pool cambiado + originales (W1, b1, W2, b2) congeladas a modelo/red.json',
      referencia: 'modelo/red.json (pool vacío, originales de red.json)'
    },
    unidades: 'pctMedio = % del tiempo a <= 1,5 m del objetivo (media por batería); efectos en puntos porcentuales',
    verificacion: {},
    pasadas: {}
  };

  for (let k = 1; k <= 4; k++) {
    const completo = cargarEval('acoplado_P' + k);
    const poolAn = cargarEval('P' + k + '_pool_anulado');
    const solo = cargarEval('P' + k + '_solo_pool');
    const celdas = { completo: celda(completo), pool_anulado: celda(poolAn), solo_pool: celda(solo), referencia: celda(ref) };

    // Verificación frente a R guardado por el experimento.
    const res = C.leerJSON(path.join(C.RES, 'pasada_' + k + '.json'));
    const Rexp = res.R;
    const Rcalc = BATERIAS.map(t => completo.bateria[t].pctMedio);
    const maxDif = Math.max(...Rexp.map((v, i) => Math.abs(v - Rcalc[i])));
    informe.verificacion['P' + k + '_completo_vs_R_experimento'] = { R_experimento: Rexp, R_recalculado: Rcalc, maxDif: maxDif };

    const efectos = {};
    for (const t of BATERIAS) {
      const i = celdas.completo[t].pctMedio, ii = celdas.pool_anulado[t].pctMedio, iii = celdas.solo_pool[t].pctMedio, rf = celdas.referencia[t].pctMedio;
      efectos[t] = {
        completo: i, pool_anulado: ii, solo_pool: iii, referencia: rf,
        aporte_pool_dado_originales_cambiadas: diferencia(i, ii),
        aporte_pool_dado_originales_red: diferencia(iii, rf),
        aporte_originales_dado_pool: diferencia(i, iii),
        aporte_originales_sin_pool: diferencia(ii, rf),
        interaccion: r2(i - ii - iii + rf),
        choques: { completo: celdas.completo[t].choques, pool_anulado: celdas.pool_anulado[t].choques,
          solo_pool: celdas.solo_pool[t].choques, referencia: celdas.referencia[t].choques }
      };
    }
    informe.pasadas['P' + k] = { celdas: celdas, efectos: efectos };
  }

  // Verificación de la referencia: debe coincidir con P0 de evolutivo/resultados (acoplado sin pool, originales de red).
  const p0 = C.leerJSON(path.join(C.RES, 'pasada_0.json'));
  informe.verificacion.referencia_vs_R_P0_experimento = {
    R_experimento: p0.R, R_recalculado: BATERIAS.map(t => ref.bateria[t].pctMedio),
    maxDif: Math.max(...p0.R.map((v, i) => Math.abs(v - ref.bateria[BATERIAS[i]].pctMedio)))
  };
  // Paridad de acciones en todas las evaluaciones.
  const paridad = {};
  for (const nombre of fs.readdirSync(C.CACHE).filter(f => f.startsWith('eval_')).map(f => f.slice(5, -5))) {
    paridad[nombre] = cargarEval(nombre).paridad;
  }
  informe.verificacion.paridadAcciones = paridad;

  C.escribirJSON(path.join(C.ANALISIS, 'ablacion.json'), informe);

  // CSV largo: pasada, condicion, bateria, nivel, valor (nivel = pctMedio | choques | escenario_i | ...)
  const filas = [['pasada', 'condicion', 'bateria', 'nivel', 'valor']];
  for (const [pk, p] of Object.entries(informe.pasadas)) {
    for (const [cond, cel] of Object.entries(p.celdas)) {
      for (const t of BATERIAS) {
        const c = cel[t];
        filas.push([pk, cond, t, 'pctMedio', c.pctMedio]);
        filas.push([pk, cond, t, 'pctMinimo', c.pctMinimo]);
        filas.push([pk, cond, t, 'choques', c.choques]);
        filas.push([pk, cond, t, 'salidas', c.salidas]);
        c.porEscenario.forEach((v, i) => filas.push([pk, cond, t, 'escenario_' + (i + 1), v]));
      }
    }
    for (const t of BATERIAS) {
      const e = p.efectos[t];
      ['aporte_pool_dado_originales_cambiadas', 'aporte_pool_dado_originales_red', 'aporte_originales_dado_pool',
        'aporte_originales_sin_pool', 'interaccion'].forEach(nombre => {
        filas.push([pk, 'efecto', t, nombre, e[nombre]]);
      });
    }
  }
  fs.writeFileSync(path.join(C.ANALISIS, 'ablacion.csv'), filas.map(f => f.join(',')).join('\n') + '\n', 'utf8');

  // Resumen en consola
  for (const [pk, p] of Object.entries(informe.pasadas)) {
    console.log(pk + '  ' + BATERIAS.map(t => {
      const e = p.efectos[t];
      return `${t}: completo ${e.completo.toFixed(2)} | sin pool ${e.pool_anulado.toFixed(2)} | solo pool ${e.solo_pool.toFixed(2)} | ref ${e.referencia.toFixed(2)} | pool(${e.aporte_pool_dado_originales_cambiadas}) orig(${e.aporte_originales_dado_pool}) int(${e.interaccion})`;
    }).join('\n    '));
  }
  console.log('max diferencia R (completo P1..P4 vs experimento): ' +
    ['P1', 'P2', 'P3', 'P4'].map(p => informe.verificacion[p + '_completo_vs_R_experimento'].maxDif).join(' '));
  console.log('ref vs P0 experimento: ' + informe.verificacion.referencia_vs_R_P0_experimento.maxDif);
}

main();
