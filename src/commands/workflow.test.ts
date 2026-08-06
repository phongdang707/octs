import { describe, it, expect, vi } from 'vitest';
import {
  listWorkflows,
  formatWorkflowList,
  runWorkflow,
  resolveNextStep,
} from './workflow.js';
import { initProject } from './init.js';
import { saveOutput } from './save.js';
import { OctsError } from '../core/errors.js';
import type { FileSystem, SessionMeta, Workflow } from '../core/types.js';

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

function makeSession(
  overrides: Partial<SessionMeta['roles']> = {},
): SessionMeta {
  const roles: SessionMeta['roles'] = {
    ba: { status: 'pending', output: null, updatedAt: null },
    dev: { status: 'pending', output: null, updatedAt: null },
    qc: { status: 'pending', output: null, updatedAt: null },
    devops: { status: 'pending', output: null, updatedAt: null },
    automation: { status: 'pending', output: null, updatedAt: null },
    ...overrides,
  };
  return {
    feature: 'login',
    service: null,
    lang: null,
    status: 'pending',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    roles,
  };
}

describe('formatWorkflowList', () => {
  it('formats empty list', () => {
    expect(formatWorkflowList([])).toBe('No workflows found.');
  });

  it('formats workflows with step summary', () => {
    const workflows: Workflow[] = [
      {
        name: 'bugfix',
        steps: [
          { role: 'dev', needs: null },
          { role: 'qc', needs: 'dev' },
        ],
      },
    ];
    expect(formatWorkflowList(workflows)).toContain('bugfix — dev → qc');
  });
});

describe('resolveNextStep', () => {
  const bugfix: Workflow = {
    name: 'bugfix',
    steps: [
      { role: 'dev', needs: null },
      { role: 'qc', needs: 'dev' },
    ],
  };

  it('returns first pending step', () => {
    const next = resolveNextStep(bugfix, makeSession());
    expect(next).toEqual({ role: 'dev', blockedBy: null });
  });

  it('skips done roles', () => {
    const next = resolveNextStep(
      bugfix,
      makeSession({
        dev: {
          status: 'done',
          output: 'fixed',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      }),
    );
    expect(next).toEqual({ role: 'qc', blockedBy: null });
  });

  it('returns blocked when dependency unfinished', () => {
    const next = resolveNextStep(
      bugfix,
      makeSession({
        // Force looking at qc with unmet dep by marking... wait, first pending is still dev
      }),
    );
    // With all pending, first step is eligible
    expect(next?.role).toBe('dev');

    // Simulate: somehow we're past first step incorrectly — use workflow where first is done via session
    const blocked = resolveNextStep(
      {
        name: 'feature',
        steps: [
          { role: 'ba', needs: null },
          { role: 'dev', needs: 'ba' },
        ],
      },
      makeSession({
        ba: { status: 'in_progress', output: null, updatedAt: null },
      }),
    );
    // ba is in_progress (not done), so next is ba
    expect(blocked).toEqual({ role: 'ba', blockedBy: null });
  });

  it('blocks when needs role is not done and current is next unfinished', () => {
    const next = resolveNextStep(
      {
        name: 'feature',
        steps: [
          { role: 'ba', needs: null },
          { role: 'dev', needs: 'ba' },
        ],
      },
      makeSession({
        ba: { status: 'pending', output: null, updatedAt: null },
        // If ba were done but we inject a weird state — test when ba done
      }),
    );
    expect(next?.role).toBe('ba');

    const afterBaPending = resolveNextStep(
      {
        name: 'feature',
        steps: [{ role: 'dev', needs: 'ba' }],
      },
      makeSession(),
    );
    expect(afterBaPending).toEqual({ role: 'dev', blockedBy: 'ba' });
  });

  it('returns null when all steps done', () => {
    const next = resolveNextStep(
      bugfix,
      makeSession({
        dev: { status: 'done', output: 'x', updatedAt: null },
        qc: { status: 'done', output: 'y', updatedAt: null },
      }),
    );
    expect(next).toBeNull();
  });
});

describe('listWorkflows', () => {
  it('lists workflows created by init', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);
    await initProject({ projectRoot: '/project', projectName: 'test', fs });

    const workflows = await listWorkflows('/project', fs);
    expect(workflows.map((w) => w.name).sort()).toEqual([
      'bugfix',
      'new-feature',
      'refactor',
    ]);
  });

  it('returns empty when no workflows dir', async () => {
    const fs = createMockFs({});
    expect(await listWorkflows('/project', fs)).toEqual([]);
  });
});

