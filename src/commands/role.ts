import { join } from 'path';
import { parse as parseYaml, stringify as toYaml } from 'yaml';
import { configSchema, roleSchema } from '../core/schemas.js';
import { sanitizeSlug } from '../core/sanitize.js';
import { OctsError } from '../core/errors.js';
import type { Role, FileSystem } from '../core/types.js';

const OCTS_DIR = '.octs';

interface AddRoleOptions {
  projectRoot: string;
  roleId: string;
  name: string;
  persona: string;
  position?: 'before' | 'after';
  relativeTo?: string;
  fs: FileSystem;
}

/**
 * Adds a new role to the project — creates the YAML file and updates config.yaml roles.order.
 */
export async function addRole(options: AddRoleOptions): Promise<Role> {
  const { projectRoot, roleId, name, persona, fs } = options;
  const slug = sanitizeSlug(roleId);

  const rolePath = join(projectRoot, OCTS_DIR, 'roles', `${slug}.yaml`);
  const exists = await fs.exists(rolePath);
  if (exists) {
    throw new OctsError(
      'ROLE_INVALID',
      `Role "${slug}" already exists at ${rolePath}`,
    );
  }

  const role: Role = {
    id: slug,
    name,
    persona,
    skill_ids: [],
    default_mcp_suggested: [],
  };

  const result = roleSchema.safeParse(role);
  if (!result.success) {
    throw new OctsError(
      'ROLE_INVALID',
      `Invalid role definition: ${result.error.issues.map((i) => i.message).join(', ')}`,
    );
  }

  await fs.writeFile(rolePath, toYaml(role));
  await insertRoleInConfig(
    projectRoot,
    slug,
    options.position,
    options.relativeTo,
    fs,
  );

  return result.data;
}

/**
 * Lists all roles defined in the project.
 */
export async function listRoles(
  projectRoot: string,
  fs: FileSystem,
): Promise<Role[]> {
  const rolesDir = join(projectRoot, OCTS_DIR, 'roles');
  let files: string[];
  try {
    files = await fs.readdir(rolesDir);
  } catch {
    return [];
  }

  const roles: Role[] = [];
  for (const file of files) {
    if (!file.endsWith('.yaml')) continue;
    try {
      const raw = await fs.readFile(join(rolesDir, file), 'utf-8');
      const parsed = parseYaml(raw);
      const result = roleSchema.safeParse(parsed);
      if (result.success) {
        roles.push(result.data);
      }
    } catch {
      // skip invalid role files
    }
  }

  const configOrder = await getRolesOrder(projectRoot, fs);
  roles.sort((a, b) => {
    const ai = configOrder.indexOf(a.id);
    const bi = configOrder.indexOf(b.id);
    if (ai === -1 && bi === -1) return 0;
    if (ai === -1) return 1;
    if (bi === -1) return -1;
    return ai - bi;
  });

  return roles;
}

/**
 * Removes a role from the project — deletes the YAML file and removes from config.yaml.
 */
export async function removeRole(
  projectRoot: string,
  roleId: string,
  fs: FileSystem,
): Promise<void> {
  const slug = sanitizeSlug(roleId);
  const rolePath = join(projectRoot, OCTS_DIR, 'roles', `${slug}.yaml`);

  const exists = await fs.exists(rolePath);
  if (!exists) {
    throw new OctsError(
      'ROLE_NOT_FOUND',
      `Role "${slug}" not found at ${rolePath}`,
    );
  }

  await fs.rm(rolePath);
  await removeRoleFromConfig(projectRoot, slug, fs);
}

/**
 * Formats role list for display.
 */
export function formatRoleList(roles: Role[]): string {
  if (roles.length === 0) return 'No roles defined.';

  return roles
    .map((r, i) => {
      const preview = r.persona.split('\n')[0]?.trim() ?? '';
      return `${i + 1}. ${r.id} — ${r.name}\n   ${preview}`;
    })
    .join('\n\n');
}

async function getRolesOrder(
  projectRoot: string,
  fs: FileSystem,
): Promise<string[]> {
  try {
    const raw = await fs.readFile(
      join(projectRoot, OCTS_DIR, 'config.yaml'),
      'utf-8',
    );
    const parsed = parseYaml(raw);
    const config = configSchema.safeParse(parsed);
    return config.success ? config.data.roles.order : [];
  } catch {
    return [];
  }
}

async function insertRoleInConfig(
  projectRoot: string,
  roleId: string,
  position?: 'before' | 'after',
  relativeTo?: string,
  fs?: FileSystem,
): Promise<void> {
  if (!fs) return;

  const configPath = join(projectRoot, OCTS_DIR, 'config.yaml');
  let raw: string;
  try {
    raw = await fs.readFile(configPath, 'utf-8');
  } catch {
    return;
  }

  const parsed = parseYaml(raw);
  const config = configSchema.safeParse(parsed);
  if (!config.success) return;

  const order = [...config.data.roles.order];
  if (order.includes(roleId)) return;

  if (position && relativeTo && order.includes(relativeTo)) {
    const idx = order.indexOf(relativeTo);
    const insertAt = position === 'before' ? idx : idx + 1;
    order.splice(insertAt, 0, roleId);
  } else {
    order.push(roleId);
  }

  parsed.roles.order = order;
  await fs.writeFile(configPath, toYaml(parsed));
}

async function removeRoleFromConfig(
  projectRoot: string,
  roleId: string,
  fs: FileSystem,
): Promise<void> {
  const configPath = join(projectRoot, OCTS_DIR, 'config.yaml');
  let raw: string;
  try {
    raw = await fs.readFile(configPath, 'utf-8');
  } catch {
    return;
  }

  const parsed = parseYaml(raw);
  if (parsed.roles?.order) {
    parsed.roles.order = parsed.roles.order.filter((r: string) => r !== roleId);
    await fs.writeFile(configPath, toYaml(parsed));
  }
}
