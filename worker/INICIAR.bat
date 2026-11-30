@echo off
chcp 65001 >nul
title Worker WhatsApp - Carga Carregada

echo ========================================
echo  WORKER - AVISO WHATSAPP CARGA CARREGADA
echo ========================================
echo.

:: Verifica se o .env existe
if not exist .env (
    echo ERRO: Arquivo .env nao encontrado.
    echo Execute primeiro o INSTALAR.bat e edite o .env com seus dados.
    pause
    exit /b 1
)

echo Iniciando worker...
echo Pressione Ctrl+C para parar.
echo.

cd /d "%~dp0"
node index.js

pause
