import { describe, it, expect } from 'vitest';
import {
  configSchema,
  servicesFileSchema,
  skillSchema,
  roleSchema,
  sessionMetaSchema,
  mcpServersFileSchema,
  workflowSchema,
  manifestSchema,
} from './schemas.js';

describe('configSchema', () => {
  it('parses a valid config', () => {
    const result = configSchema.parse({
      version: 1,
      project: {
        name: 'test-project',
        type: 'single',
        default_lang: 'typescript',
      },
      token_budget: { max_context_tokens: 4000, max_skill_tokens: 2000 },
      retrieval: { engine: 'flexsearch', max_results: 5 },
      output: { mode: 'stdout' },
      roles: { order: ['ba', 'dev', 'qc', 'automation'] },
    });
    expect(result.project.name).toBe('test-project');
  });

  it('applies defaults', () => {
    const result = configSchema.parse({
      version: 1,
      project: { name: 'test' },
      token_budget: {},
      retrieval: { engine: 'flexsearch' },
      output: { mode: 'clipboard' },
      roles: { order: ['dev'] },
    });
    expect(result.project.type).toBe('single');
    expect(result.project.default_lang).toBe('typescript');
    expect(result.token_budget.max_context_tokens).toBe(4000);
  });

  it('rejects invalid output mode', () => {
    expect(() =>
      configSchema.parse({
        version: 1,
        project: { name: 'test' },
        token_budget: {},
        retrieval: { engine: 'flexsearch' },
        output: { mode: 'invalid' },
        roles: { order: ['dev'] },
      }),
    ).toThrow();
  });
});

describe('servicesFileSchema', () => {
  it('parses valid services', () => {
    const result = servicesFileSchema.parse({
      services: [
        {
          id: 'backend',
          path: './backend',
          type: 'backend',
          lang: 'go',
          description: 'Core API',
        },
      ],
    });
    expect(result.services).toHaveLength(1);
    expect(result.services[0]?.stack).toEqual([]);
  });

  it('rejects empty services array', () => {
    expect(() => servicesFileSchema.parse({ services: [] })).toThrow();
  });
});

describe('skillSchema', () => {
  it('parses valid skill', () => {
    const result = skillSchema.parse({
      id: 'ts-conventions',
      name: 'TypeScript Conventions',
      description: 'TS coding standards',
      triggers: ['typescript', 'ts'],
      applicable_roles: ['dev'],
      token_estimate: 500,
    });
    expect(result.lang).toBeNull();
    expect(result.file_patterns).toEqual([]);
  });
});

describe('roleSchema', () => {
  it('parses valid role', () => {
    const result = roleSchema.parse({
      id: 'dev',
      name: 'Developer',
      persona: 'You are a senior developer',
    });
    expect(result.skill_ids).toEqual([]);
  });
});

describe('sessionMetaSchema', () => {
  it('parses valid session meta', () => {
    const result = sessionMetaSchema.parse({
      feature: 'login',
      status: 'pending',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      roles: {
        ba: { status: 'pending' },
      },
    });
    expect(result.service).toBeNull();
    expect(result.roles['ba']?.output).toBeNull();
  });
});

describe('mcpServersFileSchema', () => {
  it('parses valid mcp servers', () => {
    const result = mcpServersFileSchema.parse({
      servers: [
        {
          id: 'sqlite',
          type: 'builtin',
          command: 'npx',
          args: ['@anthropic/mcp-server-sqlite'],
          description: 'SQLite MCP server',
        },
      ],
    });
    expect(result.servers[0]?.env).toEqual({});
  });
});

describe('workflowSchema', () => {
  it('parses valid workflow', () => {
    const result = workflowSchema.parse({
      name: 'new-feature',
      steps: [
        { role: 'ba', needs: null },
        { role: 'dev', needs: 'ba' },
      ],
    });
    expect(result.steps).toHaveLength(2);
  });
});

describe('manifestSchema', () => {
  it('parses valid manifest', () => {
    const result = manifestSchema.parse({
      project_type: 'multi-service',
      schema_version: 1,
      octs_version: '0.0.0',
    });
    expect(result.project_type).toBe('multi-service');
  });
});
