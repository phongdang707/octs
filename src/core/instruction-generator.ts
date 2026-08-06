import { join } from 'path';
import type { OctsConfig, FileSystem } from './types.js';

export type InstructionTarget = 'claude-code' | 'cursor' | 'copilot';

const ALL_TARGETS: InstructionTarget[] = ['claude-code', 'cursor', 'copilot'];

interface GenerateOptions {
  projectRoot: string;
  config: OctsConfig;
  targets: InstructionTarget[];
  fs: FileSystem;
}

const OCTS_MARKER = '<!-- OCTS-MANAGED -->';

/**
 * Resolves target list: 'all' expands to all targets.
 */
export function resolveTargets(target: string): InstructionTarget[] {
  if (target === 'all') return [...ALL_TARGETS];
  return [target as InstructionTarget];
}

/**
 * Generates instruction files for the specified IDE targets.
 * Idempotent: replaces OCTS-managed content on re-run.
 */
export async function generateInstructions(
  options: GenerateOptions,
): Promise<string[]> {
  const created: string[] = [];

  for (const target of options.targets) {
    const result = await generateForTarget(
      options.projectRoot,
      options.config,
      target,
      options.fs,
    );
    if (result) created.push(result);
  }

  return created;
}

async function generateForTarget(
  projectRoot: string,
  config: OctsConfig,
  target: InstructionTarget,
  fs: FileSystem,
): Promise<string | null> {
  const filePath = getTargetPath(projectRoot, target);
  const content = buildTargetContent(config, target);

  const managed = `${OCTS_MARKER}\n${content}\n${OCTS_MARKER}`;

  let existing = '';
  try {
    existing = await fs.readFile(filePath, 'utf-8');
  } catch {
    // file doesn't exist yet
  }

  if (existing.includes(OCTS_MARKER)) {
    const replaced = existing.replace(
      new RegExp(
        `${escapeRegex(OCTS_MARKER)}[\\s\\S]*?${escapeRegex(OCTS_MARKER)}`,
      ),
      managed,
    );
    await fs.writeFile(filePath, replaced);
  } else if (existing) {
    await fs.writeFile(filePath, `${existing}\n\n${managed}\n`);
  } else {
    await ensureParentDir(filePath, fs);
    await fs.writeFile(filePath, `${managed}\n`);
  }

  return filePath;
}

/**
 * Returns the file path for a given IDE target.
 */
export function getTargetPath(
  projectRoot: string,
  target: InstructionTarget,
): string {
  switch (target) {
    case 'claude-code':
      return join(projectRoot, 'CLAUDE.md');
    case 'cursor':
      return join(projectRoot, '.cursorrules');
    case 'copilot':
      return join(projectRoot, '.github', 'copilot-instructions.md');
  }
}

function buildTargetContent(
  config: OctsConfig,
  target: InstructionTarget,
): string {
  const name = config.project.name;
  const roles = config.roles.order;

  const lines = [
    `# OCTS — ${name}`,
    '',
    `This project uses **OCTS** (Optimized Chat & Team Simulation).`,
    '',
    '## Workflow',
    '',
  ];

  for (let i = 0; i < roles.length; i++) {
    const role = roles[i]!;
    lines.push(`${i + 1}. \`octs run <feature> --role=${role}\``);
  }

  lines.push('', '## Important', '');
  lines.push(`- Default language: ${config.project.default_lang}`);
  lines.push(`- Project type: ${config.project.type}`);
  lines.push('- Run `octs save` after each role to preserve context');

  if (target === 'cursor') {
    lines.push('', '## Cursor-Specific', '');
    lines.push('- Use OCTS prompts as system context for Composer');
  } else if (target === 'copilot') {
    lines.push('', '## Copilot-Specific', '');
    lines.push('- Reference OCTS prompts when using Copilot Chat');
  }

  return lines.join('\n');
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function ensureParentDir(
  filePath: string,
  fs: FileSystem,
): Promise<void> {
  const parts = filePath.split('/');
  parts.pop();
  const dir = parts.join('/');
  if (dir) {
    await fs.mkdir(dir, { recursive: true });
  }
}
