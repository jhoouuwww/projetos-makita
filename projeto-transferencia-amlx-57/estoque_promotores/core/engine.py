import os
import sys
import logging
import pandas as pd
from typing import List, Dict, Any, Optional
from pathlib import Path

sys.path.append(str(Path(__file__).resolve().parent.parent))
import config
from core.excel_updater import atualizar_bases_origem
from core.db import salvar_consulta

logger = logging.getLogger(__name__)

def sanitizar_codigo(codigo: Any) -> str:
    """Normaliza o código do produto removendo espaços e elevando para maiúsculas."""
    if pd.isna(codigo) or codigo is None:
        return ""
    
    # Se for lido como float que termina em .0 (ex: 123.0), converter adequadamente
    val_str = str(codigo).strip()
    if val_str.endswith(".0"):
        val_str = val_str[:-2]
    
    return val_str.upper()

def carregar_dataframe_saldo(caminho_arquivo: str) -> pd.DataFrame:
    """Lê a planilha de Saldo Consolidado forçando tipos em formato de texto."""
    if not os.path.exists(caminho_arquivo):
        raise FileNotFoundError(f"Planilha de saldo não encontrada: {caminho_arquivo}")
    
    # Lê com pandas forçando conversão dos campos-chave para string
    df = pd.read_excel(
        caminho_arquivo,
        sheet_name=config.ABA_SALDO,
        header=config.HEADER_LINHA_SALDO,
        dtype=str
    )
    
    # Normalização de nomes de colunas (strip)
    df.columns = [str(c).strip().upper() for c in df.columns]
    
    # Garantir presença de colunas necessárias
    colunas_obrigatorias = ["PRODUTO", "LOCAL", "QTDE", "FILIAL"]
    for col in colunas_obrigatorias:
        if col not in df.columns:
            raise KeyError(f"Coluna obrigatória '{col}' não encontrada na planilha de Saldo ({caminho_arquivo}). Colunas presentes: {list(df.columns)}")
            
    # Garantir coluna DESCRIÇÃO
    if "DESCRIÇÃO" not in df.columns and "DESCRICAO" in df.columns:
        df["DESCRIÇÃO"] = df["DESCRICAO"]
    elif "DESCRIÇÃO" not in df.columns:
        df["DESCRIÇÃO"] = "Sem descrição"

    # Converter QTDE para numérico
    df["QTDE_NUMERIC"] = pd.to_numeric(df["QTDE"], errors="coerce").fillna(0.0)
    df["PRODUTO_CLEAN"] = df["PRODUTO"].apply(sanitizar_codigo)
    df["LOCAL_CLEAN"] = df["LOCAL"].apply(lambda x: str(x).strip() if pd.notna(x) else "")
    df["FILIAL_CLEAN"] = df["FILIAL"].apply(lambda x: str(x).strip().upper() if pd.notna(x) else "")

    return df

def carregar_dataframe_pedidos(caminho_arquivo: str) -> pd.DataFrame:
    """Lê a planilha de Pedidos Não Entregues (header na linha 5)."""
    if not os.path.exists(caminho_arquivo):
        raise FileNotFoundError(f"Planilha de pedidos não encontrada: {caminho_arquivo}")
    
    try:
        # Auto-detecção de engine pelo pandas
        df = pd.read_excel(
            caminho_arquivo,
            sheet_name=config.ABA_PEDIDOS,
            header=config.HEADER_LINHA_PEDIDOS,
            dtype=str
        )
    except Exception as e:
        logger.warning(f"[Engine] Leitura auto-detect de {caminho_arquivo} falhou ({e}). Tentando com engine explícita...")
        engine_alt = "xlrd" if caminho_arquivo.lower().endswith(".xls") else "openpyxl"
        df = pd.read_excel(
            caminho_arquivo,
            sheet_name=config.ABA_PEDIDOS,
            header=config.HEADER_LINHA_PEDIDOS,
            dtype=str,
            engine=engine_alt
        )

    df.columns = [str(c).strip().upper() for c in df.columns]

    colunas_obrigatorias = ["PRODUTO", "LOCAL", "BLOQUEIO", "PEDIDO", "CLIENTE"]
    for col in colunas_obrigatorias:
        if col not in df.columns:
            raise KeyError(f"Coluna obrigatória '{col}' não encontrada na planilha de Pedidos ({caminho_arquivo}). Colunas presentes: {list(df.columns)}")

    df["PRODUTO_CLEAN"] = df["PRODUTO"].apply(sanitizar_codigo)
    df["LOCAL_CLEAN"] = df["LOCAL"].apply(lambda x: str(x).strip() if pd.notna(x) else "")
    df["BLOQUEIO_CLEAN"] = df["BLOQUEIO"].apply(lambda x: str(x).strip().upper() if pd.notna(x) else "")

    return df

