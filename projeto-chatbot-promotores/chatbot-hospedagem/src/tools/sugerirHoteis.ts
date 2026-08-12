import { sugerirHoteisPlaces } from '../services/googlePlaces';
import type { HotelData } from '../fsm/states';

/**
 * sugerirHoteis.ts
 * Retorna até 3 hotéis sugeridos para a cidade via Google Places.
 * Thin wrapper — isolamento de camada e testabilidade.
 */
export async function sugerirHoteis(cidade: string): Promise<HotelData[]> {
  return sugerirHoteisPlaces(cidade);
}
