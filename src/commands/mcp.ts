import { loadMcpServers, detectMcpSecrets } from '../core/config-loader.js';
import { OctsError } from '../core/errors.js';
import { sanitizeSlug } from '../core/sanitize.js';
import type { McpServersFile, FileSystem } from '../core/types.js';
import { stringify as toYaml } from 'yaml';
import { join } from 'path';
import { execFile } from 'child_process';

const OCTS_DIR = '.octs';

interface McpServerInfo {
  id: string;
  type: string;
  command: string;
  description: string;
  warnings: string[];
}

/**
 * Lists all configured MCP servers with secret warnings.
 */
export async function listMcpServers(
  projectRoot: string,
  fs: FileSystem,
): Promise<McpServerInfo[]> {
  const servers = await loadMcpServers(projectRoot, fs);
  const warnings = detectMcpSecrets(servers);

  return servers.servers.map((s) => ({
    id: s.id,
    type: s.type,
    command: s.command,
    description: s.description,
    warnings: warnings.filter((w) => w.includes(`"${s.id}"`)),
  }));
}

/**
 * Formats MCP server list for display.
 */
export function formatMcpList(servers: McpServerInfo[]): string {
  if (servers.length === 0) return 'No MCP servers configured.';

  const lines: string[] = [];
  for (const s of servers) {
    lines.push(`  ${s.id} (${s.type}) — ${s.description}`);
    for (const w of s.warnings) {
      lines.push(`    ⚠ ${w}`);
    }
  }
  return lines.join('\n');
}

interface AddMcpOptions {
  projectRoot: string;
  serverId: string;
  type: 'builtin' | 'custom';
  command: string;
  description: string;
  args?: string[];
  env?: Record<string, string>;
  fs: FileSystem;
}

/**
 * Adds a new MCP server to `.octs/mcp/servers.yaml`.
 */
export async function addMcpServer(
  options: AddMcpOptions,
): Promise<McpServersFile['servers'][number]> {
  const { projectRoot, fs } = options;
  const slug = sanitizeSlug(options.serverId);

  const existing = await loadMcpServers(projectRoot, fs);

  if (existing.servers.some((s) => s.id === slug)) {
    throw new OctsError('MCP_INVALID', `MCP server "${slug}" already exists.`);
  }

  const entry = {
    id: slug,
    type: options.type,
    command: options.command,
    args: options.args ?? [],
    env: options.env ?? {},
    description: options.description,
  };

  existing.servers.push(entry);

  const serversPath = join(projectRoot, OCTS_DIR, 'mcp', 'servers.yaml');
  await fs.writeFile(serversPath, toYaml(existing));

  return entry;
}

interface TestMcpResult {
  serverId: string;
  success: boolean;
  output: string;
}

/**
 * Tests an MCP server by running its command with `--help` flag.
 * Uses `execFile` (not `exec`) per security constraint.
 */
export async function testMcpServer(
  projectRoot: string,
  serverId: string,
  fs: FileSystem,
): Promise<TestMcpResult> {
  const slug = sanitizeSlug(serverId);
  const servers = await loadMcpServers(projectRoot, fs);
  const server = servers.servers.find((s) => s.id === slug);

  if (!server) {
    throw new OctsError('MCP_INVALID', `MCP server "${slug}" not found.`);
  }

  return new Promise<TestMcpResult>((resolve) => {
    execFile(
      server.command,
      [...server.args, '--help'],
      { env: { ...process.env, ...server.env }, timeout: 10000 },
      (error, stdout, stderr) => {
        if (error) {
          resolve({
            serverId: slug,
            success: false,
            output: stderr || error.message,
          });
        } else {
          resolve({
            serverId: slug,
            success: true,
            output: stdout || 'OK',
          });
        }
      },
    );
  });
}
