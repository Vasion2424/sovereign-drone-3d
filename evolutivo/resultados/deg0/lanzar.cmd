@echo off
"%~dp0..\..\..\tools\node\node.exe" "%~dp0..\..\..\evolutivo\experimento.js" --degradacion --salida deg0 > "%~dp0corrida.log" 2>&1
exit /b %ERRORLEVEL%
