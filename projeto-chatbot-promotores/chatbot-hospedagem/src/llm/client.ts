import OpenAI from 'openai';
import { logger } from '../utils/logger';

/**
 * client.ts
 * Singleton do cliente OpenAI SDK apontando para a API Deepseek.
 */

let _client: OpenAI | null = null;

export function getLLMClient(): OpenAI {
  if (_client) return _client;

  const apiKey = process.env.DEEPSEEK_API_KEY;
  const baseURL = process.env.DEEPSEEK_BASE_URL ?? 'https://api.deepseek.com/v1';

  if (!apiKey) {
    throw new Error('DEEPSEEK_API_KEY não definida nas variáveis de ambiente.');
  }

  _client = new OpenAI({ apiKey, baseURL });
  logger.info(`[LLM] Cliente inicializado. Base URL: ${baseURL}`);
  return _client;
}

export const LLM_MODEL = process.env.DEEPSEEK_MODEL ?? 'deepseek-chat';
