/**
 * Mapeamento de dias da semana
 * 0: Domingo, 1: Segunda, ..., 6: Sábado
 */
const mapDiaSemana = {
  'domingo': 0,
  'segunda': 1,
  'terca': 2,
  'quarta': 3,
  'quinta': 4,
  'sexta': 5,
  'sabado': 6
};

/**
 * Retorna true se a data cair em sábado ou domingo.
 */
function isFimDeSemana(data: Date): boolean {
  const dia = data.getDay();
  return dia === 0 || dia === 6;
}

/**
 * Subtrai N dias úteis de uma data.
 */
function subtrairDiasUteis(data: Date, dias: number): Date {
  let result = new Date(data.getTime());
  let diasSubtraidos = 0;
  while (diasSubtraidos < dias) {
    result.setDate(result.getDate() - 1);
    if (!isFimDeSemana(result)) {
      diasSubtraidos++;
    }
  }
  return result;
}

/**
 * Calcula a data de cobrança de descida para o financeiro.
 * Regra: vencimento - 2 dias úteis.
 * Ajuste: Se a data base calculada cair no dia de curso do aprendiz, recua mais 1 dia útil.
 * Se cair no fim de semana, recua para a sexta-feira.
 */
export function calcularDataCobrancaDescida(vencimentoStr: string, diaCursoAprendiz: string): Date {
  const [year, month, day] = vencimentoStr.split('-').map(Number);
  const vencimento = new Date(year, month - 1, day);
  
  // 2 dias úteis antes do vencimento
  let dataBase = subtrairDiasUteis(vencimento, 2);
  
  const diaCurso = mapDiaSemana[diaCursoAprendiz as keyof typeof mapDiaSemana];
  
  // Se a data de cobrança cair no dia de curso do aprendiz, temos que antecipar mais 1 dia útil
  if (dataBase.getDay() === diaCurso) {
    dataBase = subtrairDiasUteis(dataBase, 1);
  }
  
  return dataBase;
}