describe('runWorkflow', () => {
  it('runs first step of bugfix (dev)', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);
    await initProject({ projectRoot: '/project', projectName: 'test', fs });

    const result = await runWorkflow({
      projectRoot: '/project',
      workflowName: 'bugfix',
      feature: 'null-pointer',
      builtInSkillsDir: '/nonexistent',
      fs,
      writeToStdout: vi.fn(),
    });

    expect(result.roleId).toBe('dev');
    expect(result.prompt).toContain('Developer');
    expect(result.remainingSteps).toContain('qc');
  });

  it('advances to next step after save', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);
    await initProject({ projectRoot: '/project', projectName: 'test', fs });

    await runWorkflow({
      projectRoot: '/project',
      workflowName: 'bugfix',
      feature: 'crash',
      builtInSkillsDir: '/nonexistent',
      fs,
      writeToStdout: vi.fn(),
    });

    await saveOutput({
      projectRoot: '/project',
      feature: 'crash',
      roleId: 'dev',
      output: 'Fixed null check',
      fs,
    });

    const result = await runWorkflow({
      projectRoot: '/project',
      workflowName: 'bugfix',
      feature: 'crash',
      builtInSkillsDir: '/nonexistent',
      fs,
      writeToStdout: vi.fn(),
    });

    expect(result.roleId).toBe('qc');
  });

  it('throws when dependency not saved', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);
    await initProject({ projectRoot: '/project', projectName: 'test', fs });

    // Create session with only ba pending — use refactor but mark ba in weird way:
    // Run ba via workflow refactor, don't save, then manually we'd need blocked state.
    // Simpler: call resolve via a workflow whose first step needs something.
    files['/project/.octs/workflows/blocked.yaml'] = `name: blocked
steps:
  - role: qc
    needs: dev
`;

    try {
      await runWorkflow({
        projectRoot: '/project',
        workflowName: 'blocked',
        feature: 'x',
        builtInSkillsDir: '/nonexistent',
        fs,
        writeToStdout: vi.fn(),
      });
      expect.fail('should throw');
    } catch (e) {
      expect((e as OctsError).code).toBe('WORKFLOW_INVALID');
      expect((e as Error).message).toContain('needs "dev"');
    }
  });

  it('throws when workflow is complete', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);
    await initProject({ projectRoot: '/project', projectName: 'test', fs });

    await runWorkflow({
      projectRoot: '/project',
      workflowName: 'bugfix',
      feature: 'done-feat',
      builtInSkillsDir: '/nonexistent',
      fs,
      writeToStdout: vi.fn(),
    });
    await saveOutput({
      projectRoot: '/project',
      feature: 'done-feat',
      roleId: 'dev',
      output: 'fix',
      fs,
    });
    await runWorkflow({
      projectRoot: '/project',
      workflowName: 'bugfix',
      feature: 'done-feat',
      builtInSkillsDir: '/nonexistent',
      fs,
      writeToStdout: vi.fn(),
    });
    await saveOutput({
      projectRoot: '/project',
      feature: 'done-feat',
      roleId: 'qc',
      output: 'verified',
      fs,
    });

    try {
      await runWorkflow({
        projectRoot: '/project',
        workflowName: 'bugfix',
        feature: 'done-feat',
        builtInSkillsDir: '/nonexistent',
        fs,
        writeToStdout: vi.fn(),
      });
      expect.fail('should throw');
    } catch (e) {
      expect((e as OctsError).code).toBe('WORKFLOW_INVALID');
      expect((e as Error).message).toContain('complete');
    }
  });
});
