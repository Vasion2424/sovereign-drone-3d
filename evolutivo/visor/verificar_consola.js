#!/usr/bin/env node
'use strict';
/*
 * verificar_consola.js — abre el visor en Chrome headless y comprueba:
 *   · que no hay errores de consola ni excepciones no capturadas;
 *   · que la comprobación de R (en pantalla) coincide con el JSON en cada pasada P0..P4;
 *   · que, en reproducción, los tres drones avanzan y el mapa de calor se llena;
 *   · una captura de pantalla (visor/evidencia_visor.png) y un informe (visor/evidencia_headless.json).
 *
 * Requiere Chrome o Edge instalados. Usa el protocolo DevTools (WebSocket de Node 22), sin dependencias.
 * Uso (desde la carpeta del proyecto):
 *   tools/node/node.exe evolutivo/visor/verificar_consola.js [--chrome "ruta\chrome.exe"] [--puerto 8765]
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const VISOR = __dirname;
const EVO = path.resolve(VISOR, '..');
const RAIZ = path.resolve(EVO, '..');

function arg(nombre, def) {
  const i = process.argv.indexOf(nombre);
  return (i >= 0 && process.argv[i + 1]) ? process.argv[i + 1] : def;
}

const CANDIDATOS_CHROME = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
];
const CHROME = arg('--chrome', CANDIDATOS_CHROME.find(p => fs.existsSync(p)));
const PUERTO_WEB = parseInt(arg('--puerto', '8765'), 10);
const PUERTO_DBG = 9333 + Math.floor(Math.random() * 500);
const PAUSA_MS = 3000;
const TIMEOUT_MS = 240000;

if (!CHROME) {
  console.error('No se encontró Chrome ni Edge. Pasa la ruta con --chrome.');
  process.exit(2);
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function httpJSON(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let d = '';
      res.on('data', c => { d += c; });
      res.on('end', () => { try { resolve(JSON.parse(d)); } catch (e) { reject(e); } });
    }).on('error', reject);
  });
}

async function esperar(fn, ms, etiqueta) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try {
      const v = await fn();
      if (v) return v;
    } catch (e) { /* reintenta */ }
    await sleep(250);
  }
  throw new Error('tiempo agotado esperando: ' + etiqueta);
}

