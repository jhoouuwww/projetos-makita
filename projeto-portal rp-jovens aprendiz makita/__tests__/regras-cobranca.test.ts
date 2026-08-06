import { calcularDataCobrancaDescida } from '../lib/regras-cobranca';

describe('Regras de Cobrança - Descida', () => {
  it('vencimento em dia comum (Quinta), 2 dias úteis antes deve ser Terça', () => {
    // 13 de Agosto de 2026 é Quinta-feira
    // Curso do aprendiz é Segunda-feira
    // Deve retornar Terça-feira (11 de Agosto)
    const result = calcularDataCobrancaDescida('2026-08-13', 'segunda');
    expect(result.getFullYear()).toBe(2026);
    expect(result.getMonth()).toBe(7); // Agosto (0-indexed)
    expect(result.getDate()).toBe(11); // Terça
    expect(result.getDay()).toBe(2); // 2 = Terça
  });

  it('vencimento caindo em fim de semana (Domingo), 2 dias úteis antes deve ser Quinta', () => {
    // 16 de Agosto de 2026 é Domingo
    // Curso do aprendiz é Segunda-feira
    // Vencimento domingo, 2 dias úteis antes. Subtrai dias úteis a partir de Domingo:
    // Sex (1), Qui (2). Deve cair na Quinta-feira (13 de Agosto)
    const result = calcularDataCobrancaDescida('2026-08-16', 'segunda');
    expect(result.getFullYear()).toBe(2026);
    expect(result.getMonth()).toBe(7);
    expect(result.getDate()).toBe(13); // Quinta
    expect(result.getDay()).toBe(4);
  });

  it('vencimento no dia de curso do aprendiz (Sexta) onde os 2 dias úteis antes caem no dia de curso (Quarta)? Não, o curso é outro dia', () => {
    // 14 de Agosto de 2026 é Sexta.
    // 2 dias úteis antes é Quarta (12 de Agosto).
    // Se o curso do aprendiz for Quarta, deve recuar para Terça (11 de Agosto).
    const result = calcularDataCobrancaDescida('2026-08-14', 'quarta');
    expect(result.getFullYear()).toBe(2026);
    expect(result.getMonth()).toBe(7);
    expect(result.getDate()).toBe(11); // Terça-feira (pois recuou da Quarta)
    expect(result.getDay()).toBe(2);
  });

  it('vencimento caindo em Segunda e curso em Quinta', () => {
    // 10 de Agosto de 2026 é Segunda.
    // 2 dias úteis antes: Sexta (1), Quinta (2) = 6 de Agosto (Quinta).
    // Se o curso do aprendiz for Quinta, recua mais 1 dia útil para Quarta (5 de Agosto).
    const result = calcularDataCobrancaDescida('2026-08-10', 'quinta');
    expect(result.getFullYear()).toBe(2026);
    expect(result.getMonth()).toBe(7);
    expect(result.getDate()).toBe(5); // Quarta-feira
    expect(result.getDay()).toBe(3);
  });
});
