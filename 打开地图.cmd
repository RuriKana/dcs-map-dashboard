@echo off
setlocal
cd /d "%~dp0"
set "DCSMAP_PYTHON=python"
if exist "%~dp0python310\python.exe" set "DCSMAP_PYTHON=%~dp0python310\python.exe"
"%DCSMAP_PYTHON%" -B dashboard.py --background --open %*
if errorlevel 1 pause
