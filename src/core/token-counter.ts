import { countTokens } from 'gpt-tokenizer';

/**
 * Counts approximate tokens in a text string.
 * Uses cl100k_base tokenizer (GPT-4/Claude compatible approximation).
 */
export function countTextTokens(text: string): number {
  if (!text) return 0;
  return countTokens(text);
}

/**
 * Truncates text to fit within a token budget.
 * Cuts at sentence boundaries when possible.
 */
export function truncateToTokenBudget(text: string, maxTokens: number): string {
  if (countTextTokens(text) <= maxTokens) return text;

  const sentences = text.split(/(?<=[.!?\n])\s+/);
  let result = '';
  let currentTokens = 0;

  for (const sentence of sentences) {
    const sentenceTokens = countTextTokens(sentence);
    if (currentTokens + sentenceTokens > maxTokens) break;
    result += (result ? ' ' : '') + sentence;
    currentTokens += sentenceTokens;
  }

  return result || text.slice(0, maxTokens * 3);
}
