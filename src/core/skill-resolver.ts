import { parse as parseYaml } from 'yaml';
import { skillSchema } from './schemas.js';
import { OctsError } from './errors.js';
import type { Skill, FileSystem } from './types.js';
import { join } from 'path';

const OCTS_DIR = '.octs';

/**
 * Loads all skill metadata (skill.yaml) from a skills directory.
 * Two-pass: reads only metadata first, prompt.md loaded separately.
 */
export async function loadSkills(
  skillsDir: string,
  fs: FileSystem,
): Promise<Skill[]> {
  let dirs: string[];
  try {
    dirs = await fs.readdir(skillsDir);
  } catch {
    return [];
  }

  const skills: Skill[] = [];
  for (const dir of dirs) {
    if (dir.startsWith('_')) continue;
    const yamlPath = join(skillsDir, dir, 'skill.yaml');
    try {
      const raw = await fs.readFile(yamlPath, 'utf-8');
      const parsed = parseYaml(raw);
      const result = skillSchema.safeParse(parsed);
      if (result.success) {
        skills.push(result.data);
      }
    } catch {
      // skip directories without skill.yaml
    }
  }

  return skills;
}

/**
 * Loads the prompt.md content for a specific skill.
 */
export async function loadSkillPrompt(
  skillsDir: string,
  skillId: string,
  fs: FileSystem,
): Promise<string> {
  const promptPath = join(skillsDir, skillId, 'prompt.md');
  try {
    return await fs.readFile(promptPath, 'utf-8');
  } catch {
    throw new OctsError(
      'SKILL_NOT_FOUND',
      `Skill prompt not found: ${promptPath}`,
    );
  }
}

/**
 * Matches skills against a task text using keyword triggers.
 * MVP: pure keyword matching (C7), no file_patterns logic.
 */
export function matchSkills(
  skills: Skill[],
  taskText: string,
  roleId: string,
): Skill[] {
  const lowerTask = taskText.toLowerCase();

  return skills.filter((skill) => {
    if (!skill.applicable_roles.includes(roleId)) return false;
    return skill.triggers.some((trigger) =>
      lowerTask.includes(trigger.toLowerCase()),
    );
  });
}

/**
 * Resolves skills for a given task.
 * Loads from user custom skills dir first, then built-in skills.
 * User custom skills override built-in skills with the same ID.
 */
export async function resolveSkills(
  projectRoot: string,
  builtInSkillsDir: string,
  taskText: string,
  roleId: string,
  fs: FileSystem,
): Promise<Skill[]> {
  const userSkillsDir = join(projectRoot, OCTS_DIR, 'skills');

  const [userSkills, builtInSkills] = await Promise.all([
    loadSkills(userSkillsDir, fs),
    loadSkills(builtInSkillsDir, fs),
  ]);

  const userIds = new Set(userSkills.map((s) => s.id));
  const merged = [
    ...userSkills,
    ...builtInSkills.filter((s) => !userIds.has(s.id)),
  ];

  return matchSkills(merged, taskText, roleId);
}
