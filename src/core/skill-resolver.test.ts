import { describe, it, expect } from 'vitest';
import {
  loadSkills,
  loadSkillPrompt,
  matchSkills,
  resolveSkills,
} from './skill-resolver.js';
import { OctsError } from './errors.js';
import type { Skill, FileSystem } from './types.js';
import { stringify as toYaml } from 'yaml';

function createMockFs(files: Record<string, string>): FileSystem {
  return {
    async readFile(path: string) {
      const content = files[path];
      if (content === undefined) throw new Error(`ENOENT: ${path}`);
      return content;
    },
    async writeFile(path: string, content: string) {
      files[path] = content;
    },
    async mkdir() {},
    async readdir(path: string) {
      const prefix = path.endsWith('/') ? path : path + '/';
      const entries = new Set<string>();
      for (const key of Object.keys(files)) {
        if (key.startsWith(prefix)) {
          const rest = key.slice(prefix.length);
          const first = rest.split('/')[0];
          if (first) entries.add(first);
        }
      }
      return [...entries];
    },
    async stat(path: string) {
      return {
        isFile: () => path in files,
        isDirectory: () => !(path in files),
      };
    },
    async exists(path: string) {
      return path in files;
    },
    async rm() {},
  };
}

const SKILL_TS_CONVENTIONS: Skill = {
  id: 'ts-conventions',
  name: 'TypeScript Conventions',
  description: 'TS coding standards',
  triggers: ['typescript', 'ts', 'coding standards'],
  file_patterns: [],
  applicable_roles: ['dev'],
  token_estimate: 500,
  lang: null,
};

const SKILL_API_DESIGN: Skill = {
  id: 'api-design-rest',
  name: 'REST API Design',
  description: 'REST API patterns',
  triggers: ['api', 'rest', 'endpoint'],
  file_patterns: [],
  applicable_roles: ['dev', 'ba'],
  token_estimate: 600,
  lang: null,
};

const SKILL_JEST: Skill = {
  id: 'jest-testing',
  name: 'Jest Testing',
  description: 'Testing with Jest',
  triggers: ['test', 'jest', 'testing'],
  file_patterns: [],
  applicable_roles: ['dev', 'qc'],
  token_estimate: 400,
  lang: null,
};

describe('matchSkills', () => {
  const skills = [SKILL_TS_CONVENTIONS, SKILL_API_DESIGN, SKILL_JEST];

  it('matches skills by keyword in task text', () => {
    const matched = matchSkills(skills, 'Build a REST API for login', 'dev');
    expect(matched).toHaveLength(1);
    expect(matched[0]?.id).toBe('api-design-rest');
  });

  it('matches multiple skills when multiple keywords match', () => {
    const matched = matchSkills(
      skills,
      'Write TypeScript API endpoint with tests',
      'dev',
    );
    expect(matched).toHaveLength(3);
  });

  it('filters by role', () => {
    const matched = matchSkills(skills, 'Write tests', 'qc');
    expect(matched).toHaveLength(1);
    expect(matched[0]?.id).toBe('jest-testing');
  });

  it('returns empty when no keywords match', () => {
    const matched = matchSkills(skills, 'Setup database', 'dev');
    expect(matched).toHaveLength(0);
  });

  it('is case-insensitive', () => {
    const matched = matchSkills(skills, 'TYPESCRIPT code', 'dev');
    expect(matched).toHaveLength(1);
    expect(matched[0]?.id).toBe('ts-conventions');
  });
});

describe('loadSkills', () => {
  it('loads skill metadata from directory', async () => {
    const fs = createMockFs({
      '/skills/ts-conventions/skill.yaml': toYaml(SKILL_TS_CONVENTIONS),
      '/skills/ts-conventions/prompt.md': '# TS Conventions',
      '/skills/api-design-rest/skill.yaml': toYaml(SKILL_API_DESIGN),
      '/skills/api-design-rest/prompt.md': '# API Design',
    });

    const skills = await loadSkills('/skills', fs);
    expect(skills).toHaveLength(2);
  });

  it('skips directories starting with _', async () => {
    const fs = createMockFs({
      '/skills/_registry.json': '{}',
      '/skills/ts-conventions/skill.yaml': toYaml(SKILL_TS_CONVENTIONS),
    });

    const skills = await loadSkills('/skills', fs);
    expect(skills).toHaveLength(1);
  });

  it('returns empty when directory missing', async () => {
    const fs = createMockFs({});
    const skills = await loadSkills('/nonexistent', fs);
    expect(skills).toHaveLength(0);
  });

  it('skips dirs without skill.yaml', async () => {
    const fs = createMockFs({
      '/skills/only-prompt/prompt.md': '# No yaml',
    });

    const skills = await loadSkills('/skills', fs);
    expect(skills).toHaveLength(0);
  });
});

describe('loadSkillPrompt', () => {
  it('loads prompt.md content', async () => {
    const fs = createMockFs({
      '/skills/ts-conventions/prompt.md': '# TypeScript Conventions\nUse strict mode.',
    });

    const prompt = await loadSkillPrompt('/skills', 'ts-conventions', fs);
    expect(prompt).toContain('strict mode');
  });

  it('throws SKILL_NOT_FOUND when prompt missing', async () => {
    const fs = createMockFs({});
    try {
      await loadSkillPrompt('/skills', 'nonexistent', fs);
    } catch (e) {
      expect((e as OctsError).code).toBe('SKILL_NOT_FOUND');
    }
  });
});

describe('resolveSkills', () => {
  it('user custom skills override built-in with same ID', async () => {
    const customTsConventions = {
      ...SKILL_TS_CONVENTIONS,
      description: 'Custom TS conventions',
    };
    const fs = createMockFs({
      '/project/.octs/skills/ts-conventions/skill.yaml': toYaml(customTsConventions),
      '/builtin/ts-conventions/skill.yaml': toYaml(SKILL_TS_CONVENTIONS),
      '/builtin/api-design-rest/skill.yaml': toYaml(SKILL_API_DESIGN),
    });

    const skills = await resolveSkills(
      '/project',
      '/builtin',
      'TypeScript API',
      'dev',
      fs,
    );
    const tsSkill = skills.find((s) => s.id === 'ts-conventions');
    expect(tsSkill?.description).toBe('Custom TS conventions');
    expect(skills).toHaveLength(2);
  });

  it('returns built-in skills when no custom exist', async () => {
    const fs = createMockFs({
      '/builtin/ts-conventions/skill.yaml': toYaml(SKILL_TS_CONVENTIONS),
    });

    const skills = await resolveSkills(
      '/project',
      '/builtin',
      'TypeScript code',
      'dev',
      fs,
    );
    expect(skills).toHaveLength(1);
    expect(skills[0]?.id).toBe('ts-conventions');
  });
});
