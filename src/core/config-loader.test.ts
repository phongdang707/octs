import { describe, it, expect, beforeEach } from 'vitest';
import { loadConfig, loadManifest, loadRole, loadContext } from './config-loader.js';
import { OctsError } from './errors.js';
import type { FileSystem } from './types.js';
import { stringify as toYaml } from 'yaml';

function createMockFs(files: Record<string, string>): FileSystem {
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
      return Object.keys(files)
        .filter((f) => f.startsWith(prefix) && !f.slice(prefix.length).includes('/'))
        .map((f) => f.slice(prefix.length));
    },
    async stat(path: string) {
      const exists = path in files;
      return {
        isFile: () => exists,
        isDirectory: () => !exists,
      };
    },
    async exists(path: string) {
      return path in files;
    },
    async rm() {},
  };
}

const VALID_CONFIG = {
  version: 1,
  project: { name: 'test-app', type: 'single', default_lang: 'typescript' },
  token_budget: { max_context_tokens: 4000, max_skill_tokens: 2000 },
  retrieval: { engine: 'flexsearch', max_results: 5 },
  output: { mode: 'stdout' },
  roles: { order: ['ba', 'dev', 'qc', 'automation'] },
};

describe('loadConfig', () => {
  it('loads and parses a valid config', async () => {
    const fs = createMockFs({
      '/project/.octs/config.yaml': toYaml(VALID_CONFIG),
    });

    const config = await loadConfig('/project', fs);
    expect(config.project.name).toBe('test-app');
    expect(config.output.mode).toBe('stdout');
    expect(config.roles.order).toEqual(['ba', 'dev', 'qc', 'automation']);
  });

  it('applies defaults for optional fields', async () => {
    const minimal = {
      version: 1,
      project: { name: 'minimal' },
      token_budget: {},
      retrieval: { engine: 'flexsearch' },
      output: { mode: 'clipboard' },
      roles: { order: ['dev'] },
    };
    const fs = createMockFs({
      '/project/.octs/config.yaml': toYaml(minimal),
    });

    const config = await loadConfig('/project', fs);
    expect(config.project.type).toBe('single');
    expect(config.project.default_lang).toBe('typescript');
    expect(config.token_budget.max_context_tokens).toBe(4000);
    expect(config.token_budget.max_skill_tokens).toBe(2000);
    expect(config.retrieval.max_results).toBe(5);
  });

  it('throws CONFIG_NOT_FOUND when file missing', async () => {
    const fs = createMockFs({});

    await expect(loadConfig('/project', fs)).rejects.toThrow(OctsError);
    try {
      await loadConfig('/project', fs);
    } catch (e) {
      expect((e as OctsError).code).toBe('CONFIG_NOT_FOUND');
    }
  });

  it('throws CONFIG_INVALID for bad schema', async () => {
    const fs = createMockFs({
      '/project/.octs/config.yaml': toYaml({ version: 'bad' }),
    });

    await expect(loadConfig('/project', fs)).rejects.toThrow(OctsError);
    try {
      await loadConfig('/project', fs);
    } catch (e) {
      expect((e as OctsError).code).toBe('CONFIG_INVALID');
    }
  });

  it('includes field path in validation error', async () => {
    const fs = createMockFs({
      '/project/.octs/config.yaml': toYaml({
        version: 1,
        project: { name: '' },
        token_budget: {},
        retrieval: { engine: 'flexsearch' },
        output: { mode: 'stdout' },
        roles: { order: ['dev'] },
      }),
    });

    try {
      await loadConfig('/project', fs);
    } catch (e) {
      expect((e as OctsError).message).toContain('project');
    }
  });
});

describe('loadManifest', () => {
  it('loads valid manifest', async () => {
    const fs = createMockFs({
      '/project/.octs/manifest.yaml': toYaml({
        project_type: 'single',
        schema_version: 1,
        octs_version: '0.1.0',
      }),
    });

    const manifest = await loadManifest('/project', fs);
    expect(manifest.project_type).toBe('single');
  });

  it('throws MANIFEST_INVALID when missing', async () => {
    const fs = createMockFs({});
    try {
      await loadManifest('/project', fs);
    } catch (e) {
      expect((e as OctsError).code).toBe('MANIFEST_INVALID');
    }
  });
});

describe('loadRole', () => {
  it('loads valid role', async () => {
    const fs = createMockFs({
      '/project/.octs/roles/dev.yaml': toYaml({
        id: 'dev',
        name: 'Developer',
        persona: 'You are a senior software developer.',
      }),
    });

    const role = await loadRole('/project', 'dev', fs);
    expect(role.id).toBe('dev');
    expect(role.persona).toContain('senior');
    expect(role.skill_ids).toEqual([]);
  });

  it('throws ROLE_NOT_FOUND when missing', async () => {
    const fs = createMockFs({});
    try {
      await loadRole('/project', 'missing', fs);
    } catch (e) {
      expect((e as OctsError).code).toBe('ROLE_NOT_FOUND');
    }
  });

  it('throws ROLE_INVALID for bad schema', async () => {
    const fs = createMockFs({
      '/project/.octs/roles/bad.yaml': toYaml({ id: '' }),
    });
    try {
      await loadRole('/project', 'bad', fs);
    } catch (e) {
      expect((e as OctsError).code).toBe('ROLE_INVALID');
    }
  });
});

describe('loadContext', () => {
  it('loads all .md files from context dir', async () => {
    const fs = createMockFs({
      '/project/.octs/context/tech-stack.md': '# Tech Stack\nNode.js',
      '/project/.octs/context/constraints.md': '# Constraints',
      '/project/.octs/context/notes.txt': 'ignored',
    });

    const ctx = await loadContext('/project', fs);
    expect(Object.keys(ctx)).toHaveLength(2);
    expect(ctx['tech-stack.md']).toContain('Node.js');
    expect(ctx['constraints.md']).toContain('Constraints');
  });

  it('returns empty object when context dir missing', async () => {
    const fs = createMockFs({});
    const ctx = await loadContext('/project', fs);
    expect(ctx).toEqual({});
  });
});
