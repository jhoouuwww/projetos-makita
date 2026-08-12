# 📦 Sistema de Gestão de Transferências de Almoxarifado (AMX 56 → 57)

Sistema local em ambiente web de uso restrito, projetado para gerenciar e operacionalizar solicitações de transferência de itens de estoque entre as filiais da Makita Brasil.

---

## 🚀 1. Como Ligar o Sistema

O sistema é 100% local e exige apenas **um comando único** para ser executado:

1. Abra o Terminal / Prompt de Comando na pasta do projeto.
2. Execute o comando:
   ```bash
   npm start
   ```
3. Abra seu navegador web de preferência e acesse o endereço:
   ```text
   http://localhost:3000
   ```

---

## 📊 2. Como Importar uma Planilha de Estoque do Protheus

1. No menu superior da tela **Nova Solicitação**, clique no botão **"Carregar Planilha"**.
2. Selecione o arquivo Excel (`.xlsx`) exportado do Protheus contendo a aba `"Base"` (com as colunas `PRODUTO`, `FILIAL`, `QTDE`, `CUSTO`, `DESCRIÇÃO`).
3. O sistema processará e substituirá o estoque automaticamente no banco local, exibindo a quantidade de produtos carregados e a data/hora da última importação.

---

## 👥 3. Como Cadastrar e Gerenciar Solicitantes

1. No menu lateral esquerdo ou superior, acesse **Solicitantes (Admin)**.
2. Digite o **Nome Completo** do colaborador (ex: `JOÃO SILVA`) e a **Base / Cidade** (ex: `SÃO PAULO - SP`).
3. Clique em **Salvar**.
4. O solicitante estará imediatamente disponível no autocomplete da tela de solicitações.

---

## 📝 4. Como Criar e Aprovar uma Solicitação

1. Acesse **Nova Solicitação**.
2. Digite o nome no campo **Solicitante** — selecione o nome correto na lista suspensa (o campo **Base** será preenchido automaticamente).
3. Selecione o **Objetivo** e informe o **Cliente / Destino Final**.
4. Na tabela de itens, digite o código do produto (**SKU**) — a descrição, custos e disponibilidades por filial serão preenchidos automaticamente.
5. Digite a **Quantidade Solicitada** e clique em **Avançar para confirmação**.
6. Revise os dados e clique em **Confirmar e Salvar**.
7. Na tela **Minhas Solicitações**, abra qualquer transferência para visualizar, alterar o status (**Aprovar** / **Rejeitar**) ou gerar o **PDF**.

---

## 🖨️ 5. Como Gerar o PDF da Solicitação

1. Na lista de solicitações, clique no botão **Abrir** da transferência desejada.
2. No modal de detalhes, clique no botão **Imprimir PDF** (ou no ícone de PDF no topo).
3. Uma janela formatada se abrirá pronta para salvar em PDF ou enviar para a impressora.

---

## 💾 6. Como Fazer Backup do Banco de Dados

Todos os dados (solicitantes, histórico de solicitações, estoque e logs) estão salvos em um **único arquivo embarcado**:

- Arquivo do Banco: `banco.sqlite` (localizado na raiz da pasta do projeto)

### Para fazer backup manual:
Basta **copiar** o arquivo `banco.sqlite` para um pendrive, pasta de rede (`K:\`) ou serviço de nuvem sincronizado (Google Drive / OneDrive / Dropbox). Para restaurar em caso de emergência, basta colar o arquivo de volta na raiz do projeto.
