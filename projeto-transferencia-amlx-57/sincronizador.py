import firebase_admin
from firebase_admin import credentials, firestore
import argparse
import sys
import csv
import json
import os
from datetime import datetime

def export_transferencias(db, output_file, status_filter='all'):
    print(f"\n📥 Extraindo solicitações do Firestore (Filtro status: {status_filter.upper()})...")
    
    colecao_ref = db.collection("transferencias")
    
    if status_filter != 'all':
        docs = colecao_ref.where("status", "==", status_filter).stream()
    else:
        docs = colecao_ref.stream()
        
    registros = []
    total_docs = 0
    total_itens_detalhados = 0
    
    for doc in docs:
        total_docs += 1
        data = doc.to_dict()
        
        # Formata data se existir
        data_str = ""
        dt = data.get("data_criacao") or data.get("data_registro")
        if dt:
            if hasattr(dt, 'strftime'):
                data_str = dt.strftime('%d/%m/%Y %H:%M:%S')
            else:
                data_str = str(dt)

        base_info = {
            "ID_Documento": doc.id,
            "Status": data.get("status", "Pendente"),
            "Solicitante": data.get("solicitante", ""),
            "Cliente_Destino": data.get("cliente") or data.get("cliente_destino") or "",
            "Revenda_Parceira": data.get("revenda", ""),
            "Objetivo": data.get("objetivo", ""),
            "Motivo": data.get("motivo", ""),
            "Total_Itens": data.get("itens") or data.get("quantidade_itens") or 0,
            "Valor_Total": data.get("valor") or data.get("valor_estimado") or 0.0,
            "Data_Registro": data_str
        }

        items = data.get("items", [])
        if items and isinstance(items, list):
            for item in items:
                total_itens_detalhados += 1
                row = base_info.copy()
                row.update({
                    "Item_SKU": item.get("sku", ""),
                    "Item_Descricao": item.get("desc", ""),
                    "Item_Qtd": item.get("qty", 0),
                    "Item_Saldo_MBR": item.get("disp", 0)
                })
                registros.append(row)
        else:
            row = base_info.copy()
            row.update({
                "Item_SKU": "",
                "Item_Descricao": "",
                "Item_Qtd": 0,
                "Item_Saldo_MBR": 0
            })
            registros.append(row)

    if not registros:
        print("⚠️ Nenhum registro encontrado para exportar.")
        return

    # Garante que o diretório de destino exista
    out_dir = os.path.dirname(output_file)
    if out_dir and not os.path.exists(out_dir):
        os.makedirs(out_dir, exist_ok=True)

    fieldnames = [
        "ID_Documento", "Status", "Solicitante", "Cliente_Destino", 
        "Revenda_Parceira", "Objetivo", "Motivo", "Total_Itens", 
        "Valor_Total", "Data_Registro", "Item_SKU", "Item_Descricao", 
        "Item_Qtd", "Item_Saldo_MBR"
    ]

    # Salva em CSV com codificação utf-8-sig para compatibilidade direta com Excel/Power BI no Windows
    with open(output_file, mode='w', newline='', encoding='utf-8-sig') as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames, delimiter=';')
        writer.writeheader()
        writer.writerows(registros)

    print(f"✅ Exportação concluída com sucesso!")
    print(f"📊 Total de documentos Firestore: {total_docs}")
    print(f"📦 Total de linhas exportadas (com itens): {len(registros)}")
    print(f"📁 Arquivo gerado: {os.path.abspath(output_file)}")

def main():
    parser = argparse.ArgumentParser(description='Sincronizador de Transferências AMX - Nuvem -> Local')
    parser.add_argument('--env', choices=['dev', 'prod'], default='dev', help='Define a base de destino (dev ou prod)')
    parser.add_argument('--action', choices=['export'], default='export', help='Ação a executar: export (Nuvem->Local)')
    parser.add_argument('--status', default='all', help='Filtrar por status na exportação (ex: Aprovado, Pendente, all)')
    parser.add_argument('--output', default='export_transferencias.csv', help='Caminho do arquivo de saída (ex: transferencias.csv ou K:/dados/transferencias.csv)')
    
    args = parser.parse_args()

    json_cred_file = f"makita-logistica-{args.env}.json"
    
    print(f"🔄 Sincronizador AMX - Ambiente: {args.env.upper()}")
    print(f"🔑 Chave de serviço: {json_cred_file}")

    try:
        cred = credentials.Certificate(json_cred_file)
        firebase_admin.initialize_app(cred)
        db = firestore.client()
        print("✅ Banco de Dados conectado com sucesso!")
    except FileNotFoundError:
        print(f"❌ Falha crítica: Arquivo '{json_cred_file}' não localizado.")
        sys.exit(1)
    except Exception as e:
        print(f"❌ Erro de conexão Firestore: {e}")
        sys.exit(1)

    if args.action == 'export':
        export_transferencias(db, args.output, args.status)

if __name__ == "__main__":
    main()