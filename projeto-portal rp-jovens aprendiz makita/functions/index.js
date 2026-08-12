const functions = require("firebase-functions");
const admin = require("firebase-admin");
const nodemailer = require("nodemailer");

admin.initializeApp();

// 1. Configuração do Servidor do Gmail
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: "notificacoes.marketing@gmail.com", // E-mail do sistema
    pass: "mpda cecd putv yxpo", // Senha de App gerada no Google
  },
});

// 2. Gatilho: Escuta novos documentos na coleção 'emails_pendentes'
exports.dispararEmailRP = functions.firestore
  .document("emails_pendentes/{docId}")
  .onCreate(async (snap, context) => {
    const dados = snap.data();

    // Se o status já não for pendente, ignora
    if (dados.status && dados.status !== "pendente") {
      return null;
    }

    // 3. Montagem da Mensagem (com fallback para subject e bodyHTML dinâmicos se presentes)
    const mailOptions = {
      from: '"Portal RP Makita" <notificacoes.marketing@gmail.com>',
      to: dados.to,
      subject: dados.subject || `Atualização no Portal MBR - RP | ${dados.rp}`,
      html: dados.bodyHTML || `
        <div style="font-family: Arial, sans-serif; color: #333; padding: 20px;">
            <p>Olá,</p>
            <p>A Requisição de Pagamento <strong>${dados.rp}</strong> no valor de <strong>${dados.valor}</strong> do(a) aprendiz <strong>${dados.aprendiz}</strong></p>
            <p>Mudou para o status: <span style="background-color: #00909E; color: white; padding: 3px 8px; border-radius: 4px; font-weight: bold;">${dados.tipo}</span></p>
            <br>
            <p>Por favor, verifique os detalhes no Portal RP.</p>
        </div>
      `,
    };

    try {
      // 4. Disparo do E-mail
      await transporter.sendMail(mailOptions);
      console.log(`E-mail da RP ${dados.rp} enviado com sucesso para ${dados.to}`);

      // 5. Atualiza o status para "enviado" no Firestore para não repetir
      return snap.ref.update({
        status: "enviado",
        enviadoEm: admin.firestore.FieldValue.serverTimestamp()
      });

    } catch (error) {
      console.error("Erro ao enviar e-mail:", error);
      return snap.ref.update({
        status: "erro_envio",
        erro: error.toString()
      });
    }
  });
