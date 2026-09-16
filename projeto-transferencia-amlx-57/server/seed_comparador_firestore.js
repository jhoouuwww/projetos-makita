import { initializeApp } from "firebase/app";
import { getFirestore, doc, writeBatch } from "firebase/firestore";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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

async function seedFirestore() {
  const jsonPath = path.join(__dirname, "data", "catalogo_makita_comparador.json");
  if (!fs.existsSync(jsonPath)) {
    console.error("❌ Arquivo JSON não encontrado:", jsonPath);
    process.exit(1);
  }

  const raw = fs.readFileSync(jsonPath, "utf-8");
  const catalogo = JSON.parse(raw);
  const chaves = Object.keys(catalogo);

  console.log(`📦 Preparando envio de ${chaves.length} ferramentas para o Firebase Firestore...`);

  const BATCH_SIZE = 400; // Limite do Firestore é 500 operações por batch
  for (let i = 0; i < chaves.length; i += BATCH_SIZE) {
    const chunkKeys = chaves.slice(i, i + BATCH_SIZE);
    const batch = writeBatch(db);

    chunkKeys.forEach(cod => {
      const item = catalogo[cod];
      const docRef = doc(db, "comparacoes_produtos", cod.toUpperCase());
      batch.set(docRef, item, { merge: true });
    });

    await batch.commit();
    console.log(`   -> Gravado lote de ${i + 1} a ${Math.min(i + BATCH_SIZE, chaves.length)} no Firestore...`);
  }

  console.log(`✅ SUCESSO! Todas as ${chaves.length} comparações de máquinas foram salvas na coleção 'comparacoes_produtos' do Firebase Firestore!`);
  process.exit(0);
}

seedFirestore().catch(err => {
  console.error("❌ Erro ao enviar para o Firestore:", err);
  process.exit(1);
});
