@echo off
"%~dp0..\..\..\tools\node\node.exe" "%~dp0..\..\..\evolutivo\experimento.js" --semilla 3 --salida sem3 > "%~dp0corrida.log" 2>&1
exit /b %ERRORLEVEL%
