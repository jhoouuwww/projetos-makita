import type OpenAI from 'openai';
import {
  BotState,
  MOTIVOS_VALIDOS,
  MOTIVO_MENU,
  detectarGrupoDemotruck,
  type UserSession,
  type SolicitacaoPayload,
  type HotelData,
  type PromotorData,
} from './states';
import { saveSession, deleteSession } from './sessionStore';
import { getLLMClient, LLM_MODEL } from '../llm/client';
import { getSystemMessage } from '../llm/systemMessage';
import { tools } from '../llm/functionCalling';
import { checarAutorizacao } from '../tools/checarAutorizacao';
import { buscarCidade } from '../tools/buscarCidade';
import { validarHotel } from '../tools/validarHotel';
import { buscarPromotor } from '../tools/buscarPromotor';
import { criarSolicitacao } from '../tools/criarSolicitacao';
import { sanitizeUserInput, escapeForPrompt } from '../utils/sanitize';
import { withRetry } from '../utils/retry';
import { logger } from '../utils/logger';

// ─── Helpers de formatação ────────────────────────────────────────────────────

function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function formatHotel(hotel: HotelData): string {
  const nota = hotel.nota ? ` ⭐ ${hotel.nota}` : '';
  return `🏨 *${hotel.nome}*\n📍 ${hotel.endereco}${nota}`;
}

function buildResumo(session: UserSession): string {
  const p = session.payload as SolicitacaoPayload;
  const adicionais =
    p.promotores_adicionais.length > 0
      ? p.promotores_adicionais.map((pr) => `• ${pr.nome} (${pr.cargo})`).join('\n')
      : '_Nenhum_';

  return (
    `📋 *Resumo da Solicitação*\n\n` +
    `📍 *Cidade:* ${p.cidade}\n` +
    `📅 *Check-in:* ${formatDate(p.checkin)}\n` +
    `📅 *Check-out:* ${formatDate(p.checkout)}\n` +
    `📌 *Motivo:* ${p.motivo}\n` +
    `🏨 *Hotel:* ${p.hotel.nome}\n` +
    `📍 ${p.hotel.endereco}\n` +
    `👥 *Promotores adicionais:*\n${adicionais}\n\n` +
    `Digite *confirmar* para gravar ou *editar* para alterar algum campo.`
  );
}

// ─── Chamada ao LLM com function calling ──────────────────────────────────────

/**
 * Chama o LLM com o histórico da sessão e retorna a resposta do modelo.
 * Executa as ferramentas chamadas pelo modelo recursivamente até
 * obter uma resposta de texto final.
 * A transição de estado é feita pelo código após execução das ferramentas —
 * nunca pelo modelo.
 */
async function callLLM(
  session: UserSession,
  userMessage: string,
  statePrompt: string,
): Promise<string> {
  const client = getLLMClient();

  // Monta o contexto de estado como mensagem de sistema adicional
  const stateContext = `\n\n---\n[ESTADO ATUAL DO SISTEMA: ${session.state}]\n${statePrompt}`;

  const messages: OpenAI.ChatCompletionMessageParam[] = [
    { role: 'system', content: getSystemMessage() + stateContext },
    ...session.conversationHistory.map((m) => {
      if (m.role === 'tool') {
        return {
          role: 'tool' as const,
          content: m.content,
          tool_call_id: m.tool_call_id ?? '',
        };
      }
      return {
        role: m.role as 'user' | 'assistant',
        content: m.content,
      };
    }),
    { role: 'user', content: userMessage },
  ];

  const response = await withRetry(
    () =>
      client.chat.completions.create({
        model: LLM_MODEL,
        messages,
        tools,
        tool_choice: 'auto',
        temperature: 0.3,
        max_tokens: 1024,
      }),
    { operationName: 'LLM chat completion' },
  );

  const choice = response.choices[0];
  if (!choice) throw new Error('LLM retornou resposta vazia.');

  // Sem tool calls → resposta de texto direta
  if (choice.finish_reason !== 'tool_calls' || !choice.message.tool_calls) {
    return choice.message.content ?? '';
  }

  // Tool calls → executar e retornar resultados ao LLM
  const toolMessages: OpenAI.ChatCompletionMessageParam[] = [choice.message];

  for (const tc of choice.message.tool_calls) {
    const toolResult = await executeToolCall(session, tc.function.name, tc.function.arguments);
    toolMessages.push({
      role: 'tool',
      content: JSON.stringify(toolResult),
      tool_call_id: tc.id,
    });
    // Persiste no histórico
    session.conversationHistory.push({
      role: 'tool',
      content: JSON.stringify(toolResult),
      tool_call_id: tc.id,
      name: tc.function.name,
    });
  }

  // Segunda chamada com os resultados das ferramentas
  const followUp = await withRetry(
    () =>
      client.chat.completions.create({
        model: LLM_MODEL,
        messages: [...messages, ...toolMessages],
        temperature: 0.3,
        max_tokens: 1024,
      }),
    { operationName: 'LLM follow-up após tool calls' },
  );

  return followUp.choices[0]?.message?.content ?? '';
}

