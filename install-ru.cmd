@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Не найден Node.js. Установите его с https://nodejs.org и запустите снова.
  pause
  exit /b 1
)
node reapply.js %*
if errorlevel 1 goto end
node autostart.js %*
:end
echo.
pause
