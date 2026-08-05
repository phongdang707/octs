import { OctsError } from './errors.js';

const VALID_SLUG = /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/;

/**
 * Validates and sanitizes a user-provided slug used in file paths.
 * Only allows `[a-zA-Z0-9_-]`, rejects path traversal attempts.
 */
export function sanitizeSlug(input: string): string {
  if (!input || input.trim().length === 0) {
    throw new OctsError('SLUG_INVALID', `Slug cannot be empty`);
  }

  const trimmed = input.trim();

  if (trimmed.includes('..')) {
    throw new OctsError(
      'PATH_TRAVERSAL',
      `Slug "${trimmed}" contains path traversal sequence ".."`,
    );
  }

  if (trimmed.includes('/')) {
    throw new OctsError(
      'PATH_TRAVERSAL',
      `Slug "${trimmed}" contains forbidden character "/"`,
    );
  }

  if (trimmed.includes('\\')) {
    throw new OctsError(
      'PATH_TRAVERSAL',
      `Slug "${trimmed}" contains forbidden character "\\"`,
    );
  }

  if (!VALID_SLUG.test(trimmed)) {
    throw new OctsError(
      'SLUG_INVALID',
      `Slug "${trimmed}" contains invalid characters. Only [a-zA-Z0-9_-] allowed, must start with alphanumeric`,
    );
  }

  return trimmed;
}
