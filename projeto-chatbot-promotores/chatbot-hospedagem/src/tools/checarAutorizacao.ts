import { getFirestore, Collections } from '../services/firestore';
import type { PromotorAutorizado } from '../fsm/states';
import { logger } from '../utils/logger';

/**
 * checarAutorizacao.ts
 * Verifica se o número de WhatsApp está na coleção `promotores_autorizados`.
 * Retorna os dados do promotor se autorizado, ou null caso contrário.
 */
export async function checarAutorizacao(
  numero_whatsapp: string,
): Promise<(PromotorAutorizado & { numero_whatsapp: string }) | null> {
  const db = getFirestore();

  try {
    // O documento é keyed pelo número (formato: 5511999999999)
    const snap = await db
      .collection(Collections.PROMOTORES_AUTORIZADOS)
      .doc(numero_whatsapp)
      .get();

    if (!snap.exists) {
      logger.info(`[Auth] Número não autorizado: ${numero_whatsapp}`);
      return null;
    }

    const data = snap.data() as PromotorAutorizado;

    if (!data.ativo) {
      logger.info(`[Auth] Promotor inativo: ${numero_whatsapp} (${data.nome})`);
      return null;
    }

    logger.info(`[Auth] Autorizado: ${data.nome} (${numero_whatsapp})`);
    return { ...data, numero_whatsapp };
  } catch (error) {
    logger.error('[Auth] Erro ao verificar autorização:', error);
    throw error;
  }
}
