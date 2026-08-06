import { OctsError } from './errors.js';
import { sanitizeSlug } from './sanitize.js';
import type { ServicesFile, ScanReport, FileSystem } from './types.js';
import { join } from 'path';

const OCTS_DIR = '.octs';

/**
 * Scans a service directory and returns basic structure info.
 */
export async function scanService(
  projectRoot: string,
  serviceId: string,
  servicePath: string,
  lang: string,
  fs: FileSystem,
): Promise<ScanReport['services'][number]> {
  const slug = sanitizeSlug(serviceId);
  const fullPath = join(projectRoot, servicePath);

  let entries: string[];
  try {
    entries = await fs.readdir(fullPath);
  } catch {
    return {
      serviceId: slug,
      path: servicePath,
      lang,
      filesScanned: 0,
      directories: [],
      detectedPatterns: [],
      scannedAt: new Date().toISOString(),
    };
  }

  const directories: string[] = [];
  let fileCount = 0;

  for (const entry of entries) {
    const entryPath = join(fullPath, entry);
    try {
      const stat = await fs.stat(entryPath);
      if (stat.isDirectory()) {
        directories.push(entry);
      } else {
        fileCount++;
      }
    } catch {
      fileCount++;
    }
  }

  const patterns = detectPatterns(entries, lang);

  return {
    serviceId: slug,
    path: servicePath,
    lang,
    filesScanned: fileCount,
    directories,
    detectedPatterns: patterns,
    scannedAt: new Date().toISOString(),
  };
}

/**
 * Detects common project patterns from directory entries.
 */
function detectPatterns(entries: string[], lang: string): string[] {
  const patterns: string[] = [];
  const names = new Set(entries.map((e) => e.toLowerCase()));

  if (names.has('dockerfile') || names.has('docker-compose.yml')) {
    patterns.push('docker');
  }
  if (names.has('go.mod')) patterns.push('go-module');
  if (names.has('package.json')) patterns.push('node-package');
  if (names.has('requirements.txt') || names.has('pyproject.toml')) {
    patterns.push('python-project');
  }
  if (names.has('cargo.toml')) patterns.push('rust-cargo');
  if (names.has('pom.xml') || names.has('build.gradle')) {
    patterns.push('java-build');
  }
  if (names.has('src')) patterns.push('src-layout');
  if (names.has('cmd')) patterns.push('go-cmd-layout');

  patterns.push(`lang:${lang}`);
  return patterns;
}

/**
 * Scans all services and produces a scan report.
 */
export async function scanAllServices(
  projectRoot: string,
  projectName: string,
  services: ServicesFile,
  fs: FileSystem,
): Promise<ScanReport> {
  const results: ScanReport['services'] = [];

  for (const svc of services.services) {
    const result = await scanService(
      projectRoot,
      svc.id,
      svc.path,
      svc.lang,
      fs,
    );
    results.push(result);
  }

  return {
    projectName,
    scannedAt: new Date().toISOString(),
    services: results,
  };
}

/**
 * Generates architecture draft files for a service.
 */
export async function generateDraft(
  projectRoot: string,
  serviceId: string,
  serviceScan: ScanReport['services'][number],
  fs: FileSystem,
): Promise<void> {
  const slug = sanitizeSlug(serviceId);
  const draftDir = join(
    projectRoot,
    OCTS_DIR,
    'migration',
    'generated-drafts',
    slug,
  );
  await fs.mkdir(draftDir, { recursive: true });

  const description = buildDescription(serviceScan);
  await fs.writeFile(join(draftDir, 'description.md'), description);
}

function buildDescription(scan: ScanReport['services'][number]): string {
  const lines = [
    `# ${scan.serviceId}`,
    '',
    `**Language:** ${scan.lang}`,
    `**Path:** ${scan.path}`,
    `**Files:** ${scan.filesScanned}`,
    '',
  ];

  if (scan.directories.length > 0) {
    lines.push('## Directory Structure', '');
    for (const dir of scan.directories) {
      lines.push(`- \`${dir}/\``);
    }
    lines.push('');
  }

  if (scan.detectedPatterns.length > 0) {
    lines.push('## Detected Patterns', '');
    for (const p of scan.detectedPatterns) {
      lines.push(`- ${p}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

/**
 * Checks for conflicts before copying drafts to architecture.
 * Returns list of conflicting file paths.
 */
export async function detectConflicts(
  projectRoot: string,
  serviceId: string,
  fs: FileSystem,
): Promise<string[]> {
  const slug = sanitizeSlug(serviceId);
  const archDir = join(projectRoot, OCTS_DIR, 'architecture', 'services', slug);
  const draftDir = join(
    projectRoot,
    OCTS_DIR,
    'migration',
    'generated-drafts',
    slug,
  );

  let draftFiles: string[];
  try {
    draftFiles = await fs.readdir(draftDir);
  } catch {
    return [];
  }

  const conflicts: string[] = [];
  for (const file of draftFiles) {
    const archFile = join(archDir, file);
    if (await fs.exists(archFile)) {
      conflicts.push(file);
    }
  }

  return conflicts;
}

/**
 * Approves a service by moving drafts to architecture, with conflict check.
 */
export async function approveDraft(
  projectRoot: string,
  serviceId: string,
  fs: FileSystem,
): Promise<void> {
  const slug = sanitizeSlug(serviceId);
  const draftDir = join(
    projectRoot,
    OCTS_DIR,
    'migration',
    'generated-drafts',
    slug,
  );
  const archDir = join(projectRoot, OCTS_DIR, 'architecture', 'services', slug);

  const conflicts = await detectConflicts(projectRoot, slug, fs);
  if (conflicts.length > 0) {
    throw new OctsError(
      'SYNC_CONFLICT',
      `Conflict detected for service "${slug}": [${conflicts.join(', ')}] already exist in architecture/`,
    );
  }

  await fs.mkdir(archDir, { recursive: true });

  let draftFiles: string[];
  try {
    draftFiles = await fs.readdir(draftDir);
  } catch {
    throw new OctsError(
      'SERVICE_NOT_FOUND',
      `No drafts found for service "${slug}". Run "octs scan" first.`,
    );
  }

  if (draftFiles.length === 0) {
    throw new OctsError(
      'SERVICE_NOT_FOUND',
      `No drafts found for service "${slug}". Run "octs scan" first.`,
    );
  }

  for (const file of draftFiles) {
    const content = await fs.readFile(join(draftDir, file), 'utf-8');
    await fs.writeFile(join(archDir, file), content);
  }
}
