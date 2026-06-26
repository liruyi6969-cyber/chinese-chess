
@echo off
chcp 65001 >nul
title 中国象棋
cd /d "%~dp0"
echo.
echo ╔════════════════════════╗
echo ║    🏯 中国象棋       ║
echo ╚════════════════════════╝
echo.
echo 正在启动服务器...
start "" http://localhost:3456
node server.js
pause
