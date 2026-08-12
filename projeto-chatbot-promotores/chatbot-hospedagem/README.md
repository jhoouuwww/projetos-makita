# 🤖 chatbot-hospedagem

Bot de WhatsApp para solicitação de hospedagem de promotores de campo da **Makita do Brasil**.

Canal complementar ao fluxo de e-mail (`projeto-e-mail-hospedagem`), gravando na mesma coleção `solicitacoes_hospedagem` do Firestore.

---

## Stack

| Camada | Tecnologia |
|---|---|
| Runtime | Node.js 20 + TypeScript |
| WhatsApp | `whatsapp-web.js` + Puppeteer |
| LLM | OpenAI SDK → Deepseek API (function calling) |
| Banco de dados | Firebase Firestore (Admin SDK) |
| Busca de hotéis | Google Places API (Text Search + Photos) |
| Fuzzy match de cidades | Fuse.js |
| Container | Docker + Docker Compose (EasyPanel) |

---

## Arquitetura

```
src/
├── index.ts                    # Entry point
├── bot/
│   ├── whatsapp.ts             # Cliente whatsapp-web.js + reconexão automática
│   └── messageHandler.ts       # Roteador de mensagens → state machine
├── fsm/
│   ├── states.ts               # Tipos, enums e constantes
│   ├── sessionStore.ts         # Store em memória de sessões por usuário
│   └── stateMachine.ts         # Máquina de estados (dispatcher principal)
├── llm/
│   ├── client.ts               # Singleton OpenAI SDK (Deepseek)
│   ├── systemMessage.ts        # Carregador do system-message-bot-hospedagem.md
│   └── functionCalling.ts      # Definições das tools para o LLM
├── tools/
│   ├── checarAutorizacao.ts    # Whitelist no Firestore
│   ├── buscarCidade.ts         # Fuzzy match de cidades (Fuse.js)
│   ├── validarHotel.ts         # Google Places — validar hotel indicado
│   ├── sugerirHoteis.ts        # Google Places — sugerir 3 hotéis
│   ├── buscarPromotor.ts       # Firestore — buscar promotor adicional
│   └── criarSolicitacao.ts     # Firestore — gravar solicitação confirmada
├── services/
│   ├── firestore.ts            # Cliente Firestore singleton + helpers
│   └── googlePlaces.ts         # Wrapper Google Places API + retry
└── utils/
    ├── logger.ts               # Winston (console + arquivo)
    ├── sanitize.ts             # Sanitização contra prompt injection
    └── retry.ts                # Retry com backoff exponencial
```

### Princípio da state machine

O fluxo conversacional é controlado **exclusivamente pelo código**, não pelo LLM:

1. Mensagem chega → `messageHandler` recupera sessão do usuário
2. `stateMachine.processMessage` faz dispatch pelo estado atual
3. O handler do estado processa o input do usuário deterministicamente
4. Quando necessário, chama a tool correspondente (Places API, Firestore)
5. O estado avança por código após o resultado da tool
6. O LLM é usado para interpretar inputs ambíguos e gerar linguagem natural

---

## Fluxo de estados

```
INIT → WAITING_CITY → CONFIRMING_CITY → WAITING_CHECKIN → WAITING_CHECKOUT
     → WAITING_MOTIVO → WAITING_HOTEL_CHOICE
                            ├─ Sim → WAITING_HOTEL_NAME → CONFIRMING_HOTEL ──┐
                            └─ Não → WAITING_HOTEL_SUGGESTION_CHOICE ─────────┤
                                                                               ↓
                                                         WAITING_ADDITIONAL_PROMOTOR
                                                                ├─ Sim → WAITING_PROMOTOR_SEARCH → CONFIRMING_PROMOTOR
                                                                └─ Não → REVIEWING
                                                                              ├─ confirmar → COMPLETED
                                                                              └─ editar → EDITING_CHOICE → (volta ao estado do campo)
```

---

## Setup

### 1. Pré-requisitos

- Node.js 20+
- Conta Firebase com Firestore habilitado
- Chave da Google Places API com **Text Search** e **Place Photos** habilitados
- Conta na API Deepseek

### 2. Configuração

```bash
cp .env.example .env
# Preencha todas as variáveis no .env
```

Coloque o arquivo de service account do Firebase em:
```
firebase-service-account.json
```

### 3. Coleções necessárias no Firestore

```
promotores_autorizados/{numero_whatsapp}
  nome: string
  ativo: boolean
  cargo: "tecnico" | "vendas"

promotores/{id}
  nome: string
  numero_whatsapp: string
  cargo: "tecnico" | "vendas"
  regiao: string
  grupo: string | null

solicitacoes_hospedagem/{id}   ← criada pelo bot
  (ver schema completo em src/tools/criarSolicitacao.ts)
```

### 4. Desenvolvimento local

```bash
npm install
npm run dev
# Escaneie o QR Code com o WhatsApp do número de teste
```

### 5. Deploy Docker (EasyPanel / VPS)

```bash
# Build e sobe em background
docker compose up -d --build

# Ver logs
docker compose logs -f chatbot-hospedagem

# Ver QR Code (primeira execução)
docker compose logs chatbot-hospedagem | grep -A 30 "QR Code"
```

> ⚠️ O volume `wwebjs_auth` persiste a sessão WhatsApp. Não remova o volume em deploys — apenas recrie o container.

---

## Segurança

- **Whitelist obrigatória**: toda mensagem passa por `checarAutorizacao` antes de qualquer fluxo
- **Sanitização de entrada**: `sanitize.ts` detecta padrões de prompt injection em PT/EN
- **System message protegido**: carregado de arquivo local, não exposto em código
- **Firestore write-protected**: gravações apenas via `criarSolicitacao` com payload validado
- **Idempotência**: debounce de 5s evita duplicação de solicitações

---

## Variáveis de ambiente

| Variável | Obrigatória | Descrição |
|---|---|---|
| `DEEPSEEK_API_KEY` | ✅ | Chave da API Deepseek |
| `DEEPSEEK_BASE_URL` | — | Padrão: `https://api.deepseek.com/v1` |
| `DEEPSEEK_MODEL` | — | Padrão: `deepseek-chat` |
| `FIREBASE_PROJECT_ID` | ✅ | ID do projeto Firebase |
| `FIREBASE_SERVICE_ACCOUNT_PATH` | — | Caminho para o JSON do service account |
| `FIREBASE_SERVICE_ACCOUNT_BASE64` | — | Alternativa: JSON em base64 |
| `GOOGLE_PLACES_API_KEY` | ✅ | Chave da Google Places API |
| `WWJS_SESSION_DIR` | — | Padrão: `./.wwebjs_auth` |
| `SESSION_TTL_MS` | — | TTL de sessão inativa (padrão: 1800000 = 30min) |
| `CONFIRM_DEBOUNCE_MS` | — | Debounce de confirmação (padrão: 5000ms) |
| `MAX_RETRY_ATTEMPTS` | — | Tentativas em APIs externas (padrão: 3) |
| `LOG_LEVEL` | — | Padrão: `info` |
