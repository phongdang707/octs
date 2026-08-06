import { describe, it, expect } from 'vitest';
import {
  listServices,
  addService,
  validateServices,
  formatServiceList,
} from './service.js';
import { OctsError } from '../core/errors.js';
import type { ServiceEntry, FileSystem } from '../core/types.js';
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

const VALID_SERVICES = {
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

describe('listServices', () => {
  it('returns all services from services.yaml', async () => {
    const fs = createMockFs({
      '/project/.octs/services.yaml': toYaml(VALID_SERVICES),
    });

    const result = await listServices('/project', fs);
    expect(result).toHaveLength(2);
    expect(result[0].id).toBe('backend');
    expect(result[1].id).toBe('frontend');
  });

  it('throws when services.yaml missing', async () => {
    const fs = createMockFs({});
    await expect(listServices('/project', fs)).rejects.toThrow(OctsError);
  });
});

describe('formatServiceList', () => {
  it('formats services for display', () => {
    const services: ServiceEntry[] = [
      {
        id: 'backend',
        path: 'backend',
        type: 'backend',
        lang: 'go',
        framework: 'gin',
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
    ];

    const output = formatServiceList(services);
    expect(output).toContain('backend');
    expect(output).toContain('go/gin');
    expect(output).toContain('frontend');
    expect(output).toContain('typescript');
  });

  it('returns message for empty list', () => {
    expect(formatServiceList([])).toBe('No services configured.');
  });
});

describe('addService', () => {
  it('adds a new service entry', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    const entry = await addService({
      projectRoot: '/project',
      serviceId: 'api',
      path: 'services/api',
      lang: 'go',
      type: 'backend',
      description: 'API service',
      framework: 'gin',
      stack: ['postgresql'],
      fs,
    });

    expect(entry.id).toBe('api');
    expect(entry.lang).toBe('go');
    expect(files['/project/.octs/services.yaml']).toBeDefined();
  });

  it('appends to existing services', async () => {
    const files: Record<string, string> = {
      '/project/.octs/services.yaml': toYaml(VALID_SERVICES),
    };
    const fs = createMockFs(files);

    await addService({
      projectRoot: '/project',
      serviceId: 'worker',
      path: 'worker',
      lang: 'python',
      type: 'worker',
      description: 'Background worker',
      fs,
    });

    const updated = files['/project/.octs/services.yaml']!;
    expect(updated).toContain('worker');
  });

  it('rejects duplicate service ID', async () => {
    const fs = createMockFs({
      '/project/.octs/services.yaml': toYaml(VALID_SERVICES),
    });

    await expect(
      addService({
        projectRoot: '/project',
        serviceId: 'backend',
        path: 'backend2',
        lang: 'go',
        type: 'backend',
        description: 'Duplicate',
        fs,
      }),
    ).rejects.toThrow(OctsError);
  });

  it('rejects invalid slug', async () => {
    const fs = createMockFs({});

    await expect(
      addService({
        projectRoot: '/project',
        serviceId: '../escape',
        path: 'escape',
        lang: 'go',
        type: 'backend',
        description: 'Bad',
        fs,
      }),
    ).rejects.toThrow(OctsError);
  });
});

describe('validateServices', () => {
  it('returns valid when paths match gitmodules', async () => {
    const fs = createMockFs({
      '/project/.octs/services.yaml': toYaml(VALID_SERVICES),
      '/project/.gitmodules': `[submodule "backend"]
\tpath = backend
\turl = git@github.com:org/backend.git
[submodule "frontend"]
\tpath = frontend
\turl = git@github.com:org/frontend.git
`,
    });

    const result = await validateServices('/project', fs);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('returns errors when paths mismatch', async () => {
    const fs = createMockFs({
      '/project/.octs/services.yaml': toYaml(VALID_SERVICES),
      '/project/.gitmodules': `[submodule "backend"]
\tpath = backend
\turl = git@github.com:org/backend.git
`,
    });

    const result = await validateServices('/project', fs);
    expect(result.valid).toBe(false);
    expect(result.errors[0]).toContain('frontend');
  });

  it('returns valid when no gitmodules exists', async () => {
    const fs = createMockFs({
      '/project/.octs/services.yaml': toYaml(VALID_SERVICES),
    });

    const result = await validateServices('/project', fs);
    expect(result.valid).toBe(true);
  });
});
