import 'dotenv/config';
import * as fs from 'fs';
import { createWhatsAppClient } from './bot/whatsapp';
import { getFirestore } from './services/firestore';
import { startSessionCleanup } from './fsm/sessionStore';
import { getSystemMessage } from './llm/systemMessage';
import { logger } from './utils/logger';

/**
 * index.ts
 * Entry point do bot de hospedagem.
 * Inicializa dependências e sobe o cliente WhatsApp via whatsapp-web.js.
 */

async function main(): Promise<void> {
  logger.info('=========================================');
  logger.info('  Bot de Hospedagem — Makita Promotoria  ');
  logger.info('=========================================');

  // ── Garantir diretório de logs ────────────────────────────────────────────
  if (!fs.existsSync('logs')) {
    fs.mkdirSync('logs', { recursive: true });
  }

  // ── Verificar variáveis obrigatórias ──────────────────────────────────────
  const required = [
    'DEEPSEEK_API_KEY',
    'FIREBASE_PROJECT_ID',
  ];
  const missing = required.filter((k) => !process.env[k]);
  if (missing.length > 0) {
    logger.error(`Variáveis de ambiente obrigatórias não definidas: ${missing.join(', ')}`);
    process.exit(1);
  }

  // ── Pré-carregar system message (valida que o arquivo existe) ─────────────
  try {
    getSystemMessage();
  } catch (err) {
    logger.error('Falha ao carregar system-message-bot-hospedagem.md:', err);
    process.exit(1);
  }

  // ── Conectar ao Firestore ─────────────────────────────────────────────────
  try {
    getFirestore();
    logger.info('[Init] Firestore conectado.');
  } catch (err) {
    logger.error('[Init] Falha ao conectar ao Firestore:', err);
    process.exit(1);
  }

  // ── Iniciar limpeza de sessões expiradas ──────────────────────────────────
  startSessionCleanup();

  // ── Inicializar cliente WhatsApp ──────────────────────────────────────────
  const client = createWhatsAppClient();

  logger.info('[Init] Inicializando cliente WhatsApp...');
  logger.info('[Init] Aguarde o QR Code no terminal para escanear com o celular do bot.');

  await client.initialize();

  // ── Graceful shutdown ─────────────────────────────────────────────────────
  const shutdown = async (signal: string) => {
    logger.info(`[Init] Sinal ${signal} recebido. Encerrando...`);
    try {
      await client.destroy();
    } catch { /* já desconectado */ }
    process.exit(0);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT',  () => shutdown('SIGINT'));

  process.on('unhandledRejection', (reason) => {
    logger.error('[Init] Unhandled Promise Rejection:', reason);
  });

  process.on('uncaughtException', (err) => {
    logger.error('[Init] Uncaught Exception:', err);
    process.exit(1);
  });
}

main().catch((err) => {
  console.error('Erro fatal ao inicializar o bot:', err);
  process.exit(1);
});
