import type { Client, Message } from 'whatsapp-web.js';
import { getOrCreateSession, saveSession } from '../fsm/sessionStore';
import { BotState } from '../fsm/states';
import { processMessage } from '../fsm/stateMachine';
import { logger } from '../utils/logger';

/**
 * messageHandler.ts
 * Roteador de mensagens WhatsApp → state machine.
 * Extrai o número do remetente, recupera/cria a sessão e delega ao stateMachine.
 */

/** Normaliza o número do remetente para o formato internacional sem + */
function extractNumber(from: string): string {
  // whatsapp-web.js retorna no formato "5511999999999@c.us"
  return from.split('@')[0].replace(/\D/g, '');
}

export async function handleMessage(client: Client, message: Message): Promise<void> {
  const numero = extractNumber(message.from);
  const body = message.body?.trim() ?? '';

  if (!body) return; // Ignora mensagens sem texto (mídias, stickers, etc.)

  logger.info(`[Handler] Mensagem de ${numero}: "${body.slice(0, 80)}"`);

  try {
    // Obtém ou cria sessão do usuário
    const session = getOrCreateSession(numero);

    // Inicializa o fluxo se for o primeiro contato
    let response: string;

    if (session.state === BotState.INIT) {
      // Dispara verificação de autorização imediatamente
      response = await processMessage(session, body);
    } else {
      response = await processMessage(session, body);
    }

    // Envia resposta ao usuário
    if (response) {
      await message.reply(response);
      logger.debug(`[Handler] Resposta enviada para ${numero}: "${response.slice(0, 80)}"`);
    }
  } catch (err) {
    logger.error(`[Handler] Erro ao processar mensagem de ${numero}:`, err);
    try {
      await message.reply(
        '⚠️ Ocorreu um problema técnico. Por favor, tente novamente em alguns instantes.',
      );
    } catch (replyErr) {
      logger.error('[Handler] Falha ao enviar mensagem de erro:', replyErr);
    }
  }
}
