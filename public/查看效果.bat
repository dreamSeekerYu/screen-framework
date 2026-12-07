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

rem ---------- file server ----------
echo Starting file server on port 8080 ...
echo [%date% %time%] starting file server on 8080 >> run_log.txt
node server.cjs 8080
pause
