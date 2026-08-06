import { describe, it, expect } from 'vitest';
import {
  migrateList,
  migrateApprove,
  migrateFinalize,
  formatMigrateList,
} from './migrate.js';
import { OctsError } from '../core/errors.js';
import type { FileSystem } from '../core/types.js';
import { stringify as toYaml } from 'yaml';

function createMockFs(files: Record<string, string> = {}): FileSystem {
  const deleted = new Set<string>();
  return {
    async readFile(path: string) {
      if (deleted.has(path)) throw new Error(`ENOENT: ${path}`);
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
        if (deleted.has(key)) continue;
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
        isFile: () => path in files && !deleted.has(path),
        isDirectory: () => false,
      };
    },
    async exists(path: string) {
      return path in files && !deleted.has(path);
    },
    async rm(path: string, opts?: { recursive?: boolean }) {
      if (opts?.recursive) {
        const prefix = path.endsWith('/') ? path : path + '/';
        for (const key of Object.keys(files)) {
          if (key.startsWith(prefix) || key === path) {
            deleted.add(key);
            delete files[key];
          }
        }
      } else {
        deleted.add(path);
        delete files[path];
      }
    },
  };
}

function setupMigration(files: Record<string, string>): void {
  files['/project/.octs/migration/review-status.yaml'] = toYaml({
    services: {
      backend: { status: 'pending', reviewedAt: null },
      frontend: { status: 'pending', reviewedAt: null },
    },
  });
  files['/project/.octs/migration/generated-drafts/backend/description.md'] =
    '# Backend API';
  files['/project/.octs/migration/generated-drafts/frontend/description.md'] =
    '# Frontend App';
}

describe('migrateList', () => {
  it('lists all services with status', async () => {
    const files: Record<string, string> = {};
    setupMigration(files);
    const fs = createMockFs(files);

    const items = await migrateList('/project', fs);
    expect(items).toHaveLength(2);
    expect(items[0].status).toBe('pending');
  });

  it('throws when no migration in progress', async () => {
    const fs = createMockFs({});
    await expect(migrateList('/project', fs)).rejects.toThrow(OctsError);
  });
});

describe('formatMigrateList', () => {
  it('formats with checkmarks for approved', () => {
    const items = [
      { serviceId: 'backend', status: 'approved', reviewedAt: '2026-01-01' },
      { serviceId: 'frontend', status: 'pending', reviewedAt: null },
    ];
    const output = formatMigrateList(items);
    expect(output).toContain('[✓] backend');
    expect(output).toContain('[ ] frontend');
  });

  it('handles empty list', () => {
    expect(formatMigrateList([])).toBe('No services in migration.');
  });
});

describe('migrateApprove', () => {
  it('copies drafts to architecture and updates status', async () => {
    const files: Record<string, string> = {};
    setupMigration(files);
    const fs = createMockFs(files);

    await migrateApprove('/project', 'backend', fs);

    expect(
      files['/project/.octs/architecture/services/backend/description.md'],
    ).toBe('# Backend API');

    const status = files['/project/.octs/migration/review-status.yaml']!;
    expect(status).toContain('approved');
  });

  it('throws SYNC_CONFLICT when architecture file exists', async () => {
    const files: Record<string, string> = {};
    setupMigration(files);
    files['/project/.octs/architecture/services/backend/description.md'] =
      '# Manual edit';
    const fs = createMockFs(files);

    try {
      await migrateApprove('/project', 'backend', fs);
      expect.fail('should throw');
    } catch (e) {
      expect((e as OctsError).code).toBe('SYNC_CONFLICT');
    }
  });

  it('throws SERVICE_NOT_FOUND for unknown service', async () => {
    const files: Record<string, string> = {};
    setupMigration(files);
    const fs = createMockFs(files);

    try {
      await migrateApprove('/project', 'unknown', fs);
      expect.fail('should throw');
    } catch (e) {
      expect((e as OctsError).code).toBe('SERVICE_NOT_FOUND');
    }
  });
});

describe('migrateFinalize', () => {
  it('cleans up migration directory when all reviewed', async () => {
    const files: Record<string, string> = {};
    files['/project/.octs/migration/review-status.yaml'] = toYaml({
      services: {
        backend: { status: 'approved', reviewedAt: '2026-01-01' },
        frontend: { status: 'approved', reviewedAt: '2026-01-01' },
      },
    });
    files['/project/.octs/migration/scan-report.json'] = '{}';
    const fs = createMockFs(files);

    await migrateFinalize('/project', fs);

    expect(
      files['/project/.octs/migration/review-status.yaml'],
    ).toBeUndefined();
  });

  it('throws when services still pending', async () => {
    const files: Record<string, string> = {};
    setupMigration(files);
    const fs = createMockFs(files);

    try {
      await migrateFinalize('/project', fs);
      expect.fail('should throw');
    } catch (e) {
      expect((e as OctsError).code).toBe('SERVICE_INVALID');
      expect((e as OctsError).message).toContain('pending');
    }
  });
});
