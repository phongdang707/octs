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
 * Searches direct path first, then language subdirectories.
 */
export async function loadSkillPrompt(
  skillsDir: string,
  skillId: string,
  fs: FileSystem,
): Promise<string> {
  const directPath = join(skillsDir, skillId, 'prompt.md');
  try {
    return await fs.readFile(directPath, 'utf-8');
  } catch {
    // fall through to subdirectory search
  }

  let subdirs: string[];
  try {
    subdirs = await fs.readdir(skillsDir);
  } catch {
    throw new OctsError(
      'SKILL_NOT_FOUND',
      `Skill prompt not found: ${skillId}`,
    );
  }

  for (const sub of subdirs) {
    const subPath = join(skillsDir, sub, skillId, 'prompt.md');
    try {
      return await fs.readFile(subPath, 'utf-8');
    } catch {
      // continue searching
    }
  }

  throw new OctsError('SKILL_NOT_FOUND', `Skill prompt not found: ${skillId}`);
}

/**
 * Matches skills against a task text using keyword triggers and language filter.
 * C7: keyword + service lang only, no file_patterns logic.
 */
export function matchSkills(
  skills: Skill[],
  taskText: string,
  roleId: string,
  lang?: string | null,
): Skill[] {
  const lowerTask = taskText.toLowerCase();

  return skills.filter((skill) => {
    if (!skill.applicable_roles.includes(roleId)) return false;
    if (lang && skill.lang !== null && skill.lang !== lang) return false;
    return skill.triggers.some((trigger) =>
      lowerTask.includes(trigger.toLowerCase()),
    );
  });
}

/**
 * Loads skills from all language subdirectories of a built-in skills root.
 */
async function loadBuiltInSkillsAll(
  builtInSkillsDir: string,
  fs: FileSystem,
): Promise<Skill[]> {
  let subdirs: string[];
  try {
    subdirs = await fs.readdir(builtInSkillsDir);
  } catch {
    return [];
  }

  const all: Skill[] = [];
  for (const sub of subdirs) {
    const skills = await loadSkills(join(builtInSkillsDir, sub), fs);
    all.push(...skills);
  }
  return all;
}

/**
 * Resolves skills for a given task.
 * Loads from user custom skills dir first, then built-in skills.
 * User custom skills override built-in skills with the same ID.
 * When lang is provided, filters skills by language.
 */
export async function resolveSkills(
  projectRoot: string,
  builtInSkillsDir: string,
  taskText: string,
  roleId: string,
  fs: FileSystem,
  lang?: string | null,
): Promise<Skill[]> {
  const userSkillsDir = join(projectRoot, OCTS_DIR, 'skills');

  const [userSkills, builtInSkills] = await Promise.all([
    loadSkills(userSkillsDir, fs),
    loadBuiltInSkillsAll(builtInSkillsDir, fs),
  ]);

  const userIds = new Set(userSkills.map((s) => s.id));
  const merged = [
    ...userSkills,
    ...builtInSkills.filter((s) => !userIds.has(s.id)),
  ];

  return matchSkills(merged, taskText, roleId, lang);
}
