import type { Role, Skill, FileSystem } from './types.js';
import { loadSkillPrompt } from './skill-resolver.js';
import { getRoleOutput } from './session-manager.js';

/** Options for composing a prompt */
export interface ComposeOptions {
  projectRoot: string;
  feature: string;
  role: Role;
  skills: Skill[];
  skillsDir: string;
  context: Record<string, string>;
  rolesOrder: string[];
  maxContextTokens: number;
  maxSkillTokens: number;
  fs: FileSystem;
}

/**
 * Composes a full prompt for a given role and feature.
 * Order: persona → context → skills → history (previous roles' output).
 * MVP: no service context, no MCP, no token-based truncation.
 */
export async function composePrompt(
  options: ComposeOptions,
): Promise<string> {
  const sections: string[] = [];

  sections.push(buildPersonaSection(options.role));
  sections.push(buildContextSection(options.context));

  const skillSection = await buildSkillSection(
    options.skills,
    options.skillsDir,
    options.fs,
  );
  if (skillSection) {
    sections.push(skillSection);
  }

  const historySection = await buildHistorySection(
    options.projectRoot,
    options.feature,
    options.role.id,
    options.rolesOrder,
    options.fs,
  );
  if (historySection) {
    sections.push(historySection);
  }

  sections.push(buildTaskSection(options.feature));

  return sections.filter(Boolean).join('\n\n---\n\n');
}

function buildPersonaSection(role: Role): string {
  return `## Role: ${role.name}\n\n${role.persona}`;
}

function buildContextSection(context: Record<string, string>): string {
  const entries = Object.entries(context);
  if (entries.length === 0) return '## Project Context\n\nNo project context provided.';

  const parts = entries.map(
    ([filename, content]) =>
      `### ${filename.replace('.md', '')}\n\n${content}`,
  );
  return `## Project Context\n\n${parts.join('\n\n')}`;
}

async function buildSkillSection(
  skills: Skill[],
  skillsDir: string,
  fs: FileSystem,
): Promise<string | null> {
  if (skills.length === 0) return null;

  const prompts: string[] = [];
  for (const skill of skills) {
    try {
      const content = await loadSkillPrompt(skillsDir, skill.id, fs);
      prompts.push(`### ${skill.name}\n\n${content}`);
    } catch {
      // skip skills whose prompt.md is missing
    }
  }

  if (prompts.length === 0) return null;
  return `## Applicable Skills\n\n${prompts.join('\n\n')}`;
}

async function buildHistorySection(
  projectRoot: string,
  feature: string,
  currentRoleId: string,
  rolesOrder: string[],
  fs: FileSystem,
): Promise<string | null> {
  const previousOutputs: string[] = [];

  for (const roleId of rolesOrder) {
    if (roleId === currentRoleId) break;

    const output = await getRoleOutput(projectRoot, feature, roleId, fs);
    if (output) {
      previousOutputs.push(
        `### Output from ${roleId}\n\n${output}`,
      );
    }
  }

  if (previousOutputs.length === 0) return null;
  return `## Previous Roles Output\n\n${previousOutputs.join('\n\n')}`;
}

function buildTaskSection(feature: string): string {
  return `## Task\n\nFeature: **${feature}**\n\nPlease complete your role's responsibilities for this feature.`;
}
