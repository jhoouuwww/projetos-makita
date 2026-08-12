/**
 * googlePlaces.ts
 * ⚠️  Google Places API REMOVIDA — nenhuma chamada externa é feita.
 *
 * O hotel é informado manualmente pelo promotor e aceito sem validação
 * por API de terceiros, evitando qualquer custo ou necessidade de
 * cadastro de cartão de crédito.
 *
 * As funções exportadas mantêm a mesma assinatura para compatibilidade,
 * mas agora operam apenas com os dados digitados pelo usuário.
 */

import { logger } from '../utils/logger';
import type { HotelData } from '../fsm/states';

/**
 * "Valida" um hotel digitado pelo promotor.
 * Sem chamada de API — retorna os dados como informados.
 * Nunca retorna null: qualquer nome não-vazio é aceito.
 */
export async function validarHotelPlaces(
  nomeHotel: string,
  cidade: string,
): Promise<HotelData | null> {
  const nome = nomeHotel.trim();
  if (!nome) return null;

  logger.info(`[Hotel] Hotel aceito conforme digitado: "${nome}" em ${cidade}`);

  return {
    nome,
    endereco: cidade,
    origem: 'indicado',
  };
}

/**
 * Retorna lista vazia — sem Google Places não há sugestão automática.
 * O fluxo de sugestão foi removido; o promotor sempre informa o hotel.
 */
export async function sugerirHoteisPlaces(_cidade: string): Promise<HotelData[]> {
  return [];
}
