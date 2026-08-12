import Fuse from 'fuse.js';
import { logger } from '../utils/logger';

/**
 * buscarCidade.ts
 * Autocomplete de cidade por similaridade textual (fuzzy match via Fuse.js).
 * Lista cobre as principais cidades onde promotores Makita atuam,
 * com foco nas regiões Sul, Sudeste, Centro-Oeste, Norte e Nordeste.
 *
 * Adicione cidades à lista conforme a necessidade operacional.
 */

interface Cidade {
  nome: string;
  estado: string;
  label: string; // "Nome - UF"
}

const CIDADES: Cidade[] = [
  // São Paulo
  { nome: 'São Paulo', estado: 'SP', label: 'São Paulo - SP' },
  { nome: 'Campinas', estado: 'SP', label: 'Campinas - SP' },
  { nome: 'Santo André', estado: 'SP', label: 'Santo André - SP' },
  { nome: 'São Bernardo do Campo', estado: 'SP', label: 'São Bernardo do Campo - SP' },
  { nome: 'São José dos Campos', estado: 'SP', label: 'São José dos Campos - SP' },
  { nome: 'Sorocaba', estado: 'SP', label: 'Sorocaba - SP' },
  { nome: 'Ribeirão Preto', estado: 'SP', label: 'Ribeirão Preto - SP' },
  { nome: 'Bauru', estado: 'SP', label: 'Bauru - SP' },
  { nome: 'Jundiaí', estado: 'SP', label: 'Jundiaí - SP' },
  { nome: 'Piracicaba', estado: 'SP', label: 'Piracicaba - SP' },
  { nome: 'São Carlos', estado: 'SP', label: 'São Carlos - SP' },
  { nome: 'Marília', estado: 'SP', label: 'Marília - SP' },
  { nome: 'Presidente Prudente', estado: 'SP', label: 'Presidente Prudente - SP' },
  { nome: 'Araçatuba', estado: 'SP', label: 'Araçatuba - SP' },
  { nome: 'Santos', estado: 'SP', label: 'Santos - SP' },
  { nome: 'Guarulhos', estado: 'SP', label: 'Guarulhos - SP' },
  { nome: 'Osasco', estado: 'SP', label: 'Osasco - SP' },
  { nome: 'Mogi das Cruzes', estado: 'SP', label: 'Mogi das Cruzes - SP' },
  // Rio de Janeiro
  { nome: 'Rio de Janeiro', estado: 'RJ', label: 'Rio de Janeiro - RJ' },
  { nome: 'Niterói', estado: 'RJ', label: 'Niterói - RJ' },
  { nome: 'Duque de Caxias', estado: 'RJ', label: 'Duque de Caxias - RJ' },
  { nome: 'Nova Iguaçu', estado: 'RJ', label: 'Nova Iguaçu - RJ' },
  { nome: 'Campos dos Goytacazes', estado: 'RJ', label: 'Campos dos Goytacazes - RJ' },
  { nome: 'Petrópolis', estado: 'RJ', label: 'Petrópolis - RJ' },
  { nome: 'Volta Redonda', estado: 'RJ', label: 'Volta Redonda - RJ' },
  // Minas Gerais
  { nome: 'Belo Horizonte', estado: 'MG', label: 'Belo Horizonte - MG' },
  { nome: 'Uberlândia', estado: 'MG', label: 'Uberlândia - MG' },
  { nome: 'Contagem', estado: 'MG', label: 'Contagem - MG' },
  { nome: 'Juiz de Fora', estado: 'MG', label: 'Juiz de Fora - MG' },
  { nome: 'Montes Claros', estado: 'MG', label: 'Montes Claros - MG' },
  { nome: 'Uberaba', estado: 'MG', label: 'Uberaba - MG' },
  { nome: 'Divinópolis', estado: 'MG', label: 'Divinópolis - MG' },
  { nome: 'Governador Valadares', estado: 'MG', label: 'Governador Valadares - MG' },
  // Sul
  { nome: 'Curitiba', estado: 'PR', label: 'Curitiba - PR' },
  { nome: 'Londrina', estado: 'PR', label: 'Londrina - PR' },
  { nome: 'Maringá', estado: 'PR', label: 'Maringá - PR' },
  { nome: 'Cascavel', estado: 'PR', label: 'Cascavel - PR' },
  { nome: 'Foz do Iguaçu', estado: 'PR', label: 'Foz do Iguaçu - PR' },
  { nome: 'Porto Alegre', estado: 'RS', label: 'Porto Alegre - RS' },
  { nome: 'Caxias do Sul', estado: 'RS', label: 'Caxias do Sul - RS' },
  { nome: 'Pelotas', estado: 'RS', label: 'Pelotas - RS' },
  { nome: 'Santa Maria', estado: 'RS', label: 'Santa Maria - RS' },
  { nome: 'Canoas', estado: 'RS', label: 'Canoas - RS' },
  { nome: 'Florianópolis', estado: 'SC', label: 'Florianópolis - SC' },
  { nome: 'Joinville', estado: 'SC', label: 'Joinville - SC' },
  { nome: 'Blumenau', estado: 'SC', label: 'Blumenau - SC' },
  { nome: 'Chapecó', estado: 'SC', label: 'Chapecó - SC' },
  // Centro-Oeste
  { nome: 'Brasília', estado: 'DF', label: 'Brasília - DF' },
  { nome: 'Goiânia', estado: 'GO', label: 'Goiânia - GO' },
  { nome: 'Anápolis', estado: 'GO', label: 'Anápolis - GO' },
  { nome: 'Campo Grande', estado: 'MS', label: 'Campo Grande - MS' },
  { nome: 'Dourados', estado: 'MS', label: 'Dourados - MS' },
  { nome: 'Cuiabá', estado: 'MT', label: 'Cuiabá - MT' },
  // Nordeste
  { nome: 'Salvador', estado: 'BA', label: 'Salvador - BA' },
  { nome: 'Feira de Santana', estado: 'BA', label: 'Feira de Santana - BA' },
  { nome: 'Vitória da Conquista', estado: 'BA', label: 'Vitória da Conquista - BA' },
  { nome: 'Recife', estado: 'PE', label: 'Recife - PE' },
  { nome: 'Caruaru', estado: 'PE', label: 'Caruaru - PE' },
  { nome: 'Fortaleza', estado: 'CE', label: 'Fortaleza - CE' },
  { nome: 'Natal', estado: 'RN', label: 'Natal - RN' },
  { nome: 'João Pessoa', estado: 'PB', label: 'João Pessoa - PB' },
  { nome: 'Maceió', estado: 'AL', label: 'Maceió - AL' },
  { nome: 'Aracaju', estado: 'SE', label: 'Aracaju - SE' },
  { nome: 'São Luís', estado: 'MA', label: 'São Luís - MA' },
  { nome: 'Teresina', estado: 'PI', label: 'Teresina - PI' },
  // Norte
  { nome: 'Manaus', estado: 'AM', label: 'Manaus - AM' },
  { nome: 'Belém', estado: 'PA', label: 'Belém - PA' },
  { nome: 'Porto Velho', estado: 'RO', label: 'Porto Velho - RO' },
  // Espírito Santo
  { nome: 'Vitória', estado: 'ES', label: 'Vitória - ES' },
  { nome: 'Vila Velha', estado: 'ES', label: 'Vila Velha - ES' },
  { nome: 'Serra', estado: 'ES', label: 'Serra - ES' },
];

// Fuse.js configurado para busca fuzzy no campo `label` e `nome`
const fuse = new Fuse(CIDADES, {
  keys: ['nome', 'label'],
  threshold: 0.4,       // 0 = exact, 1 = match anything
  distance: 100,
  minMatchCharLength: 2,
  includeScore: true,
});

export interface CidadeResult {
  label: string;
  nome: string;
  estado: string;
  score: number;
}

/**
 * Busca a cidade mais próxima ao texto digitado pelo usuário.
 * Retorna array ordenado por score (melhor primeiro).
 * Limita a 3 resultados para evitar ambiguidade excessiva.
 */
export function buscarCidade(texto: string): CidadeResult[] {
  const results = fuse.search(texto.trim());
  logger.debug(`[Cidade] Busca: "${texto}" → ${results.length} resultado(s)`);

  return results.slice(0, 3).map((r) => ({
    label: r.item.label,
    nome: r.item.nome,
    estado: r.item.estado,
    score: r.score ?? 1,
  }));
}
