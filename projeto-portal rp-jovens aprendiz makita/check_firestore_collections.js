const firebase = require("firebase/compat/app");
require("firebase/compat/firestore");

const firebaseConfig = {
  apiKey: "AIzaSyB5JyblEvX4PzS8yAOu1z9ZNEiXrgJ2W84",
  authDomain: "portal-rp-jovens-aprendizes.firebaseapp.com",
  projectId: "portal-rp-jovens-aprendizes",
  storageBucket: "portal-rp-jovens-aprendizes.firebasestorage.app",
  messagingSenderId: "774144912012",
  appId: "1:774144912012:web:c3ff4d3bc4e5a6628869a9"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();

async function checkCollections() {
  console.log("Checking Firestore collections for project 'portal-rp-jovens-aprendizes'...");
  
  // Try reading tickets collection
  const ticketsSnapshot = await db.collection("tickets").get();
  console.log(`'tickets' collection count: ${ticketsSnapshot.size}`);
  ticketsSnapshot.forEach(doc => {
    console.log(`Ticket Document ID: ${doc.id} -> RP: ${doc.data().rp}`);
  });

  // Try writing a test ticket if empty
  if (ticketsSnapshot.empty) {
    console.log("Writing initial sample tickets to Firestore...");
    const initialTickets = [
      {
        id: "1",
        rp: "RP-2026-00001",
        nfe: "#0091244-X",
        aprendiz: "João Silva",
        referente: "Hospedagem",
        pagto: "Boleto",
        valor: "R$ 1.450,00",
        venc: "12/10/2026",
        status: "Lançada",
        fornecedor: "NU PAGAMENTOS S.A.",
        cnpj: "18.284.400/0001-93",
        anexos: [],
        historico: [{ data: "12/10/2026 10:00", tipo: "lancamento", descricao: "RP lançada no sistema MBR" }]
      },
      {
        id: "2",
        rp: "RP-2026-00002",
        nfe: "#0091256-A",
        aprendiz: "Mariana Oliveira",
        referente: "Carro Locado",
        pagto: "Depósito",
        valor: "R$ 3.200,00",
        venc: "25/11/2026",
        status: "Aprovada",
        fornecedor: "LOCALIZA RENT A CAR S.A.",
        cnpj: "16.670.085/0001-55",
        anexos: [],
        historico: [{ data: "25/11/2026 14:30", tipo: "aprovacao", descricao: "RP Aprovada pela Controladoria" }]
      }
    ];

    for (const t of initialTickets) {
      const tCopy = { ...t };
      delete tCopy.id;
      await db.collection("tickets").doc(t.id).set(tCopy);
      console.log(`Created document 'tickets/${t.id}' in Firestore!`);
    }
  }

  process.exit(0);
}

checkCollections().catch(err => {
  console.error("Error:", err);
  process.exit(1);
});
