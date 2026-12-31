@echo off
SET PORT=3008

echo Procurando processo Node na porta %PORT%...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr :%PORT% ^| findstr LISTENING') do (
    echo Matando processo com PID %%a
    taskkill /PID %%a /F
)

echo Iniciando servidor...
npm start

pause
