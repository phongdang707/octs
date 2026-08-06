import { describe, it, expect } from 'vitest';
import {
  buildIndex,
  searchDocuments,
  selectWithinBudget,
  loadSessionDocuments,
  saveSearchIndex,
  retrieve,
  type SessionDocument,
  type RetrievalResult,
} from './retrieval-engine.js';
import type { FileSystem } from './types.js';

function createMockFs(files: Record<string, string> = {}): FileSystem {
  return {
    async readFile(path: string) {
      const content = files[path];
      if (content === undefined) throw new Error(`ENOENT: ${path}`);
      return content;
    },
    async writeFile(path: string, content: string) {
      files[path] = content;
    },
    async mkdir() {},
    async readdir(path: string) {
      const prefix = path.endsWith('/') ? path : path + '/';
      const entries = new Set<string>();
      for (const key of Object.keys(files)) {
        if (key.startsWith(prefix)) {
          const rest = key.slice(prefix.length);
          const first = rest.split('/')[0];
          if (first) entries.add(first);
        }
      }
      return [...entries];
    },
    async stat(path: string) {
      return {
        isFile: () => path in files,
        isDirectory: () => !(path in files),
      };
    },
    async exists(path: string) {
      return path in files;
    },
    async rm() {},
  };
}

function makeDoc(overrides: Partial<SessionDocument> = {}): SessionDocument {
  return {
    id: 'test/dev',
    feature: 'test',
    role: 'dev',
    service: null,
    lang: null,
    status: 'done',
    content: 'Default content for testing.',
    createdAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('buildIndex + searchDocuments', () => {
  it('finds documents matching query keywords', () => {
    const docs = [
      makeDoc({
        id: 'login/ba',
        feature: 'login',
        role: 'ba',
        content: 'User authentication with email and password',
      }),
      makeDoc({
        id: 'signup/ba',
        feature: 'signup',
        role: 'ba',
        content: 'User registration flow',
      }),
      makeDoc({
        id: 'payment/dev',
        feature: 'payment',
        role: 'dev',
        content: 'Stripe payment integration',
      }),
    ];

    const index = buildIndex(docs);
    const results = searchDocuments(index, docs, 'authentication', {}, 5);
    expect(results.length).toBeGreaterThanOrEqual(1);
    expect(results[0]?.document.feature).toBe('login');
  });

  it('returns empty for no matches', () => {
    const docs = [makeDoc({ content: 'Hello world' })];
    const index = buildIndex(docs);
    const results = searchDocuments(index, docs, 'zzzznonexistent', {}, 5);
    expect(results).toHaveLength(0);
  });

  it('respects maxResults', () => {
    const docs = Array.from({ length: 10 }, (_, i) =>
      makeDoc({
        id: `feat-${i}/dev`,
        feature: `feat-${i}`,
        content: `Feature ${i} implementation details`,
      }),
    );
    const index = buildIndex(docs);
    const results = searchDocuments(index, docs, 'feature', {}, 3);
    expect(results.length).toBeLessThanOrEqual(3);
  });
});

describe('searchDocuments with filters', () => {
  const docs = [
    makeDoc({
      id: 'login/ba',
      feature: 'login',
      role: 'ba',
      service: 'backend',
      lang: 'go',
      content: 'Login analysis',
    }),
    makeDoc({
      id: 'login/dev',
      feature: 'login',
      role: 'dev',
      service: 'backend',
      lang: 'go',
      content: 'Login implementation',
    }),
    makeDoc({
      id: 'login/qc',
      feature: 'login',
      role: 'qc',
      service: 'frontend',
      lang: 'typescript',
      content: 'Login testing',
    }),
  ];

  it('filters by role', () => {
    const index = buildIndex(docs);
    const results = searchDocuments(index, docs, 'login', { role: 'dev' }, 5);
    expect(results.every((r) => r.document.role === 'dev')).toBe(true);
  });

  it('filters by service', () => {
    const index = buildIndex(docs);
    const results = searchDocuments(
      index,
      docs,
      'login',
      { service: 'backend' },
      5,
    );
    expect(results.every((r) => r.document.service === 'backend')).toBe(true);
  });

  it('filters by lang', () => {
    const index = buildIndex(docs);
    const results = searchDocuments(
      index,
      docs,
      'login',
      { lang: 'typescript' },
      5,
    );
    expect(results.every((r) => r.document.lang === 'typescript')).toBe(true);
  });

  it('filters by status', () => {
    const docs2 = [
      makeDoc({
        id: 'a/dev',
        feature: 'a',
        status: 'done',
        content: 'Feature A done',
      }),
      makeDoc({
        id: 'b/dev',
        feature: 'b',
        status: 'pending',
        content: 'Feature B pending',
      }),
    ];
    const index = buildIndex(docs2);
    const results = searchDocuments(
      index,
      docs2,
      'feature',
      { status: 'done' },
      5,
    );
    expect(results.every((r) => r.document.status === 'done')).toBe(true);
  });
});

describe('selectWithinBudget', () => {
  it('selects documents within token budget', () => {
    const results: RetrievalResult[] = [
      { document: makeDoc({ content: 'Short.' }), score: 1 },
      { document: makeDoc({ content: 'Also short.' }), score: 0.8 },
      { document: makeDoc({ content: 'A '.repeat(5000) }), score: 0.6 },
    ];

    const selected = selectWithinBudget(results, 50);
    expect(selected.length).toBeLessThanOrEqual(2);
  });

  it('returns empty when first doc exceeds budget', () => {
    const results: RetrievalResult[] = [
      { document: makeDoc({ content: 'word '.repeat(10000) }), score: 1 },
    ];
    const selected = selectWithinBudget(results, 5);
    expect(selected).toHaveLength(0);
  });

  it('prioritizes higher-scored documents', () => {
    const results: RetrievalResult[] = [
      {
        document: makeDoc({ id: 'high', content: 'High priority content.' }),
        score: 1,
      },
      {
        document: makeDoc({ id: 'low', content: 'Low priority content.' }),
        score: 0.5,
      },
    ];
    const selected = selectWithinBudget(results, 100);
    expect(selected[0]?.document.id).toBe('high');
  });
});

describe('loadSessionDocuments', () => {
  it('loads documents from session directories', async () => {
    const meta = {
      feature: 'login',
      service: null,
      lang: null,
      status: 'done',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      roles: {
        ba: { status: 'done', output: 'BA output', updatedAt: '2026-01-01' },
        dev: { status: 'done', output: 'Dev output', updatedAt: '2026-01-01' },
      },
    };
    const fs = createMockFs({
      '/project/.octs/history/sessions/login/meta.json': JSON.stringify(meta),
      '/project/.octs/history/sessions/login/ba.md':
        '# BA Analysis\nLogin spec.',
      '/project/.octs/history/sessions/login/dev.md':
        '# Dev Implementation\nLogin code.',
    });

    const docs = await loadSessionDocuments('/project', fs);
    expect(docs).toHaveLength(2);
    expect(docs[0]?.feature).toBe('login');
    expect(docs[0]?.role).toBe('ba');
    expect(docs[0]?.content).toContain('BA Analysis');
  });

  it('returns empty when no sessions exist', async () => {
    const fs = createMockFs({});
    const docs = await loadSessionDocuments('/project', fs);
    expect(docs).toHaveLength(0);
  });

  it('skips sessions without meta.json', async () => {
    const fs = createMockFs({
      '/project/.octs/history/sessions/broken/ba.md': 'orphan content',
    });
    const docs = await loadSessionDocuments('/project', fs);
    expect(docs).toHaveLength(0);
  });

  it('loads service and lang from meta', async () => {
    const meta = {
      feature: 'api',
      service: 'backend',
      lang: 'go',
      status: 'done',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      roles: {
        dev: { status: 'done', output: 'Go code', updatedAt: '2026-01-01' },
      },
    };
    const fs = createMockFs({
      '/project/.octs/history/sessions/api/meta.json': JSON.stringify(meta),
      '/project/.octs/history/sessions/api/dev.md': '# Go API code',
    });

    const docs = await loadSessionDocuments('/project', fs);
    expect(docs[0]?.service).toBe('backend');
    expect(docs[0]?.lang).toBe('go');
  });
});

describe('saveSearchIndex', () => {
  it('writes search-index.json', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);
    const docs = [makeDoc()];

    await saveSearchIndex('/project', docs, fs);

    const saved = files['/project/.octs/history/index/search-index.json'];
    expect(saved).toBeDefined();
    const parsed = JSON.parse(saved!);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].id).toBe('test/dev');
  });
});

