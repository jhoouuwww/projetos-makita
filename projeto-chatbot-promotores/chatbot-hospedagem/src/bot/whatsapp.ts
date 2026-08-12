import { Client, LocalAuth, Message, Events } from 'whatsapp-web.js';
import qrcode from 'qrcode-terminal';
import { logger } from '../utils/logger';
import { handleMessage } from './messageHandler';

/**
 * whatsapp.ts
 * Inicialização do cliente whatsapp-web.js com:
 * - Persistência de sessão via LocalAuth (volume Docker)
 * - Reconexão automática em caso de desconexão
 * - Handlers de eventos: QR, ready, message, disconnected
 */

const SESSION_DIR = process.env.WWJS_SESSION_DIR ?? './.wwebjs_auth';
const SESSION_NAME = process.env.WWJS_SESSION_NAME ?? 'bot-hospedagem';

/** Cria e configura o cliente WhatsApp */
export function createWhatsAppClient(): Client {
  const client = new Client({
    authStrategy: new LocalAuth({
      clientId: SESSION_NAME,
      dataPath: SESSION_DIR,
    }),
    puppeteer: {
      headless: true,
      executablePath: process.env.PUPPETEER_EXECUTABLE_PATH ?? undefined,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-accelerated-2d-canvas',
        '--no-first-run',
        '--no-zygote',
        '--single-process',
        '--disable-gpu',
      ],
    },
  });

  // ── QR Code ────────────────────────────────────────────────────────────────
  client.on(Events.QR_RECEIVED, (qr: string) => {
    logger.info('[WhatsApp] QR Code recebido. Escaneie para autenticar:');
    qrcode.generate(qr, { small: true });
  });

  // ── Autenticado ────────────────────────────────────────────────────────────
  client.on(Events.AUTHENTICATED, () => {
    logger.info('[WhatsApp] Sessão autenticada com sucesso.');
  });

  // ── Pronto ─────────────────────────────────────────────────────────────────
  client.on(Events.READY, () => {
    logger.info('[WhatsApp] Cliente pronto. Bot ativo e aguardando mensagens.');
  });

  // ── Erro de autenticação ───────────────────────────────────────────────────
  client.on(Events.AUTHENTICATION_FAILURE, (msg: string) => {
    logger.error('[WhatsApp] Falha de autenticação:', msg);
    logger.warn('[WhatsApp] Reiniciando cliente em 10s...');
    setTimeout(() => restartClient(client), 10_000);
  });

  // ── Desconexão ─────────────────────────────────────────────────────────────
  client.on(Events.DISCONNECTED, (reason: string) => {
    logger.error(`[WhatsApp] Desconectado: ${reason}`);
    logger.warn('[WhatsApp] Tentando reconectar em 15s...');
    setTimeout(() => restartClient(client), 15_000);
  });

  // ── Mensagens recebidas ────────────────────────────────────────────────────
  client.on(Events.MESSAGE_RECEIVED, async (message: Message) => {
    // Ignora mensagens de grupos, broadcasts e status
    if (message.from.endsWith('@g.us') || message.broadcast || message.isStatus) return;
    // Ignora mensagens do próprio bot
    if (message.fromMe) return;

    await handleMessage(client, message);
  });

  return client;
}

/** Reinicia o cliente (para reconexão automática) */
async function restartClient(client: Client): Promise<void> {
  try {
    await client.destroy();
  } catch {
    // Ignora erros ao destruir — já estava desconectado
  }
  try {
    await client.initialize();
    logger.info('[WhatsApp] Reconexão iniciada com sucesso.');
  } catch (err) {
    logger.error('[WhatsApp] Falha ao reconectar. Tentando novamente em 30s:', err);
    setTimeout(() => restartClient(client), 30_000);
  }
}
