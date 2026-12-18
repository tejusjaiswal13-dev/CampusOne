@echo off
setlocal
cd /d "%~dp0"
set VITE_API_URL=/api
set VITE_DEMO_MODE=false
set PORT=3210
set SEED_DEMO=true
set DATABASE_PATH=server/data/faculty-demo.sqlite
set DEMO_PASSWORD=CampusOne-Demo-2026!
call npm run build
if errorlevel 1 (pause & exit /b 1)
echo Open http://localhost:3210 on the laptop.
echo On the phone use http:// followed by the laptop Wi-Fi IPv4 address and :3210
ipconfig | findstr IPv4
call npm run server
pause
