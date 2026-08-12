const firebase = require("firebase/compat/app");
require("firebase/compat/firestore");
const nodemailer = require("nodemailer");

const firebaseConfig = {
  apiKey: "AIzaSyB5JyblEvX4PzS8yAOu1z9ZNEiXrgJ2W84",
  authDomain: "portal-rp-jovens-aprendizes.firebaseapp.com",
  projectId: "portal-rp-jovens-aprendizes",
  storageBucket: "portal-rp-jovens-aprendizes.firebasestorage.app",
  messagingSenderId: "774144912012",
  appId: "1:774144912012:web:c3ff4d3bc4e5a6628869a9"
};

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}
const db = firebase.firestore();

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: "notificacoes.marketing@gmail.com",
    pass: "mpda cecd putv yxpo",
  },
});

console.log("🚀 Servidor de disparo de e-mails em tempo real (Gmail + Nodemailer) INICIADO!");

db.collection("emails_pendentes")
  .where("status", "==", "pendente")
  .onSnapshot((snapshot) => {
    snapshot.docChanges().forEach(async (change) => {
      if (change.type === "added") {
        const docRef = change.doc.ref;
        const dados = change.doc.data();

        console.log(`📩 Nova notificação capturada para RP ${dados.rp} -> Enviar para: ${dados.to}`);

        const tipo = (dados.tipo || 'LANÇADA').toUpperCase();
        const isVencida = (tipo === 'VENCIDA');
        const isCobranca = (tipo.indexOf('COBRANÇA') !== -1);

        let assunto = `[Portal MBR] Atualização de Status: RP ${tipo} - ${dados.rp}`;
        let textoIntro = `Este é um aviso automático para informar que a Requisição de Pagamento (RP) foi registrada e lançada no sistema. Seguem os dados:`;
        let iconeStatus = "&#9989;"; // ✅
        let textoRodape = `<p style="margin:0 0 28px 0;">Por favor, acompanhe o fluxo de aprovação e desça a RP ao financeiro após aprovação.</p>`;

        if (isVencida) {
          assunto = `[URGENTE] Atualização de Status: RP VENCIDA - ${dados.rp}`;
          textoIntro = `Este é um aviso automático <strong>urgente</strong> para informar que a Requisição de Pagamento (RP) abaixo ultrapassou a data limite e consta como <strong>VENCIDA</strong> no sistema. Seguem os dados:`;
          iconeStatus = "&#10071;"; // ❗️
          textoRodape = `<p style="margin:0 0 28px 0;"><strong>Por favor, verifique o portal e regularize a descida ao financeiro o mais rápido possível.</strong></p>`;
        } else if (isCobranca) {
          assunto = `[LEMBRETE PREVENTIVO] Descer RP ao Financeiro - ${dados.rp}`;
          textoIntro = `Este é um aviso automático <strong>preventivo</strong>. A Requisição de Pagamento (RP) abaixo está com a data de vencimento próxima e precisa ser descida ao setor financeiro. Seguem os dados:`;
          iconeStatus = "&#9200;"; // ⏰
          textoRodape = `<p style="margin:0 0 28px 0;"><strong>Lembrete Preventivo:</strong> Caso a RP já tenha sido descida ao financeiro, acesse o portal para confirmar a ação.</p>`;
        }

        const corpoHtml = `
          <!DOCTYPE html>
          <html>
          <head><meta charset="UTF-8"></head>
          <body style="font-family: Verdana, sans-serif; color: #000000; font-size: 10pt; line-height: 1.6; max-width: 600px; margin: 0; padding: 0;">
            <p style="margin:0 0 4px 0;">Olá a todos!!</p>
            <p style="margin:0 0 20px 0;">Tudo bem?</p>
            <p style="margin:0 0 20px 0;">Olá, <strong>${dados.aprendiz || 'Aprendiz'}</strong>,</p>
            <p style="margin:0 0 20px 0;">${textoIntro}</p>
            <p style="margin:0 0 8px 0;">&#128204; <strong>Resumo da Requisição:</strong></p>
            <ul style="margin: 0; padding-left: 40px;">
              <li style="margin-bottom: 4px;">Nº da RP: <strong>${dados.rp}</strong></li>
              <li style="margin-bottom: 4px;">Fornecedor: <strong>${dados.fornecedor || 'Fornecedor Cadastrado'}</strong></li>
              <li style="margin-bottom: 4px;">Nota Fiscal (NFe): <strong>${dados.nfe || 'Não informada'}</strong></li>
              <li style="margin-bottom: 4px;">Valor Total: <strong>${dados.valor}</strong></li>
              <li style="margin-bottom: 4px;">Status Atual: ${iconeStatus} <strong>${tipo}</strong></li>
            </ul>
            <br>
            ${textoRodape}
            <p style="margin:0 0 4px 0;">Obrigado,</p>
            <p style="margin:0 0 4px 0;"><strong>Operações de Marketing | Makita do Brasil</strong></p>
            <p style="margin:0; color:#8a97a0; font-size: 8pt; font-style:italic;">(Mensagem gerada automaticamente pelo sistema de gestão de notificações)</p>
          </body>
          </html>
        `;

        const mailOptions = {
          from: '"Portal RP Makita" <notificacoes.marketing@gmail.com>',
          to: dados.to,
          subject: assunto,
          html: corpoHtml,
        };

        try {
          await transporter.sendMail(mailOptions);
          console.log(`✅ E-mail da RP ${dados.rp} (${tipo}) ENVIADO com SUCESSO para ${dados.to}!`);
          await docRef.update({
            status: "enviado",
            enviadoEm: firebase.firestore.FieldValue.serverTimestamp()
          });
        } catch (error) {
          console.error("❌ Erro no envio do e-mail:", error);
          await docRef.update({
            status: "erro_envio",
            erro: error.toString()
          });
        }
      }
    });
  }, (err) => {
    console.error("Erro no listener de e-mails:", err);
  });
