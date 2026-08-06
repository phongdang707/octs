import { describe, it, expect } from 'vitest';
import { saveOutput } from './save.js';
import { initProject } from './init.js';
import { getSession, getRoleOutput } from '../core/session-manager.js';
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

describe('saveOutput', () => {
  async function setup(): Promise<{
    files: Record<string, string>;
    fs: FileSystem;
  }> {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);
    await initProject({ projectRoot: '/project', projectName: 'test', fs });
    return { files, fs };
  }

  it('saves output and marks role as done', async () => {
    const { fs } = await setup();

    await saveOutput({
      projectRoot: '/project',
      feature: 'login',
      roleId: 'ba',
      output: '# Login Spec\nUser enters credentials.',
      fs,
    });

    const session = await getSession('/project', 'login', fs);
    expect(session.roles['ba']?.status).toBe('done');
    expect(session.roles['ba']?.output).toContain('Login Spec');

    const mdContent = await getRoleOutput('/project', 'login', 'ba', fs);
    expect(mdContent).toContain('Login Spec');
  });

  it('throws SESSION_INVALID for empty output', async () => {
    const { fs } = await setup();

    try {
      await saveOutput({
        projectRoot: '/project',
        feature: 'login',
        roleId: 'ba',
        output: '',
        fs,
      });
    } catch (e) {
      expect((e as OctsError).code).toBe('SESSION_INVALID');
    }
  });

  it('throws ROLE_NOT_FOUND for unknown role', async () => {
    const { fs } = await setup();

    try {
      await saveOutput({
        projectRoot: '/project',
        feature: 'login',
        roleId: 'unknown',
        output: 'some output',
        fs,
      });
    } catch (e) {
      expect((e as OctsError).code).toBe('ROLE_NOT_FOUND');
    }
  });

  it('creates session if not exists', async () => {
    const { fs } = await setup();

    await saveOutput({
      projectRoot: '/project',
      feature: 'new-feature',
      roleId: 'ba',
      output: 'Analysis complete.',
      fs,
    });

    const session = await getSession('/project', 'new-feature', fs);
    expect(session.feature).toBe('new-feature');
    expect(session.roles['ba']?.status).toBe('done');
  });
});
