@echo off
setlocal
cd /d "%~dp0"
echo RDR - Clave secreta de instalacion para RDR_SETUP_KEY en Railway.
echo Guardala en privado. No la envies por chat ni la uses como contrasena.
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
pause
