@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Please install Node.js 20 or newer.
  pause
  exit /b 1
)
echo UTSC Digital Twin - Campus guides
echo Keep this window open while using the map. Press Ctrl+C when finished.
node.exe tools\serve.mjs 0 --ollama --open
if errorlevel 1 pause
