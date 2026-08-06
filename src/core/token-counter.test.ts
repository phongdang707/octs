import { describe, it, expect } from 'vitest';
import { countTextTokens, truncateToTokenBudget } from './token-counter.js';

describe('countTextTokens', () => {
  it('returns 0 for empty string', () => {
    expect(countTextTokens('')).toBe(0);
  });

  it('counts tokens for simple text', () => {
    const count = countTextTokens('Hello, world!');
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThan(10);
  });

  it('counts more tokens for longer text', () => {
    const short = countTextTokens('Hello');
    const long = countTextTokens(
      'Hello, this is a much longer piece of text that should have more tokens',
    );
    expect(long).toBeGreaterThan(short);
  });
});

describe('truncateToTokenBudget', () => {
  it('returns full text when within budget', () => {
    const text = 'Short text.';
    const result = truncateToTokenBudget(text, 100);
    expect(result).toBe(text);
  });

  it('truncates long text to fit budget', () => {
    const sentences = Array.from(
      { length: 50 },
      (_, i) => `This is sentence number ${i + 1} with some content.`,
    ).join(' ');

    const result = truncateToTokenBudget(sentences, 50);
    const resultTokens = countTextTokens(result);
    expect(resultTokens).toBeLessThanOrEqual(50);
    expect(result.length).toBeLessThan(sentences.length);
  });

  it('returns something even for very small budgets', () => {
    const text = 'Hello world. This is a test. More content here.';
    const result = truncateToTokenBudget(text, 3);
    expect(result.length).toBeGreaterThan(0);
  });
});
