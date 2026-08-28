import { initializeApp } from "firebase/app";
import { getFirestore, doc, setDoc, writeBatch } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyANiEgboFVxES6EmOVNJLI4UlNrjgMg9Rw",
  authDomain: "protheus-sync-jonathan.firebaseapp.com",
  projectId: "protheus-sync-jonathan",
  storageBucket: "protheus-sync-jonathan.firebasestorage.app",
  messagingSenderId: "993495964510",
  appId: "1:993495964510:web:f8f86159d59b6d39d24dcf"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const solicitantes = [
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

async function seed() {
  console.log("🚀 Executando batch write no Firebase Firestore via SDK...");
  const batch = writeBatch(db);
  solicitantes.forEach(s => {
    const id = s.nome.trim().replace(/\s+/g, '_').toLowerCase();
    const ref = doc(db, "solicitantes", id);
    batch.set(ref, {
      nome: s.nome,
      base: s.base,
      criado_em: new Date().toISOString()
    }, { merge: true });
  });

  await batch.commit();
  console.log("✅ SUCESSO ABSOLUTO! Os 38 solicitantes foram gravados na coleção 'solicitantes' do Firebase Firestore via terminal!");
  process.exit(0);
}

seed().catch(err => {
  console.error("❌ Erro ao gravar no Firebase:", err);
  process.exit(1);
});
