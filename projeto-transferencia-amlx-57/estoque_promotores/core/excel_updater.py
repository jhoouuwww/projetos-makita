import os
import sys
import time
import logging
from typing import Dict
from pathlib import Path

sys.path.append(str(Path(__file__).resolve().parent.parent))
from config import ARQUIVO_SALDO_PATH, ARQUIVO_PEDIDOS_PATH, SKIP_EXCEL_REFRESH

logger = logging.getLogger(__name__)

def refresh_excel_file(file_path: str, timeout_seconds: int = 45) -> bool:
    """
    Atualiza conexões de dados em uma planilha Excel via automação COM (win32com).
    Força BackgroundQuery = False para garantir execução síncrona.
    """
    if SKIP_EXCEL_REFRESH or sys.platform != "win32":
        logger.info(f"[ExcelUpdater] Modo desativado ou ambiente não-Windows ({sys.platform}). Ignorando refresh COM para: {file_path}")
        return True

    if not os.path.exists(file_path):
        raise FileNotFoundError(f"Arquivo de origem não encontrado: {file_path}")

    try:
        import win32com.client
        import pythoncom
    except ImportError:
        logger.warning("[ExcelUpdater] pywin32 não está instalado neste ambiente. Ignorando refresh COM.")
        return False

    pythoncom.CoInitialize()
    excel = None
    wb = None
    try:
        logger.info(f"[ExcelUpdater] Iniciando instância oculta do Excel COM para atualizar: {file_path}")
        excel = win32com.client.DispatchEx("Excel.Application")
        excel.DisplayAlerts = False
        excel.Visible = False
        excel.ScreenUpdating = False

        wb = excel.Workbooks.Open(os.path.abspath(file_path), ReadOnly=False, UpdateLinks=False)

        # Configura conexões para consulta síncrona (não assíncrona)
        for conn in wb.Connections:
            try:
                if hasattr(conn, "OLEDBConnection"):
                    conn.OLEDBConnection.BackgroundQuery = False
                elif hasattr(conn, "ODBCConnection"):
                    conn.ODBCConnection.BackgroundQuery = False
            except Exception as e:
                logger.debug(f"[ExcelUpdater] Não foi possível alterar BackgroundQuery na conexão {conn.Name}: {e}")

        # Dispara o RefreshAll
        wb.RefreshAll()

        # Aguarda conclusões pendentes de cálculo e queries
        start_time = time.time()
        while True:
            try:
                excel.CalculateUntilAsyncQueriesDone()
            except Exception:
                pass
            
            if excel.Ready:
                break
            
            if time.time() - start_time > timeout_seconds:
                logger.warning(f"[ExcelUpdater] Timeout ({timeout_seconds}s) atingido ao aguardar refresh de {file_path}")
                break
            time.sleep(0.5)

        wb.Save()
        logger.info(f"[ExcelUpdater] Planilha atualizada e salva com sucesso: {file_path}")
        return True

    except Exception as e:
        logger.error(f"[ExcelUpdater] Erro ao atualizar a planilha via Excel COM ({file_path}): {e}")
        raise RuntimeError(f"Falha na automação COM do Excel para {file_path}: {e}")
    finally:
        if wb:
            try:
                wb.Close(SaveChanges=True)
            except Exception:
                pass
        if excel:
            try:
                excel.Quit()
            except Exception:
                pass
        pythoncom.CoUninitialize()

def atualizar_bases_origem() -> Dict[str, bool]:
    """Atualiza os dois arquivos de origem (Saldo Consolidado e Pedidos Não Entregues)."""
    res_saldo = refresh_excel_file(ARQUIVO_SALDO_PATH)
    res_pedidos = refresh_excel_file(ARQUIVO_PEDIDOS_PATH)
    return {
        "saldo": res_saldo,
        "pedidos": res_pedidos
    }
