/*
 * puente.js — adaptador de nombres de navegador para el visor (no modifica ningún módulo).
 *
 * Problema: fisica_ext.js (UMD) en el navegador publica window.DronFisica, pero escenarios_ext.js busca
 * window.DronFisicaExt. Sin este puente, escenarios_ext.js falla al cargar con:
 *   TypeError: Cannot read properties of undefined (reading 'CONST')
 * Este archivo apunta DronFisicaExt a la misma API. Debe cargarse DESPUÉS de fisica_ext.js y ANTES de
 * escenarios_ext.js. Los módulos de evolutivo/ no se tocan.
 */
(function () {
  'use strict';
  if (typeof window === 'undefined') return;
  if (!window.DronFisicaExt && window.DronFisica) {
    window.DronFisicaExt = window.DronFisica;
  }
})();
