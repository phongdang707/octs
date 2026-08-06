import { describe, it, expect, vi } from 'vitest';
import { initProject } from '../../src/commands/init.js';
import { runRole } from '../../src/commands/run.js';
import { getSession } from '../../src/core/session-manager.js';
import type { FileSystem } from '../../src/core/types.js';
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

function addBuiltInSkills(files: Record<string, string>): void {
  const goConventions = {
    id: 'go-conventions',
    name: 'Go Conventions',
    description: 'Go coding standards',
    triggers: ['go', 'golang', 'coding standards', 'conventions'],
    file_patterns: [],
    applicable_roles: ['dev', 'qc'],
    token_estimate: 600,
    lang: 'go',
  };
  files['/builtin/go/go-conventions/skill.yaml'] = toYaml(goConventions);
  files['/builtin/go/go-conventions/prompt.md'] =
    '# Go Conventions\nUse gofmt. Return errors.';

  const tsConventions = {
    id: 'ts-conventions',
    name: 'TypeScript Conventions',
    description: 'TS coding standards',
    triggers: ['typescript', 'ts', 'coding standards', 'conventions'],
    file_patterns: [],
    applicable_roles: ['dev', 'qc'],
    token_estimate: 600,
    lang: 'typescript',
  };
  files['/builtin/typescript/ts-conventions/skill.yaml'] =
    toYaml(tsConventions);
  files['/builtin/typescript/ts-conventions/prompt.md'] =
    '# TS Conventions\nUse strict mode.';

  const apiDesign = {
    id: 'api-design-rest',
    name: 'REST API Design',
    description: 'REST API patterns',
    triggers: ['api', 'rest', 'endpoint'],
    file_patterns: [],
    applicable_roles: ['dev', 'ba'],
    token_estimate: 500,
    lang: null,
  };
  files['/builtin/typescript/api-design-rest/skill.yaml'] = toYaml(apiDesign);
  files['/builtin/typescript/api-design-rest/prompt.md'] =
    '# REST API\nUse proper HTTP methods.';

  const pythonConventions = {
    id: 'python-conventions',
    name: 'Python Conventions',
    description: 'Python coding standards',
    triggers: ['python', 'py', 'coding standards', 'conventions'],
    file_patterns: [],
    applicable_roles: ['dev', 'qc'],
    token_estimate: 600,
    lang: 'python',
  };
  files['/builtin/python/python-conventions/skill.yaml'] =
    toYaml(pythonConventions);
  files['/builtin/python/python-conventions/prompt.md'] =
    '# Python Conventions\nFollow PEP 8.';
}

function addServicesYaml(files: Record<string, string>): void {
  const services = {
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
        framework: 'nextjs',
        stack: ['react'],
        description: 'Frontend web application',
      },
    ],
  };
  files['/project/.octs/services.yaml'] = toYaml(services);
}

describe('Integration: multi-service run', () => {
  it('loads Go skills when running with --service=backend', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    await initProject({
      projectRoot: '/project',
      projectName: 'multi-app',
      fs,
    });
    addServicesYaml(files);
    addBuiltInSkills(files);

    const prompt = await runRole({
      projectRoot: '/project',
      feature: 'api-conventions-review',
      roleId: 'dev',
      builtInSkillsDir: '/builtin',
      fs: createMockFs(files),
      writeToStdout: vi.fn(),
      service: 'backend',
    });

    expect(prompt).toContain('## Service Context');
    expect(prompt).toContain('**Service:** backend');
    expect(prompt).toContain('**Language:** go');
    expect(prompt).toContain('**Framework:** gin');
    expect(prompt).toContain('Go Conventions');
    expect(prompt).toContain('gofmt');
    expect(prompt).not.toContain('TS Conventions');
  });

  it('loads TypeScript skills when running with --service=frontend', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    await initProject({
      projectRoot: '/project',
      projectName: 'multi-app',
      fs,
    });
    addServicesYaml(files);
    addBuiltInSkills(files);

    const prompt = await runRole({
      projectRoot: '/project',
      feature: 'coding-conventions-setup',
      roleId: 'dev',
      builtInSkillsDir: '/builtin',
      fs: createMockFs(files),
      writeToStdout: vi.fn(),
      service: 'frontend',
    });

    expect(prompt).toContain('**Language:** typescript');
    expect(prompt).toContain('TS Conventions');
    expect(prompt).not.toContain('Go Conventions');
  });

  it('includes language-agnostic skills regardless of service', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    await initProject({
      projectRoot: '/project',
      projectName: 'multi-app',
      fs,
    });
    addServicesYaml(files);
    addBuiltInSkills(files);

    const prompt = await runRole({
      projectRoot: '/project',
      feature: 'api-endpoint-design',
      roleId: 'dev',
      builtInSkillsDir: '/builtin',
      fs: createMockFs(files),
      writeToStdout: vi.fn(),
      service: 'backend',
    });

    expect(prompt).toContain('REST API');
    expect(prompt).toContain('HTTP methods');
  });

  it('applies --lang override over service lang', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    await initProject({
      projectRoot: '/project',
      projectName: 'multi-app',
      fs,
    });
    addServicesYaml(files);
    addBuiltInSkills(files);

    const prompt = await runRole({
      projectRoot: '/project',
      feature: 'coding-conventions-review',
      roleId: 'dev',
      builtInSkillsDir: '/builtin',
      fs: createMockFs(files),
      writeToStdout: vi.fn(),
      service: 'backend',
      lang: 'python',
    });

    expect(prompt).toContain('Python Conventions');
    expect(prompt).not.toContain('Go Conventions');
  });

  it('stores service and lang in session meta', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    await initProject({
      projectRoot: '/project',
      projectName: 'multi-app',
      fs,
    });
    addServicesYaml(files);
    addBuiltInSkills(files);

    const freshFs = createMockFs(files);
    await runRole({
      projectRoot: '/project',
      feature: 'login-feature',
      roleId: 'dev',
      builtInSkillsDir: '/builtin',
      fs: freshFs,
      writeToStdout: vi.fn(),
      service: 'backend',
    });

    const session = await getSession('/project', 'login-feature', freshFs);
    expect(session.service).toBe('backend');
    expect(session.lang).toBe('go');
  });

  it('works without --service (backward compat)', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    await initProject({
      projectRoot: '/project',
      projectName: 'multi-app',
      fs,
    });
    addBuiltInSkills(files);

    const prompt = await runRole({
      projectRoot: '/project',
      feature: 'coding-conventions',
      roleId: 'dev',
      builtInSkillsDir: '/builtin',
      fs: createMockFs(files),
      writeToStdout: vi.fn(),
    });

    expect(prompt).not.toContain('## Service Context');
    expect(prompt).toContain('Go Conventions');
    expect(prompt).toContain('TS Conventions');
  });
});
