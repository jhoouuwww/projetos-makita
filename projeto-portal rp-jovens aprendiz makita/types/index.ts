export interface Aprendiz {
  id: string; // doc id, e-mail em lowercase
  nome: string;
  email: string;
  diaCurso: string; // "segunda", "terca", "quarta", "quinta", "sexta"
  ativo: boolean;
  criadoEm: any; // Timestamp do Firestore
}

export interface RP {
  id: string;
  numeroRP: string;
  numeroNFe: string;
  pagamentoReferenteA: string;
  vencimento: string; // date string (YYYY-MM-DD)
  vencimentoOrigem: 'manual' | 'leitura_boleto';
  formaPagamento: 'boleto' | 'pix' | 'transferencia' | 'deposito';
  linhaDigitavel?: string;
  aprendizId: string;
  status: 'lancada' | 'aprovada' | 'recusada' | 'descida';
  dataDescida?: any; // Timestamp do Firestore
  dataEnvioEmailOriginal: any; // Timestamp do Firestore
  dataLancamento: any; // Timestamp do Firestore
  nfeUrl: string;
  boletoUrl: string;
  extratoUrl: string;
  criadoPor: string;
  atualizadoEm: any;
}

export interface RPPendente {
  id: string;
  aprendizId: string;
  dataEnvioEmailOriginal: any;
  lancada: boolean;
  ultimaCobrancaEm?: any;
  qtdCobrancasEnviadas: number;
}

export interface Notificacao {
  id: string;
  tipo: 'lancamento_pendente' | 'cobranca_descida';
  rpId: string | null;
  aprendizId: string;
  destinatarioEmail: string;
  assunto: string;
  dataEnvio: any;
  status: 'enviado' | 'lido' | 'falha';
  erro?: string;
}

export interface RegrasConfig {
  diasAntecedenciaCobrancaDescida: number;
  diasParaPrimeiraCobrancaLancamento: number;
  diasComerciais: string[];
  emailRemetente: string;
}
