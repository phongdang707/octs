import { retrieve, type RetrievalFilter } from '../core/retrieval-engine.js';
import type { FileSystem } from '../core/types.js';

interface HistorySearchOptions {
  projectRoot: string;
  query: string;
  role?: string;
  service?: string;
  maxResults?: number;
  fs: FileSystem;
}

/** Result formatted for display */
export interface HistorySearchResult {
  feature: string;
  role: string;
  service: string | null;
  status: string;
  preview: string;
  createdAt: string;
}

/**
 * Searches session history using keyword search with metadata filters.
 */
export async function searchHistory(
  options: HistorySearchOptions,
): Promise<HistorySearchResult[]> {
  const filter: RetrievalFilter = {};
  if (options.role) filter.role = options.role;
  if (options.service) filter.service = options.service;

  const results = await retrieve(
    options.projectRoot,
    options.query,
    filter,
    options.maxResults ?? 10,
    50000,
    options.fs,
  );

  return results.map((r) => ({
    feature: r.document.feature,
    role: r.document.role,
    service: r.document.service,
    status: r.document.status,
    preview: r.document.content.slice(0, 200).replace(/\n/g, ' '),
    createdAt: r.document.createdAt,
  }));
}

/**
 * Formats search results for stdout display.
 */
export function formatSearchResults(results: HistorySearchResult[]): string {
  if (results.length === 0) return 'No matching sessions found.';

  return results
    .map((r, i) => {
      const service = r.service ? ` [${r.service}]` : '';
      return `${i + 1}. ${r.feature} (${r.role})${service} — ${r.status}\n   ${r.preview}`;
    })
    .join('\n\n');
}
