import { describe, it, expect } from 'vitest';
import { composePrompt, type ComposeOptions } from './prompt-composer.js';
import type { Role, Skill, FileSystem } from './types.js';

function createMockFs(files: Record<string, string> = {}): FileSystem {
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

const DEV_ROLE: Role = {
  id: 'dev',
  name: 'Developer',
  persona: 'You are a senior software developer. Write clean, tested code.',
  skill_ids: [],
  default_mcp_suggested: [],
};

const BA_ROLE: Role = {
  id: 'ba',
  name: 'Business Analyst',
  persona: 'You are a business analyst. Analyze requirements thoroughly.',
  skill_ids: [],
  default_mcp_suggested: [],
};

const API_SKILL: Skill = {
  id: 'api-design-rest',
  name: 'REST API Design',
  description: 'REST patterns',
  triggers: ['api', 'rest'],
  file_patterns: [],
  applicable_roles: ['dev'],
  token_estimate: 500,
  lang: null,
};

describe('composePrompt', () => {
  it('includes persona section', async () => {
    const opts: ComposeOptions = {
      projectRoot: '/project',
      feature: 'login',
      role: DEV_ROLE,
      skills: [],
      skillsDir: '/skills',
      context: {},
      rolesOrder: ['dev'],
      maxContextTokens: 4000,
      maxSkillTokens: 2000,
      fs: createMockFs(),
    };

    const prompt = await composePrompt(opts);
    expect(prompt).toContain('## Role: Developer');
    expect(prompt).toContain('senior software developer');
  });

  it('includes project context', async () => {
    const opts: ComposeOptions = {
      projectRoot: '/project',
      feature: 'login',
      role: DEV_ROLE,
      skills: [],
      skillsDir: '/skills',
      context: {
        'tech-stack.md': 'Node.js + Express',
        'constraints.md': 'Must be REST-only',
      },
      rolesOrder: ['dev'],
      maxContextTokens: 4000,
      maxSkillTokens: 2000,
      fs: createMockFs(),
    };

    const prompt = await composePrompt(opts);
    expect(prompt).toContain('Node.js + Express');
    expect(prompt).toContain('REST-only');
  });

  it('includes skill prompts when available', async () => {
    const fs = createMockFs({
      '/skills/api-design-rest/prompt.md': '# API Design\nUse RESTful conventions.',
    });

    const opts: ComposeOptions = {
      projectRoot: '/project',
      feature: 'login',
      role: DEV_ROLE,
      skills: [API_SKILL],
      skillsDir: '/skills',
      context: {},
      rolesOrder: ['dev'],
      maxContextTokens: 4000,
      maxSkillTokens: 2000,
      fs,
    };

    const prompt = await composePrompt(opts);
    expect(prompt).toContain('## Applicable Skills');
    expect(prompt).toContain('RESTful conventions');
  });

  it('includes previous role output as history', async () => {
    const fs = createMockFs({
      '/project/.octs/history/sessions/login/ba.md': '# Login Spec\nUser enters email and password.',
    });

    const opts: ComposeOptions = {
      projectRoot: '/project',
      feature: 'login',
      role: DEV_ROLE,
      skills: [],
      skillsDir: '/skills',
      context: {},
      rolesOrder: ['ba', 'dev', 'qc'],
      maxContextTokens: 4000,
      maxSkillTokens: 2000,
      fs,
    };

    const prompt = await composePrompt(opts);
    expect(prompt).toContain('## Previous Roles Output');
    expect(prompt).toContain('Output from ba');
    expect(prompt).toContain('email and password');
  });

  it('does not include history from roles after current role', async () => {
    const fs = createMockFs({
      '/project/.octs/history/sessions/login/qc.md': 'QC output should not appear',
    });

    const opts: ComposeOptions = {
      projectRoot: '/project',
      feature: 'login',
      role: DEV_ROLE,
      skills: [],
      skillsDir: '/skills',
      context: {},
      rolesOrder: ['ba', 'dev', 'qc'],
      maxContextTokens: 4000,
      maxSkillTokens: 2000,
      fs,
    };

    const prompt = await composePrompt(opts);
    expect(prompt).not.toContain('QC output');
  });

  it('includes task section with feature name', async () => {
    const opts: ComposeOptions = {
      projectRoot: '/project',
      feature: 'login',
      role: DEV_ROLE,
      skills: [],
      skillsDir: '/skills',
      context: {},
      rolesOrder: ['dev'],
      maxContextTokens: 4000,
      maxSkillTokens: 2000,
      fs: createMockFs(),
    };

    const prompt = await composePrompt(opts);
    expect(prompt).toContain('## Task');
    expect(prompt).toContain('Feature: **login**');
  });

  it('follows correct order: persona → context → skills → history → task', async () => {
    const fs = createMockFs({
      '/skills/api-design-rest/prompt.md': 'SKILL_CONTENT',
      '/project/.octs/history/sessions/login/ba.md': 'HISTORY_CONTENT',
    });

    const opts: ComposeOptions = {
      projectRoot: '/project',
      feature: 'login',
      role: DEV_ROLE,
      skills: [API_SKILL],
      skillsDir: '/skills',
      context: { 'stack.md': 'CONTEXT_CONTENT' },
      rolesOrder: ['ba', 'dev'],
      maxContextTokens: 4000,
      maxSkillTokens: 2000,
      fs,
    };

    const prompt = await composePrompt(opts);
    const personaIdx = prompt.indexOf('## Role:');
    const contextIdx = prompt.indexOf('## Project Context');
    const skillIdx = prompt.indexOf('## Applicable Skills');
    const historyIdx = prompt.indexOf('## Previous Roles Output');
    const taskIdx = prompt.indexOf('## Task');

    expect(personaIdx).toBeLessThan(contextIdx);
    expect(contextIdx).toBeLessThan(skillIdx);
    expect(skillIdx).toBeLessThan(historyIdx);
    expect(historyIdx).toBeLessThan(taskIdx);
  });
});