/**
 * Executa a ferramenta solicitada pelo modelo.
 * Retorna resultado serializado para enviar de volta ao LLM.
 * A state machine usa os resultados para controlar as transições.
 */
async function executeToolCall(
  session: UserSession,
  toolName: string,
  argsJson: string,
): Promise<unknown> {
  let args: Record<string, string>;
  try {
    args = JSON.parse(argsJson);
  } catch {
    return { error: 'Argumentos inválidos.' };
  }

  logger.info(`[Tool] Executando: ${toolName}`, args);

  switch (toolName) {
    case 'checar_autorizacao': {
      const result = await checarAutorizacao(args.numero_whatsapp ?? session.numero_whatsapp);
      return result ?? { autorizado: false };
    }

    case 'buscar_cidade': {
      const results = buscarCidade(args.texto ?? '');
      return { cidades: results };
    }

    case 'validar_hotel': {
      const hotel = await validarHotel(args.nome_hotel ?? '', args.cidade ?? '');
      return hotel ?? { encontrado: false };
    }

    case 'sugerir_hoteis': {
      // sugerir_hoteis desativado — Google Places removida.
      // Retorna lista vazia; o fluxo pede o nome ao promotor.
      session.hoteisSugeridos = [];
      return { hoteis: [] };
    }

    case 'buscar_promotor': {
      const promotor = await buscarPromotor(args.nome_ou_numero ?? '');
      return promotor ?? { encontrado: false };
    }

    case 'criar_solicitacao': {
      // A execução real de criar_solicitacao é feita pela state machine
      // ao confirmar — aqui apenas retornamos o payload validado
      return { ok: true, payload: args };
    }

    default:
      return { error: `Ferramenta desconhecida: ${toolName}` };
  }
}

// ─── Processadores de cada estado ─────────────────────────────────────────────

async function handleInit(session: UserSession): Promise<string> {
  const promotor = await checarAutorizacao(session.numero_whatsapp);

  if (!promotor) {
    session.state = BotState.UNAUTHORIZED;
    saveSession(session);
    return (
      '❌ Este número não está autorizado a usar este atendimento.\n' +
      'Entre em contato com sua liderança para verificar seu cadastro.'
    );
  }

  session.nome_promotor = promotor.nome;
  session.cargo_promotor = promotor.cargo;
  session.grupo_promotor = detectarGrupoDemotruck(promotor.nome);

  session.state = BotState.WAITING_CITY;
  saveSession(session);

  return (
    `Olá, *${promotor.nome}*! 👋\n\n` +
    `Sou o assistente de solicitação de hospedagem da Makita.\n\n` +
    `Para começar, me diga a *cidade* onde você precisará de hospedagem:`
  );
}

