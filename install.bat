@echo off
setlocal
title Cutting Tools PRO - Installer
cd /d "%~dp0"
echo.
echo   Installing "Cutting Tools PRO" for Illustrator...
echo.
where powershell.exe >nul 2>nul
if errorlevel 1 (
    echo   PowerShell was not found. Install Windows PowerShell 5.1 or later.
    echo.
    pause
    exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" %*
if errorlevel 1 (
    echo.
    echo   The installation did not finish successfully. See the message above.
    echo.
    pause
    exit /b 1
)
echo.
pause
