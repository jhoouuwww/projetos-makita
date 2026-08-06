"""
Script de migração/seed do Firestore - Sistema de Gestão de RPs (Makita)
==========================================================================

O que este script faz:
1. Apaga TODAS as coleções que existirem hoje no Firestore do projeto
   (varre o banco inteiro dinamicamente — não fica preso a uma lista
   fixa de nomes). Ver flag APAGAR_BANCO_INTEIRO para restringir isso
   apenas às coleções conhecidas, se preferir.
2. Recria do zero as coleções abaixo com os dados definidos nas
   variáveis USUARIOS, APRENDIZES, REQUISICOES, FORNECEDORES_CACHE e
   CONFIGS mais adiante no arquivo.

Coleções recriadas pelo seed:
    usuarios/{uid}
    aprendizes/{id}
    requisicoes/{id}
        requisicoes/{id}/anexos/{id}
        requisicoes/{id}/historico/{id}
    fornecedores/{cnpj}
    config/motivos
    config/formasPagamento
    config/statusFluxo
    config/notificacoes
    config/templates

COMO USAR
---------
1. Instale a dependência (se ainda não tiver):
       pip install firebase-admin --break-system-packages

2. Gere uma Service Account Key no Firebase Console:
       Configurações do projeto > Contas de serviço > Gerar nova chave privada
   Isso baixa um arquivo .json. Salve-o na mesma pasta deste script como:
       service_account.json

3. Rode o script:
       python seed_firestore_rp.py

   Por segurança, ele pede uma confirmação digitada antes de apagar qualquer
   coisa (ver CONFIRMACAO_TEXTO abaixo). Rode com --yes para pular a
   confirmação (útil em pipelines automatizados).
"""

import sys
import argparse
import os
from datetime import datetime, timezone

import firebase_admin
from firebase_admin import credentials, firestore

# =====================================================================
# CONFIGURAÇÃO — AJUSTE AQUI
# =====================================================================

# NUNCA cole o conteúdo da chave aqui dentro do script.
# Este script sempre lê a credencial de um ARQUIVO .json separado.
# Salve o arquivo JSON que você baixou do Firebase como "service_account.json"
# na mesma pasta deste script.
SERVICE_ACCOUNT_PATH = "service_account.json"

# Modo de limpeza:
#   True  -> apaga TODAS as coleções que existirem hoje no Firestore
#            (varre o banco inteiro dinamicamente), sejam quais forem,
#            e recria do zero apenas as listadas em COLECOES_PARA_SEMEAR.
#   False -> apaga e recria só as coleções listadas em
#            COLECOES_PARA_SEMEAR (mais seguro se houver outras
#            coleções nesse projeto que você não quer tocar).
APAGAR_BANCO_INTEIRO = True

# Coleções que este script sabe recriar.
COLECOES_PARA_SEMEAR = [
    "usuarios",
    "aprendizes",
    "requisicoes",
    "fornecedores",
    "config",
]

CONFIRMACAO_TEXTO = "APAGAR E RECRIAR"

# =====================================================================
# DADOS — extraídos do código atual (ajuste livremente)
# =====================================================================

USUARIOS = {
    "j_melgaco": {
        "name": "Jonathan Melgaço",
        "email": "j_melgaco@makita.com.br",
        "role": "admin",
    },
    "erik.bastos": {
        "name": "Erik Bastos",
        "email": "desenvolvimentomktope@makita.com.br",
        "role": "aprendiz",
    },
}

APRENDIZES = [
    {"nome": "Erik Bastos", "email": "desenvolvimentomktope@makita.com.br", "diaCurso": "Quinta-feira"},
]

REQUISICOES = []

FORNECEDORES_CACHE = {
    "18236120000158": "NU PAGAMENTOS S.A. - INSTITUICAO DE PAGAMENTO",
    "11222333000144": "MAKITA DO BRASIL FERRAMENTAS ELETRICAS LTDA",
    "16670085000155": "LOCALIZA RENT A CAR S.A.",
    "03007331000141": "MERCADOLIVRE COMATIVIDADES DE INTERNET LTDA",
    "00000000000191": "BANCO DO BRASIL S.A.",
    "60746948000112": "BANCO BRADESCO S.A.",
    "60701190000104": "ITAU UNIBANCO S.A.",
}

CONFIGS = {
    "motivos": {
        "opcoes": ["Hospedagem", "Carro Locado"],
    },
    "formasPagamento": {
        "opcoes": ["Boleto", "Depósito"],
    },
    "statusFluxo": {
        "opcoes": [
            {"nome": "Lançada", "cor": "slate", "icone": "format_list_bulleted"},
            {"nome": "Aprovada", "cor": "secondary", "icone": "verified"},
            {"nome": "Vencida", "cor": "error", "icone": "warning"},
            {"nome": "Descida", "cor": "emerald", "icone": "task_alt"},
        ],
    },
    "notificacoes": {
        "diasAntesPadrao": 2,
        "diasAntesComCurso": 3,
    },
    "templates": {
        "textoCobranca": (
            "Olá {aprendiz}! A RP {rp} do fornecedor {fornecedor} (NFe {nfe}), "
            "com vencimento em {venc}, está APROVADA! A RP já foi descida ao financeiro?"
        ),
    },
}


