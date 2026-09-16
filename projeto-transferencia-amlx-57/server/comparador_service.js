import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import https from 'https';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const jsonPath = path.join(__dirname, 'data', 'catalogo_makita_comparador.json');

let catalogoLocal = {};

// Carrega o catálogo em memória com tolerância a falha
export function carregarCatalogoLocal() {
  try {
    if (fs.existsSync(jsonPath)) {
      const data = fs.readFileSync(jsonPath, 'utf-8');
      catalogoLocal = JSON.parse(data);
      console.log(`📦 [Comparador] ${Object.keys(catalogoLocal).length} ferramentas carregadas em cache de memória.`);
    } else {
      console.warn('⚠️ [Comparador] Arquivo de catálogo local ainda não foi gerado.');
    }
  } catch (err) {
    console.error('❌ [Comparador] Erro ao carregar catálogo:', err.message);
  }
}

// Inicializa no carregamento do módulo
carregarCatalogoLocal();

/**
 * Normaliza o código da ferramenta para busca flexível
 */
export function normalizarCodigo(cod) {
  if (!cod) return '';
  return cod.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Busca sugestões de ferramentas para o autocomplete do frontend
 */
export function buscarSugestoes(termo, limite = 10) {
  const t = normalizarCodigo(termo);
  if (!t) return [];

  const codigos = Object.keys(catalogoLocal);
  const exatos = [];
  const contem = [];

  for (const cod of codigos) {
    if (cod.startsWith(t)) {
      exatos.push({
        codigo: cod,
        nome: catalogoLocal[cod].modelo_consultado.nome_completo,
        categoria: catalogoLocal[cod].categoria
      });
    } else if (cod.includes(t)) {
      contem.push({
        codigo: cod,
        nome: catalogoLocal[cod].modelo_consultado.nome_completo,
        categoria: catalogoLocal[cod].categoria
      });
    }
    if (exatos.length >= limite) break;
  }

  return [...exatos, ...contem].slice(0, limite);
}

/**
 * Retorna os dados de comparação da ferramenta
 */
export async function obterComparacao(codigoOriginal) {
  const cod = normalizarCodigo(codigoOriginal);
  if (!cod) return null;

  // 1. Procura no cache de memória
  if (catalogoLocal[cod]) {
    return { origem: 'cache_local', ...catalogoLocal[cod] };
  }

  // 2. Procura com sufixos ou sem sufixo Z/RTE/RFX
  const semSufixo = cod.replace(/(Z|RF[A-Z0-9]*|RT[A-Z0-9]*)$/, '');
  if (catalogoLocal[semSufixo]) {
    return { origem: 'cache_local_aproximado', ...catalogoLocal[semSufixo] };
  }

  // Procura em todo o catálogo por substring no código
  for (const k of Object.keys(catalogoLocal)) {
    if (k.startsWith(semSufixo) || semSufixo.startsWith(k)) {
      return { origem: 'cache_local_parcial', ...catalogoLocal[k] };
    }
  }

  return null;
}
