import { describe, it, expect } from 'vitest';
import {
  loadConfig,
  loadManifest,
  loadRole,
  loadContext,
  loadServices,
  loadMcpServers,
  loadMcpMappings,
  detectMcpSecrets,
  loadWorkflow,
  listWorkflows,
} from './config-loader.js';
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
        .filter(
          (f) => f.startsWith(prefix) && !f.slice(prefix.length).includes('/'),
        )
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

describe('loadServices', () => {
  it('loads valid services file', async () => {
    const services = {
      services: [
        {
          id: 'backend',
          path: 'backend',
          type: 'backend',
          lang: 'go',
          framework: 'gin',
          stack: ['postgresql'],
          description: 'Backend API',
        },
        {
          id: 'frontend',
          path: 'frontend',
          type: 'frontend',
          lang: 'typescript',
          stack: ['react'],
          description: 'Frontend app',
        },
      ],
    };
    const fs = createMockFs({
      '/project/.octs/services.yaml': toYaml(services),
    });

    const result = await loadServices('/project', fs);
    expect(result.services).toHaveLength(2);
    expect(result.services[0].id).toBe('backend');
  });

  it('throws SERVICE_NOT_FOUND when missing', async () => {
    const fs = createMockFs({});
    try {
      await loadServices('/project', fs);
    } catch (e) {
      expect((e as OctsError).code).toBe('SERVICE_NOT_FOUND');
    }
  });

  it('throws SERVICE_INVALID for bad schema', async () => {
    const fs = createMockFs({
      '/project/.octs/services.yaml': toYaml({ services: [] }),
    });
    try {
      await loadServices('/project', fs);
    } catch (e) {
      expect((e as OctsError).code).toBe('SERVICE_INVALID');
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

describe('loadMcpServers', () => {
  it('loads valid servers file', async () => {
    const servers = {
      servers: [
        {
          id: 'github',
          type: 'builtin',
          command: 'npx',
          args: ['-y', '@mcp/server-github'],
          env: {},
          description: 'GitHub MCP server',
        },
      ],
    };
    const fs = createMockFs({
      '/project/.octs/mcp/servers.yaml': toYaml(servers),
    });

    const result = await loadMcpServers('/project', fs);
    expect(result.servers).toHaveLength(1);
    expect(result.servers[0].id).toBe('github');
  });

  it('returns empty servers when file missing', async () => {
    const fs = createMockFs({});
    const result = await loadMcpServers('/project', fs);
    expect(result.servers).toEqual([]);
  });

  it('throws MCP_INVALID for bad schema', async () => {
    const fs = createMockFs({
      '/project/.octs/mcp/servers.yaml': toYaml({ servers: [{ id: '' }] }),
    });
    try {
      await loadMcpServers('/project', fs);
    } catch (e) {
      expect((e as OctsError).code).toBe('MCP_INVALID');
    }
  });
});

describe('loadMcpMappings', () => {
  it('loads valid mappings file', async () => {
    const mappings = {
      mappings: {
        dev: { suggested: ['github', 'filesystem'] },
        devops: { suggested: ['github'] },
      },
    };
    const fs = createMockFs({
      '/project/.octs/mcp/mappings.yaml': toYaml(mappings),
    });

    const result = await loadMcpMappings('/project', fs);
    expect(result.mappings['dev']!.suggested).toContain('github');
  });

  it('returns empty mappings when file missing', async () => {
    const fs = createMockFs({});
    const result = await loadMcpMappings('/project', fs);
    expect(result.mappings).toEqual({});
  });
});

describe('detectMcpSecrets', () => {
  it('detects GitHub PAT', () => {
    const servers = {
      servers: [
        {
          id: 'gh',
          type: 'builtin' as const,
          command: 'npx',
          args: [],
          env: { TOKEN: 'ghp_abc123' },
          description: 'GH',
        },
      ],
    };
    const warnings = detectMcpSecrets(servers);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('secret');
  });

  it('detects OpenAI key', () => {
    const servers = {
      servers: [
        {
          id: 'ai',
          type: 'custom' as const,
          command: 'node',
          args: [],
          env: { KEY: 'sk-abc123' },
          description: 'AI',
        },
      ],
    };
    expect(detectMcpSecrets(servers)).toHaveLength(1);
  });

  it('detects AWS key', () => {
    const servers = {
      servers: [
        {
          id: 'aws',
          type: 'custom' as const,
          command: 'node',
          args: [],
          env: { KEY: 'AKIAIOSFODNN7EXAMPLE' },
          description: 'AWS',
        },
      ],
    };
    expect(detectMcpSecrets(servers)).toHaveLength(1);
  });

  it('returns no warnings for safe values', () => {
    const servers = {
      servers: [
        {
          id: 'safe',
          type: 'builtin' as const,
          command: 'npx',
          args: [],
          env: { PATH: '/usr/bin' },
          description: 'Safe',
        },
      ],
    };
    expect(detectMcpSecrets(servers)).toHaveLength(0);
  });

  it('detects multiple secrets in one server', () => {
    const servers = {
      servers: [
        {
          id: 'multi',
          type: 'custom' as const,
          command: 'node',
          args: [],
          env: { GH: 'ghp_abc123', OPENAI: 'sk-abc123' },
          description: 'Multi',
        },
      ],
    };
    expect(detectMcpSecrets(servers)).toHaveLength(2);
  });
});

describe('loadWorkflow', () => {
  it('loads a valid workflow', async () => {
    const workflow = {
      name: 'bugfix',
      steps: [
        { role: 'dev', needs: null },
        { role: 'qc', needs: 'dev' },
      ],
    };
    const fs = createMockFs({
      '/project/.octs/workflows/bugfix.yaml': toYaml(workflow),
    });

    const result = await loadWorkflow('/project', 'bugfix', fs);
    expect(result.name).toBe('bugfix');
    expect(result.steps).toHaveLength(2);
  });

  it('throws WORKFLOW_INVALID when file missing', async () => {
    const fs = createMockFs({});
    try {
      await loadWorkflow('/project', 'missing', fs);
      expect.fail('should throw');
    } catch (e) {
      expect((e as OctsError).code).toBe('WORKFLOW_INVALID');
    }
  });

  it('throws WORKFLOW_INVALID for bad schema', async () => {
    const fs = createMockFs({
      '/project/.octs/workflows/bad.yaml': toYaml({ name: 'bad', steps: [] }),
    });
    try {
      await loadWorkflow('/project', 'bad', fs);
      expect.fail('should throw');
    } catch (e) {
      expect((e as OctsError).code).toBe('WORKFLOW_INVALID');
    }
  });

  it('rejects path traversal in name', async () => {
    const fs = createMockFs({});
    try {
      await loadWorkflow('/project', '../../etc/passwd', fs);
      expect.fail('should throw');
    } catch (e) {
      expect((e as OctsError).code).toBe('PATH_TRAVERSAL');
    }
  });
});

describe('listWorkflows', () => {
  it('returns empty array when dir missing', async () => {
    const fs = createMockFs({});
    const result = await listWorkflows('/project', fs);
    expect(result).toEqual([]);
  });

  it('lists valid workflows and skips invalid', async () => {
    const fs = createMockFs({
      '/project/.octs/workflows/bugfix.yaml': toYaml({
        name: 'bugfix',
        steps: [{ role: 'dev', needs: null }],
      }),
      '/project/.octs/workflows/refactor.yaml': toYaml({
        name: 'refactor',
        steps: [
          { role: 'ba', needs: null },
          { role: 'dev', needs: 'ba' },
        ],
      }),
      '/project/.octs/workflows/bad.yaml': toYaml({ name: 'bad', steps: [] }),
      '/project/.octs/workflows/readme.md': 'ignore me',
    });

    const result = await listWorkflows('/project', fs);
    expect(result).toHaveLength(2);
    expect(result.map((w) => w.name).sort()).toEqual(['bugfix', 'refactor']);
  });
});
