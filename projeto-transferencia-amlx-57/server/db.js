import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dbPath = path.join(__dirname, '..', 'banco.sqlite');
const db = new Database(dbPath);

// Configurações de alta performance e concorrência no SQLite (WAL Mode)
db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');
db.pragma('synchronous = NORMAL');

export function initDb() {
  // 1. Tabela de Solicitantes
  db.exec(`
    CREATE TABLE IF NOT EXISTS solicitantes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT UNIQUE NOT NULL,
      base TEXT NOT NULL,
      criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 2. Tabela de Estoque (Substituída por completo a cada importação)
  db.exec(`
    CREATE TABLE IF NOT EXISTS estoque (
      sku TEXT PRIMARY KEY,
      descricao TEXT NOT NULL,
      custo_unitario REAL DEFAULT 0.0,
      saldo_mbr INTEGER DEFAULT 0,
      saldo_mpg INTEGER DEFAULT 0
    );
  `);

  // 3. Tabela Metadados de Estoque
  db.exec(`
    CREATE TABLE IF NOT EXISTS estoque_meta (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ultima_importacao DATETIME DEFAULT CURRENT_TIMESTAMP,
      total_produtos INTEGER DEFAULT 0,
      nome_arquivo TEXT
    );
  `);

  // 4. Tabela de Solicitações
  db.exec(`
    CREATE TABLE IF NOT EXISTS solicitacoes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      codigo_solicitacao TEXT UNIQUE NOT NULL,
      solicitante_id INTEGER,
      solicitante_nome TEXT NOT NULL,
      base TEXT NOT NULL,
      objetivo TEXT NOT NULL,
      cliente_final TEXT,
      revenda_parceira TEXT,
      data_solicitacao DATE,
      motivo TEXT,
      status TEXT NOT NULL DEFAULT 'Pendente',
      valor_total REAL DEFAULT 0.0,
      total_itens INTEGER DEFAULT 0,
      criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
      atualizado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (solicitante_id) REFERENCES solicitantes(id) ON DELETE SET NULL
    );
  `);

  // 5. Tabela de Itens da Solicitação
  db.exec(`
    CREATE TABLE IF NOT EXISTS solicitacao_itens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      solicitacao_id INTEGER NOT NULL,
      produto_sku TEXT NOT NULL,
      descricao TEXT NOT NULL,
      qtd_solicitada INTEGER NOT NULL,
      qtd_estoque_mbr INTEGER DEFAULT 0,
      qtd_estoque_mpg INTEGER DEFAULT 0,
      custo_unitario REAL DEFAULT 0.0,
      custo_total REAL DEFAULT 0.0,
      FOREIGN KEY (solicitacao_id) REFERENCES solicitacoes(id) ON DELETE CASCADE
    );
  `);

  // 6. Tabela de Log de Alteração de Status
  db.exec(`
    CREATE TABLE IF NOT EXISTS status_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      solicitacao_id INTEGER NOT NULL,
      status_anterior TEXT,
      status_novo TEXT NOT NULL,
      data_alteracao DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (solicitacao_id) REFERENCES solicitacoes(id) ON DELETE CASCADE
    );
  `);

  // Semente Inicial de Solicitantes (38 Promotores Oficiais Makita)
  const seedSolicitantes = [
    { nome: 'BRUNO DE FONSECA ESPINDULA', base: 'TUBARÃO - SC' },
    { nome: 'CLEISSA BARRETO FARIAS', base: 'RIO BRANCO - AC' },
    { nome: 'DANIEL ANDRADE NÓBREGA', base: 'JOÃO PESSOA - PB' },
    { nome: 'DAVI LOPES FERNANDES', base: 'SÃO PAULO - SP' },
    { nome: 'DENILSON LIMA SILVA', base: 'DEMOTRUCK BA' },
    { nome: 'DIEGO DA CRUZ MAIA', base: 'BARREIRAS - BA' },
    { nome: 'DOUGLAS FORTES', base: 'FLORIANÓPOLIS - SC' },
    { nome: 'DOUGLAS HENRIQUE DE JESUS COSTA', base: 'BELO HORIZONTE - MG' },
    { nome: 'EDER MATHEUS MARTINS SANTOS', base: 'PORTO VELHO - RO' },
    { nome: 'ERISVAN DE SOUSA', base: 'SÃO LUIS - MA' },
    { nome: 'ERNANDES MARTINS TAVARES NETO', base: 'BELÉM - PA' },
    { nome: 'FELIPE DA SILVA MONTENEGRO', base: 'FORTALEZA - CE' },
    { nome: 'FELIPE REMENEGILDO DOS SANTOS', base: 'BAURU - SP' },
    { nome: 'FELIPE VILAS BOAS DE OLIVEIRA', base: 'SOROCABA - SP' },
    { nome: 'FERNANDO COSTA DE OLIVEIRA', base: 'SANTA MARIA - RS' },
    { nome: 'FERNANDO PEREIRA DA SILVA', base: 'DEMOTRUCK SP' },
    { nome: 'FRED SILVA CASTRO', base: 'DEMOTRUCK BA' },
    { nome: 'HERMES CÉSAR DA SILVA', base: 'SÃO PAULO - SP' },
    { nome: 'HIAGO LEONEL DO CARMO ALVES', base: 'GOIÂNIA - GO' },
    { nome: 'HUMBERTO IZÍDIO DE LIMA', base: 'RECIFE - PE' },
    { nome: 'IGOR LUCIANO DA SILVA', base: 'CUIABÁ - MT' },
    { nome: 'JHONY WILLROBSON HERCULINO', base: 'DOURADOS - MS' },
    { nome: 'JOÃO HENRIQUE MARTINS DE FIGUEIREDO', base: 'DOURADOS - MS' },
    { nome: 'JULIO CESAR DE SOUZA SILVA', base: 'RIBEIRÃO PRETO - SP' },
    { nome: 'KEVEN ALVES DE ARAUJO', base: 'SERRA - ES' },
    { nome: 'MARCELO PEREIRA SANTOS', base: 'UBERLÂNDIA - MG' },
    { nome: 'MARCO ORELIO SCHTINE DE SOUZA', base: 'RIO DE JANEIRO - RJ' },
    { nome: 'MARCOS VINICUS TORQUARTO DE SOUSA', base: 'SÃO PAULO - SP' },
    { nome: 'MATHEUS RAMOS LADÁRIO', base: 'DEMOTRUCK SP' },
    { nome: 'ROGÉRIO SOARES GUIMARAES LIMA', base: 'SÃO PAULO - SP' },
    { nome: 'SAMUEL JONATHAS DE LIMA MONTEIRO', base: 'MANAUS - AM' },
    { nome: 'SEBASTIÃO MANUEL MENDES', base: 'BRASILIA - DF' },
    { nome: 'SÉRGIO LUIZ DA SILVA CORREIA', base: 'ARACAJU - SE' },
    { nome: 'THIAGO TEIXEIRA VITI', base: 'SÃO JOSÉ DO RIO PRETO - SP' },
    { nome: 'VAGNER DORIA SILVA', base: 'SALVADOR - BA' },
    { nome: 'VAGNER MACHADO JARDIM', base: 'PORTO ALEGRE - RS' },
    { nome: 'VITOR ARAUJO DUARTE', base: 'MACAÉ - RJ' },
    { nome: 'WEBESON DA SILVA SODRÉ', base: 'IMPERATRIZ - MA' },
    { nome: 'MAKITA DO BRASIL', base: 'SÃO BERNARDO DO CAMPO' }
  ];

  const insertStmt = db.prepare('INSERT OR REPLACE INTO solicitantes (nome, base) VALUES (?, ?)');
  const insertMany = db.transaction((rows) => {
    for (const row of rows) insertStmt.run(row.nome.trim().toUpperCase(), row.base.trim().toUpperCase());
  });
  insertMany(seedSolicitantes);
}

export default db;
