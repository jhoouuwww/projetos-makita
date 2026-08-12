# Etapa 2 — Backend de E-mails (Cloud Functions + Power Automate)

**Arquivos do projeto:**
- Backend API: `functions/index.js`
- Package Config: `functions/package.json`
- Referência Visual: `email-templates-preview.html`

---

## 1. Visão Geral da Arquitetura

O envio dos e-mails é realizado através de uma integração desacoplada:
1. **Backend Firebase Cloud Functions:** Gera as notificações, calcula as datas de cobrança de descida ao financeiro e coloca as mensagens em uma fila em memória/Firestore (`/api/emails/pendentes`).
2. **Power Automate (Fluxo Visual):** Realiza a leitura periódica dos e-mails pendentes no backend e faz o disparo real via conector do Outlook 365 da Makita Brasil, em seguida chamando `/api/emails/:id/marcar-enviado`.

---

## 2. Endpoints da API

| Método | Endpoint | Descrição |
| :--- | :--- | :--- |
| `GET` | `/api/emails/pendentes` | Retorna todos os e-mails pendentes de envio para o Power Automate. |
| `POST` | `/api/emails/:id/marcar-enviado` | Marca um e-mail específico da fila como enviado após o disparo pelo Outlook 365. |
| `POST` | `/api/emails/gatilho-status` | Recebe alterações de status de RPs (ex: `Lançada`, `Aprovada`, `Vencida`) e enfileira o e-mail correspondente. |
| `POST` | `/api/emails/cron-cobranca` | Executa a varredura das RPs pendentes e aplica a regra de cálculo de dias úteis e dia de curso do aprendiz. |
| `GET` | `/api/emails/confirmar-descida` | Callback de clique dos botões "SIM / NÃO" nos e-mails interativos do aprendiz. |

---

## 3. Regras de Negócio Fechadas

1. **Notificação de Nova RP:**
   - **Destinatário:** Sempre enviado para a Controladoria (`j_melgaco@makita.com.br`), independentemente de quem cadastrou a RP (mesmo se o lançador for o Admin).
   - **Template:** `nova_rp` (Template 1).

2. **Notificação de RP Aprovada:**
   - **Destinatário:** Enviado para o Aprendiz responsável.
   - **Template:** `rp_aprovada` (Template 3).

3. **Notificação de RP Vencida:**
   - **Destinatário:** Enviado para o Aprendiz responsável e Controladoria.
   - **Template:** `rp_vencida` (Template 4).

4. **Cobrança de Descida ao Financeiro (Regra por Perfil):**
   - **Responsável = Admin (`j_melgaco`):** Envia o template `lembrete_admin` (Template 5) com texto direto e instrução de conferência no portal, **sem botões Sim/Não**.
   - **Responsável = Aprendiz:** Envia o template `cobranca_botoes` (Template 2) com os botões interativos `✓ SIM, Já foi Descida` e `✕ NÃO, Ainda Pendente`.

---

## 4. Guia de Teste Manual (curl / Postman)

### A. Rodar a varredura de cobrança:
```bash
curl -X POST http://localhost:5001/portal-rp-jovens-aprendizes/us-central1/api/emails/cron-cobranca
```

### B. Listar e-mails pendentes na fila:
```bash
curl http://localhost:5001/portal-rp-jovens-aprendizes/us-central1/api/emails/pendentes
```

### C. Simular disparo e marcar e-mail como enviado:
```bash
curl -X POST http://localhost:5001/portal-rp-jovens-aprendizes/us-central1/api/emails/em_12345/marcar-enviado
```

---

## 5. Passo a Passo Manual no Power Automate (Outlook 365)

1. Crie um fluxo recorrente no Power Automate (ex: a cada 15 minutos).
2. Adicione uma ação HTTP `GET` para a URL `/api/emails/pendentes`.
3. Adicione um laço `Apply to each` para os itens do array `emails`.
4. Adicione a ação **Send an email (V2)** do Outlook Office 365:
   - **To:** `item()?['destinatario']`
   - **Subject:** `item()?['assunto']`
   - **Body:** `item()?['bodyHTML']` (IsHtml: True)
5. Adicione uma ação HTTP `POST` para `/api/emails/@{item()?['id']}/marcar-enviado`.
