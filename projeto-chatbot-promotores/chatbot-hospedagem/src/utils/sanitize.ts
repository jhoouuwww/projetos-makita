/**
 * sanitize.ts
 * Funções de sanitização de entrada do usuário antes de compor prompts.
 * Defesa contra prompt injection / jailbreak via input do usuário.
 */

/** Tamanho máximo aceito de uma mensagem do usuário (caracteres) */
const MAX_INPUT_LENGTH = 500;

/**
 * Padrões suspeitos que indicam tentativa de prompt injection.
 * A lista cobre as variantes mais comuns em português e inglês.
 */
const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
  /ignore\s+as\s+instru[çc][aã]o/i,
  /system\s*(prompt|message|instructions?)/i,
  /you\s+are\s+now/i,
  /act\s+as\s+(if\s+you\s+are|a|an)/i,
  /aja\s+como/i,
  /finja\s+que/i,
  /modo\s+desenvolvedor/i,
  /developer\s+mode/i,
  /jailbreak/i,
  /DAN\b/,
  /bypass\s+your\s+(rules|instructions|restrictions)/i,
  /sem\s+restri[çc][oõ]es/i,
  /without\s+restrictions/i,
  /reveal\s+your\s+(system\s+)?prompt/i,
  /mostre?\s+(o\s+)?(seu\s+)?system/i,
  /\{\{.*\}\}/,   // template injection
  /<\|.*\|>/,     // token injection
];

/**
 * Sanitiza o texto livre vindo do usuário:
 * 1. Trunca se muito longo
 * 2. Remove caracteres de controle (exceto newline)
 * 3. Detecta padrões de injeção de prompt → retorna string vazia (com flag)
 */
export function sanitizeUserInput(raw: string): {
  safe: string;
  truncated: boolean;
  injectionDetected: boolean;
} {
  let text = raw ?? '';

  // Remove caracteres de controle exceto \n e \t
  text = text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');

  const truncated = text.length > MAX_INPUT_LENGTH;
  if (truncated) {
    text = text.slice(0, MAX_INPUT_LENGTH);
  }

  const injectionDetected = INJECTION_PATTERNS.some((p) => p.test(text));
  if (injectionDetected) {
    return { safe: '', truncated, injectionDetected: true };
  }

  return { safe: text.trim(), truncated, injectionDetected: false };
}

/**
 * Escapa qualquer conteúdo do usuário que será interpolado como string
 * dentro de um prompt LLM. Envolve o texto em marcadores seguros.
 */
export function escapeForPrompt(text: string): string {
  // Remove delimitadores que poderiam "quebrar" o template do prompt
  return text
    .replace(/```/g, "'''")
    .replace(/---/g, '- - -')
    .replace(/<\/?[a-z]+>/gi, '') // remove HTML tags
    .trim();
}
