"""
===============================================================================
 SISTEMA DE ANÁLISE DE ESTOQUE - PROMOTORES TÉCNICOS (ARQUIVO ÚNICO UNIFICADO)
===============================================================================
 Este arquivo unifica toda a inteligência do sistema:
 1. Configurações e Mapeamento Dinâmico de Planilhas (Header Saldo na Linha 5 / Índice 4)
 2. Banco de Dados SQLite Indexado de Alta Performance com Ingestão em Chunks/Lotes
 3. Suporte Híbrido: Processamento JS ultra-rápido + Upload Direto no Servidor para arquivos de até 85MB (.xls BIFF8)
 4. Motor de Busca Inteligente em 2 Estágios (Local 57 / MBR & Bloqueio AF exato)
 5. Busca por Prefixo de 6 Dígitos e Autocomplete em Tempo Real
 6. Servidor Flask REST API e Renderização de Interface Web
===============================================================================
"""

import os
import sys
import glob
import time
import sqlite3
import logging
from datetime import datetime
from pathlib import Path
from typing import List, Dict, Any, Optional

import pandas as pd
from flask import Flask, render_template, request, jsonify

# -----------------------------------------------------------------------------
# 1. CONFIGURAÇÕES E PARÂMETROS GERAIS
# -----------------------------------------------------------------------------
BASE_DIR = Path(__file__).resolve().parent
HOME_DIR = BASE_DIR.parent
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(exist_ok=True)

DB_PATH = BASE_DIR / "estoque_promotores.db"

ABA_SALDO = "Base"
HEADER_LINHA_SALDO = 4  # Linha 5 no Excel real (índice 4 no pandas 0-based)

ABA_PEDIDOS = "Pedidos Não Entregues"
HEADER_LINHA_PEDIDOS = 4  # Linha 5 no Excel real (índice 4 no pandas 0-based)

FILIAL_ALVO = "MBR"
LOCAL_ALVO = "57"
BLOQUEIO_ALVO = "AF"

SKIP_EXCEL_REFRESH = os.getenv("SKIP_EXCEL_REFRESH", "True").lower() in ("true", "1", "t")
PORT = int(os.getenv("PORT", 8080))

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("estoque_unificado")

def resolver_caminho_saldo() -> str:
    """Localiza a planilha de Saldo Consolidado nos diretórios conhecidos."""
    padroes = [
        str(DATA_DIR / "saldo_consolidado.xlsx"),
        str(DATA_DIR / "saldo_consolidado.xls"),
        str(DATA_DIR / "*saldo*.xlsx"),
        str(DATA_DIR / "*saldo*.xls"),
        str(HOME_DIR / "OK - Consulta saldo consolidado - Descrição.xlsx"),
        str(HOME_DIR / "*saldo*.xlsx"),
        str(HOME_DIR / "*saldo*.xls"),
        r"K:\OK - Consulta saldo consolidado - Descrição.xlsx"
    ]
    for p in padroes:
        matches = glob.glob(p)
        if matches:
            return matches[0]
    return str(DATA_DIR / "saldo_consolidado.xlsx")

def resolver_caminho_pedidos() -> str:
    """Localiza a planilha de Pedidos Não Entregues nos diretórios conhecidos."""
    padroes = [
        str(DATA_DIR / "pedidos_nao_entregues.xls"),
        str(DATA_DIR / "pedidos_nao_entregues.xlsx"),
        str(DATA_DIR / "*pedidos*.xls"),
        str(DATA_DIR / "*pedidos*.xlsx"),
        str(HOME_DIR / "OK - Pedidos não entregues.xls"),
        str(HOME_DIR / "*pedidos*.xls"),
        str(HOME_DIR / "*pedidos*.xlsx"),
        r"K:\OK - Pedidos não entregues.xls"
    ]
    for p in padroes:
        matches = glob.glob(p)
        if matches:
            return matches[0]
    return str(DATA_DIR / "pedidos_nao_entregues.xls")


