import type { ChatCompletionTool } from 'openai/resources';

/**
 * functionCalling.ts
 * Definições das ferramentas (tools) para o function calling da API Deepseek/OpenAI.
 * Cada tool mapeia 1:1 com as funções descritas no system message.
 */

export const tools: ChatCompletionTool[] = [
  {
    type: 'function',
    function: {
      name: 'checar_autorizacao',
      description:
        'Verifica se o número de WhatsApp do usuário está autorizado a usar o bot (whitelist no Firestore). ' +
        'Deve ser a primeira chamada em qualquer conversa.',
      parameters: {
        type: 'object',
        properties: {
          numero_whatsapp: {
            type: 'string',
            description:
              'Número de WhatsApp no formato internacional sem espaços ou símbolos (ex.: 5511999999999).',
          },
        },
        required: ['numero_whatsapp'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'buscar_cidade',
      description:
        'Realiza autocomplete/busca fuzzy de cidade brasileira com base no texto digitado pelo usuário. ' +
        'Retorna a(s) cidade(s) mais próxima(s) para confirmação.',
      parameters: {
        type: 'object',
        properties: {
          texto: {
            type: 'string',
            description: 'Texto digitado pelo usuário referente à cidade (pode ter erros de digitação).',
          },
        },
        required: ['texto'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'validar_hotel',
      description:
        'Registra o hotel indicado pelo promotor. ' +
        'Retorna nome e endereço conforme informado. ' +
        'Use APENAS quando o promotor indicar explicitamente um hotel.',
      parameters: {
        type: 'object',
        properties: {
          nome_hotel: {
            type: 'string',
            description: 'Nome do hotel informado pelo promotor.',
          },
          cidade: {
            type: 'string',
            description: 'Cidade confirmada anteriormente no fluxo.',
          },
        },
        required: ['nome_hotel', 'cidade'],
      },
    },
  },
  // sugerir_hoteis removido — Google Places API não é mais utilizada.
  {
    type: 'function',
    function: {
      name: 'buscar_promotor',
      description:
        'Busca um promotor (técnico ou vendas) na base do Firestore para inclusão opcional na solicitação. ' +
        'Aceita nome parcial ou número de WhatsApp.',
      parameters: {
        type: 'object',
        properties: {
          nome_ou_numero: {
            type: 'string',
            description: 'Nome (parcial aceito) ou número de WhatsApp do promotor a buscar.',
          },
        },
        required: ['nome_ou_numero'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'criar_solicitacao',
      description:
        'Grava a solicitação de hospedagem confirmada no Firestore. ' +
        'SOMENTE chame esta função após confirmação explícita e inequívoca do promotor. ' +
        'Retorna o ID único da solicitação criada.',
      parameters: {
        type: 'object',
        properties: {
          cidade: { type: 'string' },
          checkin: {
            type: 'string',
            description: 'Data de check-in no formato YYYY-MM-DD.',
          },
          checkout: {
            type: 'string',
            description: 'Data de check-out no formato YYYY-MM-DD.',
          },
          motivo: {
            type: 'string',
            enum: [
              'Entrega Técnica',
              'Visitas na Região',
              'Deslocamento',
              'Feira/Evento',
              'Testes/Demonstrações',
              'Pernoite',
            ],
          },
          hotel: {
            type: 'object',
            properties: {
              nome: { type: 'string' },
              endereco: { type: 'string' },
              origem: { type: 'string', enum: ['indicado', 'sugerido'] },
            },
            required: ['nome', 'endereco', 'origem'],
          },
          promotores_adicionais: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                nome: { type: 'string' },
                numero_whatsapp: { type: 'string' },
                cargo: { type: 'string', enum: ['tecnico', 'vendas'] },
                grupo: { type: ['string', 'null'] },
              },
              required: ['nome', 'numero_whatsapp', 'cargo'],
            },
          },
        },
        required: ['cidade', 'checkin', 'checkout', 'motivo', 'hotel', 'promotores_adicionais'],
      },
    },
  },
];
