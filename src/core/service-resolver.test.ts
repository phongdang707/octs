import { describe, it, expect } from 'vitest';
import {
  loadServices,
  resolveServiceContext,
  resolveLang,
  parseGitmodules,
  validateGitmodules,
} from './service-resolver.js';
import { OctsError } from './errors.js';
import type { FileSystem, ServicesFile } from './types.js';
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

const VALID_SERVICES = {
  services: [
    {
      id: 'backend',
      path: 'backend',
      type: 'backend',
      lang: 'go',
      framework: 'gin',
      stack: ['postgresql', 'redis'],
      description: 'Backend API service',
    },
    {
      id: 'frontend',
      path: 'frontend',
      type: 'frontend',
      lang: 'typescript',
      stack: ['react'],
      description: 'Frontend web app',
    },
  ],
};

describe('loadServices', () => {
  it('loads and validates a valid services file', async () => {
    const fs = createMockFs({
      '/project/.octs/services.yaml': toYaml(VALID_SERVICES),
    });

    const result = await loadServices('/project', fs);
    expect(result.services).toHaveLength(2);
    expect(result.services[0].id).toBe('backend');
    expect(result.services[1].lang).toBe('typescript');
  });

  it('throws SERVICE_NOT_FOUND when file missing', async () => {
    const fs = createMockFs({});
    try {
      await loadServices('/project', fs);
      expect.fail('should throw');
    } catch (e) {
      expect((e as OctsError).code).toBe('SERVICE_NOT_FOUND');
    }
  });

  it('throws SERVICE_INVALID for bad schema', async () => {
    const fs = createMockFs({
      '/project/.octs/services.yaml': toYaml({ services: [{ id: '' }] }),
    });
    try {
      await loadServices('/project', fs);
      expect.fail('should throw');
    } catch (e) {
      expect((e as OctsError).code).toBe('SERVICE_INVALID');
    }
  });

  it('applies defaults for optional fields', async () => {
    const services = {
      services: [
        {
          id: 'api',
          path: 'api',
          type: 'backend',
          lang: 'go',
          description: 'API service',
        },
      ],
    };
    const fs = createMockFs({
      '/project/.octs/services.yaml': toYaml(services),
    });

    const result = await loadServices('/project', fs);
    expect(result.services[0].stack).toEqual([]);
    expect(result.services[0].framework).toBeUndefined();
  });
});

describe('resolveServiceContext', () => {
  const services: ServicesFile = {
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
        stack: [],
        description: 'Frontend app',
      },
    ],
  };

  it('resolves existing service by ID', () => {
    const ctx = resolveServiceContext(services, 'backend');
    expect(ctx.id).toBe('backend');
    expect(ctx.lang).toBe('go');
    expect(ctx.framework).toBe('gin');
    expect(ctx.stack).toEqual(['postgresql']);
    expect(ctx.description).toBe('Backend API');
  });

  it('resolves service without framework', () => {
    const ctx = resolveServiceContext(services, 'frontend');
    expect(ctx.framework).toBeNull();
  });

  it('throws SERVICE_NOT_FOUND for unknown ID', () => {
    expect(() => resolveServiceContext(services, 'unknown')).toThrow(OctsError);
    try {
      resolveServiceContext(services, 'unknown');
    } catch (e) {
      expect((e as OctsError).code).toBe('SERVICE_NOT_FOUND');
    }
  });

  it('rejects invalid slug', () => {
    expect(() => resolveServiceContext(services, '../escape')).toThrow(
      OctsError,
    );
    try {
      resolveServiceContext(services, '../escape');
    } catch (e) {
      expect((e as OctsError).code).toBe('PATH_TRAVERSAL');
    }
  });
});

describe('resolveLang', () => {
  it('uses taskOverride when provided', () => {
    expect(
      resolveLang({
        taskOverride: 'python',
        serviceLang: 'go',
        platformDefault: 'typescript',
      }),
    ).toBe('python');
  });

  it('falls back to serviceLang when no taskOverride', () => {
    expect(
      resolveLang({
        taskOverride: null,
        serviceLang: 'go',
        platformDefault: 'typescript',
      }),
    ).toBe('go');
  });

  it('falls back to platformDefault when no serviceLang', () => {
    expect(
      resolveLang({
        taskOverride: null,
        serviceLang: null,
        platformDefault: 'java',
      }),
    ).toBe('java');
  });

  it('falls back to typescript when all null', () => {
    expect(
      resolveLang({
        taskOverride: null,
        serviceLang: null,
        platformDefault: null,
      }),
    ).toBe('typescript');
  });
});

describe('parseGitmodules', () => {
  it('extracts paths from .gitmodules content', () => {
    const content = `[submodule "backend"]
\tpath = backend
\turl = git@github.com:org/backend.git
[submodule "frontend"]
\tpath = frontend
\turl = git@github.com:org/frontend.git
`;
    expect(parseGitmodules(content)).toEqual(['backend', 'frontend']);
  });

  it('handles empty content', () => {
    expect(parseGitmodules('')).toEqual([]);
  });

  it('handles paths with nested directories', () => {
    const content = `[submodule "services/api"]
\tpath = services/api
\turl = git@github.com:org/api.git
`;
    expect(parseGitmodules(content)).toEqual(['services/api']);
  });
});

describe('validateGitmodules', () => {
  it('passes when all service paths match gitmodules', async () => {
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
      '/project/.gitmodules': `[submodule "backend"]
\tpath = backend
\turl = git@github.com:org/backend.git
[submodule "frontend"]
\tpath = frontend
\turl = git@github.com:org/frontend.git
`,
    });

    await expect(
      validateGitmodules('/project', services, fs),
    ).resolves.toBeUndefined();
  });

  it('throws GITMODULE_MISMATCH when paths do not match', async () => {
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
          id: 'worker',
          path: 'worker',
          type: 'worker',
          lang: 'python',
          stack: [],
          description: 'Worker',
        },
      ],
    };
    const fs = createMockFs({
      '/project/.gitmodules': `[submodule "backend"]
\tpath = backend
\turl = git@github.com:org/backend.git
`,
    });

    try {
      await validateGitmodules('/project', services, fs);
      expect.fail('should throw');
    } catch (e) {
      expect((e as OctsError).code).toBe('GITMODULE_MISMATCH');
      expect((e as OctsError).message).toContain('worker');
    }
  });

  it('skips silently when .gitmodules does not exist', async () => {
    const services: ServicesFile = {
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
    const fs = createMockFs({});

    await expect(
      validateGitmodules('/project', services, fs),
    ).resolves.toBeUndefined();
  });
});
