import { describe, it, expect } from 'vitest';
import {
  generateInstructions,
  resolveTargets,
  getTargetPath,
} from './instruction-generator.js';
import type { OctsConfig, FileSystem } from './types.js';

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
    async readdir() {
      return [];
    },
    async stat(path: string) {
      return {
        isFile: () => path in files,
        isDirectory: () => false,
      };
    },
    async exists(path: string) {
      return path in files;
    },
    async rm() {},
  };
}

const CONFIG: OctsConfig = {
  version: 1,
  project: { name: 'test-app', type: 'single', default_lang: 'typescript' },
  token_budget: { max_context_tokens: 4000, max_skill_tokens: 2000 },
  retrieval: { engine: 'flexsearch' as const, max_results: 5 },
  output: { mode: 'stdout' as const },
  roles: { order: ['ba', 'dev', 'qc'] },
};

describe('resolveTargets', () => {
  it('returns all targets for "all"', () => {
    const targets = resolveTargets('all');
    expect(targets).toContain('claude-code');
    expect(targets).toContain('cursor');
    expect(targets).toContain('copilot');
  });

  it('returns single target', () => {
    expect(resolveTargets('cursor')).toEqual(['cursor']);
  });
});

describe('getTargetPath', () => {
  it('returns CLAUDE.md for claude-code', () => {
    expect(getTargetPath('/app', 'claude-code')).toBe('/app/CLAUDE.md');
  });

  it('returns .cursorrules for cursor', () => {
    expect(getTargetPath('/app', 'cursor')).toBe('/app/.cursorrules');
  });

  it('returns copilot instructions path', () => {
    expect(getTargetPath('/app', 'copilot')).toBe(
      '/app/.github/copilot-instructions.md',
    );
  });
});

describe('generateInstructions', () => {
  it('creates CLAUDE.md for claude-code target', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    const created = await generateInstructions({
      projectRoot: '/app',
      config: CONFIG,
      targets: ['claude-code'],
      fs,
    });

    expect(created).toHaveLength(1);
    expect(files['/app/CLAUDE.md']).toContain('OCTS');
    expect(files['/app/CLAUDE.md']).toContain('test-app');
    expect(files['/app/CLAUDE.md']).toContain('--role=ba');
    expect(files['/app/CLAUDE.md']).toContain('<!-- OCTS-MANAGED -->');
  });

  it('creates .cursorrules for cursor target', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    await generateInstructions({
      projectRoot: '/app',
      config: CONFIG,
      targets: ['cursor'],
      fs,
    });

    expect(files['/app/.cursorrules']).toContain('Cursor-Specific');
  });

  it('creates copilot instructions', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    await generateInstructions({
      projectRoot: '/app',
      config: CONFIG,
      targets: ['copilot'],
      fs,
    });

    expect(files['/app/.github/copilot-instructions.md']).toContain(
      'Copilot-Specific',
    );
  });

  it('creates all targets when multiple specified', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    const created = await generateInstructions({
      projectRoot: '/app',
      config: CONFIG,
      targets: ['claude-code', 'cursor', 'copilot'],
      fs,
    });

    expect(created).toHaveLength(3);
    expect(files['/app/CLAUDE.md']).toBeDefined();
    expect(files['/app/.cursorrules']).toBeDefined();
    expect(files['/app/.github/copilot-instructions.md']).toBeDefined();
  });

  it('is idempotent — replaces OCTS-managed content on re-run', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    await generateInstructions({
      projectRoot: '/app',
      config: CONFIG,
      targets: ['claude-code'],
      fs,
    });

    const firstContent = files['/app/CLAUDE.md']!;
    const markerCount1 = (firstContent.match(/<!-- OCTS-MANAGED -->/g) ?? [])
      .length;
    expect(markerCount1).toBe(2);

    await generateInstructions({
      projectRoot: '/app',
      config: CONFIG,
      targets: ['claude-code'],
      fs,
    });

    const secondContent = files['/app/CLAUDE.md']!;
    const markerCount2 = (secondContent.match(/<!-- OCTS-MANAGED -->/g) ?? [])
      .length;
    expect(markerCount2).toBe(2);
  });

  it('preserves existing content and appends OCTS section', async () => {
    const files: Record<string, string> = {
      '/app/CLAUDE.md': '# My Project\n\nExisting instructions.\n',
    };
    const fs = createMockFs(files);

    await generateInstructions({
      projectRoot: '/app',
      config: CONFIG,
      targets: ['claude-code'],
      fs,
    });

    expect(files['/app/CLAUDE.md']).toContain('Existing instructions.');
    expect(files['/app/CLAUDE.md']).toContain('OCTS');
  });

  it('includes role workflow steps', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    await generateInstructions({
      projectRoot: '/app',
      config: CONFIG,
      targets: ['claude-code'],
      fs,
    });

    expect(files['/app/CLAUDE.md']).toContain('--role=ba');
    expect(files['/app/CLAUDE.md']).toContain('--role=dev');
    expect(files['/app/CLAUDE.md']).toContain('--role=qc');
  });

  it('includes project metadata', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    await generateInstructions({
      projectRoot: '/app',
      config: CONFIG,
      targets: ['claude-code'],
      fs,
    });

    expect(files['/app/CLAUDE.md']).toContain('typescript');
    expect(files['/app/CLAUDE.md']).toContain('single');
  });
});
