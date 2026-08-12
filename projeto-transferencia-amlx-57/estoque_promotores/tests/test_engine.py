import os
import sys
import unittest
import pandas as pd
from pathlib import Path

# Ajustar PYTHONPATH
BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.append(str(BASE_DIR))

from core.engine import (
    sanitizar_codigo,
    analisar_lote_produtos
)
from core.db import init_db
import config

class TestEngineEstoque(unittest.TestCase):

    def setUp(self):
        # Usar banco temporário para os testes
        config.DB_PATH = BASE_DIR / "tests" / "test_temp.db"
        init_db()

        # Criar arquivos mock para o teste
        self.mock_saldo_path = BASE_DIR / "tests" / "mock_saldo.xlsx"
        self.mock_pedidos_path = BASE_DIR / "tests" / "mock_pedidos.xls"

        config.resolver_caminho_saldo = lambda: str(self.mock_saldo_path)
        config.resolver_caminho_pedidos = lambda: str(self.mock_pedidos_path)
        config.SKIP_EXCEL_REFRESH = True  # Pular win32com em teste unitário

        # DataFrame de Saldo Mock
        df_saldo = pd.DataFrame([
            {"PRODUTO": "DHP490WVX", "LOCAL": "57", "QTDE": 15, "FILIAL": "MBR", "DESCRIÇÃO": "PARAFUSADEIRA BATERIA 18V"},
            {"PRODUTO": "000000-9", "LOCAL": "57", "QTDE": 0, "FILIAL": "MBR", "DESCRIÇÃO": "ITEM SEM SALDO"},
            {"PRODUTO": "0010406160", "LOCAL": "57", "QTDE": 22, "FILIAL": "MBR", "DESCRIÇÃO": "PARAFUSO DA FLANGE"},
            {"PRODUTO": "OUTROLOCAL", "LOCAL": "10", "QTDE": 50, "FILIAL": "MBR", "DESCRIÇÃO": "ITEM LOCAL DIFERENTE"},
        ])
        df_saldo.to_excel(self.mock_saldo_path, sheet_name=config.ABA_SALDO, index=False)

        # DataFrame de Pedidos Mock (header na linha 5 -> criar 4 linhas vazias antes)
        data_pedidos = [
            {"PRODUTO": "DHP490WVX", "LOCAL": "57", "BLOQUEIO": "AF", "PEDIDO": "127333", "CLIENTE": "21182 - CLIENTE ALFA"},
            {"PRODUTO": "0010406160", "LOCAL": "57", "BLOQUEIO": "E:02 C:01", "PEDIDO": "999999", "CLIENTE": "OUTRO CLIENTE"},
        ]
        df_pedidos_raw = pd.DataFrame(data_pedidos)
        
        # Salva em excel com header na linha 5
        with pd.ExcelWriter(self.mock_pedidos_path, engine="openpyxl") as writer:
            # Escreve 4 linhas de padding
            pd.DataFrame([[""]]*4).to_excel(writer, sheet_name=config.ABA_PEDIDOS, header=False, index=False)
            df_pedidos_raw.to_excel(writer, sheet_name=config.ABA_PEDIDOS, startrow=4, index=False)

        config.HEADER_LINHA_PEDIDOS = 4

    def tearDown(self):
        # Limpa arquivos temporários
        for p in [self.mock_saldo_path, self.mock_pedidos_path, config.DB_PATH]:
            if os.path.exists(p):
                try:
                    os.remove(p)
                except Exception:
                    pass

    def test_sanitizacao_codigo(self):
        self.assertEqual(sanitizar_codigo("  dhp490wvx "), "DHP490WVX")
        self.assertEqual(sanitizar_codigo("0010406160.0"), "0010406160")
        self.assertEqual(sanitizar_codigo(None), "")

    def test_analise_lote(self):
        codigos = [
            "DHP490WVX",            # Deve ser BLOQUEADO (Tem saldo no local 57, mas tem bloqueio AF no pedido 127333)
            "000000-9",             # Deve ser SEM_ESTOQUE (Qtde 0 no local 57)
            "0010406160",           # Deve ser DISPONIVEL (Tem saldo 22 no local 57, bloqueio não é AF e sim 'E:02 C:01')
            "CODIGOINEXISTENTE123" # Deve ser NAO_ENCONTRADO
        ]

        res = analisar_lote_produtos(codigos, force_refresh=False)
        self.assertEqual(len(res), 4)

        map_res = {r["codigo_produto"]: r for r in res}

        self.assertEqual(map_res["DHP490WVX"]["status"], "BLOQUEADO")
        self.assertEqual(map_res["DHP490WVX"]["pedido_bloqueio"], "127333")

        self.assertEqual(map_res["000000-9"]["status"], "SEM_ESTOQUE")
        
        self.assertEqual(map_res["0010406160"]["status"], "DISPONIVEL")
        
        self.assertEqual(map_res["CODIGOINEXISTENTE123"]["status"], "NAO_ENCONTRADO")

if __name__ == "__main__":
    unittest.main()
