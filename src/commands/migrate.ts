import { parse as parseYaml, stringify as toYaml } from 'yaml';
import { reviewStatusSchema } from '../core/schemas.js';
import { approveDraft } from '../core/sync-engine.js';
import { OctsError } from '../core/errors.js';
import { sanitizeSlug } from '../core/sanitize.js';
import type { ReviewStatus, FileSystem } from '../core/types.js';
import { join } from 'path';

const OCTS_DIR = '.octs';
const MIGRATION_DIR = '.octs/migration';

/**
 * Loads review status from `migration/review-status.yaml`.
 */
async function loadReviewStatus(
  projectRoot: string,
  fs: FileSystem,
): Promise<ReviewStatus> {
  const statusPath = join(projectRoot, MIGRATION_DIR, 'review-status.yaml');

  let raw: string;
  try {
    raw = await fs.readFile(statusPath, 'utf-8');
  } catch {
    throw new OctsError(
      'SERVICE_NOT_FOUND',
      'No migration in progress. Run "octs scan" first.',
    );
  }

  const parsed = parseYaml(raw);
  const result = reviewStatusSchema.safeParse(parsed);

  if (!result.success) {
    throw new OctsError('SERVICE_INVALID', 'Invalid review-status.yaml');
  }

  return result.data;
}

async function saveReviewStatus(
  projectRoot: string,
  status: ReviewStatus,
  fs: FileSystem,
): Promise<void> {
  await fs.writeFile(
    join(projectRoot, MIGRATION_DIR, 'review-status.yaml'),
    toYaml(status),
  );
}

interface MigrateListItem {
  serviceId: string;
  status: string;
  reviewedAt: string | null;
}

/**
 * Lists all services and their migration review status.
 */
export async function migrateList(
  projectRoot: string,
  fs: FileSystem,
): Promise<MigrateListItem[]> {
  const review = await loadReviewStatus(projectRoot, fs);

  return Object.entries(review.services).map(([id, entry]) => ({
    serviceId: id,
    status: entry.status,
    reviewedAt: entry.reviewedAt,
  }));
}

/**
 * Formats migration list for CLI display.
 */
export function formatMigrateList(items: MigrateListItem[]): string {
  if (items.length === 0) return 'No services in migration.';

  const lines = items.map((item) => {
    const icon = item.status === 'approved' ? '[✓]' : '[ ]';
    return `  ${icon} ${item.serviceId} — ${item.status}`;
  });
  return `Migration status:\n${lines.join('\n')}`;
}

/**
 * Approves a service's drafts, copying them to architecture.
 */
export async function migrateApprove(
  projectRoot: string,
  serviceId: string,
  fs: FileSystem,
): Promise<void> {
  const slug = sanitizeSlug(serviceId);
  const review = await loadReviewStatus(projectRoot, fs);

  if (!review.services[slug]) {
    throw new OctsError(
      'SERVICE_NOT_FOUND',
      `Service "${slug}" not found in migration. Run "octs scan" first.`,
    );
  }

  await approveDraft(projectRoot, slug, fs);

  review.services[slug] = {
    status: 'approved',
    reviewedAt: new Date().toISOString(),
  };
  await saveReviewStatus(projectRoot, review, fs);
}

/**
 * Finalizes migration — cleans up migration directory.
 * All services must be approved or rejected.
 */
export async function migrateFinalize(
  projectRoot: string,
  fs: FileSystem,
): Promise<void> {
  const review = await loadReviewStatus(projectRoot, fs);

  const pending = Object.entries(review.services)
    .filter(([, v]) => v.status === 'pending')
    .map(([k]) => k);

  if (pending.length > 0) {
    throw new OctsError(
      'SERVICE_INVALID',
      `Cannot finalize: services still pending review: [${pending.join(', ')}]`,
    );
  }

  const migrationDir = join(projectRoot, OCTS_DIR, 'migration');
  await fs.rm(migrationDir, { recursive: true });
}
