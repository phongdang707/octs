import { sessionMetaSchema } from './schemas.js';
import { OctsError } from './errors.js';
import { sanitizeSlug } from './sanitize.js';
import type { SessionMeta, SessionStatus, FileSystem } from './types.js';
import { join } from 'path';

const SESSIONS_DIR = '.octs/history/sessions';

function sessionsPath(root: string): string {
  return join(root, SESSIONS_DIR);
}

function sessionDir(root: string, feature: string): string {
  return join(sessionsPath(root), feature);
}

/** Options for session creation */
export interface CreateSessionOptions {
  service?: string | null;
  lang?: string | null;
}

/**
 * Creates a new session for a feature. Initializes meta.json with
 * pending status for all roles in the given order.
 */
export async function createSession(
  projectRoot: string,
  feature: string,
  rolesOrder: string[],
  fs: FileSystem,
  options?: CreateSessionOptions,
): Promise<SessionMeta> {
  const slug = sanitizeSlug(feature);
  const dir = sessionDir(projectRoot, slug);

  await fs.mkdir(dir, { recursive: true });

  const now = new Date().toISOString();
  const roles: SessionMeta['roles'] = {};
  for (const roleId of rolesOrder) {
    roles[roleId] = {
      status: 'pending',
      output: null,
      updatedAt: null,
    };
  }

  const meta: SessionMeta = {
    feature: slug,
    service: options?.service ?? null,
    lang: options?.lang ?? null,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
    roles,
  };

  await fs.writeFile(join(dir, 'meta.json'), JSON.stringify(meta, null, 2));

  return meta;
}

/**
 * Loads an existing session's metadata.
 */
export async function getSession(
  projectRoot: string,
  feature: string,
  fs: FileSystem,
): Promise<SessionMeta> {
  const slug = sanitizeSlug(feature);
  const metaPath = join(sessionDir(projectRoot, slug), 'meta.json');

  let raw: string;
  try {
    raw = await fs.readFile(metaPath, 'utf-8');
  } catch {
    throw new OctsError(
      'SESSION_NOT_FOUND',
      `Session "${slug}" not found. Run "octs run ${slug}" first.`,
    );
  }

  const parsed = JSON.parse(raw);
  const result = sessionMetaSchema.safeParse(parsed);

  if (!result.success) {
    throw new OctsError(
      'SESSION_INVALID',
      `Invalid session meta for "${slug}"`,
    );
  }

  return result.data;
}

/**
 * Gets or creates a session for a feature.
 */
export async function getOrCreateSession(
  projectRoot: string,
  feature: string,
  rolesOrder: string[],
  fs: FileSystem,
  options?: CreateSessionOptions,
): Promise<SessionMeta> {
  try {
    return await getSession(projectRoot, feature, fs);
  } catch (e) {
    if (e instanceof OctsError && e.code === 'SESSION_NOT_FOUND') {
      return createSession(projectRoot, feature, rolesOrder, fs, options);
    }
    throw e;
  }
}

const VALID_TRANSITIONS: Record<SessionStatus, SessionStatus[]> = {
  pending: ['in_progress'],
  in_progress: ['done', 'failed'],
  done: ['in_progress'],
  failed: ['in_progress'],
};

/**
 * Updates a role's status and optionally its output within a session.
 */
export async function updateRoleStatus(
  projectRoot: string,
  feature: string,
  roleId: string,
  newStatus: SessionStatus,
  output: string | null,
  fs: FileSystem,
): Promise<SessionMeta> {
  const meta = await getSession(projectRoot, feature, fs);
  const role = meta.roles[roleId];

  if (!role) {
    throw new OctsError(
      'ROLE_NOT_FOUND',
      `Role "${roleId}" not found in session "${feature}"`,
    );
  }

  const allowed = VALID_TRANSITIONS[role.status];
  if (!allowed?.includes(newStatus)) {
    throw new OctsError(
      'SESSION_STATUS_INVALID',
      `Cannot transition role "${roleId}" from "${role.status}" to "${newStatus}"`,
    );
  }

  const now = new Date().toISOString();
  role.status = newStatus;
  role.updatedAt = now;
  if (output !== null) {
    role.output = output;
  }

  meta.updatedAt = now;
  updateSessionStatus(meta);

  const slug = sanitizeSlug(feature);
  await fs.writeFile(
    join(sessionDir(projectRoot, slug), 'meta.json'),
    JSON.stringify(meta, null, 2),
  );

  return meta;
}

/**
 * Saves role output to a markdown file in the session directory.
 */
export async function saveRoleOutput(
  projectRoot: string,
  feature: string,
  roleId: string,
  content: string,
  fs: FileSystem,
): Promise<void> {
  const slug = sanitizeSlug(feature);
  const dir = sessionDir(projectRoot, slug);
  await fs.writeFile(join(dir, `${roleId}.md`), content);
}

/**
 * Reads a role's saved output from the session directory.
 */
export async function getRoleOutput(
  projectRoot: string,
  feature: string,
  roleId: string,
  fs: FileSystem,
): Promise<string | null> {
  const slug = sanitizeSlug(feature);
  const outputPath = join(sessionDir(projectRoot, slug), `${roleId}.md`);
  try {
    return await fs.readFile(outputPath, 'utf-8');
  } catch {
    return null;
  }
}

function updateSessionStatus(meta: SessionMeta): void {
  const statuses = Object.values(meta.roles).map((r) => r.status);

  if (statuses.every((s) => s === 'done')) {
    meta.status = 'done';
  } else if (statuses.some((s) => s === 'failed')) {
    meta.status = 'failed';
  } else if (statuses.some((s) => s === 'in_progress')) {
    meta.status = 'in_progress';
  } else {
    meta.status = 'pending';
  }
}
