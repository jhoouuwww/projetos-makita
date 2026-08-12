import { addDoc, Timestamp, Collections } from '../services/firestore';
import type { SolicitacaoPayload, UserSession } from '../fsm/states';
import { logger } from '../utils/logger';

/**
 * criarSolicitacao.ts
 * Grava a solicitação confirmada em `solicitacoes_hospedagem` no Firestore.
 * Retorna o ID único gerado pela operação.
 *
 * Inclui proteção de idempotência via campo `lastConfirmationAt` na sessão:
 * se chamado dentro do debounce de 5s, retorna o ID já gerado.
 */

const CONFIRM_DEBOUNCE_MS = parseInt(
  process.env.CONFIRM_DEBOUNCE_MS ?? '5000',
  10,
);

export async function criarSolicitacao(
  session: UserSession,
  payload: SolicitacaoPayload,
): Promise<string> {
  // ── Debounce anti-duplicação ───────────────────────────────────────────────
  const now = Date.now();
  if (
    session.lastConfirmationAt &&
    now - session.lastConfirmationAt < CONFIRM_DEBOUNCE_MS &&
    session.idSolicitacao
  ) {
    logger.warn(
      `[Solicitacao] Debounce ativado para ${session.numero_whatsapp} — retornando ID existente: ${session.idSolicitacao}`,
    );
    return session.idSolicitacao;
  }

  // ── Montar documento ──────────────────────────────────────────────────────
  const checkin = Timestamp.fromDate(new Date(payload.checkin));
  const checkout = Timestamp.fromDate(new Date(payload.checkout));

  const documento = {
    solicitante: {
      nome: session.nome_promotor,
      numero_whatsapp: session.numero_whatsapp,
      grupo: session.grupo_promotor,
    },
    cidade: payload.cidade,
    checkin,
    checkout,
    motivo: payload.motivo,
    hotel: {
      nome: payload.hotel.nome,
      endereco: payload.hotel.endereco,
      origem: payload.hotel.origem,
    },
    promotores_adicionais: payload.promotores_adicionais.map((p) => ({
      nome: p.nome,
      numero_whatsapp: p.numero_whatsapp,
      cargo: p.cargo,
      grupo: p.grupo,
    })),
    status: 'pendente' as const,
    canal_origem: 'whatsapp' as const,
    criado_em: Timestamp.now(),
  };

  logger.info(
    `[Solicitacao] Gravando para ${session.nome_promotor} em ${payload.cidade}...`,
  );

  const id = await addDoc(Collections.SOLICITACOES, documento);

  // Atualiza sessão com timestamp e ID para o debounce
  session.lastConfirmationAt = now;
  session.idSolicitacao = id;

  logger.info(`[Solicitacao] Criada com sucesso. ID: ${id}`);
  return id;
}
