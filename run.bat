@echo off
rem Starts Nexora AI: the web app on the left and the API on the right.
setlocal
title Nexora AI
cd /d "%~dp0"

powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\setup.ps1"
if errorlevel 1 (
    pause
    exit /b 1
)

set "API=cmd /k .venv\Scripts\python.exe -m uvicorn app.main:app --reload --reload-dir app --port 8000"

where wt >nul 2>nul
if errorlevel 1 (
    rem No Windows Terminal, so open two separate windows.
    start "Nexora web" /d "%~dp0web" cmd /k npm run dev
    start "Nexora API" /d "%~dp0api" %API%
) else (
    wt -w new --title "Nexora web" -d "%~dp0web" cmd /k npm run dev ; split-pane -V --title "Nexora API" -d "%~dp0api" %API%
)

echo.
echo Web app:  http://localhost:3000
echo API docs: http://127.0.0.1:8000/docs