async function main() {
  const informe = {
    fecha: new Date().toISOString(),
    chrome: CHROME,
    url: null,
    errores: [],
    advertencias: [],
    excepciones: [],
    comprobacionesR: {},
    reproduccion: {},
    avisosEnPantalla: [],
    capturas: []
  };

  // 1) Servidor del proyecto (proceso aparte, para no bloquear este script).
  const servidor = spawn(process.execPath, [path.join(VISOR, 'servir.js'), String(PUERTO_WEB)], {
    cwd: RAIZ, stdio: ['ignore', 'pipe', 'pipe']
  });
  let serverLog = '';
  servidor.stdout.on('data', d => { serverLog += d; });
  servidor.stderr.on('data', d => { serverLog += d; });

  // 2) Chrome headless con depuración remota y perfil temporal (fuera del proyecto).
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'visor-chrome-'));
  const chrome = spawn(CHROME, [
    '--headless=new',
    '--disable-gpu-sandbox',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--no-first-run',
    '--no-default-browser-check',
    '--window-size=1500,1100',
    '--remote-debugging-port=' + PUERTO_DBG,
    '--user-data-dir=' + perfil,
    'about:blank'
  ], { stdio: 'ignore' });

  let ws = null;
  const limpiar = async () => {
    try { if (ws) ws.close(); } catch (e) { /* ignorar */ }
    try { chrome.kill(); } catch (e) { /* ignorar */ }
    try { servidor.kill(); } catch (e) { /* ignorar */ }
    await sleep(800);
    try { fs.rmSync(perfil, { recursive: true, force: true }); } catch (e) { /* ignorar */ }
  };

  try {
    await esperar(() => new Promise((res, rej) => {
      http.get('http://127.0.0.1:' + PUERTO_WEB + '/evolutivo/visor/', (r) => { r.resume(); res(r.statusCode === 200); }).on('error', rej);
    }), 15000, 'servidor web');
    const versiones = await esperar(() => httpJSON('http://127.0.0.1:' + PUERTO_DBG + '/json/version'), 20000, 'Chrome DevTools');
    void versiones;
    const paginas = await esperar(() => httpJSON('http://127.0.0.1:' + PUERTO_DBG + '/json/list').then(l => l.find(p => p.type === 'page')), 10000, 'pestaña');
    ws = new WebSocket(paginas.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

    let id = 0;
    const pendientes = new Map();
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pendientes.has(msg.id)) {
        const { res, rej } = pendientes.get(msg.id);
        pendientes.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message)); else res(msg.result);
        return;
      }
      if (msg.method === 'Runtime.consoleAPICalled') {
        const texto = msg.params.args.map(a => a.value !== undefined ? String(a.value) : (a.description || a.type)).join(' ');
        if (msg.params.type === 'error') informe.errores.push('console.error: ' + texto);
        else if (msg.params.type === 'warning') informe.advertencias.push('console.warn: ' + texto);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params.exceptionDetails;
        const texto = (d.exception && d.exception.description) || d.text;
        informe.excepciones.push(texto + ' (línea ' + d.lineNumber + ', ' + (d.url || 'sin url') + ')');
      } else if (msg.method === 'Log.entryAdded') {
        const e = msg.params.entry;
        if (e.level === 'error') informe.errores.push('log: ' + e.text + ' ' + (e.url || ''));
        else if (e.level === 'warning') informe.advertencias.push('log: ' + e.text + ' ' + (e.url || ''));
      }
    };
    const cmd = (method, params) => new Promise((res, rej) => {
      const i = ++id;
      pendientes.set(i, { res, rej });
      ws.send(JSON.stringify({ id: i, method, params: params || {} }));
    });
    const evaluar = async (expr) => {
      const r = await cmd('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + JSON.stringify(r.exceptionDetails.exception && r.exceptionDetails.exception.description));
      return r.result.value;
    };

    await cmd('Runtime.enable');
    await cmd('Log.enable');
    await cmd('Page.enable');
    await cmd('Emulation.setDeviceMetricsOverride', { width: 1500, height: 1100, deviceScaleFactor: 1, mobile: false });

    const url = 'http://127.0.0.1:' + PUERTO_WEB + '/evolutivo/visor/';
    informe.url = url;
    await cmd('Page.navigate', { url: url });

    // Espera a la primera comprobación (P4 por defecto).
    const veredictoTexto = () => evaluar("document.querySelector('#veredicto').textContent");
    const esperarVeredicto = (k) => esperar(async () => {
      const t = await veredictoTexto();
      const clase = await evaluar("document.querySelector('#veredicto').className");
      const tiene = t && (t.startsWith('OK') || t.startsWith('FALLO') || t.startsWith('No se pudo'));
      return tiene && (k === undefined || clase) ? t : null;
    }, TIMEOUT_MS, 'veredicto P' + k);

    const primero = await esperarVeredicto();
    const titulo = await evaluar("document.title");
    informe.titulo = titulo;
    informe.avisoInicial = await evaluar("(function(){var a=document.querySelector('#aviso');return a.hidden?null:a.textContent})()");

    // Comprobación de R para cada pasada, cambiando el selector y pulsando el botón.
    for (const k of [4, 0, 1, 2, 3]) {
      await evaluar(`(function(){var s=document.querySelector('#pasada');s.value='${k}';s.dispatchEvent(new Event('change'));})()`);
      // El cambio lanza verificar() automáticamente; espera a que el veredicto corresponda a esta pasada.
      await esperar(() => evaluar("document.querySelector('#veredicto').textContent.indexOf('P" + k + ":') >= 0 ? true : false"), TIMEOUT_MS, 'veredicto P' + k);
      const v = await evaluar("document.querySelector('#veredicto').textContent");
      const filas = await evaluar("Array.from(document.querySelectorAll('#tabla-verif-cuerpo tr')).map(function(tr){return Array.from(tr.children).map(function(td){return td.textContent})})");
      const nota = await evaluar("document.querySelector('#nota-discrepancias').textContent");
      informe.comprobacionesR['P' + k] = { veredicto: v, filas: filas, nota: nota };
    }
    void primero;

    // Vuelve a P4 para la reproducción.
    await evaluar(`(function(){var s=document.querySelector('#pasada');s.value='4';s.dispatchEvent(new Event('change'));})()`);
    await esperar(() => evaluar("document.querySelector('#veredicto').textContent.indexOf('P4:') >= 0"), TIMEOUT_MS, 'veredicto P4');

    // Batería C (sensores), escenario 1, reproducción x2 durante unos segundos.
    await evaluar(`(function(){var s=document.querySelector('#bateria');s.value='C';s.dispatchEvent(new Event('change'));})()`);
    await sleep(300);
    await evaluar(`(function(){var b=document.querySelector('.velocidad button[data-vel="2"]');b.click();})()`);
    await evaluar(`document.querySelector('#reproducir').click()`);
    const leerDrones = () => evaluar(`(function(){
      var out={};
      ['original','acoplado','control'].forEach(function(m){
        var art=document.querySelector('.dron-panel[data-modelo="'+m+'"]');
        var c=function(n){return art.querySelector('[data-campo="'+n+'"]').textContent};
        out[m]={distancia:c('distancia'),accion:c('accion'),pct:c('pct'),estado:c('estado')};
      });
      var celdas=document.querySelector('[data-celdas="acoplado"]').children;
      var conColor=0; for(var i=0;i<celdas.length;i++){ if(celdas[i].style.background) conColor++; }
      out.celdasAcoplado={total:celdas.length,conColor:conColor};
      out.poolHab=document.querySelector('#pool-hab').textContent;
      return out;})()`);
    const t1 = await leerDrones();
    await sleep(PAUSA_MS);
    const t2 = await leerDrones();
    await evaluar(`document.querySelector('#reproducir').click()`);
    informe.reproduccion = { bateria: 'C', escenario: 1, velocidad: 'x2', tras0s: t1, tras3s: t2 };

    // Avisos en pantalla (WebGL, módulos).
    informe.avisosEnPantalla = await evaluar("Array.from(document.querySelectorAll('.escena-dron, #aviso')).map(function(e){return e.textContent.trim()}).filter(function(t){return t.length>0})");

    // Captura de pantalla.
    const captura = await cmd('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    const rutaPng = path.join(VISOR, 'evidencia_visor.png');
    fs.writeFileSync(rutaPng, Buffer.from(captura.data, 'base64'));
    informe.capturas.push(path.relative(RAIZ, rutaPng));

    // Resultado global.
    const todosOk = Object.keys(informe.comprobacionesR).every(k => /^OK/.test(informe.comprobacionesR[k].veredicto));
    informe.errores = informe.errores.filter(e => e.length > 0);
    informe.resultado = {
      sinErroresConsola: informe.errores.length === 0,
      sinExcepciones: informe.excepciones.length === 0,
      comprobacionR: todosOk ? 'OK en P0..P4' : 'FALLO',
      dronesAvanzan: t1.original.distancia !== t2.original.distancia || t1.control.distancia !== t2.control.distancia,
      mapaLleno: t2.celdasAcoplado.conColor > 0
    };
  } catch (e) {
    informe.fallo = e.message;
  } finally {
    informe.servidorLog = serverLog.slice(0, 2000);
    const rutaJson = path.join(VISOR, 'evidencia_headless.json');
    fs.writeFileSync(rutaJson, JSON.stringify(informe, null, 2) + '\n', 'utf8');
    console.log(JSON.stringify(informe.resultado || { fallo: informe.fallo }, null, 2));
    console.log('Informe: ' + path.relative(RAIZ, rutaJson));
    await limpiar();
  }
  const r = informe.resultado;
  const ok = r && r.sinErroresConsola && r.sinExcepciones && r.comprobacionR === 'OK en P0..P4' && r.dronesAvanzan && r.mapaLleno;
  process.exitCode = ok ? 0 : 1;
}

main();