# =====================================================================
# LÓGICA DO SCRIPT (não precisa mexer daqui pra baixo)
# =====================================================================

def delete_collection(coll_ref, batch_size=200):
    docs = list(coll_ref.limit(batch_size).stream())
    deleted = 0
    for doc in docs:
        for subcoll in doc.reference.collections():
            delete_collection(subcoll, batch_size)
        doc.reference.delete()
        deleted += 1

    if deleted >= batch_size:
        deleted += delete_collection(coll_ref, batch_size)

    return deleted


def limpar_colecoes(db, nomes_colecoes):
    for nome in nomes_colecoes:
        print(f"  - Apagando coleção '{nome}'...")
        total = delete_collection(db.collection(nome))
        print(f"    {total} documento(s) removido(s).")


def limpar_banco_inteiro(db):
    colecoes_raiz = list(db.collections())
    if not colecoes_raiz:
        print("  - Nenhuma coleção encontrada no banco (já estava vazio).")
        return

    nomes = [c.id for c in colecoes_raiz]
    print(f"  - Coleções encontradas no banco: {', '.join(nomes)}")
    for coll_ref in colecoes_raiz:
        print(f"  - Apagando coleção '{coll_ref.id}'...")
        total = delete_collection(coll_ref)
        print(f"    {total} documento(s) removido(s).")


def semear_usuarios(db):
    print("  - Criando usuarios/...")
    for uid, dados in USUARIOS.items():
        db.collection("usuarios").document(uid).set(dados)
    print(f"    {len(USUARIOS)} usuário(s) criado(s).")


def semear_aprendizes(db):
    print("  - Criando aprendizes/...")
    for item in APRENDIZES:
        db.collection("aprendizes").add(item)
    print(f"    {len(APRENDIZES)} aprendiz(es) criado(s).")


def semear_requisicoes(db):
    print("  - Criando requisicoes/ (+ anexos e historico)...")
    for req in REQUISICOES:
        anexos = req.pop("anexos", [])
        historico = req.pop("historico", [])

        doc_ref = db.collection("requisicoes").document()
        doc_ref.set(req)

        for anexo in anexos:
            doc_ref.collection("anexos").add(anexo)

        for evento in historico:
            doc_ref.collection("historico").add(evento)

    print(f"    {len(REQUISICOES)} requisição(ões) criada(s), com anexos e histórico.")


def semear_fornecedores(db):
    if not FORNECEDORES_CACHE:
        print("  - Nenhum fornecedor em cache para criar (FORNECEDORES_CACHE vazio).")
        return
    print("  - Criando fornecedores/ (cache de CNPJ)...")
    for cnpj, nome_fantasia in FORNECEDORES_CACHE.items():
        db.collection("fornecedores").document(cnpj).set({
            "nomeFantasia": nome_fantasia,
            "atualizadoEm": datetime.now(timezone.utc).isoformat(),
        })
    print(f"    {len(FORNECEDORES_CACHE)} fornecedor(es) criado(s).")


def semear_config(db):
    print("  - Criando config/...")
    for doc_id, dados in CONFIGS.items():
        db.collection("config").document(doc_id).set(dados)
    print(f"    {len(CONFIGS)} documento(s) de config criado(s).")


def main():
    parser = argparse.ArgumentParser(description="Seed do Firestore - Sistema RP Makita")
    parser.add_argument("--yes", action="store_true", help="pula a confirmação manual")
    args = parser.parse_args()

    if not args.yes:
        if APAGAR_BANCO_INTEIRO:
            print("Isso vai APAGAR TODAS as coleções que existirem hoje no Firestore")
            print("(o banco inteiro), e recriar do zero apenas os dados abaixo:")
        else:
            print(f"Isso vai APAGAR e RECRIAR as coleções: {', '.join(COLECOES_PARA_SEMEAR)}")
        resposta = input(f"Digite '{CONFIRMACAO_TEXTO}' para confirmar: ").strip()
        if resposta != CONFIRMACAO_TEXTO:
            print("Confirmação não recebida. Abortando sem alterar nada.")
            sys.exit(1)

    if not os.path.isfile(SERVICE_ACCOUNT_PATH):
        print(f"\nERRO: arquivo de credencial não encontrado em '{SERVICE_ACCOUNT_PATH}'.")
        print("Ajuste SERVICE_ACCOUNT_PATH apontando para o JSON que você baixou.")
        sys.exit(1)

    cred = credentials.Certificate(SERVICE_ACCOUNT_PATH)
    firebase_admin.initialize_app(cred)
    db = firestore.client()

    print("\n[1/2] Limpando o banco...")
    if APAGAR_BANCO_INTEIRO:
        limpar_banco_inteiro(db)
    else:
        limpar_colecoes(db, COLECOES_PARA_SEMEAR)

    print("\n[2/2] Semeando dados novos...")
    semear_usuarios(db)
    semear_aprendizes(db)
    semear_requisicoes(db)
    semear_fornecedores(db)
    semear_config(db)

    print("\nConcluído! Firestore populado com sucesso.")


if __name__ == "__main__":
    main()