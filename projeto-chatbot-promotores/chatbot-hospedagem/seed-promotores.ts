/**
 * seed-promotores.ts
 * Popula as coleções `promotores_autorizados` e `promotores` no Firestore
 * com a lista completa de promotores técnicos Makita.
 *
 * Executar: npx ts-node seed-promotores.ts
 */

import 'dotenv/config';
import * as admin from 'firebase-admin';
import * as fs from 'fs';

// ─── Inicializar Firebase ─────────────────────────────────────────────────────

const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH!;
const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf-8'));

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  projectId: process.env.FIREBASE_PROJECT_ID,
});

const db = admin.firestore();

// ─── Dados dos promotores ─────────────────────────────────────────────────────

interface Promotor {
  nome: string;
  numero_whatsapp: string;   // 55 + DDD + número, só dígitos
  cargo: 'tecnico' | 'vendas';
  regiao: string;
  grupo: string | null;
}

function tel(raw: string): string {
  // "11 98996-4222" → "5511989964222"
  return '55' + raw.replace(/\D/g, '');
}

const promotores: Promotor[] = [
  { nome: 'BRUNO DE FONSECA ESPINDULA',       numero_whatsapp: tel('11 98996-4222'), cargo: 'tecnico', regiao: 'TUBARÃO - SC',                 grupo: null },
  { nome: 'CLEISSA BARRETO FARIAS',           numero_whatsapp: tel('11 99469-3864'), cargo: 'tecnico', regiao: 'RIO BRANCO - AC',               grupo: null },
  { nome: 'DANIEL ANDRADE NÓBREGA',           numero_whatsapp: tel('11 98997-1343'), cargo: 'tecnico', regiao: 'JOÃO PESSOA - PB',              grupo: null },
  { nome: 'DAVI LOPES FERNANDES',             numero_whatsapp: tel('11 92146-3842'), cargo: 'tecnico', regiao: 'SÃO PAULO - SP',                grupo: null },
  { nome: 'DENILSON LIMA SILVA',              numero_whatsapp: tel('11 99000-9725'), cargo: 'tecnico', regiao: 'DEMOTRUCK BA',                  grupo: 'DEMOTRUCK-BA' },
  { nome: 'DIEGO DA CRUZ MAIA',               numero_whatsapp: tel('11 96172-8404'), cargo: 'tecnico', regiao: 'BARREIRAS - BA',                grupo: null },
  { nome: 'DOUGLAS FORTES',                   numero_whatsapp: tel('11 99016-7591'), cargo: 'tecnico', regiao: 'FLORIANÓPOLIS - SC',            grupo: null },
  { nome: 'DOUGLAS HENRIQUE DE JESUS COSTA',  numero_whatsapp: tel('11 98999-4630'), cargo: 'tecnico', regiao: 'BELO HORIZONTE - MG',           grupo: null },
  { nome: 'EDER MATHEUS MARTINS SANTOS',      numero_whatsapp: tel('11 99007-5945'), cargo: 'tecnico', regiao: 'PORTO VELHO - RO',              grupo: null },
  { nome: 'ERISVAN DE SOUSA',                 numero_whatsapp: tel('11 99008-2393'), cargo: 'tecnico', regiao: 'SÃO LUIS - MA',                 grupo: null },
  { nome: 'ERNANDES MARTINS TAVARES NETO',    numero_whatsapp: tel('11 96599-0943'), cargo: 'tecnico', regiao: 'BELÉM - PA',                    grupo: null },
  { nome: 'FELIPE DA SILVA MONTENEGRO',       numero_whatsapp: tel('11 98996-8800'), cargo: 'tecnico', regiao: 'FORTALEZA - CE',                grupo: null },
  { nome: 'FELIPE REMENEGILDO DOS SANTOS',    numero_whatsapp: tel('11 99016-4003'), cargo: 'tecnico', regiao: 'BAURU - SP',                    grupo: null },
  { nome: 'FELIPE VILAS BOAS DE OLIVEIRA',    numero_whatsapp: tel('11 99016-0688'), cargo: 'tecnico', regiao: 'SOROCABA - SP',                 grupo: null },
  { nome: 'FERNANDO COSTA DE OLIVEIRA',       numero_whatsapp: tel('11 99003-8749'), cargo: 'tecnico', regiao: 'SANTA MARIA - RS',              grupo: null },
  { nome: 'FERNANDO PEREIRA DA SILVA',        numero_whatsapp: tel('11 94554-0649'), cargo: 'tecnico', regiao: 'DEMOTRUCK SP',                  grupo: 'DEMOTRUCK-SP' },
  { nome: 'FRED SILVA CASTRO',                numero_whatsapp: tel('11 99255-8106'), cargo: 'tecnico', regiao: 'DEMOTRUCK BA',                  grupo: 'DEMOTRUCK-BA' },
  { nome: 'HERMES CÉSAR DA SILVA',            numero_whatsapp: tel('11 99250-3354'), cargo: 'tecnico', regiao: 'SÃO PAULO - SP',                grupo: null },
  { nome: 'HIAGO LEONEL DO CARMO ALVES',      numero_whatsapp: tel('11 99003-5210'), cargo: 'tecnico', regiao: 'GOIÂNIA - GO',                  grupo: null },
  { nome: 'HUMBERTO IZÍDIO DE LIMA',          numero_whatsapp: tel('11 99238-7327'), cargo: 'tecnico', regiao: 'RECIFE - PE',                   grupo: null },
  { nome: 'IGOR LUCIANO DA SILVA',            numero_whatsapp: tel('11 99014-0826'), cargo: 'tecnico', regiao: 'CUIABÁ - MT',                   grupo: null },
  { nome: 'JHONY WILLROBSON HERCULINO',       numero_whatsapp: tel('11 96598-7620'), cargo: 'tecnico', regiao: 'DOURADOS - MS',                 grupo: null },
  { nome: 'JOÃO HENRIQUE MARTINS DE FIGUEIREDO', numero_whatsapp: tel('11 99007-1879'), cargo: 'tecnico', regiao: 'DOURADOS - MS',             grupo: null },
  { nome: 'JULIO CESAR DE SOUZA SILVA',       numero_whatsapp: tel('11 99247-7639'), cargo: 'tecnico', regiao: 'RIBEIRÃO PRETO - SP',           grupo: null },
  { nome: 'KEVEN ALVES DE ARAUJO',            numero_whatsapp: tel('11 96170-4347'), cargo: 'tecnico', regiao: 'SERRA - ES',                    grupo: null },
  { nome: 'MARCELO PEREIRA SANTOS',           numero_whatsapp: tel('11 99243-5069'), cargo: 'tecnico', regiao: 'UBERLÂNDIA - MG',               grupo: null },
  { nome: 'MARCO ORELIO SCHTINE DE SOUZA',    numero_whatsapp: tel('11 99000-7958'), cargo: 'tecnico', regiao: 'RIO DE JANEIRO - RJ',           grupo: null },
  { nome: 'MARCOS VINICIUS TORQUARTO DE SOUSA', numero_whatsapp: tel('11 99248-0923'), cargo: 'tecnico', regiao: 'SÃO PAULO - SP',             grupo: null },
  { nome: 'MATHEUS RAMOS LADÁRIO',            numero_whatsapp: tel('11 99471-8404'), cargo: 'tecnico', regiao: 'DEMOTRUCK SP',                  grupo: 'DEMOTRUCK-SP' },
  { nome: 'ROGÉRIO SOARES GUIMARAES LIMA',    numero_whatsapp: tel('11 99462-9582'), cargo: 'tecnico', regiao: 'SÃO PAULO - SP',                grupo: null },
  { nome: 'SAMUEL JONATHAS DE LIMA MONTEIRO', numero_whatsapp: tel('11 96170-1687'), cargo: 'tecnico', regiao: 'MANAUS - AM',                   grupo: null },
  { nome: 'SEBASTIÃO MANUEL MENDES',          numero_whatsapp: tel('11 96595-7158'), cargo: 'tecnico', regiao: 'BRASILIA - DF',                 grupo: null },
  { nome: 'SÉRGIO LUIZ DA SILVA CORREIA',     numero_whatsapp: tel('11 99900-9725'), cargo: 'tecnico', regiao: 'ARACAJU - SE',                  grupo: null },
  { nome: 'THIAGO TEIXEIRA VITI',             numero_whatsapp: tel('11 96594-8885'), cargo: 'tecnico', regiao: 'SÃO JOSÉ DO RIO PRETO - SP',    grupo: null },
  { nome: 'VAGNER DORIA SILVA',               numero_whatsapp: tel('11 99015-8714'), cargo: 'tecnico', regiao: 'SALVADOR - BA',                 grupo: null },
  { nome: 'VAGNER MACHADO JARDIM',            numero_whatsapp: tel('11 99245-7524'), cargo: 'tecnico', regiao: 'PORTO ALEGRE - RS',              grupo: null },
  { nome: 'VITOR ARAUJO DUARTE',              numero_whatsapp: tel('11 96593-9086'), cargo: 'tecnico', regiao: 'MACAÉ - RJ',                    grupo: null },
  { nome: 'WEBESON DA SILVA SODRÉ',           numero_whatsapp: tel('11 96171-3016'), cargo: 'tecnico', regiao: 'IMPERATRIZ - MA',               grupo: null },
];

