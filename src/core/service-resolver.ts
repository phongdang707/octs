import { parse as parseYaml } from 'yaml';
import { servicesFileSchema } from './schemas.js';
import { OctsError } from './errors.js';
import { sanitizeSlug } from './sanitize.js';
import type {
  ServicesFile,
  ServiceContext,
  LangContext,
  FileSystem,
} from './types.js';
import { join } from 'path';

const OCTS_DIR = '.octs';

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
 * Resolves a ServiceContext for a given service ID.
 */
export function resolveServiceContext(
  services: ServicesFile,
  serviceId: string,
): ServiceContext {
  const slug = sanitizeSlug(serviceId);
  const entry = services.services.find((s) => s.id === slug);

  if (!entry) {
    const ids = services.services.map((s) => s.id).join(', ');
    throw new OctsError(
      'SERVICE_NOT_FOUND',
      `Service "${slug}" not found. Available: [${ids}]`,
    );
  }

  return {
    id: entry.id,
    lang: entry.lang,
    framework: entry.framework ?? null,
    stack: entry.stack,
    description: entry.description,
  };
}

/**
 * Resolves language using 3-level priority: task override > service lang > platform default.
 */
export function resolveLang(context: LangContext): string {
  return (
    context.taskOverride ??
    context.serviceLang ??
    context.platformDefault ??
    'typescript'
  );
}

/**
 * Parses `.gitmodules` content and extracts submodule paths.
 */
export function parseGitmodules(content: string): string[] {
  const paths: string[] = [];
  const pathRegex = /^\s*path\s*=\s*(.+?)\s*$/gm;
  let match: RegExpExecArray | null;
  while ((match = pathRegex.exec(content)) !== null) {
    paths.push(match[1]!);
  }
  return paths;
}

/**
 * Validates that service paths in services.yaml match `.gitmodules` entries.
 * Skips silently if `.gitmodules` does not exist.
 */
export async function validateGitmodules(
  projectRoot: string,
  services: ServicesFile,
  fs: FileSystem,
): Promise<void> {
  const gitmodulesPath = join(projectRoot, '.gitmodules');

  let content: string;
  try {
    content = await fs.readFile(gitmodulesPath, 'utf-8');
  } catch {
    return;
  }

  const submodulePaths = new Set(parseGitmodules(content));
  const mismatched: string[] = [];

  for (const service of services.services) {
    if (!submodulePaths.has(service.path)) {
      mismatched.push(service.path);
    }
  }

  if (mismatched.length > 0) {
    throw new OctsError(
      'GITMODULE_MISMATCH',
      `Service paths not found in .gitmodules: [${mismatched.join(', ')}]`,
    );
  }
}
