#!/bin/bash
echo "==================================================="
echo " Iniciando Sistema de Análise de Estoque (Local)"
echo "==================================================="
cd "$(dirname "$0")"

if [ -d "../.venv" ]; then
    source ../.venv/bin/activate
elif [ -d ".venv" ]; then
    source .venv/bin/activate
fi

python3 app.py
