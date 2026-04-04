@echo off
title Messager Server
color 0A

echo.
echo ========================================
echo    MESSAGER - Office Chat Server
echo ========================================
echo.
echo Starting Socket.io Server...
echo.
echo [INFO] Server will run on port 3000
echo [INFO] Press Ctrl+C to stop the server
echo.
echo ----------------------------------------
echo.

cd /d "%~dp0"
node server.js

echo.
echo ----------------------------------------
echo.
echo Server stopped.
echo.
pause
