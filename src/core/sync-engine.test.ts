import { describe, it, expect } from 'vitest';
import {
  scanService,
  scanAllServices,
  generateDraft,
  detectConflicts,
  approveDraft,
} from './sync-engine.js';
import { OctsError } from './errors.js';
import type { FileSystem, ServicesFile } from './types.js';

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
      const isFile = path in files;
      const prefix = path.endsWith('/') ? path : path + '/';
      const isDir = Object.keys(files).some((k) => k.startsWith(prefix));
      return {
        isFile: () => isFile,
        isDirectory: () => isDir && !isFile,
      };
    },
    async exists(path: string) {
      return path in files;
    },
    async rm() {},
  };
}

describe('scanService', () => {
  it('scans a service directory', async () => {
    const fs = createMockFs({
      '/project/backend/main.go': 'package main',
      '/project/backend/go.mod': 'module backend',
      '/project/backend/cmd/server.go': 'package cmd',
      '/project/backend/internal/handler.go': 'package internal',
    });

    const result = await scanService(
      '/project',
      'backend',
      'backend',
      'go',
      fs,
    );
    expect(result.serviceId).toBe('backend');
    expect(result.filesScanned).toBe(2);
    expect(result.directories).toContain('cmd');
    expect(result.directories).toContain('internal');
    expect(result.detectedPatterns).toContain('go-module');
    expect(result.detectedPatterns).toContain('lang:go');
  });

  it('handles missing service directory', async () => {
    const fs = createMockFs({});
    const result = await scanService(
      '/project',
      'missing',
      'missing',
      'go',
      fs,
    );
    expect(result.filesScanned).toBe(0);
    expect(result.directories).toEqual([]);
  });

  it('detects docker pattern', async () => {
    const fs = createMockFs({
      '/project/api/Dockerfile': 'FROM node',
      '/project/api/package.json': '{}',
    });

    const result = await scanService(
      '/project',
      'api',
      'api',
      'typescript',
      fs,
    );
    expect(result.detectedPatterns).toContain('docker');
    expect(result.detectedPatterns).toContain('node-package');
  });
});

describe('scanAllServices', () => {
  it('scans all services', async () => {
    const services: ServicesFile = {
      services: [
        {
          id: 'backend',
          path: 'backend',
          type: 'backend',
          lang: 'go',
          stack: [],
          description: 'API',
        },
        {
          id: 'frontend',
          path: 'frontend',
          type: 'frontend',
          lang: 'typescript',
          stack: [],
          description: 'Web',
        },
      ],
    };
    const fs = createMockFs({
      '/project/backend/main.go': 'package main',
      '/project/frontend/package.json': '{}',
    });

    const report = await scanAllServices('/project', 'test-app', services, fs);
    expect(report.projectName).toBe('test-app');
    expect(report.services).toHaveLength(2);
  });
});

describe('generateDraft', () => {
  it('generates description.md draft', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    const scan = {
      serviceId: 'backend',
      path: 'backend',
      lang: 'go',
      filesScanned: 5,
      directories: ['cmd', 'internal'],
      detectedPatterns: ['go-module', 'docker'],
      scannedAt: new Date().toISOString(),
    };

    await generateDraft('/project', 'backend', scan, fs);

    const draft =
      files['/project/.octs/migration/generated-drafts/backend/description.md'];
    expect(draft).toBeDefined();
    expect(draft).toContain('# backend');
    expect(draft).toContain('**Language:** go');
    expect(draft).toContain('`cmd/`');
    expect(draft).toContain('go-module');
  });
});

describe('detectConflicts', () => {
  it('returns empty when no conflicts', async () => {
    const fs = createMockFs({
      '/project/.octs/migration/generated-drafts/backend/description.md':
        '# draft',
    });

    const conflicts = await detectConflicts('/project', 'backend', fs);
    expect(conflicts).toEqual([]);
  });

  it('detects conflicting files', async () => {
    const fs = createMockFs({
      '/project/.octs/migration/generated-drafts/backend/description.md':
        '# draft',
      '/project/.octs/architecture/services/backend/description.md':
        '# existing',
    });

    const conflicts = await detectConflicts('/project', 'backend', fs);
    expect(conflicts).toContain('description.md');
  });

  it('returns empty when no drafts', async () => {
    const fs = createMockFs({});
    const conflicts = await detectConflicts('/project', 'backend', fs);
    expect(conflicts).toEqual([]);
  });
});

describe('approveDraft', () => {
  it('copies drafts to architecture', async () => {
    const files: Record<string, string> = {
      '/project/.octs/migration/generated-drafts/backend/description.md':
        '# Backend API',
    };
    const fs = createMockFs(files);

    await approveDraft('/project', 'backend', fs);

    expect(
      files['/project/.octs/architecture/services/backend/description.md'],
    ).toBe('# Backend API');
  });

  it('throws SYNC_CONFLICT when architecture file exists', async () => {
    const fs = createMockFs({
      '/project/.octs/migration/generated-drafts/backend/description.md':
        '# draft',
      '/project/.octs/architecture/services/backend/description.md':
        '# manual edit',
    });

    try {
      await approveDraft('/project', 'backend', fs);
      expect.fail('should throw');
    } catch (e) {
      expect((e as OctsError).code).toBe('SYNC_CONFLICT');
    }
  });

  it('throws SERVICE_NOT_FOUND when no drafts exist', async () => {
    const fs = createMockFs({});

    try {
      await approveDraft('/project', 'backend', fs);
      expect.fail('should throw');
    } catch (e) {
      expect((e as OctsError).code).toBe('SERVICE_NOT_FOUND');
    }
  });
});
