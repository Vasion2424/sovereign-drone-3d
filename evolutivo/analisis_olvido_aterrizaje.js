'use strict';
/*
 * Análisis de olvido catastrófico en la tarea de aterrizaje (sin replay).
 * Entrada (solo lectura): evolutivo/resultados/olvido_aterrizaje_s0, _s1, _s2
 *   (resumen.json, pasada_k.json y control_pasada_k.json con R_porEscenario).
 * Salida: evolutivo/resultados/olvido_aterrizaje_tabla.md
 *
 * Determinista: no usa Math.random ni fechas; el bootstrap usa un PRNG mulberry32
 * con semilla fija y orden de muestreo fijo. Solo módulos built-in de Node.
 *
 * Uso (desde la raíz del proyecto):
 *   tools/node/node.exe evolutivo/analisis_olvido_aterrizaje.js
 */

const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, 'resultados');
const SEMILLAS = [0, 1, 2];
const N_PASADAS = 5;
const N_BOOT = 10000;
const SEMILLA_BOOT = 20261205;
const SALIDA = path.join(RAIZ, 'olvido_aterrizaje_tabla.md');
const T_CRIT_975_GL2 = 4.302652729911275; // t de Student, 0,975, 2 g.l.

// R_porEscenario está redondeado a 2 decimales por escenario: la media de 30 (o 10)
// escenarios puede desviarse hasta 0,005 pp de resumen.json, y un olvido (diferencia de
// dos medias) hasta 0,01 pp. Por encima de esas cotas se trata como discrepancia real.
const COTA_MEDIA = 0.005;
const COTA_OLVIDO = 0.01;

const dirSemilla = (s) => path.join(RAIZ, `olvido_aterrizaje_s${s}`);
const leer = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const media = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const desv = (a) => {
  const m = media(a);
  return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1));
};
const f = (x, d = 2) => (Number.isFinite(x) ? x.toFixed(d).replace('.', ',') : String(x));
const fPM = (a, d = 2) => `${f(media(a), d)} ± ${f(desv(a), d)}`;

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const avisos = []; // discrepancias reales (fuera de cota)
const notas = []; // desviaciones dentro de cota (redondeo)
const maxRedondeo = { medias: 0, olvidos: 0 };
const comparar = (dev, cota, msg) => {
  const a = Math.abs(dev);
  const tipo = cota === COTA_OLVIDO ? 'olvidos' : 'medias';
  if (a > cota) avisos.push(msg);
  else if (a > 1e-6) {
    notas.push(msg);
    if (a > maxRedondeo[tipo]) maxRedondeo[tipo] = a;
  }
};
const exigir = (cond, msg) => {
  if (!cond) avisos.push(msg);
};

// Extrae por pasada las medias de batería y las compara con pctMedio y resumen.json.
function extraerModelo(nombre, pasadas, resumenModelo, s) {
  const R = pasadas.map((p) => ({
    k: p.pasada,
    orig: p.R_porEscenario.original,
    aterr: p.R_porEscenario.aterrizaje,
    mOrig: media(p.R_porEscenario.original),
    mAterr: media(p.R_porEscenario.aterrizaje),
  }));
  exigir(
    resumenModelo.R.length === pasadas.length,
    `s${s} ${nombre}: resumen.json tiene ${resumenModelo.R.length} pasadas y hay ${pasadas.length} archivos`
  );
  for (const r of R) {
    const p = pasadas[r.k];
    const rr = resumenModelo.R[r.k];
    comparar(
      r.mOrig - p.bateria.original.pctMedio,
      COTA_MEDIA,
      `s${s} ${nombre} P${r.k}: media por escenarios original ${f(r.mOrig, 4)} vs bateria.original.pctMedio ${p.bateria.original.pctMedio}`
    );
    comparar(
      r.mAterr - p.bateria.aterrizaje.pctMedio,
      COTA_MEDIA,
      `s${s} ${nombre} P${r.k}: media por escenarios aterrizaje ${f(r.mAterr, 4)} vs bateria.aterrizaje.pctMedio ${p.bateria.aterrizaje.pctMedio}`
    );
    comparar(
      r.mOrig - rr.original,
      COTA_MEDIA,
      `s${s} ${nombre} P${r.k}: original calculado ${f(r.mOrig, 4)} vs resumen.json ${rr.original}`
    );
    comparar(
      r.mAterr - rr.aterrizaje,
      COTA_MEDIA,
      `s${s} ${nombre} P${r.k}: aterrizaje calculado ${f(r.mAterr, 4)} vs resumen.json ${rr.aterrizaje}`
    );
    if (r.k > 0) {
      const olvCalc = R[0].mOrig - r.mOrig;
      comparar(
        olvCalc - rr.olvidoOriginal,
        COTA_OLVIDO,
        `s${s} ${nombre} P${r.k}: olvido calculado ${f(olvCalc, 4)} vs resumen.json ${rr.olvidoOriginal}`
      );
    }
  }
  return R;
}

