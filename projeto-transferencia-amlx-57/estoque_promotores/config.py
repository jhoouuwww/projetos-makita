import os
import glob
from pathlib import Path

# Diretórios da aplicação
BASE_DIR = Path(__file__).resolve().parent
HOME_DIR = BASE_DIR.parent
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(exist_ok=True)

# Banco de dados SQLite local
DB_PATH = BASE_DIR / "estoque_promotores.db"

def resolver_caminho_saldo() -> str:
    """Busca dinamicamente a planilha de Saldo Consolidado em vários locais possíveis."""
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
    """Busca dinamicamente a planilha de Pedidos Não Entregues em vários locais possíveis."""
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

# Propriedades dinâmicas
@property
def ARQUIVO_SALDO_PATH():
    return resolver_caminho_saldo()

@property
def ARQUIVO_PEDIDOS_PATH():
    return resolver_caminho_pedidos()

ABA_SALDO = "Base"
HEADER_LINHA_SALDO = 0

ABA_PEDIDOS = "Pedidos Não Entregues"
HEADER_LINHA_PEDIDOS = 4

# Constantes de regras de negócio
FILIAL_ALVO = "MBR"
LOCAL_ALVO = "57"
BLOQUEIO_ALVO = "AF"

# Modo simulação / Cloud Shell
SKIP_EXCEL_REFRESH = os.getenv("SKIP_EXCEL_REFRESH", "True").lower() in ("true", "1", "t")

# Porta do Cloud Shell Web Preview
PORT = int(os.getenv("PORT", 8080))
