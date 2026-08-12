# Etapa 1 — Limpeza do Código Atual (`index.html`)

**Arquivo-alvo:** `index.html`

## Objetivos
1. **Remover Código Morto e Referências Quebradas:**
   - Eliminar a função não utilizada `handleDeniedAuth`.
   - Remover as referências a `revenda-select-container` no método `updateUIForRole()`, pois o elemento não existe no DOM.
   - Corrigir a falta da função `editRPTicket(id)`, que era invocada ao clicar em "Editar RP" na tabela.
   - Adicionar o atributo `id="welcome-subtitle"` ao parágrafo do componente de boas-vindas para permitir atualização dinâmica.
   - Remover o evento redundante de clique global `document.addEventListener('click', ...)` em `.btn-view-rp` e manter o manipulador direto `openRPDetailsModal(ticket)`.

2. **Correção do Bug de Ano Hardcoded:**
   - Alterar a formação de novos números de RP no envio do formulário de `RP-2023-` para ano dinâmico: `RP-${new Date().getFullYear()}-${numRpRaw}`.

3. **Escopo Travado:**
   - Não alterar conexões de Firebase real.
   - Manter mocks de OCR e regras de cobrança intactos.
