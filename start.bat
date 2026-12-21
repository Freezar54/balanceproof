@echo off
rem BalanceProof: starts a local web server (this computer only) and opens the app.
cd /d "%~dp0web"
start "" http://127.0.0.1:8765/
echo BalanceProof is running at http://127.0.0.1:8765/  - close this window to stop it.
python -m http.server 8765 --bind 127.0.0.1
if errorlevel 1 (
  echo.
  echo Python was not found or port 8765 is busy. Install Python from python.org, or close the other window.
  pause
)
