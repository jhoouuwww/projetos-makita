import sqlite3
from datetime import datetime
from typing import List, Dict, Any
from pathlib import Path
import sys

sys.path.append(str(Path(__file__).resolve().parent.parent))
from config import DB_PATH

def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    """Inicializa as tabelas de histórico e cache indexado (preservando todos os itens da planilha)."""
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

def salvar_cache_saldo(registros: Any):
    """Armazena 100% das linhas da planilha Saldo Consolidado no SQLite."""
    if not registros:
        return
    
    if isinstance(registros[0], dict):
        dados = [(r.get("produto"), r.get("descricao"), r.get("qtde"), r.get("local"), r.get("filial")) for r in registros]
    else:
        dados = registros

    with get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM cache_saldo;")
        cursor.executemany("""
            INSERT INTO cache_saldo (produto, descricao, qtde, local, filial)
            VALUES (?, ?, ?, ?, ?);
        """, dados)
        conn.commit()

def salvar_cache_pedidos(registros: Any):
    """Armazena 100% das linhas da planilha Pedidos Não Entregues no SQLite."""
    if not registros:
        return

    if isinstance(registros[0], dict):
        dados = [(r.get("produto"), r.get("local"), r.get("bloqueio"), r.get("pedido"), r.get("cliente")) for r in registros]
    else:
        dados = registros

    with get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM cache_pedidos;")
        cursor.executemany("""
            INSERT INTO cache_pedidos (produto, local, bloqueio, pedido, cliente)
            VALUES (?, ?, ?, ?, ?);
        """, dados)
        conn.commit()

def consultar_cache_fast(codigos: List[str]) -> List[Dict[str, Any]]:
    """
    Retorna TODOS os itens presentes na planilha que iniciam com o código/prefixo digitado.
    Não força a seleção de um único item. Exibe todos os produtos correspondentes ao prefixo.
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

            # Buscar TODOS os produtos individuais distintos que coincidem com o prefixo na planilha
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

            # Se não encontrou nenhum produto no Saldo Consolidado -> NAO_ENCONTRADO
            if not produtos_encontrados:
                resultados.append({
                    "codigo_produto": cod_clean,
                    "descricao": "—",
                    "status": "NAO_ENCONTRADO",
                    "qtde_disponivel": 0.0,
                    "detalhe": "Nenhum produto cadastrado com este código/prefixo no Saldo Consolidado"
                })
                continue

            # Para CADA produto individual encontrado com aquele prefixo, calcula estoque e status
            for p_row in produtos_encontrados:
                p_code = p_row["produto"]
                p_desc = p_row["desc"] or "Sem descrição"

                # Calcular quantidade específica para Local 57 e Filial MBR
                cursor.execute("""
                    SELECT SUM(COALESCE(qtde, 0)) AS total_qtde
                    FROM cache_saldo
                    WHERE produto = ? AND local = '57' AND filial = 'MBR';
                """, (p_code,))
                r_qtde = cursor.fetchone()
                qtde_total = float((r_qtde and r_qtde["total_qtde"]) or 0.0)

                # Estágio 1: Se a quantidade no Local 57 / MBR for <= 0 -> SEM_ESTOQUE
                if qtde_total <= 0:
                    resultados.append({
                        "codigo_produto": p_code,
                        "descricao": p_desc,
                        "status": "SEM_ESTOQUE",
                        "qtde_disponivel": qtde_total,
                        "detalhe": f"Sem saldo no Local 57 / Filial MBR (Qtde 57 = {qtde_total})"
                    })
                    continue

                # Estágio 2: Verificar Bloqueio AF no Local 57 em Pedidos Não Entregues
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
    """
    Busca autocomplete em TODOS os produtos cadastrados no Saldo Consolidado.
    """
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
