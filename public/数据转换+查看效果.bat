@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"
title Excel To JSON And File Server
rem Keep console output UTF-8 so Node.js Chinese messages display correctly
chcp 65001 >nul

echo ============================================================
echo   Step 1. Pull xlsx from shared folder  -^>  excal\
echo   Step 2. Convert to JSON (data\) + extract images (img\)
echo   Step 3. Pull PPT from shared folder   -^>  ppt\
echo           Export each slide to ppt\^<name^\>\*.png + data\ppt清单.json
echo   Step 4. Start local file server for LAN access
echo.
echo   ** SETUP: edit the SHARE= line below once **
echo ============================================================
echo.

rem ============ CONFIG ============
rem SHARE = source folder (any path, subfolders are scanned too)
rem         or a single .xlsx/.xlsm file path
rem   set "SHARE=\\FILESERVER\public\reports"
rem   set "SHARE=D:\work\excels"
set "SHARE=D:\代码\screen-framework\excal 转换 json"
rem ============ /CONFIG ============

rem You can also pass the share path as argument (overrides SHARE above):
rem   ExcelToJSON-server.bat "\\FILESERVER\public\reports"
rem NOTE: only overrides when an argument is actually given
if not "%~1"=="" set "SHARE=%~1"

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

rem ---------- [1/4] pull xlsx from shared folder ----------
rem NOTE: SHARE is only expanded with delayed expansion !SHARE! so that
rem       paths containing ) or & can never break the script parsing.
rem All key events are appended to scripts\run_log.txt for troubleshooting.
echo [%date% %time%] ==== run start, SHARE=!SHARE! ==== >> scripts\run_log.txt
set "MODE="
if defined SHARE (
  set "EXT5=!SHARE:~-5!"
  if /i "!EXT5!"==".xlsx" set "MODE=file"
  if /i "!EXT5!"==".xlsm" set "MODE=file"
  if not defined MODE set "MODE=folder"
)

if not defined SHARE (
  echo [1/4] SHARE is empty - skip pulling. Using existing excal folder.
  echo [%date% %time%] SHARE empty, skip pulling >> scripts\run_log.txt
  goto pulldone
)

echo [1/4] Pulling xlsx from: !SHARE!
rem 逐文件实时拉取：每复制一个立即打印一行，不集中罗列（脚本内部清空 excal）
node scripts\pullFiles.cjs "!SHARE!" excal xlsx,xlsm
if errorlevel 2 (
  echo [ERROR] Excel pull had failures. Check messages above.
  echo [%date% %time%] ERROR excel pull failed, code=!errorlevel! SHARE=!SHARE! >> scripts\run_log.txt
  pause
  exit /b 1
)
echo [%date% %time%] excel pull OK, code=!errorlevel! >> scripts\run_log.txt

:pulldone
echo.

rem ---------- [2/4] convert ----------
echo [2/4] Converting Excel to JSON + extracting images ...
rem .cjs extension: force CommonJS mode, immune to any package.json "type":"module"
node scripts\convert.cjs excal data img
if errorlevel 1 (
  echo [ERROR] Conversion finished with errors, see messages above.
  echo         Full details were saved to scripts\run_log.txt - send it to your helper.
)
echo [%date% %time%] convert exit code=!errorlevel! >> scripts\run_log.txt
echo.

rem ---------- [3/4] pull PPT + export slides ----------
echo [3/4] Pulling PPT from: !SHARE!
echo [%date% %time%] ==== PPT pull start ==== >> scripts\run_log.txt
if "%MODE%"=="folder" (
  rem 逐文件实时拉取：每复制一个 PPT 立即打印一行（脚本内部清空 ppt）
  node scripts\pullFiles.cjs "!SHARE!" ppt ppt,pptx,pptm
  if errorlevel 2 (
    echo [WARN] PPT pull had failures - see messages above.
    echo [%date% %time%] WARN ppt pull failed, code=!errorlevel! >> scripts\run_log.txt
  ) else (
    echo [%date% %time%] ppt pull OK, code=!errorlevel! >> scripts\run_log.txt
  )
) else (
  echo       SHARE is empty or a single file - skip PPT pulling. Using existing ppt folder.
  echo [%date% %time%] SHARE empty/file, skip PPT pulling >> scripts\run_log.txt
)

echo [3/4] Exporting PPT slides to images + manifest ...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\pptConvert.ps1"
if errorlevel 1 (
  echo [WARN] PPT export finished with errors. See messages above.
  echo         Details saved to scripts\run_log.txt.
)
echo [%date% %time%] ppt export exit code=!errorlevel! >> scripts\run_log.txt
echo.

rem ---------- [4/4] file server ----------
echo [4/4] Starting file server (base port 8080, auto-fallback if busy) ...
echo [%date% %time%] starting file server on 8080 >> scripts\run_log.txt
node scripts\server.cjs 8080
pause
