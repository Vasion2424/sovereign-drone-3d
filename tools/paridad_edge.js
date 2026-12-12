// Abre index.html con file:// en Edge headless (CDP), recoge consola, pulsa "Verificar paridad",
// mide FPS y guarda captura. Uso: node tools/paridad_edge.js [--edge RUTA_msedge.exe]
//   Sin --edge se usa la variable de entorno EDGE_PATH; si tampoco existe, la ruta por defecto de Edge.
const { spawn } = require('child_process'); const fs = require('fs'), path = require('path');
const raiz = path.join(__dirname, '..');
function arg(nombre, def) {
  const i = process.argv.indexOf(nombre);
  return (i >= 0 && process.argv[i + 1]) ? process.argv[i + 1] : def;
}
const EDGE = arg('--edge', process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe');
const url = require('url').pathToFileURL(path.join(raiz, 'index.html')).href;
const port = 9333, perfil = path.join(require('os').tmpdir(), 'edge_dron_perfil');
const proc = spawn(EDGE, ['--headless=new', '--disable-gpu-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', `--remote-debugging-port=${port}`, `--user-data-dir=${perfil}`, '--window-size=1280,800', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  let tabs;
  for (let i = 0; i < 50; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (tabs.length) break; } catch (e) {} await sleep(300); }
  const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = {}; const log = [];
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend[i] = res; ws.send(JSON.stringify({ id: i, method, params })); });
  ws.onmessage = (m) => { const d = JSON.parse(m.data);
    if (d.id && pend[d.id]) pend[d.id](d.result || d.error);
    else if (d.method === 'Runtime.consoleAPICalled') log.push(`[console.${d.params.type}] ` + d.params.args.map((a) => a.value ?? a.description).join(' '));
    else if (d.method === 'Runtime.exceptionThrown') log.push('[EXCEPCION] ' + JSON.stringify(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text));
    else if (d.method === 'Log.entryAdded') log.push(`[log.${d.params.entry.level}] ${d.params.entry.text} ${d.params.entry.url || ''}`); };
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  await sleep(4000);
  const ev = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.value;
  const info = {};
  info.url = await ev('location.href');
  info.modo = await ev('document.getElementById("modo").value');
  info.three = await ev('typeof THREE !== "undefined" ? THREE.REVISION : "NO"');
  info.hud0 = await ev('document.getElementById("h-tiempo").textContent + " | " + document.getElementById("h-dist").textContent + " | " + document.getElementById("h-pct").textContent');
  await sleep(6000);
  info.hud1 = await ev('document.getElementById("h-tiempo").textContent + " | " + document.getElementById("h-dist").textContent + " | " + document.getElementById("h-pct").textContent + " | " + document.getElementById("h-estado").textContent');
  info.avisos = await ev('document.getElementById("aviso-general").textContent + "|" + document.getElementById("aviso-escena").textContent + "|hidden=" + document.getElementById("aviso-escena").hidden');
  info.fps = await ev('new Promise(r=>{let n=0,t0=performance.now();function f(){n++;if(performance.now()-t0>=3000)r(n/((performance.now()-t0)/1000));else requestAnimationFrame(f)}requestAnimationFrame(f)})');
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(raiz, 'docs/captura_red.png'), Buffer.from(shot.data, 'base64'));
  await ev('document.getElementById("paridad").click()'); await sleep(2000);
  const msg = await ev('document.getElementById("paridad-msg").textContent');
  const filas = await ev('Array.from(document.querySelectorAll("#paridad-cuerpo tr")).map(tr=>Array.from(tr.children).map(td=>td.textContent).join(" ; "))');
  const casos = await ev('window.PARIDAD_REF.casos.length');
  const ok = filas.filter((f) => f.endsWith('; OK')).length;
  const out = [`URL: ${info.url}`, `Navegador: Edge headless (CDP), ${await ev('navigator.userAgent')}`, `three.js REVISION: ${info.three}`, `Modo inicial: ${info.modo}`, `HUD t0: ${info.hud0}`, `HUD +6 s: ${info.hud1}`, `Avisos: ${info.avisos}`, `FPS aprox (rAF, 3 s, render por software SwiftShader): ${info.fps.toFixed(1)}`, '', '--- Consola ---', ...(log.length ? log : ['(sin mensajes de consola, ni errores ni excepciones)']), '', '--- Paridad ---', `Mensaje: ${msg}`, 'caso ; huella esperada ; huella obtenida ; resultado', ...filas, `RESULTADO: ${ok}/${casos} OK`];
  fs.writeFileSync(path.join(raiz, 'resultados/paridad_navegador.txt'), out.join('\n') + '\n');
  console.log(out.join('\n'));
  ws.close(); proc.kill();
  process.exit(0);
})();
