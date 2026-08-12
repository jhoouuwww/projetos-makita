/**
 * states.ts
 * Tipos, enums e constantes que definem o modelo de dados e os estados
 * da máquina de estados do bot de hospedagem.
 */

// ─── Estados da conversa ──────────────────────────────────────────────────────

export enum BotState {
  /** Primeiro contato — verificando autorização */
  INIT = 'INIT',
  /** Número não está na whitelist */
  UNAUTHORIZED = 'UNAUTHORIZED',
  /** Aguardando o usuário informar a cidade */
  WAITING_CITY = 'WAITING_CITY',
  /** Cidade encontrada — aguardando confirmação do usuário */
  CONFIRMING_CITY = 'CONFIRMING_CITY',
  /** Aguardando data de check-in */
  WAITING_CHECKIN = 'WAITING_CHECKIN',
  /** Aguardando data de check-out */
  WAITING_CHECKOUT = 'WAITING_CHECKOUT',
  /** Aguardando escolha do motivo (menu fixo) */
  WAITING_MOTIVO = 'WAITING_MOTIVO',
  /** Aguardando decisão: tem indicação de hotel? */
  WAITING_HOTEL_CHOICE = 'WAITING_HOTEL_CHOICE',
  /** Aguardando nome do hotel indicado pelo promotor */
  WAITING_HOTEL_NAME = 'WAITING_HOTEL_NAME',
  /** Hotel encontrado — aguardando confirmação */
  CONFIRMING_HOTEL = 'CONFIRMING_HOTEL',
  /** Sugestão de 3 hotéis exibida — aguardando escolha (1, 2 ou 3) */
  WAITING_HOTEL_SUGGESTION_CHOICE = 'WAITING_HOTEL_SUGGESTION_CHOICE',
  /** Aguardando decisão: adicionar promotor adicional? */
  WAITING_ADDITIONAL_PROMOTOR = 'WAITING_ADDITIONAL_PROMOTOR',
  /** Aguardando nome/número do promotor a buscar */
  WAITING_PROMOTOR_SEARCH = 'WAITING_PROMOTOR_SEARCH',
  /** Promotor encontrado — aguardando confirmação */
  CONFIRMING_PROMOTOR = 'CONFIRMING_PROMOTOR',
  /** Resumo exibido — aguardando "editar" ou "confirmar" */
  REVIEWING = 'REVIEWING',
  /** Usuário escolheu editar — aguardando campo a editar */
  EDITING_CHOICE = 'EDITING_CHOICE',
  /** Solicitação confirmada e gravada com sucesso */
  COMPLETED = 'COMPLETED',
}

// ─── Motivos fixos ────────────────────────────────────────────────────────────

export const MOTIVOS_VALIDOS = [
  'Entrega Técnica',
  'Visitas na Região',
  'Deslocamento',
  'Feira/Evento',
  'Testes/Demonstrações',
  'Pernoite',
] as const;

export type MotivoValido = (typeof MOTIVOS_VALIDOS)[number];

export const MOTIVO_MENU = MOTIVOS_VALIDOS.map(
  (m, i) => `${i + 1}. ${m}`,
).join('\n');

// ─── Promotores DEMOTRUCK ─────────────────────────────────────────────────────

export const DEMOTRUCK_SP = ['Fernando Pereira', 'Gabriel Freitas'];
export const DEMOTRUCK_BA = ['Denilson Lima', 'Fred Casto'];

export function detectarGrupoDemotruck(
  nome: string,
): 'DEMOTRUCK-SP' | 'DEMOTRUCK-BA' | null {
  const n = nome.trim().toLowerCase();
  if (DEMOTRUCK_SP.some((p) => p.toLowerCase() === n)) return 'DEMOTRUCK-SP';
  if (DEMOTRUCK_BA.some((p) => p.toLowerCase() === n)) return 'DEMOTRUCK-BA';
  return null;
}

// ─── Tipos de dados ───────────────────────────────────────────────────────────

export interface HotelData {
  nome: string;
  endereco: string;
  nota?: number;
  origem: 'indicado' | 'sugerido';
}

export interface PromotorData {
  id?: string;
  nome: string;
  numero_whatsapp: string;
  cargo: 'tecnico' | 'vendas';
  regiao: string;
  grupo: string | null;
}

export interface PromotorAutorizado {
  nome: string;
  ativo: boolean;
  cargo: 'tecnico' | 'vendas';
}

export interface SolicitacaoPayload {
  cidade: string;
  checkin: string;   // ISO date string: YYYY-MM-DD
  checkout: string;  // ISO date string: YYYY-MM-DD
  motivo: MotivoValido;
  hotel: HotelData;
  promotores_adicionais: PromotorData[];
}

// ─── Sessão por usuário ───────────────────────────────────────────────────────

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_call_id?: string;
  name?: string;
}

export interface UserSession {
  /** Estado atual da máquina de estados */
  state: BotState;
  /** Número de WhatsApp do promotor (chave da sessão) */
  numero_whatsapp: string;
  /** Nome do promotor autenticado */
  nome_promotor: string;
  /** Cargo do promotor autenticado */
  cargo_promotor: 'tecnico' | 'vendas';
  /** Grupo DEMOTRUCK do solicitante (se aplicável) */
  grupo_promotor: string | null;

  /** Dados em construção da solicitação */
  payload: Partial<SolicitacaoPayload>;

  /** Temporários entre estados */
  cidadeSugerida?: string;
  hotelSugerido?: HotelData;        // hotel validado aguardando confirmação
  hoteisSugeridos?: HotelData[];    // lista de 3 hotéis para o usuário escolher
  promotorEncontrado?: PromotorData; // promotor encontrado aguardando confirmação

  /** ID da solicitação gerada (após criar_solicitacao) */
  idSolicitacao?: string;

  /** Histórico de mensagens para o LLM (janela de contexto) */
  conversationHistory: LLMMessage[];

  /** Timestamp da última confirmação (debounce anti-duplicação) */
  lastConfirmationAt?: number;

  /** Timestamps de controle */
  createdAt: number;
  lastActivityAt: number;
}
