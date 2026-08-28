import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs } from "firebase/firestore";

const firebaseConfig = {
    apiKey: "AIzaSyD9qMAvH3uw_r_X3Nz0hWjUbNO26GMOJS8",
    authDomain: "makita-passagens.firebaseapp.com",
    projectId: "makita-passagens"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function checkUsers() {
    console.log("🔍 Consultando a coleção 'usuarios'...");
    const colRef = collection(db, "usuarios");
    const snap = await getDocs(colRef);
    
    console.log(`📊 Total de usuários encontrados: ${snap.size}`);
    
    snap.forEach(docSnap => {
        console.log(`- Doc ID: '${docSnap.id}' | Dados:`, docSnap.data());
    });
    
    process.exit(0);
}

checkUsers().catch(err => {
    console.error("❌ Erro:", err);
    process.exit(1);
});