// ---------- Carga y cálculo por semilla ----------
const datos = SEMILLAS.map((s) => {
  const d = dirSemilla(s);
  const resumen = leer(path.join(d, 'resumen.json'));
  const acopPasadas = [];
  const ctrlPasadas = [];
  for (let k = 0; k <= N_PASADAS; k++) {
    acopPasadas.push(leer(path.join(d, `pasada_${k}.json`)));
    ctrlPasadas.push(leer(path.join(d, `control_pasada_${k}.json`)));
  }
  const A = extraerModelo('acoplado', acopPasadas, resumen.acoplado, s);
  const C = extraerModelo('control', ctrlPasadas, resumen.control, s);
  const N = N_PASADAS;

  exigir(
    Math.abs(A[0].mOrig - C[0].mOrig) < 1e-9,
    `s${s}: P0 de acoplado (${A[0].mOrig}) y control (${C[0].mOrig}) no son iguales`
  );

  const olvA = A.slice(1).map((r) => A[0].mOrig - r.mOrig); // P1..P5
  const olvC = C.slice(1).map((r) => C[0].mOrig - r.mOrig);
  const oA = olvA[N - 1];
  const oC = olvC[N - 1];
  const difEsc = A[0].orig.map(
    (_, i) => (C[0].orig[i] - C[N].orig[i]) - (A[0].orig[i] - A[N].orig[i])
  );
  exigir(
    Math.abs(media(difEsc) - (oC - oA)) < 1e-9,
    `s${s}: media de diferencias por escenario (${media(difEsc)}) ≠ diferencia de olvidos (${oC - oA})`
  );
  const nAcop = acopPasadas[N].neuronas;
  return {
    s,
    A,
    C,
    olvA,
    olvC,
    oA,
    oC,
    d5: oC - oA,
    difEsc,
    aterrA: A[N].mAterr,
    aterrC: C[N].mAterr,
    poolVivas: nAcop.poolVivas,
    poolHabilitado: nAcop.poolHabilitado,
    totalNeuronas: nAcop.totalNeuronas,
  };
});

const difs = datos.map((x) => x.d5);
const olvAs = datos.map((x) => x.oA);
const olvCs = datos.map((x) => x.oC);

// ---------- t pareada (2 g.l., forma cerrada) ----------
// Para 2 g.l.: F(t) = 1/2 + t / (2·sqrt(2 + t²)), así que p (dos colas) = 1 − |t| / sqrt(2 + t²).
function tPareada(d) {
  exigir(d.length === 3, 'la t pareada con forma cerrada solo vale para n=3 (df=2)');
  const n = d.length;
  const m = media(d);
  const sd = desv(d);
  const t = sd === 0 ? Math.sign(m) * Infinity : m / (sd / Math.sqrt(n));
  const p = Number.isFinite(t) ? 1 - Math.abs(t) / Math.sqrt(2 + t * t) : 0;
  const e = (T_CRIT_975_GL2 * sd) / Math.sqrt(n);
  return { m, sd, t, p, ci: [m - e, m + e] };
}

