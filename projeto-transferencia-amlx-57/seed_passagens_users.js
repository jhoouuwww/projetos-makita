import { initializeApp } from "firebase/app";
import { getFirestore, doc, setDoc, writeBatch } from "firebase/firestore";

const firebaseConfig = {
    apiKey: "AIzaSyD9qMAvH3uw_r_X3Nz0hWjUbNO26GMOJS8",
    authDomain: "makita-passagens.firebaseapp.com",
    projectId: "makita-passagens"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const cadastros = [
    {
        email: "fernando_gomes@makita.com.br",
        nome: "Fernando Alberto Leite Gomes",
        cpf: "290.885.598-48",
        dataNascimento: "23/06/1982"
    },
    {
        email: "diego_costa@makita.com.br",
        nome: "Diego da Silva Costa",
        cpf: "004.623.500-02",
        dataNascimento: "06/05/1985"
    },
    {
        email: "r_sousa@makita.com.br",
        nome: "Rodrigo Pereira de Souza",
        cpf: "038.803.834-99",
        dataNascimento: "08/01/1982"
    },
    {
        email: "s_oliveira@makita.com.br",
        nome: "Sérgio Sena de Oliveira",
        cpf: "095.705.588-90",
        dataNascimento: "07/02/1971"
    },
    {
        email: "rcsilva@makita.com.br",
        nome: "Rodrigo Carvalho da Silva",
        cpf: "280.403.958-79",
        dataNascimento: "08/01/1980"
    }
];

async function seed() {
    console.log("🚀 Cadastrando os 4 colaboradores no Firestore do makita-passagens...");
    const batch = writeBatch(db);
    
    cadastros.forEach(user => {
        const ref = doc(db, "usuarios", user.email);
        batch.set(ref, {
            nome: user.nome,
            cpf: user.cpf,
            dataNascimento: user.dataNascimento,
            email: user.email,
            atualizado_em: new Date().toISOString()
        }, { merge: true });
    });

    await batch.commit();
    console.log("✅ Cadastro de usuários concluído com sucesso!");
    process.exit(0);
}

seed().catch(err => {
    console.error("❌ Erro ao cadastrar usuários no Firestore:", err);
    process.exit(1);
});
