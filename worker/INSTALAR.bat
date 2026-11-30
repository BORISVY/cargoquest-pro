@echo off
chcp 65001 >nul
title Instalador - Aviso WhatsApp Carga Carregada

echo ========================================
echo  INSTALADOR - AVISO WHATSAPP CARGA
echo ========================================
echo.

:: Verifica se o node está instalado
where node >nul 2>&1
if %errorlevel% neq 0 (
    echo ERRO: O Node.js nao esta instalado neste computador.
    echo Por favor, instale o Node.js em https://nodejs.org/ e tente novamente.
    pause
    exit /b 1
)

echo [1/4] Instalando dependencias do worker...
cd /d "%~dp0"
npm install
if %errorlevel% neq 0 (
    echo ERRO ao instalar dependencias.
    pause
    exit /b 1
)

echo [2/4] Criando arquivo de configuracao .env...
if not exist .env (
    copy .env.example .env
    echo.
    echo ATENCAO: O arquivo .env foi criado. Vode precisa EDITAR ele antes de usar!
    echo Abra o arquivo .env e preencha SUPABASE_URL e SUPABASE_KEY.
) else (
    echo Arquivo .env ja existe, nao sobrescrevendo.
)

echo [3/4] Verificando estrutura...
dir /b *.js >nul 2>&1
if %errorlevel% neq 0 (
    echo ERRO: index.js nao encontrado.
    pause
    exit /b 1
)

echo [4/4] Pronto!
echo.
echo ========================================
echo  INSTALACAO CONCLUIDA
echo ========================================
echo.
echo PROXIMOS PASSOS:
echo 1. Edite o arquivo .env com seus dados do Supabase e GOWA
echo 2. Rode o SQL no Supabase (veja o arquivo README.md)
echo 3. Duplo-clique em INICIAR.bat para começar a enviar avisos
echo.
pause