// ---------- Wilcoxon signed-rank exacto (enumeración de los 2^n signos) ----------
function wilcoxonExacto(d) {
  const n = d.length;
  if (d.some((x) => x === 0)) throw new Error('Wilcoxon: diferencia exactamente 0; no esperado aquí');
  const abs = d.map((x) => Math.abs(x));
  const idx = abs.map((_, i) => i).sort((a, b) => abs[a] - abs[b]);
  const rango = new Array(n);
  let empates = false;
  let i = 0;
  while (i < n) {
    let j = i;
    while (j + 1 < n && abs[idx[j + 1]] === abs[idx[i]]) j++;
    if (j > i) empates = true;
    const r = (i + j) / 2 + 1; // rango medio
    for (let k = i; k <= j; k++) rango[idx[k]] = r;
    i = j + 1;
  }
  let Wmas = 0;
  for (let k = 0; k < n; k++) if (d[k] > 0) Wmas += rango[k];
  const Wmenos = (n * (n + 1)) / 2 - Wmas;
  const mu = (n * (n + 1)) / 4;
  const obsDev = Math.abs(Wmas - mu);
  let cont = 0;
  const total = 2 ** n;
  for (let mask = 0; mask < total; mask++) {
    let W = 0;
    for (let k = 0; k < n; k++) if (mask & (1 << k)) W += rango[k];
    if (Math.abs(W - mu) >= obsDev - 1e-9) cont++;
  }
  return { Wmas, Wmenos, p: cont / total, pMin: 2 / total, empates };
}

// ---------- Bootstrap pareado por escenarios ----------
function bootstrap() {
  const rng = mulberry32(SEMILLA_BOOT);
  const porSemilla = datos.map((x) => {
    const n = x.difEsc.length;
    const dist = new Array(N_BOOT);
    for (let b = 0; b < N_BOOT; b++) {
      let suma = 0;
      for (let j = 0; j < n; j++) suma += x.difEsc[Math.floor(rng() * n)];
      dist[b] = suma / n;
    }
    dist.sort((a, b) => a - b);
    return {
      media: media(x.difEsc),
      ci: [dist[Math.floor(0.025 * N_BOOT)], dist[Math.ceil(0.975 * N_BOOT) - 1]],
    };
  });
  // Combinado: remuestreo estratificado (30 escenarios por semilla) y media de las 3 medias.
  const comb = new Array(N_BOOT);
  for (let b = 0; b < N_BOOT; b++) {
    let suma = 0;
    for (const x of datos) {
      const n = x.difEsc.length;
      let s = 0;
      for (let j = 0; j < n; j++) s += x.difEsc[Math.floor(rng() * n)];
      suma += s / n;
    }
    comb[b] = suma / datos.length;
  }
  comb.sort((a, b) => a - b);
  const combinado = {
    media: media(datos.map((x) => media(x.difEsc))),
    ci: [comb[Math.floor(0.025 * N_BOOT)], comb[Math.ceil(0.975 * N_BOOT) - 1]],
  };
  return { porSemilla, combinado };
}

const tp = tPareada(difs);
const wx = wilcoxonExacto(difs);
const bs = bootstrap();

// ---------- Markdown ----------
const L = [];
const push = (...xs) => L.push(...xs);

push('# Olvido catastrófico en aterrizaje suave (sin replay): tabla con significancia');
push('');
push('Operación experimento-interno · experimento-interno · semillas 0, 1, 2 (modo rápido, 5 pasadas por red).');
push(
  'Generado por `evolutivo/analisis_olvido_aterrizaje.js` (determinista). Reproducir con `tools/node/node.exe evolutivo/analisis_olvido_aterrizaje.js`.'
);
push('');
push(
  '**Definiciones.** R original = % de escenarios de la batería original (30) que mantienen el punto objetivo. Olvido = R_original(P0) − R_original(P5), en puntos porcentuales (pp). Diferencia = olvido del control − olvido del acoplado (positiva = el acoplado olvida menos). Aterrizaje P5 = % de escenarios de aterrizaje (10) con posado suave.'
);
push('');
push(
  '> **Advertencia de potencia:** con n=3 semillas la potencia estadística es baja. Las pruebas pueden no detectar un efecto real, y una p no significativa no demuestra ausencia de efecto. Los p-valores son orientativos.'
);
push('');