# -----------------------------------------------------------------------------
# 2. CAMADA DE BANCO DE DADOS SQLITE INDEXADO (COM SUPORTE A INGESTÃO EM CHUNKS)
# -----------------------------------------------------------------------------
def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    """Inicializa as tabelas no SQLite preservando 100% dos dados importados."""
    with get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS consultas (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                data_hora TEXT NOT NULL,
                total_itens INTEGER NOT NULL
            );
        """)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS itens_consultados (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                consulta_id INTEGER NOT NULL REFERENCES consultas(id) ON DELETE CASCADE,
                codigo_produto TEXT NOT NULL,
                descricao TEXT,
                status TEXT NOT NULL,
                qtde_disponivel REAL,
                pedido_bloqueio TEXT,
                cliente_bloqueio TEXT
            );
        """)
        
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS cache_saldo (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                produto TEXT NOT NULL,
                descricao TEXT,
                qtde REAL,
                local TEXT,
                filial TEXT
            );
        """)
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_cache_saldo_prod ON cache_saldo(produto);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_cache_saldo_prefix ON cache_saldo(SUBSTR(produto, 1, 6));")

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS cache_pedidos (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                produto TEXT NOT NULL,
                local TEXT,
                bloqueio TEXT,
                pedido TEXT,
                cliente TEXT
            );
        """)
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_cache_pedidos_prod ON cache_pedidos(produto);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_cache_pedidos_prefix ON cache_pedidos(SUBSTR(produto, 1, 6));")

        conn.commit()

def salvar_cache_saldo(registros: Any, reset: bool = True):
    """
    Armazena linhas da planilha Saldo Consolidado em SQLite.
    Se reset=True (primeiro chunk), limpa a tabela antes de inserir.
    Se reset=False (chunks subsequentes), apenas anexa os novos dados sem deletar.
    """
    if not registros:
        return
    
    if isinstance(registros[0], dict):
        dados = [(r.get("produto"), r.get("descricao"), r.get("qtde"), r.get("local"), r.get("filial")) for r in registros]
    else:
        dados = registros

    with get_connection() as conn:
        cursor = conn.cursor()
        if reset:
            cursor.execute("DELETE FROM cache_saldo;")
        cursor.executemany("""
            INSERT INTO cache_saldo (produto, descricao, qtde, local, filial)
            VALUES (?, ?, ?, ?, ?);
        """, dados)
        conn.commit()

def salvar_cache_pedidos(registros: Any, reset: bool = True):
    """
    Armazena linhas da planilha Pedidos Não Entregues em SQLite.
    Se reset=True (primeiro chunk), limpa a tabela antes de inserir.
    Se reset=False (chunks subsequentes), apenas anexa os novos dados sem deletar.
    """
    if not registros:
        return

    if isinstance(registros[0], dict):
        dados = [(r.get("produto"), r.get("local"), r.get("bloqueio"), r.get("pedido"), r.get("cliente")) for r in registros]
    else:
        dados = registros

    with get_connection() as conn:
        cursor = conn.cursor()
        if reset:
            cursor.execute("DELETE FROM cache_pedidos;")
        cursor.executemany("""
            INSERT INTO cache_pedidos (produto, local, bloqueio, pedido, cliente)
            VALUES (?, ?, ?, ?, ?);
        """, dados)
        conn.commit()

