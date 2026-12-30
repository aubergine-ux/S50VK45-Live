@echo off
cd /d "%~dp0"
title S50VK45-Live
set "PATH=%ProgramFiles%\nodejs;%PATH%"
where node >nul 2>nul
if errorlevel 1 goto nonode
if not exist node_modules call npm install --omit=dev
echo Keep this window open. Close it to stop.
node src\index.js --open %*
pause
exit /b
:nonode
echo Install Node.js from https://nodejs.org first, then run this again.
pause