// ─── Seed ─────────────────────────────────────────────────────────────────────

async function seed() {
  console.log(`\n🚀 Iniciando seed — ${promotores.length} promotores\n`);

  const batchAutorizados = db.batch();
  const batchPromotores  = db.batch();

  for (const p of promotores) {
    // promotores_autorizados — doc ID = numero_whatsapp
    const refAuth = db.collection('promotores_autorizados').doc(p.numero_whatsapp);
    batchAutorizados.set(refAuth, {
      nome:  p.nome,
      cargo: p.cargo,
      ativo: true,
    });

    // promotores — doc ID gerado automaticamente
    const refProm = db.collection('promotores').doc(p.numero_whatsapp);
    batchPromotores.set(refProm, {
      nome:             p.nome,
      numero_whatsapp:  p.numero_whatsapp,
      cargo:            p.cargo,
      regiao:           p.regiao,
      grupo:            p.grupo,
    });
  }

  await batchAutorizados.commit();
  console.log(`✅ promotores_autorizados — ${promotores.length} documentos gravados`);

  await batchPromotores.commit();
  console.log(`✅ promotores             — ${promotores.length} documentos gravados`);

  console.log('\n🎉 Seed concluído com sucesso!\n');
  process.exit(0);
}

seed().catch((err) => {
  console.error('❌ Erro durante o seed:', err);
  process.exit(1);
});
