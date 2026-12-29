@echo off
setlocal
title Cutting Tools PRO - Diagnostics
cd /d "%~dp0"
echo.
echo   Diagnosing "Cutting Tools PRO"...
echo.
where powershell.exe >nul 2>nul
if errorlevel 1 (
    echo   PowerShell was not found. Install Windows PowerShell 5.1 or later.
    echo.
    pause
    exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0diagnostics.ps1" %*
if errorlevel 1 (
    echo.
    echo   The diagnostics did not finish successfully. See the message above.
    echo.
    pause
    exit /b 1
)
echo.
pause
