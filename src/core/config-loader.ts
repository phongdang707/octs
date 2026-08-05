import { parse as parseYaml } from 'yaml';
import { configSchema, roleSchema, manifestSchema } from './schemas.js';
import { OctsError } from './errors.js';
import type { OctsConfig, Role, Manifest, FileSystem } from './types.js';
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
    throw new OctsError(
      'CONFIG_INVALID',
      `Invalid config.yaml:\n${issues}`,
    );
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
      const content = await fs.readFile(
        join(contextDir, file),
        'utf-8',
      );
      result[file] = content;
    }
  }

  return result;
}
