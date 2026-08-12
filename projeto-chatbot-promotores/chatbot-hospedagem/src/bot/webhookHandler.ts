/**
 * webhookHandler.ts
 * Processa mensagens recebidas via webhook da VM Makita.
 * Substitui o messageHandler.ts que dependia do whatsapp-web.js.
 */

import { getOrCreateSession } from '../fsm/sessionStore';
import { processMessage } from '../fsm/stateMachine';
import { enviarMensagem } from '../services/whatsappApi';
import { logger } from '../utils/logger';

/**
 * Corpo esperado no webhook enviado pela VM Makita.
 * Ajuste os campos conforme o formato real da VM caso difira.
 */
export interface WebhookPayload {
  numero: string;     // remetente: "5511999999999" ou "5511999999999@c.us"
  mensagem: string;   // texto da mensagem
  [key: string]: unknown;
}

/** Normaliza o número removendo sufixos WhatsApp (@c.us, @s.whatsapp.net) */
function normalizarNumero(raw: string): string {
  return raw.split('@')[0].replace(/\D/g, '');
}

/**
 * Processa uma mensagem recebida pelo webhook,
 * executa a state machine e envia a resposta via API.
 */
export async function handleWebhook(payload: WebhookPayload): Promise<void> {
  const numero = normalizarNumero(payload.numero);
  const body   = payload.mensagem?.trim() ?? '';

  if (!body) {
    logger.debug(`[Webhook] Mensagem vazia de ${numero} — ignorada.`);
    return;
  }

  // Ignora grupos
  if (payload.numero.endsWith('@g.us')) {
    logger.debug(`[Webhook] Mensagem de grupo ignorada: ${payload.numero}`);
    return;
  }

  logger.info(`[Webhook] Mensagem de ${numero}: "${body.slice(0, 80)}"`);

  try {
    const session = getOrCreateSession(numero);
    const resposta = await processMessage(session, body);

    if (resposta) {
      await enviarMensagem(numero, resposta);
      logger.debug(`[Webhook] Resposta enviada para ${numero}: "${resposta.slice(0, 80)}"`);
    }
  } catch (err) {
    logger.error(`[Webhook] Erro ao processar mensagem de ${numero}:`, err);
    try {
      await enviarMensagem(
        numero,
        '⚠️ Ocorreu um problema técnico. Por favor, tente novamente em alguns instantes.',
      );
    } catch (sendErr) {
      logger.error('[Webhook] Falha ao enviar mensagem de erro:', sendErr);
    }
  }
}
