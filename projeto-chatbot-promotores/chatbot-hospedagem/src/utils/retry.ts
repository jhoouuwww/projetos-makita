import { logger } from './logger';

/**
 * retry.ts
 * Utilitário de retry com backoff exponencial + jitter.
 * Usado para chamadas à Google Places API e ao Deepseek.
 */

export interface RetryOptions {
  /** Número máximo de tentativas (padrão: 3) */
  maxAttempts?: number;
  /** Delay base em ms para backoff exponencial (padrão: 1000) */
  baseDelayMs?: number;
  /** Fator de multiplicação a cada tentativa (padrão: 2) */
  backoffFactor?: number;
  /** Jitter máximo em ms para evitar thundering herd (padrão: 300) */
  jitterMs?: number;
  /** Função para determinar se o erro é retryable */
  isRetryable?: (error: unknown) => boolean;
  /** Nome da operação para logs */
  operationName?: string;
}

/** Aguarda n milissegundos */
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Erro retryable padrão: status 429, 500, 502, 503, 504 ou erros de rede */
function defaultIsRetryable(error: unknown): boolean {
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    if (
      msg.includes('network') ||
      msg.includes('timeout') ||
      msg.includes('econnreset') ||
      msg.includes('econnrefused')
    ) {
      return true;
    }
  }

  // Errors com status HTTP
  const err = error as { status?: number; response?: { status?: number } };
  const status = err?.status ?? err?.response?.status;
  if (status) {
    return [429, 500, 502, 503, 504].includes(status);
  }

  return false;
}

/**
 * Executa `fn` com retry automático em caso de erro retryable.
 * @throws Lança o último erro após esgotar as tentativas.
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const {
    maxAttempts = parseInt(process.env.MAX_RETRY_ATTEMPTS ?? '3', 10),
    baseDelayMs = parseInt(process.env.RETRY_BASE_DELAY_MS ?? '1000', 10),
    backoffFactor = 2,
    jitterMs = 300,
    isRetryable = defaultIsRetryable,
    operationName = 'operação',
  } = options;

  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;

      if (attempt === maxAttempts || !isRetryable(error)) {
        logger.error(`[Retry] ${operationName} falhou após ${attempt} tentativa(s):`, error);
        throw error;
      }

      const delay =
        baseDelayMs * Math.pow(backoffFactor, attempt - 1) +
        Math.floor(Math.random() * jitterMs);

      logger.warn(
        `[Retry] ${operationName} — tentativa ${attempt}/${maxAttempts} falhou. Aguardando ${delay}ms...`,
      );

      await sleep(delay);
    }
  }

  throw lastError;
}
