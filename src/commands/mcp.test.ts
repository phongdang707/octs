import { describe, it, expect } from 'vitest';
import { listMcpServers, formatMcpList, addMcpServer } from './mcp.js';
import { OctsError } from '../core/errors.js';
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
    async readdir() {
      return [];
    },
    async stat(path: string) {
      return {
        isFile: () => path in files,
        isDirectory: () => false,
      };
    },
    async exists(path: string) {
      return path in files;
    },
    async rm() {},
  };
}

const SERVERS_YAML = toYaml({
  servers: [
    {
      id: 'github',
      type: 'builtin',
      command: 'npx',
      args: ['-y', '@modelcontextprotocol/server-github'],
      env: { GITHUB_TOKEN: '${GITHUB_TOKEN}' },
      description: 'GitHub MCP server',
    },
    {
      id: 'filesystem',
      type: 'builtin',
      command: 'npx',
      args: ['-y', '@modelcontextprotocol/server-filesystem'],
      env: {},
      description: 'Filesystem MCP server',
    },
  ],
});

describe('listMcpServers', () => {
  it('returns empty list when no servers configured', async () => {
    const fs = createMockFs({});
    const servers = await listMcpServers('/project', fs);
    expect(servers).toEqual([]);
  });

  it('lists configured servers', async () => {
    const fs = createMockFs({
      '/project/.octs/mcp/servers.yaml': SERVERS_YAML,
    });

    const servers = await listMcpServers('/project', fs);
    expect(servers).toHaveLength(2);
    expect(servers[0].id).toBe('github');
    expect(servers[1].id).toBe('filesystem');
  });

  it('includes secret warnings', async () => {
    const serversWithSecret = toYaml({
      servers: [
        {
          id: 'github',
          type: 'builtin',
          command: 'npx',
          args: [],
          env: { TOKEN: 'ghp_abc123456789' },
          description: 'GitHub',
        },
      ],
    });
    const fs = createMockFs({
      '/project/.octs/mcp/servers.yaml': serversWithSecret,
    });

    const servers = await listMcpServers('/project', fs);
    expect(servers[0].warnings).toHaveLength(1);
    expect(servers[0].warnings[0]).toContain('secret');
  });
});

describe('formatMcpList', () => {
  it('formats servers for display', () => {
    const output = formatMcpList([
      {
        id: 'github',
        type: 'builtin',
        command: 'npx',
        description: 'GitHub MCP',
        warnings: [],
      },
      {
        id: 'fs',
        type: 'custom',
        command: 'node',
        description: 'FS MCP',
        warnings: [],
      },
    ]);
    expect(output).toContain('github (builtin)');
    expect(output).toContain('fs (custom)');
  });

  it('shows warnings', () => {
    const output = formatMcpList([
      {
        id: 'gh',
        type: 'builtin',
        command: 'npx',
        description: 'GH',
        warnings: ['secret detected'],
      },
    ]);
    expect(output).toContain('⚠');
  });

  it('returns message when empty', () => {
    expect(formatMcpList([])).toBe('No MCP servers configured.');
  });
});

describe('addMcpServer', () => {
  it('adds a new server to servers.yaml', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    const entry = await addMcpServer({
      projectRoot: '/project',
      serverId: 'postgres',
      type: 'custom',
      command: 'npx',
      description: 'PostgreSQL MCP server',
      args: ['-y', '@mcp/server-postgres'],
      fs,
    });

    expect(entry.id).toBe('postgres');
    expect(files['/project/.octs/mcp/servers.yaml']).toContain('postgres');
  });

  it('throws MCP_INVALID when server already exists', async () => {
    const files: Record<string, string> = {
      '/project/.octs/mcp/servers.yaml': SERVERS_YAML,
    };
    const fs = createMockFs(files);

    try {
      await addMcpServer({
        projectRoot: '/project',
        serverId: 'github',
        type: 'builtin',
        command: 'npx',
        description: 'Duplicate',
        fs,
      });
      expect.fail('should throw');
    } catch (e) {
      expect((e as OctsError).code).toBe('MCP_INVALID');
    }
  });

  it('appends to existing servers', async () => {
    const files: Record<string, string> = {
      '/project/.octs/mcp/servers.yaml': SERVERS_YAML,
    };
    const fs = createMockFs(files);

    await addMcpServer({
      projectRoot: '/project',
      serverId: 'slack',
      type: 'custom',
      command: 'node',
      description: 'Slack MCP',
      fs,
    });

    const updated = files['/project/.octs/mcp/servers.yaml']!;
    expect(updated).toContain('github');
    expect(updated).toContain('slack');
  });
});
