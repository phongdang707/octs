import { describe, it, expect, vi } from 'vitest';
import { runRole } from './run.js';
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

async function setupProject(files: Record<string, string>): Promise<void> {
  const fs = createMockFs(files);
  await initProject({ projectRoot: '/project', projectName: 'test', fs });
}

describe('runRole', () => {
  it('generates prompt with persona and context', async () => {
    const files: Record<string, string> = {};
    await setupProject(files);
    const fs = createMockFs(files);

    const stdout = vi.fn();
    const prompt = await runRole({
      projectRoot: '/project',
      feature: 'login',
      roleId: 'ba',
      builtInSkillsDir: '/nonexistent',
      fs,
      writeToStdout: stdout,
    });

    expect(prompt).toContain('Business Analyst');
    expect(prompt).toContain('login');
    expect(stdout).toHaveBeenCalledWith(prompt);
  });

  it('creates session when running', async () => {
    const files: Record<string, string> = {};
    await setupProject(files);
    const fs = createMockFs(files);

    await runRole({
      projectRoot: '/project',
      feature: 'signup',
      roleId: 'ba',
      builtInSkillsDir: '/nonexistent',
      fs,
      writeToStdout: vi.fn(),
    });

    const meta = files['/project/.octs/history/sessions/signup/meta.json'];
    expect(meta).toBeDefined();
    const parsed = JSON.parse(meta!);
    expect(parsed.roles.ba.status).toBe('in_progress');
  });

  it('includes skill content when keywords match', async () => {
    const files: Record<string, string> = {};
    await setupProject(files);

    const skill = {
      id: 'api-skill',
      name: 'API Skill',
      description: 'API patterns',
      triggers: ['api'],
      file_patterns: [],
      applicable_roles: ['dev'],
      token_estimate: 300,
      lang: null,
    };
    files['/builtin/typescript/api-skill/skill.yaml'] = toYaml(skill);
    files['/builtin/typescript/api-skill/prompt.md'] =
      '# API Best Practices\nUse REST.';

    const fs = createMockFs(files);
    const prompt = await runRole({
      projectRoot: '/project',
      feature: 'api-endpoint',
      roleId: 'dev',
      builtInSkillsDir: '/builtin',
      fs,
      writeToStdout: vi.fn(),
    });

    expect(prompt).toContain('API Best Practices');
  });
});
