import { describe, it, expect, vi } from 'vitest';
import { initProject } from '../../src/commands/init.js';
import { runRole } from '../../src/commands/run.js';
import { saveOutput } from '../../src/commands/save.js';
import { getSession, getRoleOutput } from '../../src/core/session-manager.js';
import type { FileSystem } from '../../src/core/types.js';
import { stringify as toYaml } from 'yaml';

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

describe('Integration: init → run → save → run', () => {
  it('completes full workflow: init, run BA, save BA, run Dev with BA context', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);
    const stdout = vi.fn();

    // Step 1: Init project
    await initProject({
      projectRoot: '/project',
      projectName: 'test-app',
      fs,
    });

    expect(files['/project/.octs/config.yaml']).toBeDefined();
    expect(files['/project/CLAUDE.md']).toBeDefined();

    // Step 2: Run BA role
    const baPrompt = await runRole({
      projectRoot: '/project',
      feature: 'login',
      roleId: 'ba',
      builtInSkillsDir: '/nonexistent-skills',
      fs,
      writeToStdout: stdout,
    });

    expect(baPrompt).toContain('Business Analyst');
    expect(baPrompt).toContain('login');

    // Verify session was created
    const sessionAfterRun = await getSession('/project', 'login', fs);
    expect(sessionAfterRun.roles['ba']?.status).toBe('in_progress');

    // Step 3: Save BA output
    const baOutput = `# Login Feature Specification

## Summary
Users can log in with email and password.

## Requirements
- Email validation
- Password minimum 8 characters
- Rate limiting on failed attempts

## Acceptance Criteria
- User sees login form
- Successful login redirects to dashboard
- Failed login shows error message`;

    await saveOutput({
      projectRoot: '/project',
      feature: 'login',
      roleId: 'ba',
      output: baOutput,
      fs,
    });

    // Verify BA output is saved
    const sessionAfterSave = await getSession('/project', 'login', fs);
    expect(sessionAfterSave.roles['ba']?.status).toBe('done');

    const savedBa = await getRoleOutput('/project', 'login', 'ba', fs);
    expect(savedBa).toContain('Login Feature Specification');

    // Step 4: Run Dev role — should include BA output as context
    stdout.mockClear();
    const devPrompt = await runRole({
      projectRoot: '/project',
      feature: 'login',
      roleId: 'dev',
      builtInSkillsDir: '/nonexistent-skills',
      fs,
      writeToStdout: stdout,
    });

    expect(devPrompt).toContain('Developer');
    expect(devPrompt).toContain('Previous Roles Output');
    expect(devPrompt).toContain('Output from ba');
    expect(devPrompt).toContain('Login Feature Specification');
    expect(devPrompt).toContain('email and password');
  });

  it('skills are included when keywords match', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);

    await initProject({
      projectRoot: '/project',
      projectName: 'api-app',
      fs,
    });

    // Add a built-in skill
    const skill = {
      id: 'api-design-rest',
      name: 'REST API Design',
      description: 'REST patterns',
      triggers: ['api', 'rest', 'endpoint'],
      file_patterns: [],
      applicable_roles: ['dev', 'ba'],
      token_estimate: 500,
      lang: null,
    };
    files['/builtin/typescript/api-design-rest/skill.yaml'] = toYaml(skill);
    files['/builtin/typescript/api-design-rest/prompt.md'] =
      '# REST API\nUse proper HTTP methods and status codes.';

    const prompt = await runRole({
      projectRoot: '/project',
      feature: 'api-users-endpoint',
      roleId: 'dev',
      builtInSkillsDir: '/builtin',
      fs: createMockFs(files),
      writeToStdout: vi.fn(),
    });

    expect(prompt).toContain('Applicable Skills');
    expect(prompt).toContain('REST API');
    expect(prompt).toContain('HTTP methods');
  });

  it('multiple roles complete in sequence', async () => {
    const files: Record<string, string> = {};
    const fs = createMockFs(files);
    const stdout = vi.fn();

    await initProject({ projectRoot: '/project', fs });

    // BA
    await runRole({
      projectRoot: '/project',
      feature: 'signup',
      roleId: 'ba',
      builtInSkillsDir: '/none',
      fs,
      writeToStdout: stdout,
    });
    await saveOutput({
      projectRoot: '/project',
      feature: 'signup',
      roleId: 'ba',
      output: 'BA: Signup requires email verification.',
      fs,
    });

    // Dev
    await runRole({
      projectRoot: '/project',
      feature: 'signup',
      roleId: 'dev',
      builtInSkillsDir: '/none',
      fs,
      writeToStdout: stdout,
    });
    await saveOutput({
      projectRoot: '/project',
      feature: 'signup',
      roleId: 'dev',
      output: 'Dev: Implemented signup with email verification.',
      fs,
    });

    // QC — should see both BA and Dev output
    const qcPrompt = await runRole({
      projectRoot: '/project',
      feature: 'signup',
      roleId: 'qc',
      builtInSkillsDir: '/none',
      fs,
      writeToStdout: stdout,
    });

    expect(qcPrompt).toContain('Output from ba');
    expect(qcPrompt).toContain('Output from dev');
    expect(qcPrompt).toContain('email verification');

    // Check final session state
    const session = await getSession('/project', 'signup', fs);
    expect(session.roles['ba']?.status).toBe('done');
    expect(session.roles['dev']?.status).toBe('done');
    expect(session.roles['qc']?.status).toBe('in_progress');
  });
});
