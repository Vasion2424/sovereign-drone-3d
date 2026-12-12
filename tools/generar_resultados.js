// Genera resultados/resultados.json (30 escenarios x 3 controladores) usando sim/bateria.js tal cual.
// Uso: tools/node/node.exe tools/generar_resultados.js
const fs = require('fs'), path = require('path');
const raiz = path.join(__dirname, '..');
const B = require(path.join(raiz, 'sim/bateria.js'));
const C = require(path.join(raiz, 'sim/controladores.js'));
const R = require(path.join(raiz, 'sim/red.js'));
const modelo = JSON.parse(fs.readFileSync(path.join(raiz, 'modelo/red.json'), 'utf8'));
const red = R.crearControlador(modelo);
const ctrls = {
  red: (s) => red.decidir(s),
  sinControl: (s) => C.sinControl.decidir(s),
  pd: (s) => C.pdDiscreto.decidir(s),
};
const r2 = (x) => Math.round(x * 100) / 100;
const out = { objetivo: 'P=(0,10 m), radio 1,5 m, 60 s', controladores: {} };
for (const [nombre, dec] of Object.entries(ctrls)) {
  const ctl = nombre === 'red' ? { decidir: dec } : null;
  const filas = B.ESCENARIOS.map((esc) => {
    const r = B.correrEpisodio(esc, dec, { trayectoria: true });
    const fallo = r.choque || r.fuera;
    const last = r.trayectoria.length ? r.trayectoria[r.trayectoria.length - 1][0] : 0;
    return {
      id: String(esc.id), tipo: esc.grupo, pctDentro: r2(r.pct),
      choque: !!r.choque, salida: !!r.fuera,
      tiempoFallo_s: fallo ? r2(last + 0.1) : null,
    };
  });
  const p = filas.map((f) => f.pctDentro);
  out.controladores[nombre] = {
    promedio: r2(p.reduce((a, b) => a + b, 0) / p.length),
    minimo: Math.min(...p),
    choques: filas.filter((f) => f.choque).length,
    salidas: filas.filter((f) => f.salida && !f.choque).length,
    escenarios: filas,
  };
}
const c = out.controladores;
out.cocienteRedSobreSinControl = r2(c.red.promedio / c.sinControl.promedio);
fs.writeFileSync(path.join(raiz, 'resultados/resultados.json'), JSON.stringify(out, null, 2) + '\n');
console.log(JSON.stringify({ red: [c.red.promedio, c.red.minimo, c.red.choques], sin: [c.sinControl.promedio, c.sinControl.minimo, c.sinControl.choques, c.sinControl.salidas], pd: [c.pd.promedio, c.pd.minimo, c.pd.choques], cociente: out.cocienteRedSobreSinControl }));
