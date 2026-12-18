@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || goto sin_node
node -e "const v=process.versions.node.split('.').map(Number);process.exit(v[0]>24 || (v[0]===24 && v[1]>=13)?0:1)" || goto sin_node
echo RDR Bolivia - Prueba en esta computadora.
echo Para cerrar la tienda local presiona Ctrl+C.
node server.mjs --abrir
pause
exit /b
:sin_node
echo Instala Node.js 24 LTS, version 24.13 o superior, y vuelve a abrir INICIAR.cmd.
echo https://nodejs.org/es/download
pause
