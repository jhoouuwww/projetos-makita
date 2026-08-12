import fs from 'fs';
import path from 'path';
import { logger } from '../utils/logger';

/**
 * systemMessage.ts
 * Lê o arquivo system-message-bot-hospedagem.md em runtime e o retorna
 * como string para compor o system message do LLM.
 *
 * Cache em memória após a primeira leitura.
 */

let _systemMessage: string | null = null;

export function getSystemMessage(): string {
  if (_systemMessage) return _systemMessage;

  // O arquivo deve estar na raiz do projeto (copiado no Dockerfile)
  const candidates = [
    path.resolve(process.cwd(), 'system-message-bot-hospedagem.md'),
    path.resolve(__dirname, '../../system-message-bot-hospedagem.md'),
  ];

  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      _systemMessage = fs.readFileSync(filePath, 'utf-8');
      logger.info(`[LLM] System message carregado: ${filePath}`);
      return _systemMessage;
    }
  }

  throw new Error(
    'system-message-bot-hospedagem.md não encontrado. ' +
    'Certifique-se de que o arquivo está na raiz do projeto.',
  );
}
