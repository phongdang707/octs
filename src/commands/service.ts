import { stringify as toYaml, parse as parseYaml } from 'yaml';
import { servicesFileSchema } from '../core/schemas.js';
import { OctsError } from '../core/errors.js';
import { sanitizeSlug } from '../core/sanitize.js';
import { loadServices, validateGitmodules } from '../core/service-resolver.js';
import type { ServiceEntry, FileSystem } from '../core/types.js';
import { join } from 'path';

const OCTS_DIR = '.octs';

/**
 * Lists all services from `.octs/services.yaml`.
 */
export async function listServices(
  projectRoot: string,
  fs: FileSystem,
): Promise<ServiceEntry[]> {
  const services = await loadServices(projectRoot, fs);
  return services.services;
}

/**
 * Formats a list of services for CLI display.
 */
export function formatServiceList(services: ServiceEntry[]): string {
  if (services.length === 0) return 'No services configured.';

  const lines = services.map(
    (s) =>
      `  ${s.id} (${s.type}) — ${s.lang}${s.framework ? `/${s.framework}` : ''} — ${s.description}`,
  );
  return `Services:\n${lines.join('\n')}`;
}

interface AddServiceOptions {
  projectRoot: string;
  serviceId: string;
  path: string;
  lang: string;
  type: 'backend' | 'frontend' | 'service' | 'worker' | 'infra';
  description: string;
  framework?: string;
  stack?: string[];
  fs: FileSystem;
}

/**
 * Adds a new service entry to `.octs/services.yaml`.
 */
export async function addService(
  options: AddServiceOptions,
): Promise<ServiceEntry> {
  const { projectRoot, fs } = options;
  const slug = sanitizeSlug(options.serviceId);
  const servicesPath = join(projectRoot, OCTS_DIR, 'services.yaml');

  let existing: { services: ServiceEntry[] } = { services: [] };
  try {
    const raw = await fs.readFile(servicesPath, 'utf-8');
    const parsed = parseYaml(raw) as unknown;
    const result = servicesFileSchema.safeParse(parsed);
    if (result.success) {
      existing = result.data;
    }
  } catch {
    // file doesn't exist yet
  }

  if (existing.services.some((s) => s.id === slug)) {
    throw new OctsError('SERVICE_INVALID', `Service "${slug}" already exists`);
  }

  const entry: ServiceEntry = {
    id: slug,
    path: options.path,
    type: options.type,
    lang: options.lang,
    framework: options.framework,
    stack: options.stack ?? [],
    description: options.description,
  };

  existing.services.push(entry);
  await fs.writeFile(servicesPath, toYaml(existing));

  return entry;
}

interface ValidateResult {
  valid: boolean;
  errors: string[];
}

/**
 * Validates that services.yaml paths match `.gitmodules`.
 */
export async function validateServices(
  projectRoot: string,
  fs: FileSystem,
): Promise<ValidateResult> {
  const services = await loadServices(projectRoot, fs);

  try {
    await validateGitmodules(projectRoot, services, fs);
    return { valid: true, errors: [] };
  } catch (e) {
    if (e instanceof OctsError && e.code === 'GITMODULE_MISMATCH') {
      return { valid: false, errors: [e.message] };
    }
    throw e;
  }
}
