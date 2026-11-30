@echo off
title GoJak TechOps QR Bridge
cd /d "%~dp0"

echo ==========================================
echo GOJAK TECHOPS - QR BRIDGE
echo ==========================================
echo.

where py >nul 2>nul
if %errorlevel%==0 goto USE_PY

where python >nul 2>nul
if %errorlevel%==0 goto USE_PYTHON

echo Python 3 tidak ditemukan.
echo Instal Python 3 terlebih dahulu.
pause
exit /b 1

:USE_PY
echo Memeriksa library Python...
py -3 -m pip install --user -r requirements-qr.txt
if errorlevel 1 goto INSTALL_ERROR

echo.
echo Menjalankan QR Bridge...
py -3 qr_bridge.py
goto END

:USE_PYTHON
echo Memeriksa library Python...
python -m pip install --user -r requirements-qr.txt
if errorlevel 1 goto INSTALL_ERROR

echo.
echo Menjalankan QR Bridge...
python qr_bridge.py
goto END

:INSTALL_ERROR
echo.
echo Gagal memasang library Python.
pause
exit /b 1

:END
echo.
pause
