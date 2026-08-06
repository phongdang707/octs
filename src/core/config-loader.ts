import { parse as parseYaml } from 'yaml';
import {
  configSchema,
  roleSchema,
  manifestSchema,
  servicesFileSchema,
  mcpServersFileSchema,
  mcpMappingsFileSchema,
  workflowSchema,
} from './schemas.js';
import { OctsError } from './errors.js';
import { sanitizeSlug } from './sanitize.js';
import type {
  OctsConfig,
  Role,
  Manifest,
  ServicesFile,
  McpServersFile,
  McpMappingsFile,
  Workflow,
  FileSystem,
} from './types.js';
import { join } from 'path';

const OCTS_DIR = '.octs';

/**
 * Loads and validates the OCTS configuration from `.octs/config.yaml`.
 */
export async function loadConfig(
  projectRoot: string,
  fs: FileSystem,
): Promise<OctsConfig> {
  const configPath = join(projectRoot, OCTS_DIR, 'config.yaml');

  let raw: string;
  try {
    raw = await fs.readFile(configPath, 'utf-8');
  } catch {
    throw new OctsError(
      'CONFIG_NOT_FOUND',
      `Config file not found at ${configPath}. Run "octs init" first.`,
    );
  }

  const parsed = parseYaml(raw);
  const result = configSchema.safeParse(parsed);

  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new OctsError('CONFIG_INVALID', `Invalid config.yaml:\n${issues}`);
  }

  return result.data;
}

/**
 * Loads and validates the OCTS manifest from `.octs/manifest.yaml`.
 */
export async function loadManifest(
  projectRoot: string,
  fs: FileSystem,
): Promise<Manifest> {
  const manifestPath = join(projectRoot, OCTS_DIR, 'manifest.yaml');

  let raw: string;
  try {
    raw = await fs.readFile(manifestPath, 'utf-8');
  } catch {
    throw new OctsError(
      'MANIFEST_INVALID',
      `Manifest not found at ${manifestPath}. Run "octs init" first.`,
    );
  }

  const parsed = parseYaml(raw);
  const result = manifestSchema.safeParse(parsed);

  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new OctsError(
      'MANIFEST_INVALID',
      `Invalid manifest.yaml:\n${issues}`,
    );
  }

  return result.data;
}

/**
 * Loads and validates the services file from `.octs/services.yaml`.
 */
export async function loadServices(
  projectRoot: string,
  fs: FileSystem,
): Promise<ServicesFile> {
  const servicesPath = join(projectRoot, OCTS_DIR, 'services.yaml');

  let raw: string;
  try {
    raw = await fs.readFile(servicesPath, 'utf-8');
  } catch {
    throw new OctsError(
      'SERVICE_NOT_FOUND',
      `Services file not found at ${servicesPath}. Run "octs service add" first.`,
    );
  }

  const parsed = parseYaml(raw);
  const result = servicesFileSchema.safeParse(parsed);

  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new OctsError('SERVICE_INVALID', `Invalid services.yaml:\n${issues}`);
  }

  return result.data;
}

/**
 * Loads a single role definition from `.octs/roles/<roleId>.yaml`.
 */
export async function loadRole(
  projectRoot: string,
  roleId: string,
  fs: FileSystem,
): Promise<Role> {
  const rolePath = join(projectRoot, OCTS_DIR, 'roles', `${roleId}.yaml`);

  let raw: string;
  try {
    raw = await fs.readFile(rolePath, 'utf-8');
  } catch {
    throw new OctsError(
      'ROLE_NOT_FOUND',
      `Role "${roleId}" not found at ${rolePath}`,
    );
  }

  const parsed = parseYaml(raw);
  const result = roleSchema.safeParse(parsed);

  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new OctsError(
      'ROLE_INVALID',
      `Invalid role file "${roleId}.yaml":\n${issues}`,
    );
  }

  return result.data;
}

const SECRET_PATTERNS = [/^ghp_/, /^sk-/, /^xoxb-/, /^AKIA/, /^glpat-/];

/**
 * Loads and validates MCP servers from `.octs/mcp/servers.yaml`.
 */
