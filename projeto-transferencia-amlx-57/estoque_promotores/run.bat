@echo off
chcp 65001 >nul
title Sistema de Análise de Estoque - Promotores

echo ===================================================
echo  Iniciando Sistema de Análise de Estoque (Local)
echo ===================================================
echo.

:: Mudar para o diretório onde o arquivo .bat está localizado
cd /d "%~dp0"

:: Detectar o comando Python disponível (py ou python)
set PYTHON_CMD=
where py >nul 2>nul
if %errorlevel% equ 0 (
    set PYTHON_CMD=py -3
) else (
    where python >nul 2>nul
    if %errorlevel% equ 0 (
        set PYTHON_CMD=python
    )
)

if "%PYTHON_CMD%"=="" (
    echo [ERRO CRÍTICO] O Python não foi encontrado nesta máquina!
    echo.
    echo Para utilizar a ferramenta, certifique-se de que o Python 3.10+ está instalado:
    echo 1. Baixe o instalador oficial em: https://www.python.org/downloads/
    echo 2. Durante a instalação, MARQUE obrigatoriamente a opção: "Add python.exe to PATH"
    echo.
    pause
    exit /b 1
)

echo Executável detectado: %PYTHON_CMD%

:: Criar e ativar o ambiente virtual do Windows se não existir
if not exist ".venv_win\Scripts\activate.bat" (
    echo.
    echo Configurando ambiente virtual Python (.venv_win)...
    %PYTHON_CMD% -m venv .venv_win
    if errorlevel 1 (
        echo [ERRO] Não foi possível criar o ambiente virtual Python.
        pause
        exit /b 1
    )
    
    echo Ativando e instalando bibliotecas necessárias (Flask, Pandas, xlrd, pywin32)...
    call .venv_win\Scripts\activate.bat
    python -m pip install --upgrade pip
    pip install -r requirements.txt
    if errorlevel 1 (
        echo [ERRO] Falha ao instalar as dependências.
        pause
        exit /b 1
    )
) else (
    call .venv_win\Scripts\activate.bat
)

echo.
echo ===================================================
echo Servidor iniciado com sucesso!
echo Abrindo a interface no navegador em: http://127.0.0.1:5000
echo Pressione Ctrl+C para encerrar o servidor.
echo ===================================================
echo.

:: Abre o navegador web 2 segundos após a inicialização
start "" cmd /c "timeout /t 2 >nul && start http://127.0.0.1:5000"

:: Executa a aplicação Flask
python app.py

if errorlevel 1 (
    echo.
    echo [ERRO] A aplicação foi interrompida devido a um erro.
)

pause