def consultar_cache_fast(codigos: List[str]) -> List[Dict[str, Any]]:
    """
    Executa a análise em 2 estágios baseada em TODOS os produtos da planilha Saldo Consolidado.
    Busca por prefixo de 6 dígitos sem restringir variações.
    """
    resultados = []
    
    with get_connection() as conn:
        cursor = conn.cursor()

        for cod in codigos:
            cod_clean = str(cod or "").strip().upper()
            if not cod_clean:
                continue

            prefixo_busca = cod_clean[:6]
            busca_completa = len(cod_clean) >= 6

            if busca_completa:
                cursor.execute("""
                    SELECT DISTINCT produto, MIN(descricao) AS desc
                    FROM cache_saldo
                    WHERE SUBSTR(produto, 1, 6) = ?
                    GROUP BY produto;
                """, (prefixo_busca,))
            else:
                cursor.execute("""
                    SELECT DISTINCT produto, MIN(descricao) AS desc
                    FROM cache_saldo
                    WHERE produto LIKE ?
                    GROUP BY produto;
                """, (prefixo_busca + '%',))

            produtos_encontrados = cursor.fetchall()

            if not produtos_encontrados:
                resultados.append({
                    "codigo_produto": cod_clean,
                    "descricao": "—",
                    "status": "NAO_ENCONTRADO",
                    "qtde_disponivel": 0.0,
                    "detalhe": "Nenhum produto cadastrado com este código/prefixo no Saldo Consolidado"
                })
                continue

            for p_row in produtos_encontrados:
                p_code = p_row["produto"]
                p_desc = p_row["desc"] or "Sem descrição"

                cursor.execute("""
                    SELECT SUM(COALESCE(qtde, 0)) AS total_qtde
                    FROM cache_saldo
                    WHERE produto = ? AND local = '57' AND filial = 'MBR';
                """, (p_code,))
                r_qtde = cursor.fetchone()
                qtde_total = float((r_qtde and r_qtde["total_qtde"]) or 0.0)

                if qtde_total <= 0:
                    resultados.append({
                        "codigo_produto": p_code,
                        "descricao": p_desc,
                        "status": "SEM_ESTOQUE",
                        "qtde_disponivel": qtde_total,
                        "detalhe": f"Sem saldo no Local 57 / Filial MBR (Qtde 57 = {qtde_total})"
                    })
                    continue

                cursor.execute("""
                    SELECT pedido, cliente FROM cache_pedidos
                    WHERE produto = ? AND local = '57' AND UPPER(TRIM(bloqueio)) = 'AF'
                    LIMIT 1;
                """, (p_code,))
                r_pedidos = cursor.fetchone()

                if r_pedidos:
                    num_pedido = r_pedidos["pedido"]
                    nome_cliente = r_pedidos["cliente"]
                    resultados.append({
                        "codigo_produto": p_code,
                        "descricao": p_desc,
                        "status": "BLOQUEADO",
                        "qtde_disponivel": qtde_total,
                        "pedido_bloqueio": num_pedido,
                        "cliente_bloqueio": nome_cliente,
                        "detalhe": f"Reservado no pedido {num_pedido} (Cliente: {nome_cliente})"
                    })
                else:
                    resultados.append({
                        "codigo_produto": p_code,
                        "descricao": p_desc,
                        "status": "DISPONIVEL",
                        "qtde_disponivel": qtde_total,
                        "detalhe": f"Disponível para envio (Qtde Local 57 = {qtde_total})"
                    })

    salvar_consulta(resultados)
    return resultados

def buscar_itens_por_prefixo_db(termo_busca: str, limit: int = 30) -> List[Dict[str, Any]]:
    termo_norm = str(termo_busca or "").strip().upper()
    if not termo_norm:
        return []

    prefixo_6 = termo_norm[:6]
    busca_completa = len(termo_norm) >= 6

    with get_connection() as conn:
        cursor = conn.cursor()
        if busca_completa:
            cursor.execute("""
                SELECT produto AS PRODUTO, MIN(descricao) AS DESCRIÇÃO,
                       SUM(CASE WHEN local = '57' AND filial = 'MBR' THEN COALESCE(qtde, 0) ELSE 0 END) AS QTDE,
                       MAX(local) AS LOCAL, MAX(filial) AS FILIAL
                FROM cache_saldo
                WHERE SUBSTR(produto, 1, 6) = ?
                GROUP BY produto
                LIMIT ?;
            """, (prefixo_6, limit))
        else:
            cursor.execute("""
                SELECT produto AS PRODUTO, MIN(descricao) AS DESCRIÇÃO,
                       SUM(CASE WHEN local = '57' AND filial = 'MBR' THEN COALESCE(qtde, 0) ELSE 0 END) AS QTDE,
                       MAX(local) AS LOCAL, MAX(filial) AS FILIAL
                FROM cache_saldo
                WHERE produto LIKE ?
                GROUP BY produto
                LIMIT ?;
            """, (prefixo_6 + '%', limit))
        
        return [dict(row) for row in cursor.fetchall()]

def salvar_consulta(itens_resultado: List[Dict[str, Any]]) -> int:
    data_hora = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    total_itens = len(itens_resultado)

    with get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO consultas (data_hora, total_itens) VALUES (?, ?)",
            (data_hora, total_itens)
        )
        consulta_id = cursor.lastrowid

        for item in itens_resultado:
            cursor.execute("""
                INSERT INTO itens_consultados (
                    consulta_id, codigo_produto, descricao, status,
                    qtde_disponivel, pedido_bloqueio, cliente_bloqueio
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """, (
                consulta_id,
                item.get("codigo_produto", ""),
                item.get("descricao", ""),
                item.get("status", "NAO_ENCONTRADO"),
                item.get("qtde_disponivel"),
                item.get("pedido_bloqueio"),
                item.get("cliente_bloqueio")
            ))

        conn.commit()
        return consulta_id

