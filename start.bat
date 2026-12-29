@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Rang De needs Node.js. Install it from https://nodejs.org and run start.bat again.
  pause
  exit /b 1
)
start "Rang De" /min node "%~dp0server\serve.js"
echo Starting Rang De. Your browser will open in a moment.
echo Run stop.bat when you are done.
