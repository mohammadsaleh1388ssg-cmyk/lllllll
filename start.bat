@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js نصب نیست. ابتدا نسخه 18 یا بالاتر را از https://nodejs.org نصب کنید.
  pause
  exit /b 1
)
echo در حال راه‌اندازی NEXORA AI...
start "NEXORA AI" cmd /c "timeout /t 2 >nul & start http://localhost:3000"
node server.js
pause
