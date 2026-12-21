@echo off
cd /d "%~dp0"
pip install -r backend\requirements.txt || goto :fail
call npm install || goto :fail
call npm run build || goto :fail
python backend\app.py || goto :fail
goto :eof
:fail
echo.
echo Startup failed. See the error above.
pause
exit /b 1
