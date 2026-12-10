@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"
title Static File Server
rem Keep console output UTF-8 so Node.js Chinese messages display correctly
chcp 65001 >nul

echo ============================================================
echo   Start static file server only
echo ============================================================
echo.

rem ---------- check node ----------
where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js not found. Install Node.js 14+ from https://nodejs.org/
  echo         then put node.exe in PATH, or contact IT.
  pause
  exit /b 1
)
node -v

rem ---------- fullscreen browser (optional) ----------
rem Auto-detect covers C/D/E... common Chrome/Edge folders + registry.
rem If your Chrome is in a custom folder and is NOT auto-detected, uncomment
rem the line below and set the full path to chrome.exe (Chrome is preferred):
rem   set "CHROME_PATH=D:\Program Files\Google\Chrome\Application\chrome.exe"
rem   set "EDGE_PATH=D:\Program Files\Microsoft\Edge\Application\msedge.exe"

rem ---------- file server ----------
echo Starting file server (base port 8080, auto-fallback if busy) ...
echo [%date% %time%] starting file server on 8080 >> scripts\run_log.txt
node scripts\server.cjs 8080
pause