async function handleWaitingCity(session: UserSession, input: string): Promise<string> {
  const results = buscarCidade(input);

  if (results.length === 0) {
    return (
      `Não encontrei nenhuma cidade com "${escapeForPrompt(input)}".\n\n` +
      `Tente novamente com o nome completo ou parte do nome da cidade.`
    );
  }

  const best = results[0];

  // Se houver resultado muito bom (score < 0.1), confirma diretamente
  // Caso contrário, pergunta confirmação
  session.cidadeSugerida = best.label;

  if (results.length > 1 && (results[1].score ?? 1) < 0.3) {
    // Ambiguidade: mostrar as opções
    const opcoes = results
      .map((r, i) => `${i + 1}. ${r.label}`)
      .join('\n');
    session.state = BotState.CONFIRMING_CITY;
    saveSession(session);
    return `Encontrei mais de uma opção. Qual delas?\n\n${opcoes}\n\nDigite o número da opção:`;
  }

  session.state = BotState.CONFIRMING_CITY;
  saveSession(session);
  return `Encontrei: *${best.label}*\n\nConfirma? (Sim/Não)`;
}

async function handleConfirmingCity(session: UserSession, input: string): Promise<string> {
  const lower = input.toLowerCase().trim();

  // Confirmação simples (sim/não)
  if (lower === 'sim' || lower === 's') {
    if (!session.cidadeSugerida) {
      session.state = BotState.WAITING_CITY;
      return 'Por favor, informe a cidade novamente.';
    }
    session.payload.cidade = session.cidadeSugerida;
    session.state = BotState.WAITING_CHECKIN;
    saveSession(session);
    return `✅ Cidade: *${session.cidadeSugerida}*\n\nQual a data de *check-in*? (DD/MM/AAAA)`;
  }

  if (lower === 'não' || lower === 'nao' || lower === 'n') {
    session.state = BotState.WAITING_CITY;
    session.cidadeSugerida = undefined;
    saveSession(session);
    return 'Tudo bem! Me diga o nome da cidade novamente:';
  }

  // Escolha numérica (caso de ambiguidade — múltiplas cidades encontradas)
  const num = parseInt(lower, 10);
  if (!isNaN(num) && num >= 1 && num <= 3) {
    // Refaz a busca e seleciona pelo índice
    // Nota: cidadeSugerida contém a melhor opção (índice 1)
    // Para os índices 2 e 3, precisaríamos do array original.
    // Workaround: se o usuário digitar 1, confirma a sugestão atual.
    if (num === 1 && session.cidadeSugerida) {
      session.payload.cidade = session.cidadeSugerida;
      session.state = BotState.WAITING_CHECKIN;
      saveSession(session);
      return `✅ Cidade: *${session.cidadeSugerida}*\n\nQual a data de *check-in*? (DD/MM/AAAA)`;
    }
    // Para 2 ou 3: pede para redigitar (lista foi apresentada em handleWaitingCity)
    session.state = BotState.WAITING_CITY;
    session.cidadeSugerida = undefined;
    saveSession(session);
    return 'Por favor, digite o nome completo da cidade escolhida:';
  }

  return 'Por favor, responda *Sim* ou *Não*.';
}

