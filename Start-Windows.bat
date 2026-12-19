@echo off
setlocal
cd /d "%~dp0backend"
if not exist ".env" copy /Y .env.example .env >nul
if not exist ".venv\Scripts\python.exe" (
  py -3.12 -m venv .venv || python -m venv .venv || goto fail
)
set "PY=.venv\Scripts\python.exe"
"%PY%" -m pip install -r requirements.txt || goto fail
if not exist ".venv\ml-ready" (
  echo Local semantic search needs a large first download. You can also use keyword search.
  choice /C YN /M "Install CPU embeddings now"
  if errorlevel 2 goto launch
  "%PY%" -m pip install torch --index-url https://download.pytorch.org/whl/cpu || goto lite
  "%PY%" -m pip install -r requirements-ml.txt || goto lite
  echo installed>.venv\ml-ready
)
goto launch
:lite
echo ML installation failed. Starting with keyword search. You can retry next time.
set "LOCAL_EMBEDDINGS=false"
:launch
echo Open http://127.0.0.1:8000 in your browser. Press Ctrl+C to stop.
start "" /B powershell -NoProfile -Command "for ($i=0; $i -lt 30; $i++) { try { if ((Invoke-RestMethod http://127.0.0.1:8000/health).service -eq 'repomind-ai') { Start-Process http://127.0.0.1:8000; break } } catch {}; Start-Sleep 1 }"
"%PY%" -m uvicorn app.main:app --host 127.0.0.1 --port 8000
if errorlevel 1 goto fail
exit /b 0
:fail
echo Check the error above. Use Python 3.12 and an internet connection.
pause
exit /b 1
