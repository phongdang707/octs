import { describe, it, expect } from 'vitest';
import {
  createSession,
  getSession,
  getOrCreateSession,
  updateRoleStatus,
  saveRoleOutput,
  getRoleOutput,
} from './session-manager.js';
import { OctsError } from './errors.js';
import type { FileSystem } from './types.js';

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

describe('createSession', () => {
  it('creates a session with pending status for all roles', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    const meta = await createSession(
      '/project',
      'login',
      ['ba', 'dev', 'qc'],
      fs,
    );

    expect(meta.feature).toBe('login');
    expect(meta.status).toBe('pending');
    expect(meta.roles['ba']?.status).toBe('pending');
    expect(meta.roles['dev']?.status).toBe('pending');
    expect(meta.roles['qc']?.status).toBe('pending');
    expect(meta.createdAt).toBeTruthy();

    const saved = files['/project/.octs/history/sessions/login/meta.json'];
    expect(saved).toBeTruthy();
    expect(JSON.parse(saved!).feature).toBe('login');
  });

  it('rejects invalid slug', async () => {
    const fs = createMockFs();
    await expect(
      createSession('/project', '../hack', ['dev'], fs),
    ).rejects.toThrow(OctsError);
  });

  it('stores service and lang when provided', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    const meta = await createSession('/project', 'login', ['dev'], fs, {
      service: 'backend',
      lang: 'go',
    });

    expect(meta.service).toBe('backend');
    expect(meta.lang).toBe('go');

    const saved = JSON.parse(
      files['/project/.octs/history/sessions/login/meta.json']!,
    );
    expect(saved.service).toBe('backend');
    expect(saved.lang).toBe('go');
  });

  it('defaults service and lang to null when not provided', async () => {
    const fs = createMockFs();
    const meta = await createSession('/project', 'signup', ['dev'], fs);
    expect(meta.service).toBeNull();
    expect(meta.lang).toBeNull();
  });
});

describe('getSession', () => {
  it('loads an existing session', async () => {
    const meta = {
      feature: 'login',
      service: null,
      lang: null,
      status: 'pending',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      roles: {
        ba: { status: 'pending', output: null, updatedAt: null },
      },
    };
    const fs = createMockFs({
      '/project/.octs/history/sessions/login/meta.json': JSON.stringify(meta),
    });

    const result = await getSession('/project', 'login', fs);
    expect(result.feature).toBe('login');
  });

  it('throws SESSION_NOT_FOUND for missing session', async () => {
    const fs = createMockFs();
    try {
      await getSession('/project', 'nonexistent', fs);
    } catch (e) {
      expect((e as OctsError).code).toBe('SESSION_NOT_FOUND');
    }
  });
});

describe('getOrCreateSession', () => {
  it('returns existing session if found', async () => {
    const meta = {
      feature: 'login',
      service: null,
      lang: null,
      status: 'in_progress',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      roles: {
        dev: { status: 'in_progress', output: null, updatedAt: null },
      },
    };
    const fs = createMockFs({
      '/project/.octs/history/sessions/login/meta.json': JSON.stringify(meta),
    });

    const result = await getOrCreateSession('/project', 'login', ['dev'], fs);
    expect(result.status).toBe('in_progress');
  });

  it('creates new session if not found', async () => {
    const fs = createMockFs();
    const result = await getOrCreateSession(
      '/project',
      'signup',
      ['ba', 'dev'],
      fs,
    );
    expect(result.feature).toBe('signup');
    expect(result.status).toBe('pending');
  });
});

describe('updateRoleStatus', () => {
  async function setupSession(fs: ReturnType<typeof createMockFs>) {
    await createSession('/project', 'login', ['ba', 'dev', 'qc'], fs);
  }

  it('transitions role from pending to in_progress', async () => {
    const fs = createMockFs();
    await setupSession(fs);

    const updated = await updateRoleStatus(
      '/project',
      'login',
      'ba',
      'in_progress',
      null,
      fs,
    );
    expect(updated.roles['ba']?.status).toBe('in_progress');
    expect(updated.status).toBe('in_progress');
  });

  it('transitions role from in_progress to done', async () => {
    const fs = createMockFs();
    await setupSession(fs);

    await updateRoleStatus('/project', 'login', 'ba', 'in_progress', null, fs);
    const updated = await updateRoleStatus(
      '/project',
      'login',
      'ba',
      'done',
      'BA output',
      fs,
    );
    expect(updated.roles['ba']?.status).toBe('done');
    expect(updated.roles['ba']?.output).toBe('BA output');
  });

  it('rejects invalid status transition', async () => {
    const fs = createMockFs();
    await setupSession(fs);

    await expect(
      updateRoleStatus('/project', 'login', 'ba', 'done', null, fs),
    ).rejects.toThrow(OctsError);
  });

  it('throws ROLE_NOT_FOUND for missing role', async () => {
    const fs = createMockFs();
    await setupSession(fs);

    try {
      await updateRoleStatus(
        '/project',
        'login',
        'missing',
        'in_progress',
        null,
        fs,
      );
    } catch (e) {
      expect((e as OctsError).code).toBe('ROLE_NOT_FOUND');
    }
  });

  it('session status becomes done when all roles done', async () => {
    const fs = createMockFs();
    await createSession('/project', 'feat', ['dev'], fs);
    await updateRoleStatus('/project', 'feat', 'dev', 'in_progress', null, fs);
    const result = await updateRoleStatus(
      '/project',
      'feat',
      'dev',
      'done',
      'output',
      fs,
    );
    expect(result.status).toBe('done');
  });

  it('session status becomes failed when any role fails', async () => {
    const fs = createMockFs();
    await createSession('/project', 'feat', ['ba', 'dev'], fs);
    await updateRoleStatus('/project', 'feat', 'ba', 'in_progress', null, fs);
    const result = await updateRoleStatus(
      '/project',
      'feat',
      'ba',
      'failed',
      null,
      fs,
    );
    expect(result.status).toBe('failed');
  });

  it('reads back correctly after write', async () => {
    const fs = createMockFs();
    await createSession('/project', 'login', ['dev'], fs);
    await updateRoleStatus('/project', 'login', 'dev', 'in_progress', null, fs);
    await updateRoleStatus('/project', 'login', 'dev', 'done', 'result', fs);

    const reloaded = await getSession('/project', 'login', fs);
    expect(reloaded.roles['dev']?.status).toBe('done');
    expect(reloaded.roles['dev']?.output).toBe('result');
  });
});

describe('saveRoleOutput / getRoleOutput', () => {
  it('saves and reads role output', async () => {
    const fs = createMockFs();
    await createSession('/project', 'login', ['ba'], fs);

    await saveRoleOutput(
      '/project',
      'login',
      'ba',
      '# BA Analysis\nLogin spec.',
      fs,
    );
    const content = await getRoleOutput('/project', 'login', 'ba', fs);
    expect(content).toContain('BA Analysis');
  });

  it('returns null for missing output', async () => {
    const fs = createMockFs();
    const content = await getRoleOutput('/project', 'login', 'ba', fs);
    expect(content).toBeNull();
  });
});
