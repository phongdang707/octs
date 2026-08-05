import { describe, it, expect } from 'vitest';
import { sanitizeSlug } from './sanitize.js';
import { OctsError } from './errors.js';

describe('sanitizeSlug', () => {
  it('accepts valid slug with alphanumeric and hyphens', () => {
    expect(sanitizeSlug('feature-name_123')).toBe('feature-name_123');
  });

  it('accepts simple alphanumeric slug', () => {
    expect(sanitizeSlug('login')).toBe('login');
  });

  it('accepts slug with underscores', () => {
    expect(sanitizeSlug('my_feature')).toBe('my_feature');
  });

  it('trims whitespace', () => {
    expect(sanitizeSlug('  login  ')).toBe('login');
  });

  it('throws PATH_TRAVERSAL for "../etc/passwd"', () => {
    expect(() => sanitizeSlug('../../etc/passwd')).toThrow(OctsError);
    expect(() => sanitizeSlug('../../etc/passwd')).toThrow('path traversal');
  });

  it('throws PATH_TRAVERSAL for slug containing ".."', () => {
    expect(() => sanitizeSlug('foo..bar')).toThrow(OctsError);
  });

  it('throws PATH_TRAVERSAL for slug with forward slash', () => {
    expect(() => sanitizeSlug('feat/slash')).toThrow(OctsError);
    try {
      sanitizeSlug('feat/slash');
    } catch (e) {
      expect((e as OctsError).code).toBe('PATH_TRAVERSAL');
    }
  });

  it('throws PATH_TRAVERSAL for slug with backslash', () => {
    expect(() => sanitizeSlug('feat\\slash')).toThrow(OctsError);
    try {
      sanitizeSlug('feat\\slash');
    } catch (e) {
      expect((e as OctsError).code).toBe('PATH_TRAVERSAL');
    }
  });

  it('throws SLUG_INVALID for empty string', () => {
    try {
      sanitizeSlug('');
    } catch (e) {
      expect((e as OctsError).code).toBe('SLUG_INVALID');
    }
  });

  it('throws SLUG_INVALID for whitespace-only', () => {
    try {
      sanitizeSlug('   ');
    } catch (e) {
      expect((e as OctsError).code).toBe('SLUG_INVALID');
    }
  });

  it('throws SLUG_INVALID for slug starting with hyphen', () => {
    expect(() => sanitizeSlug('-invalid')).toThrow(OctsError);
  });

  it('throws SLUG_INVALID for slug with spaces', () => {
    expect(() => sanitizeSlug('has space')).toThrow(OctsError);
  });

  it('throws SLUG_INVALID for slug with special chars', () => {
    expect(() => sanitizeSlug('feat@name')).toThrow(OctsError);
    expect(() => sanitizeSlug('feat#name')).toThrow(OctsError);
    expect(() => sanitizeSlug('feat$name')).toThrow(OctsError);
  });
});
