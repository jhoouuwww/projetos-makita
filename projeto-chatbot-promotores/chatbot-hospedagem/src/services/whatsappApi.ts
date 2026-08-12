/**
 * whatsappApi.ts
 * Serviço de envio de mensagens via API externa Makita (VM).
 * Substitui o client.sendMessage() do whatsapp-web.js.
 */

import axios from 'axios';
import { logger } from '../utils/logger';

const API_URL = process.env.WHATSAPP_API_URL!;
const API_KEY = process.env.WHATSAPP_API_KEY!;

/**
 * Envia uma mensagem de texto para um número via API da VM Makita.
 * @param numero  Número no formato internacional (ex: 5511999999999)
 * @param mensagem Texto da mensagem (suporta formatação WhatsApp e \n)
 */
export async function enviarMensagem(numero: string, mensagem: string): Promise<void> {
  try {
    await axios.post(
      API_URL,
      { numero, mensagem },
      {
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': API_KEY,
        },
        timeout: 15_000,
      },
    );
    logger.debug(`[WhatsAppAPI] Mensagem enviada para ${numero}`);
  } catch (err: any) {
    const status = err?.response?.status;
    const body   = err?.response?.data;
    logger.error(`[WhatsAppAPI] Falha ao enviar para ${numero} — status ${status}:`, body ?? err.message);
    throw err;
  }
}
