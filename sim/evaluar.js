'use strict';
// CLI de evaluación del dron.
// Uso: node sim/evaluar.js [--ctrl sinControl|pd|red] [--json ruta]
// Por defecto: --ctrl pd.
//
// Depende de sim/bateria.js (ESCENARIOS, correrEpisodio) y de
// sim/controladores.js (sinControl, pdDiscreto). Para --ctrl red usa
// modelo/red.json y sim/red.js (aún por escribir).

const fs = require('fs');
const path = require('path');

const RUTA_MODELO = path.join(__dirname, '..', 'modelo', 'red.json');

function r2(x) {
  return Math.round(x * 100) / 100;
}

function media(xs) {
  if (xs.length === 0) return 0;
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

function leerArgs(argv) {
  const opts = { ctrl: 'pd', json: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--ctrl') {
      opts.ctrl = argv[++i];
    } else if (a === '--json') {
      opts.json = argv[++i];
      if (!opts.json) throw new Error('--json necesita una ruta');
    } else {
      throw new Error(`argumento desconocido: ${a}`);
    }
  }
  if (!['sinControl', 'pd', 'red'].includes(opts.ctrl)) {
    throw new Error(`--ctrl debe ser sinControl, pd o red (recibido: ${opts.ctrl})`);
  }
  return opts;
}

function cargarLocal(nombre) {
  try {
    return require(path.join(__dirname, nombre));
  } catch (e) {
    throw new Error(`no se pudo cargar sim/${nombre}: ${e.message}`);
  }
}

// Corre todos los escenarios de la batería con una función decidir(sim).
function ejecutar(bateria, decidir) {
  return bateria.ESCENARIOS.map((esc) => {
    const r = bateria.correrEpisodio(esc, decidir);
    const dist = r.distMedia ?? r.distanciaMedia ?? r.distancia ?? null;
    return {
      id: String(esc.id ?? esc.nombre ?? '?'),
      grupo: String(esc.grupo ?? '-'),
      pct: r2(Number(r.pct)),
      choque: Boolean(r.choque),
      distMedia: dist === null ? null : r2(Number(dist)),
    };
  });
}

function agregar(filas) {
  const grupos = {};
  for (const f of filas) {
    (grupos[f.grupo] = grupos[f.grupo] || []).push(f.pct);
  }
  const porGrupo = {};
  for (const g of Object.keys(grupos).sort()) {
    porGrupo[g] = r2(media(grupos[g]));
  }
  return {
    promedio: r2(media(filas.map((f) => f.pct))),
    minimo: filas.length ? r2(Math.min(...filas.map((f) => f.pct))) : 0,
    choques: filas.filter((f) => f.choque).length,
    porGrupo,
  };
}

function aprueba(ok) {
  return ok ? 'APRUEBA' : 'NO';
}

// Criterio del PLAN. Para sinControl y pd solo se aplica (c) sobre sinControl.
// Con red se aplican (a), (b) y (c). El punto (d) no se evalúa aquí.
function evaluarCriterio(ctrl, resumen, sinCtrl, red) {
  const lineas = [];
  if (ctrl !== 'red') {
    const ok = sinCtrl.promedio <= 25;
    lineas.push({
      punto: '(c)',
      texto: `sinControl ≤25 % de promedio (sinControl = ${sinCtrl.promedio} %)`,
      ok,
    });
    return lineas;
  }
  const okA = resumen.promedio >= 80 && resumen.minimo >= 60;
  lineas.push({
    punto: '(a)',
    texto: `promedio ≥80 % y mínimo ≥60 % (promedio = ${resumen.promedio} %, mínimo = ${resumen.minimo} %)`,
    ok: okA,
  });
  lineas.push({
    punto: '(b)',
    texto: `0 choques (choques = ${resumen.choques})`,
    ok: resumen.choques === 0,
  });
  const okC = sinCtrl.promedio <= 25 && resumen.promedio >= 3 * sinCtrl.promedio;
  lineas.push({
    punto: '(c)',
    texto: `sinControl ≤25 % y red ≥3× sinControl (sinControl = ${sinCtrl.promedio} %, red = ${resumen.promedio} %)`,
    ok: okC,
  });
  return lineas;
}

