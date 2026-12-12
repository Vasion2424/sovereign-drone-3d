@echo off
"%~dp0..\..\..\tools\node\node.exe" "%~dp0..\..\..\evolutivo\experimento.js" --degradacion --semilla 1 --salida deg1 > "%~dp0corrida.log" 2>&1
exit /b %ERRORLEVEL%
