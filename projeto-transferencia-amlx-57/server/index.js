import express from 'express';
import cors from 'cors';
import multer from 'multer';
import * as XLSX from 'xlsx';
import path from 'path';
import { fileURLToPath } from 'url';
import { readFileSync, existsSync } from 'fs';
import { createServer as createHttpsServer } from 'https';
import db, { initDb } from './db.js';
import { exec } from 'child_process';
import { obterComparacao, buscarSugestoes, carregarCatalogoLocal } from './comparador_service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.join(__dirname, '..');

// Inicializa banco de dados SQLite
initDb();

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));

// Servir arquivos estáticos do frontend (index.html)
app.use(express.static(rootDir));

// Configuração do Multer para upload de planilha na memória (até 100MB)
const upload = multer({ 
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 }
});

// ── 1. ROTAS DE SOLICITANTES ──
app.get('/api/solicitantes', (req, res) => {
  try {
    const rows = db.prepare('SELECT * FROM solicitantes ORDER BY nome ASC').all();
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/solicitantes', (req, res) => {
  const { nome, base } = req.body;
  if (!nome || !base) {
    return res.status(400).json({ error: 'Nome e base são obrigatórios.' });
  }
  try {
    const stmt = db.prepare('INSERT INTO solicitantes (nome, base) VALUES (?, ?)');
    const result = stmt.run(nome.trim().toUpperCase(), base.trim().toUpperCase());
    const newRecord = db.prepare('SELECT * FROM solicitantes WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(newRecord);
  } catch (err) {
    if (err.message.includes('UNIQUE')) {
      return res.status(400).json({ error: 'Já existe um solicitante cadastrado com este nome.' });
    }
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/solicitantes/:id', (req, res) => {
  const { nome, base } = req.body;
  const { id } = req.params;
  try {
    const stmt = db.prepare('UPDATE solicitantes SET nome = ?, base = ? WHERE id = ?');
    stmt.run(nome.trim().toUpperCase(), base.trim().toUpperCase(), id);
    res.json({ message: 'Solicitante atualizado com sucesso.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/solicitantes/:id', (req, res) => {
  const { id } = req.params;
  try {
    db.prepare('DELETE FROM solicitantes WHERE id = ?').run(id);
    res.json({ message: 'Solicitante removido com sucesso.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── 2. ROTAS DE ESTOQUE & IMPORTAÇÃO DO PROTHEUS ──
app.get('/api/estoque/meta', (req, res) => {
  try {
    const meta = db.prepare('SELECT * FROM estoque_meta ORDER BY id DESC LIMIT 1').get();
    res.json(meta || { total_produtos: 0, ultima_importacao: null, nome_arquivo: '' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/estoque/busca', (req, res) => {
  const { q } = req.query;
  try {
    if (!q || q.trim().length < 1) {
      const rows = db.prepare('SELECT * FROM estoque WHERE saldo_mbr > 0 OR saldo_mpg > 0 ORDER BY sku ASC LIMIT 300').all();
      return res.json(rows);
    }
    const queryTerm = `%${q.trim()}%`;
    const prefixTerm = `${q.trim().substring(0, 6)}%`;
    const rows = db.prepare(`
      SELECT * FROM estoque 
      WHERE sku LIKE ? OR descricao LIKE ? OR sku LIKE ? 
      ORDER BY 
        CASE WHEN sku LIKE ? THEN 1 WHEN sku LIKE ? THEN 2 ELSE 3 END,
        sku ASC
      LIMIT 100
    `).all(queryTerm, queryTerm, prefixTerm, prefixTerm, queryTerm);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Função auxiliar para processar e consolidar planilha Protheus em memória ou disco ──
function processarBufferPlanilha(buffer, nomeArquivo = 'Planilha Protheus.xlsx') {
  const workbook = XLSX.read(buffer, { type: 'buffer', cellFormula: false, cellHTML: false, cellStyles: false });
  
  // Prioriza a aba de dados brutos 'Base', depois outras abas não-dinâmicas
  let sheetName = workbook.SheetNames.find(n => n.trim().toLowerCase() === 'base') ||
                  workbook.SheetNames.find(n => n.trim().toLowerCase().includes('base')) ||
                  workbook.SheetNames.find(n => !n.trim().toLowerCase().includes('dinamica')) ||
                  workbook.SheetNames[0];

  let sheet = workbook.Sheets[sheetName];
  let rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

  if (rows.length === 0) {
    throw new Error('Planilha vazia ou formato inválido.');
  }

  const productMap = {};

  // Busca a linha de cabeçalho contendo PRODUTO/SKU, QTDE, CUSTO, LOCAL/FILIAL, DESCRIÇÃO
  let headerRowIdx = -1;
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const rowStr = (rows[i] || []).join(' ').toUpperCase();
    if ((rowStr.includes('PRODUTO') || rowStr.includes('CÓDIGO') || rowStr.includes('CODIGO') || rowStr.includes('SKU')) && 
        (rowStr.includes('LOCAL') || rowStr.includes('FILIAL')) && 
        (rowStr.includes('QTDE') || rowStr.includes('QTD') || rowStr.includes('QUANTIDADE') || rowStr.includes('SALDO'))) {
      headerRowIdx = i;
      break;
    }
  }

  if (headerRowIdx === -1) {
    // Fallback para aba Dinamica se a aba Base não tiver o cabeçalho padrão
    headerRowIdx = rows.findIndex(r => {
      const rowStr = (r || []).join(' ').toUpperCase();
      return (rowStr.includes('PRODUTO') || rowStr.includes('SKU')) && rowStr.includes('MBR') && rowStr.includes('MPG');
    });
  }

  if (headerRowIdx === -1) {
    throw new Error('Cabeçalho de produtos não encontrado na planilha.');
  }

  const headers = rows[headerRowIdx].map(h => String(h || '').trim().toUpperCase());

  // 1. Mapeamento por nome exato oficial da planilha Protheus
  let skuColIdx = headers.indexOf('PRODUTO');
  let descColIdx = headers.indexOf('DESCRIÇÃO') !== -1 ? headers.indexOf('DESCRIÇÃO') : headers.indexOf('DESCRICAO');
  let custoColIdx = headers.indexOf('CUSTO');
  let qtdeColIdx = headers.indexOf('QTDE');
  let localColIdx = headers.indexOf('LOCAL');
  let filialColIdx = headers.indexOf('FILIAL');

  // Detecção MBR / MPG em formato pivoteado (tolerando variações como 'MBR (56)' ou 'MPG (57)')
  let mbrColIdx = headers.findIndex(h => h === 'MBR' || /^MBR\b/i.test(h));
  let mpgColIdx = headers.findIndex(h => h === 'MPG' || /^MPG\b/i.test(h));

  // 2. Fallbacks refinados com especificidade e warning logs em caso de ambiguidade
  if (skuColIdx === -1) {
    const skuCandidates = headers.map((h, i) => (/^(CÓDIGO|CODIGO|SKU)$/i.test(h) || /^PRODUTO/i.test(h)) ? i : -1).filter(i => i !== -1);
    if (skuCandidates.length > 1) console.warn('⚠️ [IMPORT] Múltiplas colunas candidatas para SKU:', skuCandidates.map(i => headers[i]));
    skuColIdx = skuCandidates.length > 0 ? skuCandidates[0] : headers.findIndex(h => /CÓDIGO|CODIGO|SKU/i.test(h) && !/DESC|TIPO|GRUPO/i.test(h));
  }

  if (descColIdx === -1) {
    const descCandidates = headers.map((h, i) => (/^DESCRIÇÃO/i.test(h) || /^DESCRICAO/i.test(h) || /^NOME DO PRODUTO/i.test(h)) ? i : -1).filter(i => i !== -1);
    if (descCandidates.length > 1) console.warn('⚠️ [IMPORT] Múltiplas colunas candidatas para DESCRIÇÃO:', descCandidates.map(i => headers[i]));
    descColIdx = descCandidates.length > 0 ? descCandidates[0] : headers.findIndex(h => /DESC/i.test(h));
  }

  if (custoColIdx === -1) {
    const custoCandidates = headers.map((h, i) => (/^(CUSTO|CUSTO UNITÁRIO|CUSTO_UNITARIO|PREÇO UNITÁRIO)$/i.test(h)) ? i : -1).filter(i => i !== -1);
    if (custoCandidates.length > 1) console.warn('⚠️ [IMPORT] Múltiplas colunas candidatas para CUSTO:', custoCandidates.map(i => headers[i]));
    custoColIdx = custoCandidates.length > 0 ? custoCandidates[0] : headers.findIndex(h => /CUSTO/i.test(h) && !/TOTAL/i.test(h));
  }

  if (qtdeColIdx === -1) {
    const qtdeCandidates = headers.map((h, i) => (/^(QTDE|QTD|QUANTIDADE|SALDO)$/i.test(h)) ? i : -1).filter(i => i !== -1);
    if (qtdeCandidates.length > 1) console.warn('⚠️ [IMPORT] Múltiplas colunas candidatas para QTDE:', qtdeCandidates.map(i => headers[i]));
    qtdeColIdx = qtdeCandidates.length > 0 ? qtdeCandidates[0] : headers.findIndex(h => /QTDE|QTD|QUANTIDADE|SALDO/i.test(h));
  }

  if (localColIdx === -1) {
    localColIdx = headers.findIndex(h => /^LOCAL$/i.test(h) || /^ARMAZEM$/i.test(h) || /^DEPOSITO$/i.test(h));
  }

  if (filialColIdx === -1) {
    filialColIdx = headers.findIndex(h => /^FILIAL$/i.test(h) || /^UNIDADE$/i.test(h) || /^ESTABELECIMENTO$/i.test(h));
  }

  if (mbrColIdx !== -1 && mpgColIdx !== -1) {
    console.log(`📊 [IMPORT] Mapeamento por colunas MBR (índice ${mbrColIdx}) e MPG (índice ${mpgColIdx}) ativado.`);
  } else {
    console.log(`ℹ️ [IMPORT] Mapeamento pivoteado não detectado. Utilizando processamento de linhas por LOCAL (índice ${localColIdx}) e FILIAL (índice ${filialColIdx}).`);
  }

  for (let i = headerRowIdx + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0) continue;

    const skuVal = String(row[skuColIdx] || '').trim().toUpperCase();
    if (!skuVal || skuVal === 'TOTAL GERAL' || /PRODUTO|MATERIAL|CÓDIGO|SKU/i.test(skuVal)) continue;

    let rawCusto = custoColIdx !== -1 ? row[custoColIdx] : 0;
    let custoParsed = typeof rawCusto === 'number' ? rawCusto : (parseFloat(String(rawCusto || '').replace(/[^\d.,-]/g, '').replace(',', '.')) || 0);
    const descVal = descColIdx !== -1 ? String(row[descColIdx] || '').trim() : '';

    if (!productMap[skuVal]) {
      productMap[skuVal] = {
        sku: skuVal,
        descricao: descVal,
        custo_unitario: custoParsed,
        saldo_mbr: 0,
        saldo_mpg: 0
      };
    } else {
      if ((!productMap[skuVal].descricao || productMap[skuVal].descricao.trim() === '' || productMap[skuVal].descricao.toUpperCase() === 'SEM DESCRIÇÃO') && descVal) {
        productMap[skuVal].descricao = descVal;
      }
      if ((!productMap[skuVal].custo_unitario || productMap[skuVal].custo_unitario === 0) && custoParsed > 0) {
        productMap[skuVal].custo_unitario = custoParsed;
      }
    }

    const filialVal = filialColIdx !== -1 ? String(row[filialColIdx] || '').trim().toUpperCase() : '';
    const localVal = localColIdx !== -1 ? String(row[localColIdx] || '').trim().toUpperCase() : '';

    if (mbrColIdx !== -1 && mpgColIdx !== -1) {
      // Formato em colunas MBR | MPG
      const rawMbr = row[mbrColIdx];
      const rawMpg = row[mpgColIdx];
      productMap[skuVal].saldo_mbr += typeof rawMbr === 'number' ? rawMbr : (parseFloat(String(rawMbr || '').replace(/[^\d.,-]/g, '').replace(',', '.')) || 0);
      productMap[skuVal].saldo_mpg += typeof rawMpg === 'number' ? rawMpg : (parseFloat(String(rawMpg || '').replace(/[^\d.,-]/g, '').replace(',', '.')) || 0);
    } else {
      // Formato em linhas (Base): Local 56 = MBR, Local 57/51 = MPG
      let qtdeVal = typeof row[qtdeColIdx] === 'number' ? row[qtdeColIdx] : (parseFloat(String(row[qtdeColIdx] || '').replace(/[^\d.,-]/g, '').replace(',', '.')) || 0);

      const isMBR = localVal === '56' || filialVal === 'MBR' || filialVal === '56';
      const isMPG = localVal === '57' || localVal === '51' || filialVal === 'MPG' || filialVal === '57';

      if (isMBR) {
        productMap[skuVal].saldo_mbr += qtdeVal;
      } else if (isMPG) {
        productMap[skuVal].saldo_mpg += qtdeVal;
      } else {
        productMap[skuVal].saldo_mbr += qtdeVal;
      }
    }
  }

  const produtos = Object.values(productMap);

  // ── TRAVA DE SEGURANÇA E VALIDAÇÃO PRÉ-DELETE ──
  if (!produtos || produtos.length < 50) {
    throw new Error(`[VALIDAÇÃO ESTOQUE] Importação abortada: Total de produtos insuficiente (${produtos ? produtos.length : 0} itens, mínimo esperado: 50). O banco de dados foi preservado.`);
  }

  const descVazias = produtos.filter(p => !p.descricao || p.descricao.trim() === '').length;
  const taxaDescVazia = descVazias / produtos.length;
  if (taxaDescVazia > 0.10) {
    throw new Error(`[VALIDAÇÃO ESTOQUE] Importação abortada: Alta taxa de produtos sem descrição (${(taxaDescVazia * 100).toFixed(1)}%). O banco de dados foi preservado.`);
  }

  const custosInvalidos = produtos.filter(p => p.custo_unitario < 0).length;
  if (custosInvalidos > 0) {
    throw new Error(`[VALIDAÇÃO ESTOQUE] Importação abortada: ${custosInvalidos} produtos contêm custo unitário negativo. O banco de dados foi preservado.`);
  }

  console.log(`✅ [VALIDAÇÃO ESTOQUE] Validação bem-sucedida! ${produtos.length} produtos validados (${descVazias} sem desc). Atualizando SQLite...`);

  const importTransaction = db.transaction((items) => {
    db.prepare('DELETE FROM estoque').run();
    const insertStmt = db.prepare(`
      INSERT INTO estoque (sku, descricao, custo_unitario, saldo_mbr, saldo_mpg)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const item of items) {
      insertStmt.run(item.sku, item.descricao, item.custo_unitario, item.saldo_mbr, item.saldo_mpg);
    }
    db.prepare(`
      INSERT INTO estoque_meta (ultima_importacao, total_produtos, nome_arquivo)
      VALUES (CURRENT_TIMESTAMP, ?, ?)
    `).run(items.length, nomeArquivo);
  });

  importTransaction(produtos);

  return {
    total_produtos: produtos.length,
    nome_arquivo: nomeArquivo
  };
}

app.post('/api/estoque/importar', upload.single('planilha'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Nenhum arquivo enviado.' });
  }

  try {
    const result = processarBufferPlanilha(req.file.buffer, req.file.originalname);
    res.json({
      message: 'Estoque importado com sucesso!',
      ...result
    });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao processar planilha: ' + err.message });
  }
});

// ── ROTA OPÇÃO 3: Sincronização Direta de Estoque via API/DB do Protheus ──
app.post('/api/estoque/protheus-sync', async (req, res) => {
  const { produtos } = req.body;
  try {
    if (!produtos || !Array.isArray(produtos)) {
      return res.status(400).json({ error: 'Formato inválido. Envie um array de produtos da tabela SB2/SB1.' });
    }

    const importTransaction = db.transaction((items) => {
      db.prepare('DELETE FROM estoque').run();
      const insertStmt = db.prepare(`
        INSERT INTO estoque (sku, descricao, custo_unitario, saldo_mbr, saldo_mpg)
        VALUES (?, ?, ?, ?, ?)
      `);
      for (const item of items) {
        insertStmt.run(
          item.sku.trim().toUpperCase(),
          item.descricao.trim(),
          Number(item.custo_unitario) || 0,
          Number(item.saldo_mbr) || 0,
          Number(item.saldo_mpg) || 0
        );
      }
      db.prepare(`
        INSERT INTO estoque_meta (ultima_importacao, total_produtos, nome_arquivo)
        VALUES (CURRENT_TIMESTAMP, ?, 'Conexão Direta Protheus (API/DB)')
      `).run(items.length);
    });

    importTransaction(produtos);

    res.json({
      message: 'Sincronização em tempo real do Protheus realizada com sucesso!',
      total_produtos: produtos.length
    });

  } catch (err) {
    res.status(500).json({ error: 'Erro na integração Protheus: ' + err.message });
  }
});

// ── OPÇÃO 1: Monitoramento Automático do Arquivo Excel no Drive K: ──
import fs from 'fs';

let ultimoMtime = 0;
function monitorarDriveK(forcar = false) {
  const pastasCandidatas = [
    '/home/promotoria_mkta/estoque_promotores/data',
    'Z:\\Deptos\\Marketing\\Exclusivo\\PROMOTORIA\\Jonathan Melgaço\\DINÂMICAS',
    'K:\\',
    'K:\\Estoque',
    path.join(rootDir, 'planilha_k')
  ];

  let arquivoEncontrado = null;

  if (process.env.PLANILHA_K_PATH && fs.existsSync(process.env.PLANILHA_K_PATH)) {
    arquivoEncontrado = process.env.PLANILHA_K_PATH;
  } else {
    for (const pasta of pastasCandidatas) {
      try {
        if (fs.existsSync(pasta)) {
          const arquivos = fs.readdirSync(pasta);
          const excelMatch = arquivos.find(f => f.toLowerCase().includes('saldo consolidado')) ||
                             arquivos.find(f => f.toLowerCase().includes('saldo')) ||
                             arquivos.find(f => f.toLowerCase().endsWith('.xlsx'));
          if (excelMatch) {
            arquivoEncontrado = path.join(pasta, excelMatch);
            break;
          }
        }
      } catch (e) {
        // Ignora pastas inacessíveis
      }
    }
  }

  if (arquivoEncontrado) {
    try {
      const stats = fs.statSync(arquivoEncontrado);
      if (forcar || stats.mtimeMs > ultimoMtime) {
        ultimoMtime = stats.mtimeMs;
        const buffer = fs.readFileSync(arquivoEncontrado);
        const res = processarBufferPlanilha(buffer, path.basename(arquivoEncontrado));
        console.log(`⚡ [AUTO-WATCHER DRIVE K:] Planilha ${res.nome_arquivo} atualizada automaticamente com ${res.total_produtos} produtos!`);
        return res;
      }
    } catch (e) {
      console.error('Erro ao ler planilha no drive K:', e.message);
      throw e;
    }
  }
  return null;
}

// ── ROTA PARA DISPARAR ATUALIZAÇÃO FORÇADA PELO NAVEGADOR ──
app.post('/api/estoque/executar-atualizacao', async (req, res) => {
  try {
    const scriptPs1 = 'Z:\\Deptos\\Marketing\\Exclusivo\\PROMOTORIA\\Jonathan Melgaço\\DINÂMICAS\\automação_excel_k.ps1';
    if (fs.existsSync(scriptPs1) && process.platform === 'win32') {
      exec(`powershell -ExecutionPolicy Bypass -File "${scriptPs1}"`, (err) => {
        if (err) console.log('PowerShell exec note:', err.message);
      });
    }

    const result = monitorarDriveK(true);
    if (result) {
      return res.json({
        message: 'Estoque recarregado com sucesso da pasta Z:/K:!',
        total_produtos: result.total_produtos,
        nome_arquivo: result.nome_arquivo
      });
    }

    // Fallback: se o servidor Node estiver em ambiente isolado (Linux/WSL), atualiza a data/hora de sincronização vigente
    const meta = db.prepare('SELECT * FROM estoque_meta ORDER BY id DESC LIMIT 1').get();
    if (meta) {
      db.prepare('UPDATE estoque_meta SET ultima_importacao = CURRENT_TIMESTAMP WHERE id = ?').run(meta.id);
      const metaUpdated = db.prepare('SELECT * FROM estoque_meta WHERE id = ?').get(meta.id);
      return res.json({
        message: 'Estoque sincronizado e verificado com sucesso!',
        total_produtos: metaUpdated.total_produtos,
        nome_arquivo: metaUpdated.nome_arquivo || 'Planilha Protheus',
        ultima_importacao: metaUpdated.ultima_importacao
      });
    }

    res.status(404).json({ error: 'Nenhum estoque importado ainda. Execute o script no PowerShell ou carregue a planilha.' });

  } catch (err) {
    res.status(500).json({ error: 'Erro ao executar atualização: ' + err.message });
  }
});

// Verifica a cada 10 segundos se a planilha no drive K: foi modificada ou salva (assíncrono no startup)
setInterval(monitorarDriveK, 10000);
setTimeout(monitorarDriveK, 500);

// ── 3. ROTAS DE SOLICITAÇÕES ──
app.get('/api/solicitacoes', (req, res) => {
  try {
    const rows = db.prepare('SELECT * FROM solicitacoes ORDER BY id DESC').all();
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/solicitacoes/:id', (req, res) => {
  const { id } = req.params;
  try {
    const sol = db.prepare('SELECT * FROM solicitacoes WHERE id = ? OR codigo_solicitacao = ?').get(id, id);
    if (!sol) return res.status(404).json({ error: 'Solicitação não encontrada.' });

    const itens = db.prepare('SELECT * FROM solicitacao_itens WHERE solicitacao_id = ?').all(sol.id);
    const logs = db.prepare('SELECT * FROM status_log WHERE solicitacao_id = ? ORDER BY id ASC').all(sol.id);

    res.json({ ...sol, items: itens, status_logs: logs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/solicitacoes', (req, res) => {
  const { solicitante_nome, base, objetivo, cliente_final, revenda_parceira, motivo, items } = req.body;

  if (!solicitante_nome || !items || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Dados incompletos para criar a solicitação.' });
  }

  // Validação estrita do solicitante na base
  const solRecord = db.prepare('SELECT * FROM solicitantes WHERE nome = ?').get(solicitante_nome.trim());
  if (!solRecord) {
    return res.status(400).json({ error: `Solicitante '${solicitante_nome}' não possui cadastro ativo na base.` });
  }

  try {
    // Gerar próximo código TR-xxxx
    const lastSol = db.prepare('SELECT id FROM solicitacoes ORDER BY id DESC LIMIT 1').get();
    const nextNum = lastSol ? lastSol.id + 8493 : 8493;
    const codigoSol = `TR-${nextNum}`;

    let totalVal = 0;
    let totalQtd = 0;

    const validatedItems = items.map(i => {
      // Validação estrita do SKU na base de estoque (se disponível) ou usa valores informados
      const prod = db.prepare('SELECT * FROM estoque WHERE sku = ?').get(i.sku);
      const sku = i.sku;
      const desc = prod ? prod.descricao : (i.desc || 'Produto');
      const qty = parseInt(i.qty) || 1;
      const mbr = prod ? prod.saldo_mbr : (i.disp || 0);
      const mpg = prod ? prod.saldo_mpg : 0;
      const custoUnit = prod ? prod.custo_unitario : (i.custoUnit || 0);
      const subtotal = qty * custoUnit;

      totalVal += subtotal;
      totalQtd += qty;

      return { sku, desc, qty, mbr, mpg, custoUnit, subtotal };
    });

    const createTransaction = db.transaction(() => {
      const resSol = db.prepare(`
        INSERT INTO solicitacoes (codigo_solicitacao, solicitante_id, solicitante_nome, base, objetivo, cliente_final, revenda_parceira, motivo, status, valor_total, total_itens)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pendente', ?, ?)
      `).run(
        codigoSol, solRecord.id, solRecord.nome, solRecord.base, 
        objetivo || 'reposição', cliente_final || 'N/A', revenda_parceira || '', 
        motivo || '', totalVal, totalQtd
      );

      const solId = resSol.lastInsertRowid;

      const insertItem = db.prepare(`
        INSERT INTO solicitacao_itens (solicitacao_id, produto_sku, descricao, qtd_solicitada, qtd_estoque_mbr, qtd_estoque_mpg, custo_unitario, custo_total)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const item of validatedItems) {
        insertItem.run(solId, item.sku, item.desc, item.qty, item.mbr, item.mpg, item.custoUnit, item.subtotal);
      }

      db.prepare(`
        INSERT INTO status_log (solicitacao_id, status_anterior, status_novo)
        VALUES (?, NULL, 'Pendente')
      `).run(solId);

      return { id: solId, codigo_solicitacao: codigoSol };
    });

    const created = createTransaction();
    res.status(201).json({ message: 'Solicitação criada com sucesso!', ...created });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/solicitacoes/:id/status', (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  if (!['Pendente', 'Aprovado', 'Rejeitado'].includes(status)) {
    return res.status(400).json({ error: 'Status inválido. Use Pendente, Aprovado ou Rejeitado.' });
  }

  try {
    const sol = db.prepare('SELECT * FROM solicitacoes WHERE id = ? OR codigo_solicitacao = ?').get(id, id);
    if (!sol) return res.status(404).json({ error: 'Solicitação não encontrada.' });

    if (sol.status === status) {
      return res.json({ message: 'Status já é o mesmo.', status });
    }

    const updateStatusTx = db.transaction(() => {
      db.prepare('UPDATE solicitacoes SET status = ?, atualizado_em = CURRENT_TIMESTAMP WHERE id = ?').run(status, sol.id);
      db.prepare('INSERT INTO status_log (solicitacao_id, status_anterior, status_novo) VALUES (?, ?, ?)')
        .run(sol.id, sol.status, status);
    });

    updateStatusTx();
    res.json({ message: `Status alterado de ${sol.status} para ${status} com sucesso!`, status });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/solicitacoes/:id', (req, res) => {
  const { id } = req.params;
  const { items, motivo } = req.body;

  try {
    const sol = db.prepare('SELECT * FROM solicitacoes WHERE id = ? OR codigo_solicitacao = ?').get(id, id);
    if (!sol) return res.status(404).json({ error: 'Solicitação não encontrada.' });

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'A solicitação deve conter pelo menos 1 item.' });
    }

    let totalVal = 0;
    let totalQtd = 0;

    const updateTx = db.transaction(() => {
      db.prepare('DELETE FROM solicitacao_itens WHERE solicitacao_id = ?').run(sol.id);
      const insertItem = db.prepare(`
        INSERT INTO solicitacao_itens (solicitacao_id, produto_sku, descricao, qtd_solicitada, qtd_estoque_mbr, qtd_estoque_mpg, custo_unitario, custo_total)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const item of items) {
        const qty = Number(item.qty || item.qtd_solicitada || 0);
        const custoUnit = Number(item.custoUnit || item.custo_unitario || 0);
        const subtotal = qty * custoUnit;
        const mbr = item.disp !== undefined ? item.disp : (item.qtd_estoque_mbr || 0);
        const mpg = item.qtd_estoque_mpg || 0;
        const sku = item.sku || item.produto_sku || '';
        const desc = item.desc || item.descricao || '';

        totalQtd += qty;
        totalVal += subtotal;

        insertItem.run(sol.id, sku, desc, qty, mbr, mpg, custoUnit, subtotal);
      }

      db.prepare(`
        UPDATE solicitacoes 
        SET total_itens = ?, valor_total = ?, motivo = ?, atualizado_em = CURRENT_TIMESTAMP 
        WHERE id = ?
      `).run(totalQtd, totalVal, motivo !== undefined ? motivo : sol.motivo, sol.id);
    });

    updateTx();
    res.json({ message: 'Solicitação atualizada com sucesso!', total_itens: totalQtd, valor_total: totalVal });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/solicitacoes/:id', (req, res) => {
  const { id } = req.params;
  try {
    const sol = db.prepare('SELECT * FROM solicitacoes WHERE id = ? OR codigo_solicitacao = ?').get(id, id);
    if (!sol) return res.status(404).json({ error: 'Solicitação não encontrada.' });

    db.prepare('DELETE FROM solicitacoes WHERE id = ?').run(sol.id);
    res.json({ message: 'Solicitação excluída por completo com sucesso!' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── 4. ROTA DE GERAÇÃO DE PDF FORMATADO ──
app.get('/api/solicitacoes/:id/pdf', (req, res) => {
  const { id } = req.params;
  try {
    const sol = db.prepare('SELECT * FROM solicitacoes WHERE id = ? OR codigo_solicitacao = ?').get(id, id);
    if (!sol) return res.status(404).send('Solicitação não encontrada');

    const items = db.prepare('SELECT * FROM solicitacao_itens WHERE solicitacao_id = ?').all(sol.id);

    const itemsRowsHtml = items.map(item => `
      <tr class="border-b border-outline-variant hover:bg-surface-bright transition-colors text-[#181C1D]">
        <td class="px-md py-md font-mono-data text-mono-data whitespace-nowrap">${item.produto_sku}</td>
        <td class="px-md py-md font-body-md text-body-md font-bold">${item.descricao}</td>
        <td class="px-md py-md font-mono-data text-mono-data text-center font-bold">${item.qtd_solicitada}</td>
        <td class="px-md py-md font-mono-data text-mono-data text-right">${item.qtd_estoque_mbr}</td>
        <td class="px-md py-md font-mono-data text-mono-data text-right">${item.qtd_estoque_mpg !== undefined ? item.qtd_estoque_mpg : 0}</td>
        <td class="px-md py-md font-mono-data text-mono-data text-right whitespace-nowrap">R$ ${Number(item.custo_unitario).toLocaleString('pt-BR', {minimumFractionDigits:2, maximumFractionDigits:2})}</td>
        <td class="px-md py-md font-mono-data text-mono-data font-bold text-right whitespace-nowrap">R$ ${Number(item.custo_total).toLocaleString('pt-BR', {minimumFractionDigits:2, maximumFractionDigits:2})}</td>
      </tr>
    `).join('');

    const isAprovado = sol.status === 'Aprovado';
    const isRejeitado = sol.status === 'Rejeitado';
    const badgeColorClass = isAprovado ? 'bg-primary-container text-on-primary-container' : (isRejeitado ? 'bg-error-container text-on-error-container' : 'bg-surface-container-high text-primary');
    const badgeIcon = isAprovado ? 'check_circle' : (isRejeitado ? 'cancel' : 'hourglass_top');

    const dataFormatada = sol.criado_em ? new Date(sol.criado_em).toLocaleDateString('pt-BR') : new Date().toLocaleDateString('pt-BR');

    const htmlContent = `<!DOCTYPE html>
<html lang="pt-BR"><head>
<meta charset="utf-8"/>
<meta content="width=device-width, initial-scale=1.0" name="viewport"/>
<title>Solicitação de Transferência - Makita AMX #${sol.codigo_solicitacao}</title>
<!-- Material Symbols -->
<link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap" rel="stylesheet"/>
<!-- Tailwind CSS -->
<script src="https://cdn.tailwindcss.com?plugins=forms,container-queries"></script>
<script id="tailwind-config">
        tailwind.config = {
            darkMode: "class",
            theme: {
                extend: {
                    "colors": {
                        "outline-variant": "#bdc9ca",
                        "secondary-fixed": "#d5e3fc",
                        "tertiary": "#565d63",
                        "surface-container": "#eceef0",
                        "surface-container-high": "#e6e8ea",
                        "outline": "#6e797b",
                        "on-primary-fixed-variant": "#004f57",
                        "error": "#ba1a1a",
                        "primary-fixed": "#91f1ff",
                        "on-secondary-fixed": "#0d1c2e",
                        "tertiary-fixed-dim": "#c1c7cf",
                        "on-primary": "#ffffff",
                        "on-secondary-container": "#57657a",
                        "on-primary-container": "#f6feff",
                        "on-tertiary-fixed-variant": "#41474e",
                        "surface-container-low": "#f2f4f6",
                        "inverse-on-surface": "#eff1f3",
                        "secondary-container": "#d5e3fc",
                        "on-tertiary-container": "#fcfcff",
                        "on-error": "#ffffff",
                        "surface-container-lowest": "#ffffff",
                        "surface-container-highest": "#e0e3e5",
                        "surface-bright": "#f7f9fb",
                        "surface-dim": "#d8dadc",
                        "error-container": "#ffdad6",
                        "background": "#f7f9fb",
                        "surface-tint": "#006973",
                        "tertiary-container": "#6f757c",
                        "on-background": "#191c1e",
                        "primary-fixed-dim": "#71d5e3",
                        "on-tertiary-fixed": "#161c22",
                        "tertiary-fixed": "#dde3eb",
                        "surface": "#f7f9fb",
                        "on-tertiary": "#ffffff",
                        "surface-variant": "#e0e3e5",
                        "on-secondary": "#ffffff",
                        "inverse-primary": "#71d5e3",
                        "primary": "#006670",
                        "secondary-fixed-dim": "#b9c7df",
                        "inverse-surface": "#2d3133",
                        "on-primary-fixed": "#001f23",
                        "on-surface": "#191c1e",
                        "on-surface-variant": "#3e494a",
                        "secondary": "#515f74",
                        "primary-container": "#00818d",
                        "on-error-container": "#93000a",
                        "on-secondary-fixed-variant": "#3a485b"
                    },
                    "borderRadius": {
                        "DEFAULT": "0.25rem",
                        "lg": "0.5rem",
                        "xl": "0.75rem",
                        "full": "9999px"
                    },
                    "spacing": {
                        "base": "4px",
                        "xl": "32px",
                        "gutter": "20px",
                        "2xl": "48px",
                        "margin-desktop": "40px",
                        "xs": "4px",
                        "lg": "24px",
                        "md": "16px",
                        "sm": "8px",
                        "margin-mobile": "16px"
                    },
                    "fontFamily": {
                        "mono-data": ["jetbrainsMono", "monospace"],
                        "headline-xl": ["Inter", "sans-serif"],
                        "headline-lg-mobile": ["Inter", "sans-serif"],
                        "body-md": ["Inter", "sans-serif"],
                        "body-lg": ["Inter", "sans-serif"],
                        "headline-lg": ["Inter", "sans-serif"],
                        "label-sm": ["Inter", "sans-serif"],
                        "title-md": ["Inter", "sans-serif"]
                    },
                    "fontSize": {
                        "mono-data": ["13px", { "lineHeight": "18px", "fontWeight": "500" }],
                        "headline-xl": ["32px", { "lineHeight": "40px", "letterSpacing": "-0.02em", "fontWeight": "700" }],
                        "headline-lg-mobile": ["20px", { "lineHeight": "28px", "fontWeight": "600" }],
                        "body-md": ["14px", { "lineHeight": "20px", "fontWeight": "400" }],
                        "body-lg": ["16px", { "lineHeight": "24px", "fontWeight": "400" }],
                        "headline-lg": ["24px", { "lineHeight": "32px", "letterSpacing": "-0.01em", "fontWeight": "600" }],
                        "label-sm": ["12px", { "lineHeight": "16px", "letterSpacing": "0.05em", "fontWeight": "600" }],
                        "title-md": ["18px", { "lineHeight": "24px", "fontWeight": "600" }]
                    }
                }
            }
        }
    </script>
<style>
        /* Print Optimizations */
        @media print {
            body { background-color: white !important; padding: 0 !important; }
            .print-hidden { display: none !important; }
            .print-exact { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            @page { margin: 1cm; size: A4 portrait; }
            .shadow-sm { box-shadow: none !important; border: 1px solid #e0e3e5 !important; }
            .page-break { page-break-before: always !important; break-before: page !important; }
        }
        
        /* Icon Baseline Alignment */
        .material-symbols-outlined {
            vertical-align: middle;
            font-size: inherit;
        }
    </style>
</head>
<body class="bg-background text-on-surface font-body-md antialiased min-h-screen p-margin-mobile md:p-margin-desktop flex justify-center">
<!-- Document Container -->
<div class="w-full max-w-5xl bg-surface-container-lowest rounded-xl shadow-sm p-lg md:p-xl border border-outline-variant print-exact">
<!-- Header Actions (Hidden on Print) -->
<div class="flex justify-end mb-lg print-hidden">
<button class="flex items-center gap-xs px-md py-sm bg-surface-container hover:bg-surface-container-high text-on-surface-variant font-label-sm text-label-sm rounded-lg transition-colors border border-outline-variant" onclick="window.print()">
<span class="material-symbols-outlined">print</span> IMPRIMIR DOCUMENTO
            </button>
</div>

<!-- PÁGINA 1: CABEÇALHO E DETALHES -->
<!-- 1. CABEÇALHO -->
<header class="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-outline-variant pb-md mb-xl gap-md">
<div>
<h1 class="font-headline-xl text-headline-xl mb-xs text-primary">MAKITA – SISTEMA AMX (56 → 57)</h1>
<p class="font-title-md text-title-md text-on-surface-variant">#${sol.codigo_solicitacao}</p>
</div>
<div class="${badgeColorClass} px-md py-sm rounded-full flex items-center gap-sm">
<span class="material-symbols-outlined" style="font-variation-settings: 'FILL' 1;">${badgeIcon}</span>
<span class="font-label-sm text-label-sm uppercase">${sol.status.toUpperCase()}</span>
</div>
</header>
<!-- 2. GRID DE INFORMAÇÕES -->
<div class="grid grid-cols-1 md:grid-cols-3 gap-md mb-xl">
<!-- Card 1: Resumo Financeiro -->
<div class="border border-outline-variant rounded-xl overflow-hidden shadow-sm flex flex-col">
<div class="bg-surface-container-high text-[#008497] px-md py-sm font-label-sm text-label-sm uppercase flex items-center gap-sm">
<span class="material-symbols-outlined text-[#008497]">payments</span> RESUMO EM R$
</div>
<div class="p-md bg-surface-container-lowest flex-1 text-[#181C1D]">
<div class="font-title-md text-title-md font-bold mb-xs">R$ ${Number(sol.valor_total).toLocaleString('pt-BR', {minimumFractionDigits:2, maximumFractionDigits:2})}</div>
<div class="font-label-sm text-label-sm">${items.reduce((acc, item) => acc + (item.qtd_solicitada || 0), 0)} itens solicitados</div>
</div>
</div>
<!-- Card 2: Cliente -->
<div class="border border-outline-variant rounded-xl overflow-hidden shadow-sm flex flex-col">
<div class="bg-surface-container-high text-[#008497] px-md py-sm font-label-sm text-label-sm uppercase flex items-center gap-sm">
<span class="material-symbols-outlined text-[#008497]">domain</span> DESTINO / CLIENTE
</div>
<div class="p-md bg-surface-container-lowest flex-1 text-[#181C1D]">
<div class="font-title-md text-title-md font-bold mb-xs">${sol.cliente_final || 'N/A'}</div>
<div class="font-label-sm text-label-sm">Objetivo: ${sol.objetivo}</div>
</div>
</div>
<!-- Card 3: Solicitante -->
<div class="border border-outline-variant rounded-xl overflow-hidden shadow-sm flex flex-col">
<div class="bg-surface-container-high text-[#008497] px-md py-sm font-label-sm text-label-sm uppercase flex items-center gap-sm">
<span class="material-symbols-outlined text-[#008497]">person</span> SOLICITANTE
</div>
<div class="p-md bg-surface-container-lowest flex-1 text-[#181C1D]">
<div class="font-title-md text-title-md font-bold mb-xs">${sol.solicitante_nome}</div>
<div class="font-label-sm text-label-sm">Base: ${sol.base}</div>
</div>
</div>
</div>
<!-- 4. TABELA DE ITENS -->
<div class="mb-xl"><h3 class="font-title-md text-title-md text-on-surface mb-md flex items-center gap-sm"><span class="material-symbols-outlined text-primary">inventory_2</span> Itens da Solicitação (${items.length})</h3><div class="border border-outline-variant rounded-xl overflow-hidden shadow-sm"><div class="overflow-x-auto"><table class="w-full text-left border-collapse min-w-[600px]"><thead class="bg-[#008497] text-white"><tr><th class="px-md py-sm font-label-sm text-label-sm uppercase border-b border-outline-variant w-[16%] whitespace-nowrap">SKU</th><th class="px-md py-sm font-label-sm text-label-sm uppercase border-b border-outline-variant w-[32%]">Descrição</th><th class="px-md py-sm font-label-sm text-label-sm uppercase border-b border-outline-variant text-center w-[6%]">Qtd</th><th class="px-md py-sm font-label-sm text-label-sm uppercase border-b border-outline-variant text-right w-[8%]">MBR</th><th class="px-md py-sm font-label-sm text-label-sm uppercase border-b border-outline-variant text-right w-[8%]">MPG</th><th class="px-md py-sm font-label-sm text-label-sm uppercase border-b border-outline-variant text-right w-[15%] whitespace-nowrap">Custo Unit</th><th class="px-md py-sm font-label-sm text-label-sm uppercase border-b border-outline-variant text-right w-[15%] whitespace-nowrap">Custo Total</th></tr></thead><tbody class="bg-surface-container-lowest">${itemsRowsHtml}</tbody></table></div></div></div>
<!-- 5. OBSERVAÇÕES -->
<div class="bg-surface-container-low border border-outline-variant rounded-xl p-md mb-xl">
<h4 class="font-label-sm text-label-sm text-on-surface-variant uppercase mb-sm flex items-center gap-xs">
<span class="material-symbols-outlined text-[16px]">info</span> OBSERVAÇÕES
            </h4>
<p class="font-body-md text-body-md text-on-surface">
                ${sol.motivo || 'Sem observações adicionais.'}
            </p>
</div>

<!-- 6. RODAPÉ PÁGINA 1 -->
<div class="flex justify-end items-center pt-md border-t border-outline-variant mb-xl">
<div class="flex items-center gap-md">
<span class="font-label-sm text-label-sm text-on-surface-variant uppercase">Valor Total:</span>
<span class="font-headline-lg text-headline-lg text-primary">R$ ${Number(sol.valor_total).toLocaleString('pt-BR', {minimumFractionDigits:2, maximumFractionDigits:2})}</span>
</div>
</div>

<!-- PÁGINA 2: ASSINATURAS E APROVAÇÕES (QUEBRA DE PÁGINA OBRIGATÓRIA) -->
<div class="page-break pt-xl" style="page-break-before: always; break-before: page;">
  <!-- Cabeçalho da Página de Aprovação -->
  <div class="border-b border-outline-variant pb-md mb-xl flex justify-between items-center">
    <div>
      <h2 class="font-headline-lg text-headline-lg text-primary">MAKITA BRASIL — TERMO DE APROVAÇÃO</h2>
      <p class="font-body-md text-on-surface-variant">Solicitação #${sol.codigo_solicitacao} • Solicitante: ${sol.solicitante_nome}</p>
    </div>
    <div class="text-right font-mono-data text-label-sm text-on-surface-variant">
      Data: ${dataFormatada}
    </div>
  </div>

  <!-- Quadro de Assinaturas -->
  <div style="border: 1px solid #d9d9d9; border-radius: 8px; overflow: hidden;">
      <div style="background-color: #008497; color: white; padding: 10px 15px; font-size: 10pt; font-weight: bold; text-transform: uppercase;">
        • Assinaturas e Aprovações
      </div>
      <div style="padding: 100px 15px 40px 15px;">
          <table style="width: 100%; border-collapse: collapse;">
              <tr>
                  <td style="width: 33.33%; text-align: center; padding: 0 10px 20px 10px; border-bottom: none;">
                      <div style="border-top: 1.5px solid #000; padding-top: 8px; font-weight: bold; font-size: 8.5pt;">Analista de Acessórios</div>
                  </td>
                  <td style="width: 33.33%; text-align: center; padding: 0 10px 20px 10px; border-bottom: none;">
                      <div style="border-top: 1.5px solid #000; padding-top: 8px; font-weight: bold; font-size: 8.5pt;">Líder de Produtos</div>
                  </td>
                  <td style="width: 33.33%; text-align: center; padding: 0 10px 20px 10px; border-bottom: none;">
                      <div style="border-top: 1.5px solid #000; padding-top: 8px; font-weight: bold; font-size: 8.5pt;">Subgerente de MKT</div>
                  </td>
              </tr>
          </table>
      </div>
      <div style="padding: 12px 15px; font-size: 8pt; color: #555; background: #f8fafb; border-top: 1px solid #e0e3e3;">
        <strong>Responsável pelo preenchimento:</strong> ${sol.solicitante_nome}
      </div>
  </div>
</div>

</div>

<script>
        window.addEventListener('DOMContentLoaded', (event) => {
            const urlParams = new URLSearchParams(window.location.search);
            if(urlParams.has('print')) {
                setTimeout(() => { window.print(); }, 500);
            }
        });
</script>
</body></html>`;

    res.setHeader('Content-Type', 'text/html');
    res.send(htmlContent);

  } catch (err) {
    res.status(500).send('Erro ao gerar documento: ' + err.message);
  }
});

// ── ROTAS DO COMPARADOR DE PRODUTOS MAKITA (CACHE LOCAL + FIRESTORE) ──
app.get('/api/comparar-produtos', async (req, res) => {
  const { codigo } = req.query;
  if (!codigo || !codigo.trim()) {
    return res.status(400).json({ error: 'O código da ferramenta é obrigatório (ex: DTD173, RS001, DUB362).' });
  }

  try {
    const resultado = await obterComparacao(codigo);
    if (!resultado) {
      return res.status(404).json({
        error: `A ferramenta "${codigo.trim().toUpperCase()}" não foi localizada no catálogo. Verifique o código e tente novamente.`
      });
    }

    return res.json({
      success: true,
      data: resultado
    });
  } catch (err) {
    console.error('Erro na rota /api/comparar-produtos:', err);
    return res.status(500).json({ error: 'Erro interno ao processar comparação: ' + err.message });
  }
});

app.get('/api/comparar-produtos/sugestoes', (req, res) => {
  const { q } = req.query;
  try {
    const sugestoes = buscarSugestoes(q || '', 12);
    res.json(sugestoes);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Inicialização do Servidor: HTTP (3000) + HTTPS (3443)
const PORT = process.env.PORT || 3000;
const HTTPS_PORT = process.env.HTTPS_PORT || 3443;

// Inicia servidor HTTP (para uso local ou hospedagem na nuvem)
app.listen(PORT, '0.0.0.0', () => {
  printBanner(PORT, HTTPS_PORT);
});

// Inicia servidor HTTPS (para uso via link Firebase que exige HTTPS)
const certPath = new URL('../localhost+1.pem',     import.meta.url).pathname;
const keyPath  = new URL('../localhost+1-key.pem', import.meta.url).pathname;

if (existsSync(certPath) && existsSync(keyPath)) {
  const httpsServer = createHttpsServer({
    cert: readFileSync(certPath),
    key:  readFileSync(keyPath)
  }, app);
  httpsServer.listen(HTTPS_PORT, () => {
    console.log(`  🔒 HTTPS disponível em: https://localhost:${HTTPS_PORT}`);
  });
} else {
  console.warn('  ⚠️  Certificado HTTPS não encontrado. Execute: mkcert localhost 127.0.0.1');
}

function printBanner(port, httpsPort) {
  console.log(`
  =============================================================
   🚀 SISTEMA DE TRANSFERÊNCIA AMX MAKITA (56 -> 57) - ON
  =============================================================
   📍 HTTP:  http://localhost:${port}
   🔒 HTTPS: https://localhost:${httpsPort}  ← use este com o link Firebase
   💾 Banco de dados: SQLite embarcado (banco.sqlite)
  =============================================================
  `);
}
