import { loadConfig } from '../core/config-loader.js';
import {
  getOrCreateSession,
  updateRoleStatus,
  saveRoleOutput,
} from '../core/session-manager.js';
import {
  loadSessionDocuments,
  saveSearchIndex,
} from '../core/retrieval-engine.js';
import { OctsError } from '../core/errors.js';
import type { FileSystem } from '../core/types.js';

interface SaveOptions {
  projectRoot: string;
  feature: string;
  roleId: string;
  output: string;
  fs: FileSystem;
}

/**
 * Saves a role's output to the session.
 * Marks the role as done and writes the output to both meta.json and <role>.md.
 */
export async function saveOutput(options: SaveOptions): Promise<void> {
  const { projectRoot, feature, roleId, output, fs } = options;

  if (!output || output.trim().length === 0) {
    throw new OctsError('SESSION_INVALID', 'Output cannot be empty');
  }

  const config = await loadConfig(projectRoot, fs);

  if (!config.roles.order.includes(roleId)) {
    throw new OctsError(
      'ROLE_NOT_FOUND',
      `Role "${roleId}" is not in roles.order: [${config.roles.order.join(', ')}]`,
    );
  }

  const session = await getOrCreateSession(
    projectRoot,
    feature,
    config.roles.order,
    fs,
  );

  const roleStatus = session.roles[roleId];
  if (!roleStatus) {
    throw new OctsError(
      'ROLE_NOT_FOUND',
      `Role "${roleId}" not found in session "${feature}"`,
    );
  }

  if (roleStatus.status === 'pending') {
    await updateRoleStatus(
      projectRoot,
      feature,
      roleId,
      'in_progress',
      null,
      fs,
    );
  }

  await updateRoleStatus(projectRoot, feature, roleId, 'done', output, fs);

  await saveRoleOutput(projectRoot, feature, roleId, output, fs);

  await rebuildSearchIndex(projectRoot, fs);
}

async function rebuildSearchIndex(
  projectRoot: string,
  fs: FileSystem,
): Promise<void> {
  try {
    const documents = await loadSessionDocuments(projectRoot, fs);
    await saveSearchIndex(projectRoot, documents, fs);
  } catch {
    // index rebuild failure is non-critical
  }
}