function imprimirTabla(ctrl, filas, resumen) {
  console.log(`Controlador: ${ctrl}`);
  console.log('');
  const cab = ['id', 'grupo', '% dentro', 'choque', 'dist.media'];
  const cuerpo = filas.map((f) => [
    f.id,
    f.grupo,
    `${f.pct} %`,
    f.choque ? 'sí' : 'no',
    f.distMedia === null ? '-' : String(f.distMedia),
  ]);
  const anchos = cab.map((c, i) =>
    Math.max(c.length, ...cuerpo.map((fila) => fila[i].length))
  );
  const linea = (fila) => fila.map((c, i) => c.padEnd(anchos[i])).join('  ');
  console.log(linea(cab));
  console.log(anchos.map((w) => '-'.repeat(w)).join('  '));
  for (const fila of cuerpo) console.log(linea(fila));
  console.log('');
  console.log(`Promedio total: ${resumen.promedio} %   Mínimo: ${resumen.minimo} %   Choques: ${resumen.choques}`);
  console.log('Promedio por grupo:');
  for (const [g, v] of Object.entries(resumen.porGrupo)) {
    console.log(`  ${g}: ${v} %`);
  }
}

// Carga el modelo y construye decidir(sim) para la red. Todo protegido.
function construirDecididorRed() {
  if (!fs.existsSync(RUTA_MODELO)) {
    console.error('modelo/red.json no existe: entrena primero con sim/entrenar.js');
    process.exit(2);
  }
  let modelo;
  try {
    modelo = JSON.parse(fs.readFileSync(RUTA_MODELO, 'utf8'));
  } catch (e) {
    console.error(`modelo/red.json no se pudo leer: ${e.message}`);
    process.exit(2);
  }
  let red;
  try {
    red = require(path.join(__dirname, 'red.js'));
  } catch (e) {
    console.error(`sim/red.js no disponible todavía: ${e.message}`);
    process.exit(2);
  }
  // Interfaz esperada (por definir con quien escriba red.js):
  //   decidir(modelo, obs) -> 'mantener'|'subir'|'bajar'|'izquierda'|'derecha'
  //   o bien crearControlador(modelo) -> { decidir(sim) }
  try {
    if (typeof red.crearControlador === 'function') {
      const c = red.crearControlador(modelo);
      return (sim) => c.decidir(sim);
    }
    if (typeof red.decidir === 'function') {
      return (sim) => red.decidir(modelo, sim.observar());
    }
    throw new Error('red.js no exporta crearControlador(modelo) ni decidir(modelo, obs)');
  } catch (e) {
    console.error(`no se pudo usar sim/red.js: ${e.message}`);
    process.exit(2);
  }
}

function main() {
  const opts = leerArgs(process.argv.slice(2));
  const bateria = cargarLocal('bateria.js');
  const controladores = cargarLocal('controladores.js');

  // sinControl siempre se calcula: el punto (c) lo necesita.
  const filasSin = ejecutar(bateria, (s) => controladores.sinControl.decidir(s));
  const sinCtrl = agregar(filasSin);

  let decidir;
  if (opts.ctrl === 'sinControl') {
    decidir = (s) => controladores.sinControl.decidir(s);
  } else if (opts.ctrl === 'pd') {
    decidir = (s) => controladores.pdDiscreto.decidir(s);
  } else {
    decidir = construirDecididorRed();
  }

  const filas = opts.ctrl === 'sinControl' ? filasSin : ejecutar(bateria, decidir);
  const resumen = agregar(filas);
  const criterio = evaluarCriterio(opts.ctrl, resumen, sinCtrl, null);

  imprimirTabla(opts.ctrl, filas, resumen);
  console.log('');
  console.log('Criterio del PLAN:');
  for (const c of criterio) {
    console.log(`  ${c.punto} ${c.texto}: ${aprueba(c.ok)}`);
  }

  if (opts.json) {
    const salida = {
      controlador: opts.ctrl,
      promedio: resumen.promedio,
      minimo: resumen.minimo,
      choques: resumen.choques,
      porGrupo: resumen.porGrupo,
      escenarios: filas,
    };
    const destino = path.resolve(opts.json);
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.writeFileSync(destino, JSON.stringify(salida, null, 2) + '\n', 'utf8');
    console.log('');
    console.log(`JSON escrito en ${opts.json}`);
  }
}

try {
  main();
} catch (e) {
  console.error(`error: ${e.message}`);
  process.exitCode = 1;
}
