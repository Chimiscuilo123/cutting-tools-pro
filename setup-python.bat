@echo off
setlocal
title Cutting Tools PRO - Python dependencies
cd /d "%~dp0"
echo.
echo   Preparing optional Python features for Cutting Tools PRO...
echo.
where powershell.exe >nul 2>nul
if errorlevel 1 (
    echo   Windows PowerShell was not found.
    echo.
    pause
    exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup-python.ps1" %*
set "RESULT=%ERRORLEVEL%"
echo.
if "%RESULT%"=="0" echo   Python features are ready.
if "%RESULT%"=="1" echo   Python was found, but the packages could not be installed.
if "%RESULT%"=="2" echo   Python 3 was not found. Install it from python.org and run this file again.
echo.
pause
exit /b %RESULT%
