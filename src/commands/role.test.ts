import { describe, it, expect } from 'vitest';
import { addRole, listRoles, removeRole, formatRoleList } from './role.js';
import { initProject } from './init.js';
import { OctsError } from '../core/errors.js';
import type { FileSystem } from '../core/types.js';
import { parse as parseYaml } from 'yaml';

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
    async rm(path: string) {
      delete files[path];
    },
  };
}

async function setup(): Promise<{
  files: Record<string, string>;
  fs: FileSystem;
}> {
  const files: Record<string, string> = {};
  const fs = createMockFs(files);
  await initProject({ projectRoot: '/project', projectName: 'test', fs });
  return { files, fs };
}

describe('addRole', () => {
  it('creates a new role YAML and adds to config order', async () => {
    const { files, fs } = await setup();

    const role = await addRole({
      projectRoot: '/project',
      roleId: 'security',
      name: 'Security Reviewer',
      persona: 'You are a security expert. Review code for vulnerabilities.',
      fs,
    });

    expect(role.id).toBe('security');
    expect(files['/project/.octs/roles/security.yaml']).toContain(
      'Security Reviewer',
    );

    const config = parseYaml(files['/project/.octs/config.yaml']!);
    expect(config.roles.order).toContain('security');
  });

  it('inserts role before a specific role', async () => {
    const { files, fs } = await setup();

    await addRole({
      projectRoot: '/project',
      roleId: 'architect',
      name: 'Architect',
      persona: 'You are a software architect.',
      position: 'before',
      relativeTo: 'dev',
      fs,
    });

    const config = parseYaml(files['/project/.octs/config.yaml']!);
    const order = config.roles.order;
    expect(order.indexOf('architect')).toBeLessThan(order.indexOf('dev'));
  });

  it('inserts role after a specific role', async () => {
    const { files, fs } = await setup();

    await addRole({
      projectRoot: '/project',
      roleId: 'reviewer',
      name: 'Code Reviewer',
      persona: 'You review code.',
      position: 'after',
      relativeTo: 'dev',
      fs,
    });

    const config = parseYaml(files['/project/.octs/config.yaml']!);
    const order = config.roles.order;
    expect(order.indexOf('reviewer')).toBe(order.indexOf('dev') + 1);
  });

  it('throws ROLE_INVALID if role already exists', async () => {
    const { fs } = await setup();

    try {
      await addRole({
        projectRoot: '/project',
        roleId: 'dev',
        name: 'Developer',
        persona: 'Already exists',
        fs,
      });
    } catch (e) {
      expect((e as OctsError).code).toBe('ROLE_INVALID');
    }
  });

  it('validates slug', async () => {
    const { fs } = await setup();

    await expect(
      addRole({
        projectRoot: '/project',
        roleId: '../hack',
        name: 'Hacker',
        persona: 'Bad',
        fs,
      }),
    ).rejects.toThrow(OctsError);
  });
});

describe('listRoles', () => {
  it('lists all roles sorted by config order', async () => {
    const { fs } = await setup();

    const roles = await listRoles('/project', fs);
    expect(roles.length).toBeGreaterThanOrEqual(5);

    const ids = roles.map((r) => r.id);
    expect(ids.indexOf('ba')).toBeLessThan(ids.indexOf('dev'));
    expect(ids.indexOf('dev')).toBeLessThan(ids.indexOf('qc'));
    expect(ids.indexOf('qc')).toBeLessThan(ids.indexOf('devops'));
  });

  it('includes devops role by default', async () => {
    const { fs } = await setup();

    const roles = await listRoles('/project', fs);
    const devops = roles.find((r) => r.id === 'devops');
    expect(devops).toBeDefined();
    expect(devops?.name).toBe('DevOps Engineer');
    expect(devops?.persona).toContain('Kubernetes');
    expect(devops?.persona).toContain('AWS');
  });

  it('returns empty when no roles dir', async () => {
    const fs = createMockFs({});
    const roles = await listRoles('/project', fs);
    expect(roles).toHaveLength(0);
  });
});

describe('removeRole', () => {
  it('removes role file and from config order', async () => {
    const { files, fs } = await setup();

    await removeRole('/project', 'automation', fs);

    expect(files['/project/.octs/roles/automation.yaml']).toBeUndefined();
    const config = parseYaml(files['/project/.octs/config.yaml']!);
    expect(config.roles.order).not.toContain('automation');
  });

  it('throws ROLE_NOT_FOUND for missing role', async () => {
    const { fs } = await setup();

    try {
      await removeRole('/project', 'nonexistent', fs);
    } catch (e) {
      expect((e as OctsError).code).toBe('ROLE_NOT_FOUND');
    }
  });
});

describe('formatRoleList', () => {
  it('formats roles for display', () => {
    const roles = [
      {
        id: 'devops',
        name: 'DevOps Engineer',
        persona: 'You are a DevOps Engineer. Your job is to deploy.',
        skill_ids: [],
        default_mcp_suggested: [],
      },
    ];

    const output = formatRoleList(roles);
    expect(output).toContain('devops');
    expect(output).toContain('DevOps Engineer');
  });

  it('returns message for empty list', () => {
    expect(formatRoleList([])).toContain('No roles');
  });
});