describe('retrieve (full pipeline)', () => {
  it('searches across multiple sessions and respects budget', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    // Create 20+ sessions
    for (let i = 0; i < 25; i++) {
      const feature = `feature-${i}`;
      const meta = {
        feature,
        service: i % 2 === 0 ? 'backend' : 'frontend',
        lang: i % 2 === 0 ? 'go' : 'typescript',
        status: 'done',
        createdAt: `2026-01-${String(i + 1).padStart(2, '0')}T00:00:00Z`,
        updatedAt: `2026-01-${String(i + 1).padStart(2, '0')}T00:00:00Z`,
        roles: {
          ba: {
            status: 'done',
            output: `BA for feature ${i}`,
            updatedAt: '2026-01-01',
          },
          dev: {
            status: 'done',
            output: `Dev for feature ${i}`,
            updatedAt: '2026-01-01',
          },
        },
      };
      files[`/project/.octs/history/sessions/${feature}/meta.json`] =
        JSON.stringify(meta);
      files[`/project/.octs/history/sessions/${feature}/ba.md`] =
        `Analysis of feature ${i}: user authentication and login flow`;
      files[`/project/.octs/history/sessions/${feature}/dev.md`] =
        `Implementation of feature ${i}: authentication service code`;
    }

    const results = await retrieve(
      '/project',
      'authentication',
      {},
      5,
      1000,
      fs,
    );

    expect(results.length).toBeLessThanOrEqual(5);
    expect(results.length).toBeGreaterThan(0);
  });

  it('filters by service in full pipeline', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    for (let i = 0; i < 10; i++) {
      const feature = `feat-${i}`;
      const service = i < 5 ? 'backend' : 'frontend';
      const meta = {
        feature,
        service,
        lang: null,
        status: 'done',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        roles: {
          dev: { status: 'done', output: `code ${i}`, updatedAt: '2026-01-01' },
        },
      };
      files[`/project/.octs/history/sessions/${feature}/meta.json`] =
        JSON.stringify(meta);
      files[`/project/.octs/history/sessions/${feature}/dev.md`] =
        `Feature ${i} code implementation`;
    }

    const results = await retrieve(
      '/project',
      'feature code',
      { service: 'backend' },
      10,
      5000,
      fs,
    );

    expect(results.every((r) => r.document.service === 'backend')).toBe(true);
  });

  it('returns empty when no sessions', async () => {
    const fs = createMockFs({});
    const results = await retrieve('/project', 'anything', {}, 5, 1000, fs);
    expect(results).toHaveLength(0);
  });
});
