@echo off
cd /d "%~dp0"
if not exist dist-android.local\index.html (
  echo Build the presentation first using docs\guides\PRESENTATION.md
  pause
  exit /b 1
)
echo Open http://127.0.0.1:3270 in Edge on this laptop. Press Ctrl+C to stop.
node -e "require('express')().use(require('express').static('dist-android.local')).listen(3270,'127.0.0.1')"
if errorlevel 1 pause