push('## 1. Datos por semilla (P0 y P5)');
push('');
push(
  '| Semilla | R orig P0 acoplado | R orig P5 acoplado | Olvido acoplado | R orig P0 control | R orig P5 control | Olvido control | Diferencia (control − acoplado) |'
);
push('|---|---|---|---|---|---|---|---|');
for (const x of datos) {
  push(
    `| ${x.s} | ${f(x.A[0].mOrig)} % | ${f(x.A[N_PASADAS].mOrig)} % | ${f(x.oA)} pp | ${f(x.C[0].mOrig)} % | ${f(x.C[N_PASADAS].mOrig)} % | ${f(x.oC)} pp | ${f(x.d5)} pp |`
  );
}
push('');

push('## 2. Aterrizaje en P5 y crecimiento del pool del acoplado');
push('');
push(
  '| Semilla | R aterrizaje P5 acoplado | R aterrizaje P5 control | Pool vivas P5 (acoplado) | Pool habilitado | Neuronas totales P5 (acoplado) |'
);
push('|---|---|---|---|---|---|');
for (const x of datos) {
  push(`| ${x.s} | ${f(x.aterrA)} % | ${f(x.aterrC)} % | ${x.poolVivas} | ${x.poolHabilitado} | ${x.totalNeuronas} |`);
}
push('');

push('## 3. Olvido por pasada (P1..P5), por semilla, pp');
push('');
push('| Pasada | s0 acoplado | s0 control | s1 acoplado | s1 control | s2 acoplado | s2 control |');
push('|---|---|---|---|---|---|---|');
for (let k = 1; k <= N_PASADAS; k++) {
  const celdas = datos.flatMap((x) => [f(x.olvA[k - 1]), f(x.olvC[k - 1])]);
  push(`| P${k} | ${celdas.join(' | ')} |`);
}
push('');

push('## 4. Media ± desviación típica (n=3)');
push('');
push('| Magnitud | Media ± desv. | Valores s0 / s1 / s2 |');
push('|---|---|---|');
push(`| Olvido acoplado (pp) | ${fPM(olvAs)} | ${olvAs.map((v) => f(v)).join(' / ')} |`);
push(`| Olvido control (pp) | ${fPM(olvCs)} | ${olvCs.map((v) => f(v)).join(' / ')} |`);
push(`| Diferencia control − acoplado (pp) | ${fPM(difs)} | ${difs.map((v) => f(v)).join(' / ')} |`);
push('');
push('La desviación típica es muestral (n−1).');
push('');

push('## 5. Pruebas de significancia (dos colas)');
push('');
push(
  `**t pareada** sobre las diferencias por semilla (2 g.l.): media ${f(tp.m)} pp, t = ${f(tp.t, 3)}, p = ${f(tp.p, 3)}, IC95 % t = [${f(tp.ci[0])}; ${f(tp.ci[1])}] pp.`
);
push('');
push(
  `**Wilcoxon signed-rank exacto** (n=3): W+ = ${wx.Wmas}, W− = ${wx.Wmenos}, p exacto = ${f(wx.p, 3)}. **Con n=3 el p mínimo de dos colas es ${f(wx.pMin, 2)}**, así que este test no puede llegar a significancia.${wx.empates ? ' Hay empates en |diferencias|: el p exacto usa rangos medios y es aproximado.' : ''}`
);
push('');
push(
  '**Bootstrap pareado por escenarios** (batería original, 30 escenarios, 10 000 remuestreos, PRNG de semilla fija). IC95 % del olvido diferencial (control − acoplado):'
);
push('');
push('| Ámbito | Media (pp) | IC95 % bootstrap (pp) | ¿Excluye 0? |');
push('|---|---|---|---|');
bs.porSemilla.forEach((b, i) => {
  const excl = b.ci[0] > 0 || b.ci[1] < 0;
  push(`| Semilla ${SEMILLAS[i]} | ${f(b.media)} | [${f(b.ci[0])}; ${f(b.ci[1])}] | ${excl ? 'sí' : 'no'} |`);
});
const exclC = bs.combinado.ci[0] > 0 || bs.combinado.ci[1] < 0;
push(
  `| Combinado (3 semillas) | ${f(bs.combinado.media)} | [${f(bs.combinado.ci[0])}; ${f(bs.combinado.ci[1])}] | ${exclC ? 'sí' : 'no'} |`
);
push('');
push(
  'El combinado remuestrea los 30 escenarios de cada semilla y promedia las 3 medias. Un IC que excluye 0 solo indica que la diferencia es consistente con los escenarios de esa semilla; no sustituye al análisis con más semillas.'
);
push('');

