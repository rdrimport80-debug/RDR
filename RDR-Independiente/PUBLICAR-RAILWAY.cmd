@echo off
setlocal
cd /d "%~dp0"
echo RDR Bolivia - Publicar el programa en tu servicio rdr de Railway
echo Crea el proyecto, el servicio rdr, el volumen /data y RDR_SETUP_KEY antes de continuar.
echo Se usara la herramienta oficial de Railway. Tu plan puede generar cargos.
echo Los datos de la prueba local no se suben.
choice /c SN /n /m "Continuar con el inicio de sesion [S/N]? "
if errorlevel 2 exit /b
where npm >nul 2>nul || goto error
where railway >nul 2>nul
if errorlevel 1 (
 echo Instalando Railway CLI desde npm...
 call npm install -g @railway/cli || goto error
)
call railway login || goto error
echo Elige tu proyecto de RDR y el entorno production.
call railway link || goto error
call railway status || goto error
echo Confirma que ves tu proyecto correcto y que el servicio se llama rdr.
choice /c SN /n /m "Subir el programa a rdr ahora [S/N]? "
if errorlevel 2 exit /b
call railway up --service rdr || goto error
echo Revisa el servicio en Railway y abre tu dominio seguido de /admin.
pause
exit /b
:error
echo No se pudo terminar la operacion. Revisa el mensaje anterior y la guia.
pause
exit /b 1
