@echo off
rem Menyalakan backend dan frontend DMS untuk pengembangan lokal.
rem Server yang sudah berjalan dilewati. Menutup jendela server akan mematikannya.
setlocal
set "ROOT=%~dp0"
set "PATH=%ProgramFiles%\nodejs;%PATH%"
rem Hanya untuk HTTP lokal. Di produksi cookie harus tetap Secure.
set "DMS_COOKIE_SECURE=false"

netstat -ano | findstr /R /C:":8000 .*LISTENING" >nul
if errorlevel 1 (
  start "DMS backend" /D "%ROOT%backend" cmd /k ".venv\Scripts\python -m uvicorn --factory app.main:create_app --port 8000"
) else (
  echo Backend sudah berjalan.
)

netstat -ano | findstr /R /C:":5173 .*LISTENING" >nul
if errorlevel 1 (
  start "DMS frontend" /D "%ROOT%frontend" cmd /k "npm run dev"
) else (
  echo Frontend sudah berjalan.
)

echo Buka http://localhost:5173
