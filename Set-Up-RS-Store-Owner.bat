@echo off
setlocal
powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0configuration\Configure-RsStore.ps1" -Setting Owner -Dialog
if errorlevel 1 pause

