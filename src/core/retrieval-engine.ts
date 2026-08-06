import { Index } from 'flexsearch';
import { countTextTokens } from './token-counter.js';
import type { FileSystem } from './types.js';
import { join } from 'path';

/** Metadata for a single indexed session document */
export interface SessionDocument {
  id: string;
  feature: string;
  role: string;
  service: string | null;
  lang: string | null;
  status: string;
  content: string;
  createdAt: string;
}

/** Filter criteria for retrieval */
export interface RetrievalFilter {
  role?: string;
  service?: string;
  lang?: string;
  status?: string;
}

/** Result from retrieval with relevance score */
export interface RetrievalResult {
  document: SessionDocument;
  score: number;
}

/**
 * Builds a search index from session documents.
 * Uses flexsearch for keyword-based full-text search.
 */
export function buildIndex(documents: SessionDocument[]): Index {
  const index = new Index({
    tokenize: 'forward',
    resolution: 9,
  });

  for (let i = 0; i < documents.length; i++) {
    const doc = documents[i]!;
    index.add(i, `${doc.feature} ${doc.role} ${doc.content}`);
  }

  return index;
}

/**
 * Searches the index and returns matching documents, filtered by metadata.
 */
export function searchDocuments(
  index: Index,
  documents: SessionDocument[],
  query: string,
  filter: RetrievalFilter,
  maxResults: number,
): RetrievalResult[] {
  const rawResults = index.search(query, maxResults * 3);

  const filtered = rawResults
    .map((idx) => documents[idx as number]!)
    .filter((doc): doc is SessionDocument => {
      if (!doc) return false;
      if (filter.role && doc.role !== filter.role) return false;
      if (filter.service && doc.service !== filter.service) return false;
      if (filter.lang && doc.lang !== filter.lang) return false;
      if (filter.status && doc.status !== filter.status) return false;
      return true;
    });

  return filtered.slice(0, maxResults).map((doc, i) => ({
    document: doc,
    score: 1 - i / maxResults,
  }));
}

/**
 * Selects documents that fit within a token budget.
 * Higher-scored documents are prioritized.
 */
export function selectWithinBudget(
  results: RetrievalResult[],
  maxTokens: number,
): RetrievalResult[] {
  const selected: RetrievalResult[] = [];
  let currentTokens = 0;

  for (const result of results) {
    const tokens = countTextTokens(result.document.content);
    if (currentTokens + tokens > maxTokens) continue;
    selected.push(result);
    currentTokens += tokens;
  }

  return selected;
}

/**
 * Loads all session documents from the history directory.
 */
export async function loadSessionDocuments(
  projectRoot: string,
  fs: FileSystem,
): Promise<SessionDocument[]> {
  const sessionsDir = join(projectRoot, '.octs', 'history', 'sessions');
  const documents: SessionDocument[] = [];

  let featureDirs: string[];
  try {
    featureDirs = await fs.readdir(sessionsDir);
  } catch {
    return documents;
  }

  for (const feature of featureDirs) {
    const metaPath = join(sessionsDir, feature, 'meta.json');
    let metaRaw: string;
    try {
      metaRaw = await fs.readFile(metaPath, 'utf-8');
    } catch {
      continue;
    }

    const meta = JSON.parse(metaRaw);
    const roles = Object.keys(meta.roles ?? {});

    for (const role of roles) {
      const mdPath = join(sessionsDir, feature, `${role}.md`);
      let content: string;
      try {
        content = await fs.readFile(mdPath, 'utf-8');
      } catch {
        continue;
      }

      documents.push({
        id: `${feature}/${role}`,
        feature,
        role,
        service: meta.service ?? null,
        lang: meta.lang ?? null,
        status: meta.roles[role]?.status ?? 'unknown',
        content,
        createdAt: meta.createdAt ?? '',
      });
    }
  }

  return documents;
}

/**
 * Serializes session documents to a search index JSON for persistence.
 */
export function serializeDocuments(documents: SessionDocument[]): string {
  return JSON.stringify(documents, null, 2);
}

/**
 * Saves the search index data to `.octs/history/index/search-index.json`.
 */
export async function saveSearchIndex(
  projectRoot: string,
  documents: SessionDocument[],
  fs: FileSystem,
): Promise<void> {
  const indexDir = join(projectRoot, '.octs', 'history', 'index');
  await fs.mkdir(indexDir, { recursive: true });
  await fs.writeFile(
    join(indexDir, 'search-index.json'),
    serializeDocuments(documents),
  );
}

/**
 * Full retrieval pipeline: load documents, build index, search, filter, budget.
 */
export async function retrieve(
  projectRoot: string,
  query: string,
  filter: RetrievalFilter,
  maxResults: number,
  maxTokens: number,
  fs: FileSystem,
): Promise<RetrievalResult[]> {
  const documents = await loadSessionDocuments(projectRoot, fs);
  if (documents.length === 0) return [];

  const index = buildIndex(documents);
  const results = searchDocuments(index, documents, query, filter, maxResults);
  return selectWithinBudget(results, maxTokens);
}
