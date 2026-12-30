@echo off
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Node.js is required to run the local preview.
  pause
  exit /b 1
)
node.exe play-preview.mjs --open
if errorlevel 1 pause