push('## 6. Conclusión');
push('');
const nMenor = difs.filter((d) => d > 0).length;
push(
  `¿La red acoplada olvida menos que el control? En ${nMenor} de 3 semillas el acoplado olvida menos; la diferencia media es ${f(tp.m)} pp (t pareada p = ${f(tp.p, 3)}). ` +
    (tp.p < 0.05
      ? 'Con n=3 esto es significativo al 5 %, pero la potencia es baja y el resultado debe confirmarse con 5 semillas.'
      : `No es significativo al 5 %: con n=3 no se puede afirmar de forma estadísticamente demostrada que el acoplado olvida menos.`)
);
push('');

push('## 7. Nota de límite (aprendizaje de aterrizaje)');
push('');
const aA = datos.map((x) => x.aterrA);
const aC = datos.map((x) => x.aterrC);
push(
  `El acoplado también aprende menos aterrizaje que el control: R aterrizaje P5 = ${aA.map((v) => f(v)).join(' / ')} % (acoplado) frente a ${aC.map((v) => f(v)).join(' / ')} % (control). Por tanto, el menor olvido observado **no se puede atribuir solo a las leyes de crecimiento**: una red que aprende menos la tarea nueva también tiene menos que olvidar, y el olvido medido es confundible con la capacidad de aprendizaje.`
);
push('');

push('## 8. Pendiente');
push('');
push('La validación con 5 semillas **queda pendiente**. Este resultado usa solo 3 semillas en modo rápido.');
push('');

push('## 9. Verificación frente a resumen.json');
push('');
push(`Discrepancias reales (fuera de cota): ${avisos.length}.`);
if (avisos.length === 0) {
  push(
    'Ninguna. Las cifras (R original P0 y P1..P5, R aterrizaje P5, olvido por pasada y olvido final) coinciden con `resumen.json` de cada semilla dentro de la cota de redondeo.'
  );
} else {
  for (const a of avisos) push(`- ${a}`);
}
push('');
push(
  `Comparaciones con desviación no nula dentro de cota de redondeo: ${notas.length}. Cotas: ${f(COTA_MEDIA, 3)} pp para medias y ${f(COTA_OLVIDO, 2)} pp para olvidos. Causa: \`R_porEscenario\` guarda cada escenario con 2 decimales, mientras que \`resumen.json\` usa el valor de batería y 4 decimales.`
);
push('');
push(`- Máxima desviación dentro de cota: ${f(maxRedondeo.medias, 4)} pp en medias y ${f(maxRedondeo.olvidos, 4)} pp en olvidos.`);
push(`- Detalle línea a línea: ${notas.length} comparaciones; no se listan para no saturar el informe.`);
push('');
push('La media de las diferencias por escenario coincide con la diferencia de olvidos (comprobado en código).');
push('');

fs.writeFileSync(SALIDA, L.join('\n') + '\n', 'utf8');

console.log(`Tabla escrita en ${SALIDA}`);
console.log(`Discrepancias reales: ${avisos.length}; dentro de cota de redondeo: ${notas.length}`);
for (const a of avisos) console.log(' - ' + a);
