import { validarHotelPlaces } from '../services/googlePlaces';
import type { HotelData } from '../fsm/states';

/**
 * validarHotel.ts
 * Valida um hotel indicado pelo usuário via Google Places.
 * Delega para o serviço googlePlaces — camada de tool isolada
 * para facilitar mock em testes.
 */
export async function validarHotel(
  nomeHotel: string,
  cidade: string,
): Promise<HotelData | null> {
  return validarHotelPlaces(nomeHotel, cidade);
}