def obter_historico(limit: int = 15) -> List[Dict[str, Any]]:
    with get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT id, data_hora, total_itens FROM consultas ORDER BY id DESC LIMIT ?", (limit,))
        return [dict(row) for row in cursor.fetchall()]

def obter_detalhes_consulta(consulta_id: int) -> List[Dict[str, Any]]:
    with get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT codigo_produto, descricao, status, qtde_disponivel, pedido_bloqueio, cliente_bloqueio
            FROM itens_consultados WHERE consulta_id = ? ORDER BY id ASC
        """, (consulta_id,))
        return [dict(row) for row in cursor.fetchall()]


# -----------------------------------------------------------------------------
# 3. MOTOR DE NEGÓCIO E PARSING DE PLANILHAS FÍSICAS (SUPORTE A 85MB VIA DISCO)
# -----------------------------------------------------------------------------
def sanitizar_codigo(codigo: Any) -> str:
    if pd.isna(codigo) or codigo is None:
        return ""
    val_str = str(codigo).strip()
    if val_str.endswith(".0"):
        val_str = val_str[:-2]
    return val_str.upper()

def carregar_dataframe_saldo(caminho_arquivo: str) -> pd.DataFrame:
    if not os.path.exists(caminho_arquivo):
        raise FileNotFoundError(f"Planilha de saldo não encontrada: {caminho_arquivo}")
    
    # Tenta ler com header na linha 5 (índice 4), com fallback dinâmico
    try:
        df = pd.read_excel(caminho_arquivo, sheet_name=ABA_SALDO, header=HEADER_LINHA_SALDO, dtype=str)
    except Exception:
        df = pd.read_excel(caminho_arquivo, sheet_name=0, header=HEADER_LINHA_SALDO, dtype=str)

    df.columns = [str(c).strip().upper() for c in df.columns]
    
    # Se a linha de header não era 4, busca dinamicamente a linha que contém "PRODUTO" e "LOCAL"
    if "PRODUTO" not in df.columns or "LOCAL" not in df.columns:
        df_raw = pd.read_excel(caminho_arquivo, sheet_name=0, header=None, nrows=10, dtype=str)
        header_found = 0
        for r_idx, row in df_raw.iterrows():
            row_str = " ".join([str(v) for v in row.values if pd.notna(v)]).upper()
            if "PRODUTO" in row_str and "LOCAL" in row_str:
                header_found = r_idx
                break
        df = pd.read_excel(caminho_arquivo, sheet_name=0, header=header_found, dtype=str)
        df.columns = [str(c).strip().upper() for c in df.columns]

    if "DESCRIÇÃO" not in df.columns and "DESCRICAO" in df.columns:
        df["DESCRIÇÃO"] = df["DESCRICAO"]

    df["QTDE_NUMERIC"] = pd.to_numeric(df["QTDE"], errors="coerce").fillna(0.0)
    df["PRODUTO_CLEAN"] = df["PRODUTO"].apply(sanitizar_codigo)
    df["LOCAL_CLEAN"] = df["LOCAL"].apply(lambda x: str(x).strip() if pd.notna(x) else "")
    df["FILIAL_CLEAN"] = df["FILIAL"].apply(lambda x: str(x).strip().upper() if pd.notna(x) else "")
    return df

def carregar_dataframe_pedidos(caminho_arquivo: str) -> pd.DataFrame:
    if not os.path.exists(caminho_arquivo):
        raise FileNotFoundError(f"Planilha de pedidos não encontrada: {caminho_arquivo}")
    
    engine_sel = "xlrd" if caminho_arquivo.lower().endswith(".xls") else "openpyxl"
    try:
        df = pd.read_excel(caminho_arquivo, sheet_name=ABA_PEDIDOS, header=HEADER_LINHA_PEDIDOS, dtype=str, engine=engine_sel)
    except Exception:
        try:
            df = pd.read_excel(caminho_arquivo, sheet_name=0, header=HEADER_LINHA_PEDIDOS, dtype=str, engine=engine_sel)
        except Exception:
            df = pd.read_excel(caminho_arquivo, sheet_name=0, header=0, dtype=str, engine=engine_sel)

    df.columns = [str(c).strip().upper() for c in df.columns]

    if "PRODUTO" not in df.columns or "BLOQUEIO" not in df.columns:
        df_raw = pd.read_excel(caminho_arquivo, sheet_name=0, header=None, nrows=10, dtype=str, engine=engine_sel)
        header_found = 4
        for r_idx, row in df_raw.iterrows():
            row_str = " ".join([str(v) for v in row.values if pd.notna(v)]).upper()
            if "PRODUTO" in row_str and "BLOQUEIO" in row_str:
                header_found = r_idx
                break
        df = pd.read_excel(caminho_arquivo, sheet_name=0, header=header_found, dtype=str, engine=engine_sel)
        df.columns = [str(c).strip().upper() for c in df.columns]

    df["PRODUTO_CLEAN"] = df["PRODUTO"].apply(sanitizar_codigo)
    df["LOCAL_CLEAN"] = df["LOCAL"].apply(lambda x: str(x).strip() if pd.notna(x) else "")
    df["BLOQUEIO_CLEAN"] = df["BLOQUEIO"].apply(lambda x: str(x).strip().upper() if pd.notna(x) else "")
    return df


# -----------------------------------------------------------------------------
# 4. SERVIDOR FLASK E ROTAS DA APLICAÇÃO WEB
# -----------------------------------------------------------------------------
app = Flask(__name__, template_folder="templates", static_folder="static")
app.config['MAX_CONTENT_LENGTH'] = 500 * 1024 * 1024

init_db()

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/status-bases", methods=["GET"])
def api_status_bases():
    caminho_saldo = resolver_caminho_saldo()
    caminho_pedidos = resolver_caminho_pedidos()

    with get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT COUNT(*) FROM cache_saldo;")
        cnt_saldo = cursor.fetchone()[0]
        cursor.execute("SELECT COUNT(*) FROM cache_pedidos;")
        cnt_pedidos = cursor.fetchone()[0]
    
    pronto = (cnt_saldo > 0) or (os.path.exists(caminho_saldo) and os.path.exists(caminho_pedidos))
    return jsonify({
        "saldo_disponivel": cnt_saldo > 0 or os.path.exists(caminho_saldo),
        "saldo_count": cnt_saldo,
        "saldo_caminho": caminho_saldo,
        "pedidos_disponivel": cnt_pedidos > 0 or os.path.exists(caminho_pedidos),
        "pedidos_count": cnt_pedidos,
        "pedidos_caminho": caminho_pedidos,
        "pronto": pronto
    })

@app.route("/api/upload", methods=["POST"])
def api_upload():
    """
    Recebe os arquivos enviados diretamente do cliente (suporta arquivos de 85MB .xls).
    Processa e indexa no SQLite de forma garantida sem estourar a memória do navegador.
    """
    try:
        arquivo_saldo = request.files.get("arquivo_saldo")
        arquivo_pedidos = request.files.get("arquivo_pedidos")

        if arquivo_saldo:
            ext = os.path.splitext(arquivo_saldo.filename)[1]
            dest_saldo = DATA_DIR / f"saldo_consolidado{ext}"
            arquivo_saldo.save(dest_saldo)
            logger.info(f"Processando arquivo de saldo via servidor: {dest_saldo}")
            df_saldo = carregar_dataframe_saldo(str(dest_saldo))
            desc_col = "DESCRIÇÃO" if "DESCRIÇÃO" in df_saldo.columns else ("DESCRICAO" if "DESCRICAO" in df_saldo.columns else "PRODUTO")
            filial_col = "FILIAL" if "FILIAL" in df_saldo.columns else "LOCAL"
            registros = df_saldo[["PRODUTO_CLEAN", desc_col, "QTDE_NUMERIC", "LOCAL_CLEAN", filial_col]].values.tolist()
            salvar_cache_saldo(registros, reset=True)
            logger.info(f"Saldo indexado via servidor com sucesso ({len(registros)} registros).")

        if arquivo_pedidos:
            ext = os.path.splitext(arquivo_pedidos.filename)[1]
            dest_pedidos = DATA_DIR / f"pedidos_nao_entregues{ext}"
            arquivo_pedidos.save(dest_pedidos)
            logger.info(f"Processando arquivo de pedidos via servidor: {dest_pedidos}")
            df_pedidos = carregar_dataframe_pedidos(str(dest_pedidos))
            ped_col = "PEDIDO" if "PEDIDO" in df_pedidos.columns else "PRODUTO"
            cli_col = "CLIENTE" if "CLIENTE" in df_pedidos.columns else "PRODUTO"
            registros = df_pedidos[["PRODUTO_CLEAN", "LOCAL_CLEAN", "BLOQUEIO_CLEAN", ped_col, cli_col]].values.tolist()
            salvar_cache_pedidos(registros, reset=True)
            logger.info(f"Pedidos indexados via servidor com sucesso ({len(registros)} registros).")

        return jsonify({
            "success": True,
            "message": "Planilhas salvas e indexadas no servidor com sucesso!",
            "saldo_caminho": resolver_caminho_saldo(),
            "pedidos_caminho": resolver_caminho_pedidos()
        })
    except Exception as e:
        logger.error(f"Erro no upload do servidor: {e}", exc_info=True)
        return jsonify({"success": False, "error": str(e)}), 500

@app.route("/api/fast-load", methods=["POST"])
def api_fast_load():
    """
    Recebe os dados extraídos pelo navegador em lotes (chunks).
    Suporta o parâmetro is_first_chunk para limpar o cache no primeiro lote e anexar nos lotes seguintes.
    """
    try:
        data = request.get_json() or {}
        tipo = data.get("tipo")
        registros = data.get("registros", [])
        is_first_chunk = data.get("is_first_chunk", True)

        if tipo == "saldo":
            salvar_cache_saldo(registros, reset=is_first_chunk)
            logger.info(f"Cache de Saldo atualizado com {len(registros)} registros (Reset: {is_first_chunk}).")
        elif tipo == "pedidos":
            salvar_cache_pedidos(registros, reset=is_first_chunk)
            logger.info(f"Cache de Pedidos atualizado com {len(registros)} registros (Reset: {is_first_chunk}).")
        else:
            return jsonify({"success": False, "error": "Tipo inválido."}), 400

        return jsonify({
            "success": True,
            "tipo": tipo,
            "count": len(registros),
            "is_first_chunk": is_first_chunk,
            "message": f"Lote de {tipo} indexado com sucesso!"
        })
    except Exception as e:
        logger.error(f"Erro no fast-load: {e}", exc_info=True)
        return jsonify({"success": False, "error": str(e)}), 500

@app.route("/api/consultar", methods=["POST"])
def api_consultar():
    data = request.get_json() or {}
    raw_codigos = data.get("codigos", "")

    if not raw_codigos.strip():
        return jsonify({"success": False, "error": "Informe ao menos um código de produto."}), 400

    linhas = [c.strip() for c in raw_codigos.replace(",", "\n").split("\n") if c.strip()]

    try:
        resultados = consultar_cache_fast(linhas)
        return jsonify({
            "success": True,
            "total_processado": len(resultados),
            "resultados": resultados
        })
    except Exception as e:
        logger.error(f"Erro ao processar consulta: {e}", exc_info=True)
        return jsonify({"success": False, "error": str(e)}), 500

@app.route("/api/buscar-prefixo", methods=["GET"])
def api_buscar_prefixo():
    termo = request.args.get("q", "")
    limite = int(request.args.get("limit", 30))
    resultados = buscar_itens_por_prefixo_db(termo, limit=limite)
    return jsonify({
        "success": True,
        "termo": termo,
        "total": len(resultados),
        "resultados": resultados
    })

@app.route("/api/historico", methods=["GET"])
def api_historico():
    try:
        return jsonify({"success": True, "historico": obter_historico(20)})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@app.route("/api/historico/<int:consulta_id>", methods=["GET"])
def api_detalhes_historico(consulta_id: int):
    try:
        return jsonify({"success": True, "consulta_id": consulta_id, "resultados": obter_detalhes_consulta(consulta_id)})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


if __name__ == "__main__":
    logger.info(f"Iniciando Servidor Unificado na porta {PORT} (0.0.0.0)")
    app.run(host="0.0.0.0", port=PORT, debug=True)
