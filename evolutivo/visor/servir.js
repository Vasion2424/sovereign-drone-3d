#!/usr/bin/env node
'use strict';
/*
 * servir.js — sirve el proyecto completo en http para que el visor pueda hacer fetch de los JSON.
 * Sin dependencias (solo módulos de Node). Sirve la raíz del proyecto, así las rutas relativas
 * ../../web/, ../../sim/ y ../modelos/ del visor funcionan igual que en la carpeta.
 *
 * Uso (desde la carpeta del proyecto):
 *   tools/node/node.exe evolutivo/visor/servir.js            (puerto 8080)
 *   tools/node/node.exe evolutivo/visor/servir.js 9000       (otro puerto)
 * Después abre:  http://localhost:8080/evolutivo/visor/
 * Para parar: Ctrl+C.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const RAIZ = path.resolve(__dirname, '..', '..');
const PUERTO = parseInt(process.argv[2], 10) || 8080;
const HOST = '127.0.0.1';

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8'
};

function enviar(res, codigo, cuerpo, tipo) {
  res.writeHead(codigo, { 'Content-Type': tipo || 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(cuerpo);
}

const servidor = http.createServer(function (req, res) {
  let ruta;
  try {
    ruta = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch (e) {
    return enviar(res, 400, 'Ruta no válida');
  }
  if (ruta.endsWith('/')) ruta += 'index.html';
  const archivo = path.resolve(RAIZ, '.' + ruta);
  // Impide salir de la raíz del proyecto.
  if (archivo !== RAIZ && !archivo.startsWith(RAIZ + path.sep)) {
    return enviar(res, 403, 'Prohibido');
  }
  fs.stat(archivo, function (err, st) {
    if (err || !st.isFile()) return enviar(res, 404, 'No encontrado: ' + ruta);
    fs.readFile(archivo, function (err2, datos) {
      if (err2) return enviar(res, 500, 'Error al leer: ' + err2.message);
      const tipo = TIPOS[path.extname(archivo).toLowerCase()] || 'application/octet-stream';
      enviar(res, 200, datos, tipo);
    });
  });
});

servidor.on('error', function (e) {
  console.error('servir.js: no se pudo abrir el puerto ' + PUERTO + ': ' + e.message);
  process.exit(1);
});

servidor.listen(PUERTO, HOST, function () {
  console.log('servir.js: raíz ' + RAIZ);
  console.log('Visor en: http://localhost:' + PUERTO + '/evolutivo/visor/');
  console.log('Ctrl+C para parar.');
});

module.exports = servidor;