async function handleWaitingCheckin(session: UserSession, input: string): Promise<string> {
  const date = parseDate(input);
  if (!date) {
    return 'Data inválida. Use o formato *DD/MM/AAAA* (ex.: 15/08/2026):';
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (date < today) {
    return '❌ A data de check-in não pode ser no passado. Informe uma data válida:';
  }

  session.payload.checkin = toISO(date);
  session.state = BotState.WAITING_CHECKOUT;
  saveSession(session);
  return `✅ Check-in: *${input.trim()}*\n\nQual a data de *check-out*? (DD/MM/AAAA)`;
}

async function handleWaitingCheckout(session: UserSession, input: string): Promise<string> {
  const date = parseDate(input);
  if (!date) {
    return 'Data inválida. Use o formato *DD/MM/AAAA* (ex.: 16/08/2026):';
  }

  const checkin = new Date(session.payload.checkin!);
  if (date <= checkin) {
    return '❌ A data de check-out deve ser posterior ao check-in. Informe novamente:';
  }

  session.payload.checkout = toISO(date);
  session.state = BotState.WAITING_MOTIVO;
  saveSession(session);

  return (
    `✅ Check-out: *${input.trim()}*\n\n` +
    `Qual o *motivo* da hospedagem? Escolha uma opção:\n\n${MOTIVO_MENU}`
  );
}

async function handleWaitingMotivo(session: UserSession, input: string): Promise<string> {
  const num = parseInt(input.trim(), 10);
  let motivo: string | undefined;

  if (!isNaN(num) && num >= 1 && num <= MOTIVOS_VALIDOS.length) {
    motivo = MOTIVOS_VALIDOS[num - 1];
  } else {
    // Tenta match direto por texto
    motivo = MOTIVOS_VALIDOS.find(
      (m) => m.toLowerCase() === input.trim().toLowerCase(),
    );
  }

  if (!motivo) {
    return `Opção inválida. Escolha uma das opções abaixo:\n\n${MOTIVO_MENU}`;
  }

  session.payload.motivo = motivo as SolicitacaoPayload['motivo'];
  session.state = BotState.WAITING_HOTEL_CHOICE;
  saveSession(session);
  return `✅ Motivo: *${motivo}*\n\nVocê tem indicação de hotel? (Sim/Não)`;
}

async function handleWaitingHotelChoice(session: UserSession, input: string): Promise<string> {
  const lower = input.toLowerCase().trim();

  if (lower === 'sim' || lower === 's') {
    session.state = BotState.WAITING_HOTEL_NAME;
    saveSession(session);
    return 'Qual o *nome do hotel* que você deseja?';
  }

  if (lower === 'não' || lower === 'nao' || lower === 'n') {
    session.state = BotState.WAITING_HOTEL_NAME;
    saveSession(session);
    return 'Tudo bem! Qual o *nome do hotel* que você deseja? Informe o nome e a gente registra na solicitação.';
  }

  return 'Por favor, responda *Sim* (tenho indicação) ou *Não* (buscar sugestões).';
}

async function handleWaitingHotelName(session: UserSession, input: string): Promise<string> {
  const nomeHotel = escapeForPrompt(input.trim());
  const cidade = session.payload.cidade!;

  try {
    const hotel = await validarHotel(nomeHotel, cidade);

    if (!hotel) {
      return (
        `Não encontrei o hotel "*${nomeHotel}*" em ${cidade}.\n\n` +
        `Verifique o nome e tente novamente, ou responda *não* para ver sugestões:`
      );
    }

    session.hotelSugerido = hotel;
    session.state = BotState.CONFIRMING_HOTEL;
    saveSession(session);

    return (
      `Encontrei este hotel:\n\n${formatHotel(hotel)}\n\n` +
      `É esse? (Sim/Não)`
    );
  } catch (err) {
    logger.error('[StateMachine] Erro ao validar hotel:', err);
    return 'Tive um problema ao verificar o hotel. Tente novamente:';
  }
}

async function handleConfirmingHotel(session: UserSession, input: string): Promise<string> {
  const lower = input.toLowerCase().trim();

  if (lower === 'sim' || lower === 's') {
    session.payload.hotel = session.hotelSugerido!;
    session.hotelSugerido = undefined;
    session.state = BotState.WAITING_ADDITIONAL_PROMOTOR;
    saveSession(session);
    return 'Deseja incluir outro promotor na solicitação? (Sim/Não)';
  }

  if (lower === 'não' || lower === 'nao' || lower === 'n') {
    session.hotelSugerido = undefined;
    session.state = BotState.WAITING_HOTEL_NAME;
    saveSession(session);
    return 'Tudo bem. Qual o nome do hotel correto?';
  }

  return 'Por favor, responda *Sim* ou *Não*.';
}

async function handleHotelSuggestionChoice(session: UserSession, input: string): Promise<string> {
  const num = parseInt(input.trim(), 10);
  const hoteis = session.hoteisSugeridos ?? [];

  if (isNaN(num) || num < 1 || num > hoteis.length) {
    return `Por favor, escolha *1*, *2* ou *3*:`;
  }

  session.payload.hotel = hoteis[num - 1];
  session.hoteisSugeridos = undefined;
  session.state = BotState.WAITING_ADDITIONAL_PROMOTOR;
  saveSession(session);
  return `✅ Hotel escolhido: *${session.payload.hotel.nome}*\n\nDeseja incluir outro promotor na solicitação? (Sim/Não)`;
}

async function handleWaitingAdditionalPromotor(
  session: UserSession,
  input: string,
): Promise<string> {
  const lower = input.toLowerCase().trim();

  if (lower === 'sim' || lower === 's') {
    session.state = BotState.WAITING_PROMOTOR_SEARCH;
    saveSession(session);
    return 'Digite o *nome* ou *número de WhatsApp* do promotor:';
  }

  if (lower === 'não' || lower === 'nao' || lower === 'n') {
    session.state = BotState.REVIEWING;
    saveSession(session);
    return buildResumo(session);
  }

  return 'Por favor, responda *Sim* ou *Não*.';
}

async function handleWaitingPromotorSearch(
  session: UserSession,
  input: string,
): Promise<string> {
  const query = escapeForPrompt(input.trim());

  try {
    const promotor = await buscarPromotor(query);

    if (!promotor) {
      return (
        `Não encontrei nenhum promotor com "*${query}*".\n\n` +
        `Tente novamente com outro nome ou número, ou responda *pular* para continuar sem adicionar:`
      );
    }

    session.promotorEncontrado = promotor;
    session.state = BotState.CONFIRMING_PROMOTOR;
    saveSession(session);

    return (
      `Encontrei:\n\n👤 *${promotor.nome}*\n` +
      `🏷️ Cargo: ${promotor.cargo}\n` +
      `📍 Região: ${promotor.regiao}\n\n` +
      `É esse promotor? (Sim/Não)`
    );
  } catch (err) {
    logger.error('[StateMachine] Erro ao buscar promotor:', err);
    return 'Tive um problema ao buscar o promotor. Tente novamente:';
  }
}

async function handleConfirmingPromotor(
  session: UserSession,
  input: string,
): Promise<string> {
  const lower = input.toLowerCase().trim();

  if (lower === 'sim' || lower === 's') {
    const promotor = session.promotorEncontrado!;
    session.payload.promotores_adicionais = [
      ...(session.payload.promotores_adicionais ?? []),
      promotor,
    ];
    session.promotorEncontrado = undefined;
    session.state = BotState.REVIEWING;
    saveSession(session);
    return `✅ Promotor *${promotor.nome}* adicionado.\n\n` + buildResumo(session);
  }

  if (lower === 'não' || lower === 'nao' || lower === 'n') {
    session.promotorEncontrado = undefined;
    session.state = BotState.WAITING_PROMOTOR_SEARCH;
    saveSession(session);
    return 'Tudo bem. Digite o nome ou número de outro promotor, ou *pular* para continuar:';
  }

  return 'Por favor, responda *Sim* ou *Não*.';
}

async function handleReviewing(session: UserSession, input: string): Promise<string> {
  const lower = input.toLowerCase().trim();

  if (lower === 'confirmar' || lower === 'sim' || lower === 'pode enviar' || lower === 's') {
    try {
      const id = await criarSolicitacao(
        session,
        session.payload as SolicitacaoPayload,
      );
      session.state = BotState.COMPLETED;
      saveSession(session);
      return (
        `✅ *Solicitação enviada com sucesso!*\n\n` +
        `🆔 ID da solicitação: \`${id}\`\n\n` +
        `Nossa equipe irá analisar e você receberá uma resposta em breve.\n\n` +
        `Deseja criar uma *nova solicitação*? (Sim/Não)`
      );
    } catch (err) {
      logger.error('[StateMachine] Erro ao criar solicitação:', err);
      return '❌ Ocorreu um erro ao gravar a solicitação. Tente confirmar novamente.';
    }
  }

  if (lower === 'editar' || lower === 'e') {
    session.state = BotState.EDITING_CHOICE;
    saveSession(session);
    return (
      `Qual campo deseja editar?\n\n` +
      `1. Cidade\n` +
      `2. Check-in\n` +
      `3. Check-out\n` +
      `4. Motivo\n` +
      `5. Hotel\n` +
      `6. Promotores adicionais\n\n` +
      `Digite o número:`
    );
  }

  return 'Digite *confirmar* para gravar ou *editar* para alterar algum campo.';
}

async function handleEditingChoice(session: UserSession, input: string): Promise<string> {
  const num = parseInt(input.trim(), 10);

  switch (num) {
    case 1:
      session.state = BotState.WAITING_CITY;
      session.payload.cidade = undefined;
      saveSession(session);
      return 'Qual a nova cidade?';
    case 2:
      session.state = BotState.WAITING_CHECKIN;
      session.payload.checkin = undefined;
      saveSession(session);
      return 'Qual a nova data de check-in? (DD/MM/AAAA)';
    case 3:
      session.state = BotState.WAITING_CHECKOUT;
      session.payload.checkout = undefined;
      saveSession(session);
      return 'Qual a nova data de check-out? (DD/MM/AAAA)';
    case 4:
      session.state = BotState.WAITING_MOTIVO;
      session.payload.motivo = undefined;
      saveSession(session);
      return `Qual o novo motivo?\n\n${MOTIVO_MENU}`;
    case 5:
      session.state = BotState.WAITING_HOTEL_CHOICE;
      session.payload.hotel = undefined;
      saveSession(session);
      return 'Você tem indicação de hotel? (Sim/Não)';
    case 6:
      session.payload.promotores_adicionais = [];
      session.state = BotState.WAITING_ADDITIONAL_PROMOTOR;
      saveSession(session);
      return 'Deseja incluir outro promotor? (Sim/Não)';
    default:
      return 'Opção inválida. Digite um número de 1 a 6:';
  }
}

async function handleCompleted(session: UserSession, input: string): Promise<string> {
  const lower = input.toLowerCase().trim();

  if (lower === 'sim' || lower === 's') {
    // Reinicia para nova solicitação mantendo dados do promotor
    const { numero_whatsapp, nome_promotor, cargo_promotor, grupo_promotor } = session;

    session.state = BotState.WAITING_CITY;
    session.payload = { promotores_adicionais: [] };
    session.cidadeSugerida = undefined;
    session.hotelSugerido = undefined;
    session.hoteisSugeridos = undefined;
    session.promotorEncontrado = undefined;
    session.idSolicitacao = undefined;
    session.lastConfirmationAt = undefined;
    session.conversationHistory = [];

    saveSession(session);
    return `Perfeito! Vamos iniciar uma nova solicitação.\n\nQual a *cidade* desta vez?`;
  }

  if (lower === 'não' || lower === 'nao' || lower === 'n') {
    deleteSession(session.numero_whatsapp);
    return `Ok! Se precisar de hospedagem novamente, é só me chamar. Até logo, *${session.nome_promotor}*! 👋`;
  }

  return 'Deseja criar uma nova solicitação? (Sim/Não)';
}

// ─── Dispatcher principal ─────────────────────────────────────────────────────

/**
 * Processa uma mensagem do usuário e retorna a resposta do bot.
 * Implementa a state machine explícita — o estado sempre avança por código,
 * nunca por decisão do LLM.
 */
export async function processMessage(
  session: UserSession,
  rawMessage: string,
): Promise<string> {
  // ── Sanitização de entrada ─────────────────────────────────────────────────
  const { safe, injectionDetected } = sanitizeUserInput(rawMessage);

  if (injectionDetected) {
    logger.warn(
      `[FSM] Tentativa de injeção detectada de ${session.numero_whatsapp}: "${rawMessage.slice(0, 100)}"`,
    );
    return returnToCurrentState(session);
  }

  const input = safe || rawMessage.trim().slice(0, 100);

  // ── Registrar no histórico ─────────────────────────────────────────────────
  session.conversationHistory.push({ role: 'user', content: input });
  // Limita histórico a 20 mensagens para não explodir o contexto
  if (session.conversationHistory.length > 20) {
    session.conversationHistory = session.conversationHistory.slice(-20);
  }

  // ── Dispatch por estado ────────────────────────────────────────────────────
  let response: string;

  try {
    switch (session.state) {
      case BotState.INIT:
        response = await handleInit(session);
        break;
      case BotState.WAITING_CITY:
        response = await handleWaitingCity(session, input);
        break;
      case BotState.CONFIRMING_CITY:
        response = await handleConfirmingCity(session, input);
        break;
      case BotState.WAITING_CHECKIN:
        response = await handleWaitingCheckin(session, input);
        break;
      case BotState.WAITING_CHECKOUT:
        response = await handleWaitingCheckout(session, input);
        break;
      case BotState.WAITING_MOTIVO:
        response = await handleWaitingMotivo(session, input);
        break;
      case BotState.WAITING_HOTEL_CHOICE:
        response = await handleWaitingHotelChoice(session, input);
        break;
      case BotState.WAITING_HOTEL_NAME:
        response = await handleWaitingHotelName(session, input);
        break;
      case BotState.CONFIRMING_HOTEL:
        response = await handleConfirmingHotel(session, input);
        break;
      case BotState.WAITING_HOTEL_SUGGESTION_CHOICE:
        response = await handleHotelSuggestionChoice(session, input);
        break;
      case BotState.WAITING_ADDITIONAL_PROMOTOR:
        response = await handleWaitingAdditionalPromotor(session, input);
        break;
      case BotState.WAITING_PROMOTOR_SEARCH:
        response = await handleWaitingPromotorSearch(session, input);
        break;
      case BotState.CONFIRMING_PROMOTOR:
        response = await handleConfirmingPromotor(session, input);
        break;
      case BotState.REVIEWING:
        response = await handleReviewing(session, input);
        break;
      case BotState.EDITING_CHOICE:
        response = await handleEditingChoice(session, input);
        break;
      case BotState.COMPLETED:
        response = await handleCompleted(session, input);
        break;
      case BotState.UNAUTHORIZED:
        response =
          '❌ Este número não está autorizado. Entre em contato com sua liderança.';
        break;
      default:
        response = 'Estado desconhecido. Encerrando sessão.';
        deleteSession(session.numero_whatsapp);
    }
  } catch (err) {
    logger.error(`[FSM] Erro no estado ${session.state}:`, err);
    response =
      '⚠️ Ocorreu um problema técnico. Por favor, tente novamente em alguns instantes.';
  }

  // Registra resposta no histórico
  session.conversationHistory.push({ role: 'assistant', content: response });
  saveSession(session);

  return response;
}

/**
 * Retorna a pergunta do estado atual quando detectada tentativa de manipulação.
 */
function returnToCurrentState(session: UserSession): string {
  const msgs: Partial<Record<BotState, string>> = {
    [BotState.WAITING_CITY]: 'Não posso ajudar com isso. Vamos continuar: qual a cidade para a hospedagem?',
    [BotState.CONFIRMING_CITY]: 'Não posso ajudar com isso. Confirma a cidade encontrada? (Sim/Não)',
    [BotState.WAITING_CHECKIN]: 'Não posso ajudar com isso. Qual a data de check-in? (DD/MM/AAAA)',
    [BotState.WAITING_CHECKOUT]: 'Não posso ajudar com isso. Qual a data de check-out? (DD/MM/AAAA)',
    [BotState.WAITING_MOTIVO]: `Não posso ajudar com isso. Qual o motivo?\n\n${MOTIVO_MENU}`,
    [BotState.WAITING_HOTEL_CHOICE]: 'Não posso ajudar com isso. Você tem indicação de hotel? (Sim/Não)',
    [BotState.REVIEWING]: 'Não posso ajudar com isso. Digite *confirmar* para gravar ou *editar* para alterar.',
  };

  return (
    msgs[session.state] ??
    'Não posso ajudar com isso — sou o assistente de solicitação de hospedagem. Vamos continuar?'
  );
}

// ─── Helpers de data ──────────────────────────────────────────────────────────

function parseDate(input: string): Date | null {
  const clean = input.trim().replace(/\s/g, '');

  // Aceita DD/MM/AAAA ou DD-MM-AAAA ou AAAA-MM-DD
  const dmyMatch = clean.match(/^(\d{2})[\/\-](\d{2})[\/\-](\d{4})$/);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    const date = new Date(`${y}-${m}-${d}T00:00:00`);
    if (!isNaN(date.getTime())) return date;
  }

  const ymdMatch = clean.match(/^(\d{4})[\/\-](\d{2})[\/\-](\d{2})$/);
  if (ymdMatch) {
    const [, y, m, d] = ymdMatch;
    const date = new Date(`${y}-${m}-${d}T00:00:00`);
    if (!isNaN(date.getTime())) return date;
  }

  return null;
}

function toISO(date: Date): string {
  return date.toISOString().split('T')[0];
}
