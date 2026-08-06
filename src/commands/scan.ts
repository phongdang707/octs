import { loadConfig, loadServices } from '../core/config-loader.js';
import { scanAllServices, generateDraft } from '../core/sync-engine.js';
import type { FileSystem, ScanReport } from '../core/types.js';
import { join } from 'path';

const OCTS_DIR = '.octs';

interface ScanOptions {
  projectRoot: string;
  fs: FileSystem;
}

/**
 * Scans all services and generates migration drafts.
 * Produces `migration/scan-report.json` and `migration/generated-drafts/`.
 */
export async function scanProject(options: ScanOptions): Promise<ScanReport> {
  const { projectRoot, fs } = options;

  const config = await loadConfig(projectRoot, fs);
  const services = await loadServices(projectRoot, fs);

  const migrationDir = join(projectRoot, OCTS_DIR, 'migration');
  await fs.mkdir(migrationDir, { recursive: true });
  await fs.mkdir(join(migrationDir, 'generated-drafts'), { recursive: true });

  const report = await scanAllServices(
    projectRoot,
    config.project.name,
    services,
    fs,
  );

  await fs.writeFile(
    join(migrationDir, 'scan-report.json'),
    JSON.stringify(report, null, 2),
  );

  for (const svc of report.services) {
    await generateDraft(projectRoot, svc.serviceId, svc, fs);
  }

  await initReviewStatus(
    projectRoot,
    services.services.map((s) => s.id),
    fs,
  );

  return report;
}

async function initReviewStatus(
  projectRoot: string,
  serviceIds: string[],
  fs: FileSystem,
): Promise<void> {
  const { stringify: toYaml } = await import('yaml');
  const status: Record<string, { status: string; reviewedAt: string | null }> =
    {};

  for (const id of serviceIds) {
    status[id] = { status: 'pending', reviewedAt: null };
  }

  await fs.writeFile(
    join(projectRoot, OCTS_DIR, 'migration', 'review-status.yaml'),
    toYaml({ services: status }),
  );
}
