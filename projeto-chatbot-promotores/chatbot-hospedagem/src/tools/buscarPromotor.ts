import Fuse from 'fuse.js';
import { getFirestore, Collections } from '../services/firestore';
import type { PromotorData } from '../fsm/states';
import { logger } from '../utils/logger';

/**
 * buscarPromotor.ts
 * Busca um promotor na coleção `promotores` do Firestore.
 * Suporta busca por:
 *   - número de WhatsApp exato (se a string for numérica)
 *   - nome aproximado via fuzzy search em todos os promotores
 */

let _cachedPromotores: PromotorData[] | null = null;
let _cacheTs = 0;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutos

async function getAllPromotores(): Promise<PromotorData[]> {
  const now = Date.now();
  if (_cachedPromotores && now - _cacheTs < CACHE_TTL_MS) {
    return _cachedPromotores;
  }

  const db = getFirestore();
  const snap = await db.collection(Collections.PROMOTORES).get();
  _cachedPromotores = snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<PromotorData, 'id'>),
  }));
  _cacheTs = now;
  logger.debug(`[Promotor] Cache atualizado: ${_cachedPromotores.length} promotores`);
  return _cachedPromotores;
}

/**
 * Busca promotor por nome (fuzzy) ou número de WhatsApp (exato).
 * Retorna o melhor match ou null se não encontrar.
 */
export async function buscarPromotor(
  nomeOuNumero: string,
): Promise<PromotorData | null> {
  const query = nomeOuNumero.trim();
  const promotores = await getAllPromotores();

  // Busca por número exato
  const isNumeric = /^\d{10,15}$/.test(query.replace(/\D/g, ''));
  if (isNumeric) {
    const numero = query.replace(/\D/g, '');
    const found = promotores.find((p) => p.numero_whatsapp === numero);
    if (found) {
      logger.info(`[Promotor] Encontrado por número: ${found.nome}`);
      return found;
    }
  }

  // Busca por nome com fuzzy matching
  const fuse = new Fuse(promotores, {
    keys: ['nome'],
    threshold: 0.4,
    minMatchCharLength: 3,
    includeScore: true,
  });

  const results = fuse.search(query);
  if (results.length === 0) {
    logger.info(`[Promotor] Nenhum resultado para: "${query}"`);
    return null;
  }

  const best = results[0].item;
  logger.info(`[Promotor] Melhor match: ${best.nome} (score: ${results[0].score?.toFixed(3)})`);
  return best;
}

/** Invalida o cache (útil após adição de novo promotor) */
export function invalidarCachePromotores(): void {
  _cachedPromotores = null;
  _cacheTs = 0;
}
