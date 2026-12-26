@echo off
cd /d "%~dp0"
if not exist "dist\index.html" (
    if not exist "node_modules" call npm.cmd ci
    call npm.cmd run build
    if errorlevel 1 (
        pause
        exit /b 1
    )
)
node start.cjs
if errorlevel 1 pause
