@echo off
chcp 65001 >nul
cd /d "%~dp0"
title NEXORA AI - OpenAI Setup
echo ========================================
echo       اتصال NEXORA AI به OpenAI
echo ========================================
echo.
echo برای ساخت کلید وارد داشبورد OpenAI شو:
echo https://platform.openai.com/api-keys
echo.
echo توجه: استفاده از API ممکن است هزینه داشته باشد و اشتراک ChatGPT شامل اعتبار API نيست.
echo کلید را فقط در همین پنجره محلی وارد کن؛ برای کسی ارسال نکن.
echo.
set /p OPENAIKEY=کلید OpenAI را وارد کن: 
if "%OPENAIKEY%"=="" (
  echo کلیدی وارد نشد. عملیات لغو شد.
  pause
  exit /b 1
)
(
 echo AI_BASE_URL=https://api.openai.com/v1
 echo AI_MODEL=gpt-4o-mini
 <nul set /p =AI_API_KEY=
 echo %OPENAIKEY%
 echo AI_SYSTEM_PROMPT=تو NEXORA AI هستی؛ یک دستیار دقیق، مفید و خوش‌برخورد. به زبان کاربر پاسخ بده و اگر کاربر فارسی نوشت، فارسی روان بنویس.
 echo PORT=3000
) > .env
set OPENAIKEY=
echo.
echo تنظيمات OpenAI در فایل محلی .env ذخيره شد.
echo حالا start.bat را اجرا کن.
echo اين کليد را در GitHub يا پوشه github-pages قرار نده.
pause
