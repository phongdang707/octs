import { describe, it, expect } from 'vitest';
import { searchHistory, formatSearchResults } from './history.js';
import type { FileSystem } from '../core/types.js';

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

function createSessionFiles(
  files: Record<string, string>,
  feature: string,
  roles: string[],
  content: string,
  service: string | null = null,
): void {
  const meta = {
    feature,
    service,
    lang: null,
    status: 'done',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    roles: Object.fromEntries(
      roles.map((r) => [
        r,
        { status: 'done', output: content, updatedAt: '2026-01-01' },
      ]),
    ),
  };
  files[`/project/.octs/history/sessions/${feature}/meta.json`] =
    JSON.stringify(meta);
  for (const role of roles) {
    files[`/project/.octs/history/sessions/${feature}/${role}.md`] =
      `${content} for ${feature}/${role}`;
  }
}

describe('searchHistory', () => {
  it('finds sessions matching query', async () => {
    const files: Record<string, string> = {};
    createSessionFiles(
      files,
      'login',
      ['ba', 'dev'],
      'User authentication flow',
    );
    createSessionFiles(
      files,
      'payment',
      ['ba'],
      'Payment processing with Stripe',
    );
    const fs = createMockFs(files);

    const results = await searchHistory({
      projectRoot: '/project',
      query: 'authentication',
      fs,
    });

    expect(results.length).toBeGreaterThanOrEqual(1);
    expect(results[0]?.feature).toBe('login');
  });

  it('filters by role', async () => {
    const files: Record<string, string> = {};
    createSessionFiles(
      files,
      'login',
      ['ba', 'dev'],
      'Login feature implementation',
    );
    const fs = createMockFs(files);

    const results = await searchHistory({
      projectRoot: '/project',
      query: 'login',
      role: 'dev',
      fs,
    });

    expect(results.every((r) => r.role === 'dev')).toBe(true);
  });

  it('filters by service', async () => {
    const files: Record<string, string> = {};
    createSessionFiles(files, 'api', ['dev'], 'API implementation', 'backend');
    createSessionFiles(files, 'ui', ['dev'], 'UI implementation', 'frontend');
    const fs = createMockFs(files);

    const results = await searchHistory({
      projectRoot: '/project',
      query: 'implementation',
      service: 'backend',
      fs,
    });

    expect(results.every((r) => r.service === 'backend')).toBe(true);
  });

  it('returns empty for no matches', async () => {
    const files: Record<string, string> = {};
    createSessionFiles(files, 'login', ['ba'], 'Login flow');
    const fs = createMockFs(files);

    const results = await searchHistory({
      projectRoot: '/project',
      query: 'zzzznonexistent',
      fs,
    });

    expect(results).toHaveLength(0);
  });

  it('respects maxResults', async () => {
    const files: Record<string, string> = {};
    for (let i = 0; i < 20; i++) {
      createSessionFiles(
        files,
        `feature-${i}`,
        ['dev'],
        `Feature ${i} code implementation`,
      );
    }
    const fs = createMockFs(files);

    const results = await searchHistory({
      projectRoot: '/project',
      query: 'feature code',
      maxResults: 3,
      fs,
    });

    expect(results.length).toBeLessThanOrEqual(3);
  });
});

describe('formatSearchResults', () => {
  it('formats results for display', () => {
    const results = [
      {
        feature: 'login',
        role: 'ba',
        service: 'backend',
        status: 'done',
        preview: 'User authentication flow analysis',
        createdAt: '2026-01-01T00:00:00Z',
      },
    ];

    const output = formatSearchResults(results);
    expect(output).toContain('login');
    expect(output).toContain('ba');
    expect(output).toContain('[backend]');
    expect(output).toContain('done');
  });

  it('returns message for no results', () => {
    const output = formatSearchResults([]);
    expect(output).toContain('No matching sessions');
  });
});
