import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs } from "firebase/firestore";

const firebaseConfig = {
    apiKey: "AIzaSyD9qMAvH3uw_r_X3Nz0hWjUbNO26GMOJS8",
    authDomain: "makita-passagens.firebaseapp.com",
    projectId: "makita-passagens"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function checkDocs() {
    console.log("🔍 Consultando a coleção 'solicitacoes'...");
    const colRef = collection(db, "solicitacoes");
    const snap = await getDocs(colRef);
    
    console.log(`📊 Total de documentos encontrados: ${snap.size}`);
    
    snap.forEach(docSnap => {
        const data = docSnap.data();
        console.log(`- ID: ${docSnap.id} | Colaborador: ${data.nomeColaborador} | Email: ${data.emailUsuario} | Destino: ${data.cidadeDestino} | Status: ${data.status}`);
    });
    
    process.exit(0);
}

checkDocs().catch(err => {
    console.error("❌ Erro:", err);
    process.exit(1);
});
