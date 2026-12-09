@echo off
REM GramGrid 1 kW solar microgrid simulator - starts the local server and opens the browser
cd /d "%~dp0"
if exist "..\.venv\Scripts\python.exe" (
  "..\.venv\Scripts\python.exe" server.py
) else (
  python server.py
)
pause
