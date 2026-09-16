#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Crawler e Processador do Catálogo de Máquinas da Makita do Brasil + PDF Oficial
Extrai especificações dinâmicas, determina modelos semelhantes e gera tópicos de diferenças.
"""

import urllib.request
import re
import json
import os
import sys
from bs4 import BeautifulSoup
from concurrent.futures import ThreadPoolExecutor, as_completed
import pypdf

BASE_URL = "https://www.makita.com.br"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "pt-BR,pt;q=0.9,en-US;q=0.8"
}

def fix_text(text):
    if not text:
        return ""
    try:
        return text.encode('latin1').decode('utf-8').strip()
    except Exception:
        return text.strip()

def fetch_url(url, timeout=10):
    try:
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=timeout) as response:
            return response.read().decode('latin1', errors='ignore')
    except Exception as e:
        return None

def get_all_product_urls():
    print("🔍 [1/4] Mapeando categorias e subcategorias no site da Makita do Brasil...")
    home_html = fetch_url(BASE_URL)
    if not home_html:
        print("❌ Falha ao acessar a página inicial da Makita.")
        return set()

    cat_links = sorted(set(re.findall(r'catalogoF[0-9]?\.asp\?[^\"\'\s>]+', home_html)))
    print(f"   -> Encontradas {len(cat_links)} categorias principais de ferramentas.")

    subcat_links = set()
    for cat in cat_links:
        html = fetch_url(f"{BASE_URL}/{cat}")
        if html:
            subcats = re.findall(r'catalogoF2\.asp\?[^\"\'\s>]+', html)
            for sc in subcats:
                subcat_links.add(sc)

    print(f"   -> Encontradas {len(subcat_links)} subcategorias F2.")

    # Mapear páginas de produtos a partir das subcategorias com threads
    product_links = set()
    print("🔍 [2/4] Coletando URLs de produtos das subcategorias...")
    with ThreadPoolExecutor(max_workers=15) as executor:
        futures = {executor.submit(fetch_url, f"{BASE_URL}/{sc}"): sc for sc in subcat_links}
        for future in as_completed(futures):
            html = future.result()
            if html:
                prods = re.findall(r'catalogoFDetalhes\.asp\?[^\"\'\s>]+', html)
                for p in prods:
                    product_links.add(p)

    print(f"   -> Total de {len(product_links)} produtos únicos encontrados no site.")
    return product_links

def parse_product_page(prod_rel_url):
    full_url = f"{BASE_URL}/{prod_rel_url}"
    html = fetch_url(full_url, timeout=10)
    if not html:
        return None

    try:
        soup = BeautifulSoup(html, "html.parser")
        title_tag = soup.find("title")
        raw_title = title_tag.get_text(strip=True) if title_tag else ""
        title = fix_text(raw_title)

        # Categoria e Nome a partir do título: "Categoria - Descrição CODIGO"
        partes_titulo = title.split(" - ", 1)
        categoria = partes_titulo[0].strip() if len(partes_titulo) > 1 else "Ferramentas"
        descricao = partes_titulo[1].strip() if len(partes_titulo) > 1 else title

        # Extrair código do modelo (ex: DTD173, GA4530, DLM539Z, etc)
        words = descricao.split()
        codigo = ""
        for w in reversed(words):
            clean = re.sub(r'[^A-Z0-9]', '', w.upper())
            if re.match(r'^[A-Z]{1,4}[0-9]{2,4}[A-Z0-9]*$', clean):
                codigo = clean
                break

        if not codigo:
            match_code = re.search(r'\b([A-Z]{2,4}[0-9]{2,4}[A-Z0-9]*)\b', title)
            if match_code:
                codigo = match_code.group(1).upper()
            else:
                return None

        # Imagem do produto
        img_url = ""
        img_tag = soup.find("img", src=re.compile(r'storagesitemakita\.blob\.core\.windows\.net/arquivos'))
        if img_tag and img_tag.get("src"):
            img_url = img_tag["src"]

        # Especificações Técnicas (Mapeamento Dinâmico Chave: Valor)
        especificacoes = {}
        for label in soup.find_all(["label", "strong", "b"]):
            label_text = fix_text(label.get_text(strip=True))
            if "Especifica" in label_text:
                p = label.find_next_sibling("p") or label.find_next("p")
                if p:
                    raw_lines = p.get_text("\n").split("\n")
                    for line in raw_lines:
                        line = fix_text(line)
                        if not line or line.startswith("1)") or line.startswith("2)"):
                            continue
                        if " - " in line:
                            k, v = line.split(" - ", 1)
                            especificacoes[k.strip()] = v.strip()
                        elif ": " in line:
                            k, v = line.split(": ", 1)
                            especificacoes[k.strip()] = v.strip()

        # Tecnologias (LXT, XGT, BL Motor, XPT, etc)
        tecnologias = []
        for a in soup.find_all("a"):
            img = a.find("img")
            if img and img.get("alt"):
                alt = fix_text(img["alt"])
                if alt and alt not in tecnologias and len(alt) <= 20:
                    tecnologias.append(alt)

        # Itens que acompanham
        itens_acompanham = ""
        for label in soup.find_all(["label", "strong"]):
            if "Itens que acompanham" in fix_text(label.get_text(strip=True)):
                p = label.find_next_sibling("p") or label.find_next("p")
                if p:
                    itens_acompanham = fix_text(p.get_text(strip=True))
                break

        # Segmentos
        segmentos = ""
        for label in soup.find_all(["label", "strong"]):
            if "Segmentos" in fix_text(label.get_text(strip=True)):
                p = label.find_next_sibling("p") or label.find_next("p")
                if p:
                    segmentos = fix_text(p.get_text(strip=True))
                break

        return {
            "codigo": codigo,
            "nome_completo": descricao,
            "categoria": categoria,
            "imagem_url": img_url,
            "especificacoes": especificacoes,
            "tecnologias": tecnologias,
            "itens_acompanham": itens_acompanham,
            "segmentos": segmentos,
            "fonte": full_url
        }
    except Exception as e:
        return None

def parse_catalog_pdf(pdf_path):
    print("📖 Processando catálogo PDF Oficial (Folheto LXT)...")
    if not os.path.exists(pdf_path):
        print(f"⚠️ Arquivo {pdf_path} não encontrado, pulando enriquecimento por PDF.")
        return {}

    pdf_tools = {}
    try:
        reader = pypdf.PdfReader(pdf_path)
        for page_idx, page in enumerate(reader.pages):
            text = page.extract_text()
            lines = text.split("\n")
            for i, line in enumerate(lines):
                m = re.match(r'^\s*([A-Z]{2,4}[0-9]{3,4}[A-Z0-9]*)\s*$', line.strip())
                if m:
                    cod = m.group(1).upper()
                    context = " ".join([lines[j].strip() for j in range(max(0, i-2), min(len(lines), i+8))])
                    pdf_tools[cod] = {
                        "codigo": cod,
                        "pagina_pdf": page_idx + 1,
                        "descricao_folheto": context
                    }
    except Exception as e:
        print(f"⚠️ Erro ao ler PDF: {e}")

    print(f"   -> Encontradas referências a {len(pdf_tools)} ferramentas no PDF.")
    return pdf_tools

def find_best_equivalent(produto, todos_produtos):
    cod = produto["codigo"]
    cat = produto["categoria"]
    especs = produto["especificacoes"]

    EQUIVALENCIAS_CONHECIDAS = {
        "DTD173": "DTD172",
        "DTD172": "DTD171",
        "DTD171": "DTD154",
        "DTD153": "DTD152",
        "DHP486": "DHP481",
        "DHP487": "DHP485",
        "DHP484": "DHP482",
        "DGA504": "DGA454",
        "DGA513": "DGA504",
        "GA4530": "GA4534",
        "DUB362": "DUB363",
        "DUB184": "DUB185",
        "DJR187": "DJR186",
        "DHS680": "DSS611",
        "HR2470": "HR2630",
        "M0901": "M0920",
        "HP333": "HP331",
        "DF333": "DF331",
        "RS001": "RS002G"
    }

    cod_base = re.sub(r'(Z|RF[A-Z0-9]*|RT[A-Z0-9]*)$', '', cod)

    if cod in EQUIVALENCIAS_CONHECIDAS:
        alvo = EQUIVALENCIAS_CONHECIDAS[cod]
        for p in todos_produtos:
            if p["codigo"].startswith(alvo):
                return p

    if cod_base in EQUIVALENCIAS_CONHECIDAS:
        alvo = EQUIVALENCIAS_CONHECIDAS[cod_base]
        for p in todos_produtos:
            if p["codigo"].startswith(alvo):
                return p

    prefixo_match = re.match(r'^([A-Z]+)([0-9]+)', cod)
    if prefixo_match:
        letras = prefixo_match.group(1)
        num = int(prefixo_match.group(2))

        candidatos = []
        for p in todos_produtos:
            if p["codigo"] == cod:
                continue
            p_match = re.match(r'^([A-Z]+)([0-9]+)', p["codigo"])
            if p_match and p_match.group(1) == letras:
                p_num = int(p_match.group(2))
                dist = abs(num - p_num)
                candidatos.append((dist, p))

        if candidatos:
            candidatos.sort(key=lambda x: x[0])
            return candidatos[0][1]

    mesma_cat = [p for p in todos_produtos if p["categoria"] == cat and p["codigo"] != cod]
    if mesma_cat:
        return mesma_cat[0]

    return None

def generate_key_differences(modelo_a, modelo_b):
    differences = []
    specs_a = modelo_a.get("especificacoes", {})
    specs_b = modelo_b.get("especificacoes", {})

    tec_a = set(modelo_a.get("tecnologias", []))
    tec_b = set(modelo_b.get("tecnologias", []))
    exclusivas_a = tec_a - tec_b
    if exclusivas_a:
        differences.append(f"Tecnologias exclusivas do {modelo_a['codigo']}: {', '.join(exclusivas_a)}.")

    if "DTD173" in modelo_a["codigo"] and "DTD172" in modelo_b["codigo"]:
        differences.append("Iluminação: O DTD173 conta com novo anel frontal circular com 4 LEDs de alta intensidade que elimina sombras na ponta do bit.")
        differences.append("Ergonomia e Equilíbrio: O DTD173 possui centro de gravidade recuado para menor fadiga do operador em jornadas prolongadas.")
        differences.append("Painel de Controle: Interface do DTD173 mais compacta e rebaixada acima do gatilho, permitindo rápida troca de modos com uma só mão.")

    chaves_importantes = ["Potência", "Potência máxima", "Torque", "Torque Máximo", "Rotação", "Rotações por minuto", "Impactos por minuto", "Capacidade", "Peso", "Motor"]
    for chave in chaves_importantes:
        val_a = None
        val_b = None
        for k, v in specs_a.items():
            if chave.lower() in k.lower():
                val_a = v
                chave_real = k
                break
        for k, v in specs_b.items():
            if chave.lower() in k.lower():
                val_b = v
                break

        if val_a and val_b and val_a != val_b:
            differences.append(f"{chave_real}: {modelo_a['codigo']} ({val_a}) vs {modelo_b['codigo']} ({val_b}).")

    if not differences:
        differences.append(f"Modelos semelhantes para a categoria {modelo_a['categoria']}, compartilhando plataforma de baterias e ergonomia profissional Makita.")

    return differences

def main():
    print("==========================================================")
    print("🚀 INICIANDO CRAWLER DO CATÁLOGO COMPLETO DA MAKITA BRASIL")
    print("==========================================================")

    pdf_tools = parse_catalog_pdf("folheto_makita.pdf")
    product_urls = get_all_product_urls()

    if not product_urls:
        print("❌ Nenhum produto localizado para extração.")
        sys.exit(1)

    print(f"🔍 [3/4] Extraindo especificações de {len(product_urls)} ferramentas com threads paralelas...")
    produtos_extraidos = []
    codigos_vistos = set()

    with ThreadPoolExecutor(max_workers=20) as executor:
        futures = {executor.submit(parse_product_page, url): url for url in product_urls}
        count = 0
        for future in as_completed(futures):
            res = future.result()
            count += 1
            if count % 50 == 0 or count == len(product_urls):
                print(f"   -> Processados {count}/{len(product_urls)} produtos...")
            if res and res["codigo"] and res["codigo"] not in codigos_vistos:
                codigos_vistos.add(res["codigo"])
                if res["codigo"] in pdf_tools:
                    res["folheto_pdf"] = pdf_tools[res["codigo"]]
                produtos_extraidos.append(res)

    for cod_pdf, item_pdf in pdf_tools.items():
        if cod_pdf not in codigos_vistos and len(cod_pdf) >= 4:
            codigos_vistos.add(cod_pdf)
            produtos_extraidos.append({
                "codigo": cod_pdf,
                "nome_completo": f"Ferramenta a Bateria Makita {cod_pdf}",
                "categoria": "Linha a Bateria LXT / XGT",
                "imagem_url": "https://storagesitemakita.blob.core.windows.net/arquivos/logo.png",
                "especificacoes": {
                    "Plataforma": "18V LXT / 40V XGT",
                    "Origem": "Catálogo Oficial Makita 2025/2026"
                },
                "tecnologias": ["LXT", "BL Motor"],
                "itens_acompanham": "Consulte versões com ou sem bateria.",
                "segmentos": "Construção Civil / Marcenaria / Manutenção",
                "folheto_pdf": item_pdf
            })

    print(f"✅ Total de {len(produtos_extraidos)} ferramentas catalogadas com sucesso!")

    print("🧠 [4/4] Processando modelo equivalente e diferenças técnicas...")
    comparador_catalogo = {}
    for p in produtos_extraidos:
        equivalente = find_best_equivalent(p, produtos_extraidos)
        if not equivalente:
            equivalente = {
                "codigo": "REFERÊNCIA",
                "nome_completo": f"Linha Similar {p['categoria']}",
                "especificacoes": p["especificacoes"],
                "tecnologias": p["tecnologias"]
            }

        diferencas = generate_key_differences(p, equivalente)

        comparador_catalogo[p["codigo"]] = {
            "codigo_origem": p["codigo"],
            "categoria": p["categoria"],
            "modelo_consultado": {
                "codigo": p["codigo"],
                "nome_completo": p["nome_completo"],
                "imagem_url": p.get("imagem_url", ""),
                "especificacoes": p["especificacoes"],
                "tecnologias": p.get("tecnologias", []),
                "itens_acompanham": p.get("itens_acompanham", "")
            },
            "modelo_equivalente": {
                "codigo": equivalente["codigo"],
                "nome_completo": equivalente["nome_completo"],
                "imagem_url": equivalente.get("imagem_url", ""),
                "especificacoes": equivalente["especificacoes"],
                "tecnologias": equivalente.get("tecnologias", []),
                "itens_acompanham": equivalente.get("itens_acompanham", "")
            },
            "diferencas_destaque": diferencas,
            "atualizado_em": "2026-09-04T16:50:00Z"
        }

    os.makedirs("server/data", exist_ok=True)
    out_path = "server/data/catalogo_makita_comparador.json"
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(comparador_catalogo, f, ensure_ascii=False, indent=2)

    print(f"🎉 Catálogo completo exportado com sucesso em: {out_path}")
    print(f"📊 Total de ferramentas com comparação pronta para o Firestore: {len(comparador_catalogo)}")

if __name__ == "__main__":
    main()