export async function loadMcpServers(
  projectRoot: string,
  fs: FileSystem,
): Promise<McpServersFile> {
  const serversPath = join(projectRoot, OCTS_DIR, 'mcp', 'servers.yaml');

  let raw: string;
  try {
    raw = await fs.readFile(serversPath, 'utf-8');
  } catch {
    return { servers: [] };
  }

  const parsed = parseYaml(raw);
  const result = mcpServersFileSchema.safeParse(parsed);

  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new OctsError('MCP_INVALID', `Invalid mcp/servers.yaml:\n${issues}`);
  }

  return result.data;
}

/**
 * Loads and validates MCP role mappings from `.octs/mcp/mappings.yaml`.
 */
export async function loadMcpMappings(
  projectRoot: string,
  fs: FileSystem,
): Promise<McpMappingsFile> {
  const mappingsPath = join(projectRoot, OCTS_DIR, 'mcp', 'mappings.yaml');

  let raw: string;
  try {
    raw = await fs.readFile(mappingsPath, 'utf-8');
  } catch {
    return { mappings: {} };
  }

  const parsed = parseYaml(raw);
  const result = mcpMappingsFileSchema.safeParse(parsed);

  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new OctsError('MCP_INVALID', `Invalid mcp/mappings.yaml:\n${issues}`);
  }

  return result.data;
}

/**
 * Detects potential secrets in MCP server env values.
 * Returns list of warnings for values matching known secret patterns.
 */
export function detectMcpSecrets(servers: McpServersFile): string[] {
  const warnings: string[] = [];
  for (const server of servers.servers) {
    for (const [key, value] of Object.entries(server.env)) {
      if (SECRET_PATTERNS.some((p) => p.test(value))) {
        warnings.push(
          `Server "${server.id}" env "${key}" looks like a secret. Use environment variable references instead.`,
        );
      }
    }
  }
  return warnings;
}

/**
 * Loads static context files from `.octs/context/`.
 * Returns a map of filename → content.
 */
export async function loadContext(
  projectRoot: string,
  fs: FileSystem,
): Promise<Record<string, string>> {
  const contextDir = join(projectRoot, OCTS_DIR, 'context');
  const result: Record<string, string> = {};

  let files: string[];
  try {
    files = await fs.readdir(contextDir);
  } catch {
    return result;
  }

  for (const file of files) {
    if (file.endsWith('.md')) {
      const content = await fs.readFile(join(contextDir, file), 'utf-8');
      result[file] = content;
    }
  }

  return result;
}

/**
 * Loads and validates a workflow from `.octs/workflows/<name>.yaml`.
 */
export async function loadWorkflow(
  projectRoot: string,
  name: string,
  fs: FileSystem,
): Promise<Workflow> {
  const slug = sanitizeSlug(name);
  const workflowPath = join(projectRoot, OCTS_DIR, 'workflows', `${slug}.yaml`);

  let raw: string;
  try {
    raw = await fs.readFile(workflowPath, 'utf-8');
  } catch {
    throw new OctsError(
      'WORKFLOW_INVALID',
      `Workflow "${slug}" not found at ${workflowPath}`,
    );
  }

  const parsed = parseYaml(raw);
  const result = workflowSchema.safeParse(parsed);

  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new OctsError(
      'WORKFLOW_INVALID',
      `Invalid workflow "${slug}.yaml":\n${issues}`,
    );
  }

  return result.data;
}

/**
 * Lists all workflows in `.octs/workflows/`.
 * Invalid files are skipped.
 */
export async function listWorkflows(
  projectRoot: string,
  fs: FileSystem,
): Promise<Workflow[]> {
  const workflowsDir = join(projectRoot, OCTS_DIR, 'workflows');

  let files: string[];
  try {
    files = await fs.readdir(workflowsDir);
  } catch {
    return [];
  }

  const workflows: Workflow[] = [];
  for (const file of files) {
    if (!file.endsWith('.yaml')) continue;
    const name = file.replace(/\.yaml$/, '');
    try {
      const workflow = await loadWorkflow(projectRoot, name, fs);
      workflows.push(workflow);
    } catch {
      // skip invalid workflow files
    }
  }

  return workflows;
}
