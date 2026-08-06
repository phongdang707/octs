import { describe, it, expect } from 'vitest';
import { composePrompt, type ComposeOptions } from './prompt-composer.js';
import type {
  Role,
  Skill,
  ServiceContext,
  McpServersFile,
  McpMappingsFile,
  FileSystem,
} from './types.js';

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
      '/skills/api-design-rest/prompt.md':
        '# API Design\nUse RESTful conventions.',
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
      '/project/.octs/history/sessions/login/ba.md':
        '# Login Spec\nUser enters email and password.',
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
      '/project/.octs/history/sessions/login/qc.md':
        'QC output should not appear',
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

  it('includes service context section when provided', async () => {
    const serviceContext: ServiceContext = {
      id: 'backend',
      lang: 'go',
      framework: 'gin',
      stack: ['postgresql', 'redis'],
      description: 'Backend API service',
    };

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
      serviceContext,
      fs: createMockFs(),
    };

    const prompt = await composePrompt(opts);
    expect(prompt).toContain('## Service Context');
    expect(prompt).toContain('**Service:** backend');
    expect(prompt).toContain('**Language:** go');
    expect(prompt).toContain('**Framework:** gin');
    expect(prompt).toContain('**Stack:** postgresql, redis');
    expect(prompt).toContain('**Description:** Backend API service');
  });

  it('omits service context when not provided', async () => {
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
    expect(prompt).not.toContain('## Service Context');
  });

  it('omits framework and stack when empty', async () => {
    const serviceContext: ServiceContext = {
      id: 'frontend',
      lang: 'typescript',
      framework: null,
      stack: [],
      description: 'Frontend app',
    };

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
      serviceContext,
      fs: createMockFs(),
    };

    const prompt = await composePrompt(opts);
    expect(prompt).toContain('**Language:** typescript');
    expect(prompt).not.toContain('**Framework:**');
    expect(prompt).not.toContain('**Stack:**');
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

  it('writes last-context.json to cache', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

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
      fs,
    };

    await composePrompt(opts);
    const cached = files['/project/.octs/cache/last-context.json'];
    expect(cached).toBeDefined();
    const parsed = JSON.parse(cached!);
    expect(parsed.prompt).toContain('Developer');
    expect(parsed.tokenCount).toBeGreaterThan(0);
  });

  it('truncates context when exceeding token budget', async () => {
    const longContext: Record<string, string> = {};
    for (let i = 0; i < 50; i++) {
      longContext[`doc-${i}.md`] = `Content block ${i}. `.repeat(100);
    }

    const opts: ComposeOptions = {
      projectRoot: '/project',
      feature: 'login',
      role: DEV_ROLE,
      skills: [],
      skillsDir: '/skills',
      context: longContext,
      rolesOrder: ['dev'],
      maxContextTokens: 100,
      maxSkillTokens: 100,
      fs: createMockFs(),
    };

    const prompt = await composePrompt(opts);
    expect(prompt).toBeDefined();
    expect(prompt.length).toBeLessThan(
      Object.values(longContext).join('').length,
    );
  });

  it('includes MCP tools section when servers provided', async () => {
    const mcpServers: McpServersFile = {
      servers: [
        {
          id: 'github',
          type: 'builtin',
          command: 'npx',
          args: [],
          env: {},
          description: 'GitHub MCP server',
        },
        {
          id: 'filesystem',
          type: 'builtin',
          command: 'npx',
          args: [],
          env: {},
          description: 'Filesystem MCP server',
        },
      ],
    };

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
      mcpServers,
      fs: createMockFs(),
    };

    const prompt = await composePrompt(opts);
    expect(prompt).toContain('## Available MCP Tools');
    expect(prompt).toContain('**github**');
    expect(prompt).toContain('**filesystem**');
  });

  it('filters MCP tools by role mapping', async () => {
    const mcpServers: McpServersFile = {
      servers: [
        {
          id: 'github',
          type: 'builtin',
          command: 'npx',
          args: [],
          env: {},
          description: 'GitHub',
        },
        {
          id: 'filesystem',
          type: 'builtin',
          command: 'npx',
          args: [],
          env: {},
          description: 'FS',
        },
      ],
    };
    const mcpMappings: McpMappingsFile = {
      mappings: {
        dev: { suggested: ['github'] },
      },
    };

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
      mcpServers,
      mcpMappings,
      fs: createMockFs(),
    };

    const prompt = await composePrompt(opts);
    expect(prompt).toContain('**github**');
    expect(prompt).not.toContain('**filesystem**');
  });

  it('omits MCP section when no servers', async () => {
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
    expect(prompt).not.toContain('## Available MCP Tools');
  });

  it('respects skill token budget', async () => {
    const skills: Skill[] = Array.from({ length: 10 }, (_, i) => ({
      id: `skill-${i}`,
      name: `Skill ${i}`,
      description: `Skill ${i}`,
      triggers: ['test'],
      file_patterns: [],
      applicable_roles: ['dev'],
      token_estimate: 500,
      lang: null,
    }));

    const fileMap: Record<string, string> = {};
    for (let i = 0; i < 10; i++) {
      fileMap[`/skills/skill-${i}/prompt.md`] = `Skill content ${i}. `.repeat(
        200,
      );
    }

    const opts: ComposeOptions = {
      projectRoot: '/project',
      feature: 'login',
      role: DEV_ROLE,
      skills,
      skillsDir: '/skills',
      context: {},
      rolesOrder: ['dev'],
      maxContextTokens: 4000,
      maxSkillTokens: 100,
      fs: createMockFs(fileMap),
    };

    const prompt = await composePrompt(opts);
    const skillCount = (prompt.match(/### Skill \d+/g) ?? []).length;
    expect(skillCount).toBeLessThan(10);
  });
});
