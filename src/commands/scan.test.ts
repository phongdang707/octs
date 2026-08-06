import { describe, it, expect } from 'vitest';
import { scanProject } from './scan.js';
import { initProject } from './init.js';
import type { FileSystem } from '../core/types.js';
import { stringify as toYaml } from 'yaml';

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

describe('scanProject', () => {
  it('scans services and generates report + drafts', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    await initProject({
      projectRoot: '/project',
      projectName: 'test-app',
      mode: 'existing',
      fs,
    });

    const services = {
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
    files['/project/.octs/services.yaml'] = toYaml(services);
    files['/project/backend/main.go'] = 'package main';
    files['/project/backend/go.mod'] = 'module backend';
    files['/project/frontend/package.json'] = '{}';

    const freshFs = createMockFs(files);
    const report = await scanProject({ projectRoot: '/project', fs: freshFs });

    expect(report.projectName).toBe('test-app');
    expect(report.services).toHaveLength(2);

    expect(files['/project/.octs/migration/scan-report.json']).toBeDefined();
    expect(
      files['/project/.octs/migration/generated-drafts/backend/description.md'],
    ).toBeDefined();
    expect(
      files[
        '/project/.octs/migration/generated-drafts/frontend/description.md'
      ],
    ).toBeDefined();
    expect(files['/project/.octs/migration/review-status.yaml']).toBeDefined();
  });

  it('creates review status with pending for all services', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    await initProject({ projectRoot: '/project', mode: 'existing', fs });

    const services = {
      services: [
        {
          id: 'api',
          path: 'api',
          type: 'backend',
          lang: 'go',
          stack: [],
          description: 'API',
        },
      ],
    };
    files['/project/.octs/services.yaml'] = toYaml(services);

    const freshFs = createMockFs(files);
    await scanProject({ projectRoot: '/project', fs: freshFs });

    const status = files['/project/.octs/migration/review-status.yaml']!;
    expect(status).toContain('pending');
  });
});
