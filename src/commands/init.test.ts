import { describe, it, expect } from 'vitest';
import { initProject } from './init.js';
import { OctsError } from '../core/errors.js';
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

describe('initProject', () => {
  it('creates .octs directory with config', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    await initProject({
      projectRoot: '/my-app',
      projectName: 'my-app',
      fs,
    });

    expect(files['/my-app/.octs/config.yaml']).toBeDefined();
    expect(files['/my-app/.octs/config.yaml']).toContain('my-app');
    expect(files['/my-app/.octs/config.yaml']).toContain('version: 1');
  });

  it('creates manifest', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    await initProject({ projectRoot: '/app', fs });

    expect(files['/app/.octs/manifest.yaml']).toContain('project_type: single');
    expect(files['/app/.octs/manifest.yaml']).toContain('schema_version: 1');
  });

  it('creates role files', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    await initProject({ projectRoot: '/app', fs });

    expect(files['/app/.octs/roles/ba.yaml']).toContain('Business Analyst');
    expect(files['/app/.octs/roles/dev.yaml']).toContain('Developer');
    expect(files['/app/.octs/roles/qc.yaml']).toContain('QC Engineer');
    expect(files['/app/.octs/roles/devops.yaml']).toContain('DevOps Engineer');
    expect(files['/app/.octs/roles/automation.yaml']).toContain(
      'Automation Engineer',
    );
  });

  it('creates context placeholder files', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    await initProject({ projectRoot: '/app', fs });

    expect(files['/app/.octs/context/tech-stack.md']).toContain('Tech Stack');
    expect(files['/app/.octs/context/constraints.md']).toContain('Constraints');
    expect(files['/app/.octs/context/glossary.md']).toContain('Glossary');
    expect(files['/app/.octs/context/conventions.md']).toContain('Conventions');
  });

  it('creates CLAUDE.md instruction file', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    await initProject({ projectRoot: '/app', fs });

    expect(files['/app/CLAUDE.md']).toContain('OCTS');
    expect(files['/app/CLAUDE.md']).toContain('octs run');
  });

  it('creates default workflows', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    await initProject({ projectRoot: '/app', fs });

    expect(files['/app/.octs/workflows/new-feature.yaml']).toContain(
      'new-feature',
    );
    expect(files['/app/.octs/workflows/new-feature.yaml']).toContain(
      'role: ba',
    );
    expect(files['/app/.octs/workflows/bugfix.yaml']).toContain('bugfix');
    expect(files['/app/.octs/workflows/bugfix.yaml']).toContain('role: dev');
    expect(files['/app/.octs/workflows/refactor.yaml']).toContain('refactor');
    expect(files['/app/.octs/workflows/refactor.yaml']).toContain('role: qc');
  });

  it('appends to existing .gitignore', async () => {
    const files: Record<string, string> = {
      '/app/.gitignore': 'node_modules/\n',
    };
    const fs = createMockFs(files);

    await initProject({ projectRoot: '/app', fs });

    expect(files['/app/.gitignore']).toContain('node_modules/');
    expect(files['/app/.gitignore']).toContain('.octs/history/');
  });

  it('does not duplicate .gitignore entries', async () => {
    const files: Record<string, string> = {
      '/app/.gitignore': '.octs/history/\n',
    };
    const fs = createMockFs(files);

    await initProject({ projectRoot: '/app', fs });

    const count = (files['/app/.gitignore']!.match(/\.octs\/history\//g) ?? [])
      .length;
    expect(count).toBe(1);
  });

  it('throws INIT_FAILED if already initialized', async () => {
    const files: Record<string, string> = {
      '/app/.octs/config.yaml': 'version: 1',
    };
    const fs = createMockFs(files);

    await expect(initProject({ projectRoot: '/app', fs })).rejects.toThrow(
      OctsError,
    );

    try {
      await initProject({ projectRoot: '/app', fs });
    } catch (e) {
      expect((e as OctsError).code).toBe('INIT_FAILED');
    }
  });

  it('creates multi-service config when .gitmodules exists', async () => {
    const files: Record<string, string> = {
      '/app/.gitmodules': '[submodule "backend"]\n\tpath = backend\n',
    };
    const fs = createMockFs(files);

    await initProject({ projectRoot: '/app', fs });

    expect(files['/app/.octs/config.yaml']).toContain('type: multi-service');
    expect(files['/app/.octs/manifest.yaml']).toContain(
      'project_type: multi-service',
    );
    expect(files['/app/.octs/services.yaml']).toBeDefined();
  });

  it('creates migration directory for existing mode', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    await initProject({ projectRoot: '/app', mode: 'existing', fs });

    expect(files['/app/.octs/config.yaml']).toBeDefined();
  });

  it('uses basename as default project name', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    await initProject({ projectRoot: '/home/user/my-project', fs });

    expect(files['/home/user/my-project/.octs/config.yaml']).toContain(
      'my-project',
    );
  });
});
