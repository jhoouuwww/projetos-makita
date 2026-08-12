import { BotState, UserSession } from './states';
import { logger } from '../utils/logger';

/**
 * sessionStore.ts
 * Store em memória de sessões de usuário (Map keyed por numero_whatsapp).
 * Inclui limpeza automática por TTL para liberar memória.
 */

const sessions = new Map<string, UserSession>();

const SESSION_TTL_MS = parseInt(
  process.env.SESSION_TTL_MS ?? '1800000', // 30 minutos
  10,
);

/** Cria uma nova sessão vazia para o número informado */
export function createSession(numero_whatsapp: string): UserSession {
  const session: UserSession = {
    state: BotState.INIT,
    numero_whatsapp,
    nome_promotor: '',
    cargo_promotor: 'vendas',
    grupo_promotor: null,
    payload: {
      promotores_adicionais: [],
    },
    conversationHistory: [],
    createdAt: Date.now(),
    lastActivityAt: Date.now(),
  };

  sessions.set(numero_whatsapp, session);
  logger.debug(`[Session] Nova sessão criada: ${numero_whatsapp}`);
  return session;
}

/** Retorna a sessão existente ou cria uma nova */
export function getOrCreateSession(numero_whatsapp: string): UserSession {
  const existing = sessions.get(numero_whatsapp);
  if (existing) {
    existing.lastActivityAt = Date.now();
    return existing;
  }
  return createSession(numero_whatsapp);
}

/** Retorna a sessão existente ou null */
export function getSession(numero_whatsapp: string): UserSession | null {
  return sessions.get(numero_whatsapp) ?? null;
}

/** Persiste a sessão atualizada no store */
export function saveSession(session: UserSession): void {
  session.lastActivityAt = Date.now();
  sessions.set(session.numero_whatsapp, session);
}

/** Remove a sessão de um número (reset de conversa) */
export function deleteSession(numero_whatsapp: string): void {
  sessions.delete(numero_whatsapp);
  logger.debug(`[Session] Sessão removida: ${numero_whatsapp}`);
}

/** Limpa sessões expiradas pelo TTL */
export function cleanExpiredSessions(): void {
  const now = Date.now();
  let count = 0;
  for (const [key, session] of sessions.entries()) {
    if (now - session.lastActivityAt > SESSION_TTL_MS) {
      sessions.delete(key);
      count++;
    }
  }
  if (count > 0) {
    logger.info(`[Session] ${count} sessão(ões) expirada(s) removida(s).`);
  }
}

/** Inicia limpeza periódica de sessões expiradas (a cada 10 minutos) */
export function startSessionCleanup(): void {
  setInterval(cleanExpiredSessions, 10 * 60 * 1000);
  logger.info('[Session] Limpeza automática de sessões iniciada (10min).');
}

/** Retorna número de sessões ativas (para monitoramento) */
export function activeSessionCount(): number {
  return sessions.size;
}