def analisar_lote_produtos(
    lista_codigos: List[str],
    force_refresh: bool = True
) -> List[Dict[str, Any]]:
    """
    Executa a análise de estoque em dois estágios para uma lista de códigos.
    
    Retorna uma lista de dicionários com os resultados:
    [
        {
            "codigo_produto": "DHP490WVX",
            "descricao": "PARAFUSADEIRA...",
            "status": "BLOQUEADO", # DISPONIVEL | BLOQUEADO | SEM_ESTOQUE | NAO_ENCONTRADO
            "qtde_disponivel": 15.0,
            "pedido_bloqueio": "127333",
            "cliente_bloqueio": "CLIENTE X",
            "detalhe": "Reservado no pedido 127333 (cliente CLIENTE X)"
        },
        ...
    ]
    """
    # Normaliza a lista de códigos de entrada
    codigos_limpos = [sanitizar_codigo(c) for c in lista_codigos if str(c).strip()]
    if not codigos_limpos:
        return []

    # Passo 1: Atualização dos arquivos via Excel COM se solicitado
    if force_refresh:
        logger.info("[Engine] Executando refresh das planilhas de origem...")
        atualizar_bases_origem()

    # Passo 2: Carregar DataFrames
    caminho_saldo = config.resolver_caminho_saldo()
    caminho_pedidos = config.resolver_caminho_pedidos()

    df_saldo = carregar_dataframe_saldo(caminho_saldo)
    df_pedidos = carregar_dataframe_pedidos(caminho_pedidos)

    resultados = []

    for codigo in codigos_limpos:
        # Busca no Arquivo 1 (Saldo Consolidado)
        # Regra: FILIAL == MBR e LOCAL == 57
        sub_saldo = df_saldo[
            (df_saldo["PRODUTO_CLEAN"] == codigo) &
            (df_saldo["FILIAL_CLEAN"] == config.FILIAL_ALVO) &
            (df_saldo["LOCAL_CLEAN"] == config.LOCAL_ALVO)
        ]

        # Verificar se o código existe em alguma das planilhas (para diferenciar NAO_ENCONTRADO de SEM_ESTOQUE)
        existe_em_saldo_geral = not df_saldo[df_saldo["PRODUTO_CLEAN"] == codigo].empty
        existe_em_pedidos_geral = not df_pedidos[df_pedidos["PRODUTO_CLEAN"] == codigo].empty

        if sub_saldo.empty:
            if not existe_em_saldo_geral and not existe_em_pedidos_geral:
                # RF05: Não encontrado em nenhuma planilha
                resultados.append({
                    "codigo_produto": codigo,
                    "descricao": "—",
                    "status": "NAO_ENCONTRADO",
                    "qtde_disponivel": 0.0,
                    "pedido_bloqueio": None,
                    "cliente_bloqueio": None,
                    "detalhe": "Produto não cadastrado nas planilhas (verificar digitação)"
                })
            else:
                # Código existe no cadastro mas não atende MBR + LOCAL 57 ou saldo = 0
                resultados.append({
                    "codigo_produto": codigo,
                    "descricao": "—",
                    "status": "SEM_ESTOQUE",
                    "qtde_disponivel": 0.0,
                    "pedido_bloqueio": None,
                    "cliente_bloqueio": None,
                    "detalhe": "Sem saldo no Local 57 / Filial MBR"
                })
            continue

        # Produto localizado no Saldo Consolidado
        descricao_prod = sub_saldo.iloc[0]["DESCRIÇÃO"]
        qtde_total = sub_saldo["QTDE_NUMERIC"].sum()

        # RF03: Estágio 1 — Se QTDE <= 0 -> SEM_ESTOQUE
        if qtde_total <= 0:
            resultados.append({
                "codigo_produto": codigo,
                "descricao": descricao_prod,
                "status": "SEM_ESTOQUE",
                "qtde_disponivel": qtde_total,
                "pedido_bloqueio": None,
                "cliente_bloqueio": None,
                "detalhe": f"Saldo indisponível (Qtde = {qtde_total})"
            })
            continue

        # RF04: Estágio 2 — Consultar Pedidos Não Entregues para o mesmo PRODUTO
        # Regra: LOCAL == 57 E BLOQUEIO == "AF" (Exato)
        sub_pedidos = df_pedidos[
            (df_pedidos["PRODUTO_CLEAN"] == codigo) &
            (df_pedidos["LOCAL_CLEAN"] == config.LOCAL_ALVO) &
            (df_pedidos["BLOQUEIO_CLEAN"] == config.BLOQUEIO_ALVO)
        ]

        if not sub_pedidos.empty:
            # Há bloqueio AF ativo para este produto
            primeiro_bloqueio = sub_pedidos.iloc[0]
            num_pedido = str(primeiro_bloqueio["PEDIDO"]).strip()
            nome_cliente = str(primeiro_bloqueio["CLIENTE"]).strip()

            resultados.append({
                "codigo_produto": codigo,
                "descricao": descricao_prod,
                "status": "BLOQUEADO",
                "qtde_disponivel": qtde_total,
                "pedido_bloqueio": num_pedido,
                "cliente_bloqueio": nome_cliente,
                "detalhe": f"Reservado no pedido {num_pedido} (Cliente: {nome_cliente})"
            })
        else:
            # Não há bloqueio AF -> DISPONÍVEL
            resultados.append({
                "codigo_produto": codigo,
                "descricao": descricao_prod,
                "status": "DISPONIVEL",
                "qtde_disponivel": qtde_total,
                "pedido_bloqueio": None,
                "cliente_bloqueio": None,
                "detalhe": f"Disponível para envio (Qtde = {qtde_total})"
            })

    # Persiste no banco de dados SQLite
    salvar_consulta(resultados)

    return resultados
