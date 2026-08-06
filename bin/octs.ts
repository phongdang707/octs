import { Command } from 'commander';
import { resolve, join, dirname } from 'path';
import { fileURLToPath } from 'url';
import * as nodeFs from 'fs/promises';
import { initProject } from '../src/commands/init.js';
import { runRole } from '../src/commands/run.js';
import { saveOutput } from '../src/commands/save.js';
import { searchHistory, formatSearchResults } from '../src/commands/history.js';
import {
  addRole,
  listRoles,
  removeRole,
  formatRoleList,
} from '../src/commands/role.js';
import {
  listServices,
  addService,
  validateServices,
  formatServiceList,
} from '../src/commands/service.js';
import { scanProject } from '../src/commands/scan.js';
import {
  migrateList,
  migrateApprove,
  migrateFinalize,
  formatMigrateList,
} from '../src/commands/migrate.js';
import {
  listMcpServers,
  addMcpServer,
  testMcpServer,
  formatMcpList,
} from '../src/commands/mcp.js';
import {
  listWorkflows,
  formatWorkflowList,
  runWorkflow,
} from '../src/commands/workflow.js';
import {
  generateInstructions,
  resolveTargets,
} from '../src/core/instruction-generator.js';
import { loadConfig } from '../src/core/config-loader.js';
import type { FileSystem } from '../src/core/types.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const fsAdapter: FileSystem = {
  readFile: (path, encoding) => nodeFs.readFile(path, encoding),
  writeFile: (path, content) => nodeFs.writeFile(path, content, 'utf-8'),
  mkdir: (path, opts) => nodeFs.mkdir(path, opts).then(() => undefined),
  readdir: (path) => nodeFs.readdir(path),
  stat: (path) => nodeFs.stat(path),
  exists: async (path) => {
    try {
      await nodeFs.access(path);
      return true;
    } catch {
      return false;
    }
  },
  rm: (path, opts) => nodeFs.rm(path, opts),
};

function getBuiltInSkillsDir(): string {
  return join(__dirname, '..', 'src', 'built-in-skills');
}

const program = new Command();

program
  .name('octs')
  .description(
    'OCTS — Optimized Chat & Team Simulation. Context compiler for AI coding assistants.',
  )
  .version('0.0.0');

program
  .command('init')
  .description('Initialize .octs/ in the current project')
  .option('--mode <mode>', 'Init mode (new or existing)', 'new')
  .option(
    '--target <target>',
    'Target IDE (all, claude-code, cursor, copilot)',
    'claude-code',
  )
  .option('--name <name>', 'Project name')
  .action(async (opts) => {
    const projectRoot = resolve('.');
    try {
      await initProject({
        projectRoot,
        projectName: opts.name,
        mode: opts.mode,
        target: opts.target,
        fs: fsAdapter,
      });
      process.stdout.write(`OCTS initialized in ${projectRoot}/.octs/\n`);
    } catch (e) {
      process.stderr.write(`Error: ${(e as Error).message}\n`);
      process.exit(1);
    }
  });

program
  .command('run <feature>')
  .description('Generate prompt for a role')
  .requiredOption(
    '--role <role>',
    'Role to run (ba, dev, qc, devops, automation)',
  )
  .option('--service <service>', 'Target service ID')
  .option('--lang <lang>', 'Language override')
  .action(async (feature, opts) => {
    const projectRoot = resolve('.');
    try {
      await runRole({
        projectRoot,
        feature,
        roleId: opts.role,
        builtInSkillsDir: getBuiltInSkillsDir(),
        fs: fsAdapter,
        service: opts.service,
        lang: opts.lang,
      });
    } catch (e) {
      process.stderr.write(`Error: ${(e as Error).message}\n`);
      process.exit(1);
    }
  });

program
  .command('save <feature>')
  .description('Save role output to session')
  .requiredOption('--role <role>', 'Role that produced the output')
  .requiredOption('--output <output>', 'Output content to save')
  .action(async (feature, opts) => {
    const projectRoot = resolve('.');
    try {
      await saveOutput({
        projectRoot,
        feature,
        roleId: opts.role,
        output: opts.output,
        fs: fsAdapter,
      });
      process.stdout.write(`Saved ${opts.role} output for "${feature}"\n`);
    } catch (e) {
      process.stderr.write(`Error: ${(e as Error).message}\n`);
      process.exit(1);
    }
  });

const roleCmd = program.command('role').description('Manage project roles');

roleCmd
  .command('list')
  .description('List all roles')
  .action(async () => {
    const projectRoot = resolve('.');
    try {
      const roles = await listRoles(projectRoot, fsAdapter);
      process.stdout.write(formatRoleList(roles) + '\n');
    } catch (e) {
      process.stderr.write(`Error: ${(e as Error).message}\n`);
      process.exit(1);
    }
  });

roleCmd
  .command('add <id>')
  .description('Add a new role')
  .requiredOption('--name <name>', 'Display name for the role')
  .requiredOption('--persona <persona>', 'Persona description')
  .option('--before <role>', 'Insert before this role in the order')
  .option('--after <role>', 'Insert after this role in the order')
  .action(async (id, opts) => {
    const projectRoot = resolve('.');
    try {
      const position = opts.before
        ? 'before'
        : opts.after
          ? 'after'
          : undefined;
      const relativeTo = opts.before ?? opts.after;
      const role = await addRole({
        projectRoot,
        roleId: id,
        name: opts.name,
        persona: opts.persona,
        position,
        relativeTo,
        fs: fsAdapter,
      });
      process.stdout.write(`Added role "${role.id}" (${role.name})\n`);
    } catch (e) {
      process.stderr.write(`Error: ${(e as Error).message}\n`);
      process.exit(1);
    }
  });

roleCmd
  .command('remove <id>')
  .description('Remove a role')
  .action(async (id) => {
    const projectRoot = resolve('.');
    try {
      await removeRole(projectRoot, id, fsAdapter);
      process.stdout.write(`Removed role "${id}"\n`);
    } catch (e) {
      process.stderr.write(`Error: ${(e as Error).message}\n`);
      process.exit(1);
    }
  });

const serviceCmd = program
  .command('service')
  .description('Manage project services');

serviceCmd
  .command('list')
  .description('List all services')
  .action(async () => {
    const projectRoot = resolve('.');
    try {
      const services = await listServices(projectRoot, fsAdapter);
      process.stdout.write(formatServiceList(services) + '\n');
    } catch (e) {
      process.stderr.write(`Error: ${(e as Error).message}\n`);
      process.exit(1);
    }
  });

serviceCmd
  .command('add <id>')
  .description('Add a new service')
  .requiredOption('--path <path>', 'Service path')
  .requiredOption('--lang <lang>', 'Programming language')
  .requiredOption(
    '--type <type>',
    'Service type (backend, frontend, service, worker, infra)',
  )
  .requiredOption('--description <desc>', 'Service description')
  .option('--framework <framework>', 'Framework name')
  .option('--stack <items>', 'Comma-separated stack items')
  .action(async (id, opts) => {
    const projectRoot = resolve('.');
    try {
      const entry = await addService({
        projectRoot,
        serviceId: id,
        path: opts.path,
        lang: opts.lang,
        type: opts.type,
        description: opts.description,
        framework: opts.framework,
        stack: opts.stack
          ? (opts.stack as string).split(',').map((s: string) => s.trim())
          : undefined,
        fs: fsAdapter,
      });
      process.stdout.write(`Added service "${entry.id}" (${entry.lang})\n`);
    } catch (e) {
      process.stderr.write(`Error: ${(e as Error).message}\n`);
      process.exit(1);
    }
  });

serviceCmd
  .command('validate')
  .description('Validate services against .gitmodules')
  .action(async () => {
    const projectRoot = resolve('.');
    try {
      const result = await validateServices(projectRoot, fsAdapter);
      if (result.valid) {
        process.stdout.write('All service paths match .gitmodules.\n');
      } else {
        process.stderr.write(
          `Validation failed:\n${result.errors.join('\n')}\n`,
        );
        process.exit(1);
      }
    } catch (e) {
      process.stderr.write(`Error: ${(e as Error).message}\n`);
      process.exit(1);
    }
  });

program
  .command('scan')
  .description('Scan services and generate migration drafts')
  .action(async () => {
    const projectRoot = resolve('.');
    try {
      const report = await scanProject({ projectRoot, fs: fsAdapter });
      process.stdout.write(
        `Scanned ${report.services.length} service(s). Drafts generated in .octs/migration/generated-drafts/\n`,
      );
    } catch (e) {
      process.stderr.write(`Error: ${(e as Error).message}\n`);
      process.exit(1);
    }
  });

const migrateCmd = program
  .command('migrate')
  .description('Manage migration from existing project');

migrateCmd
  .command('list')
  .description('List migration review status')
  .action(async () => {
    const projectRoot = resolve('.');
    try {
      const items = await migrateList(projectRoot, fsAdapter);
      process.stdout.write(formatMigrateList(items) + '\n');
    } catch (e) {
      process.stderr.write(`Error: ${(e as Error).message}\n`);
      process.exit(1);
    }
  });

migrateCmd
  .command('approve <service>')
  .description('Approve a service migration draft')
  .action(async (service) => {
    const projectRoot = resolve('.');
    try {
      await migrateApprove(projectRoot, service, fsAdapter);
      process.stdout.write(`Approved migration for "${service}"\n`);
    } catch (e) {
      process.stderr.write(`Error: ${(e as Error).message}\n`);
      process.exit(1);
    }
  });

migrateCmd
  .command('finalize')
  .description('Finalize migration and clean up')
  .action(async () => {
    const projectRoot = resolve('.');
    try {
      await migrateFinalize(projectRoot, fsAdapter);
      process.stdout.write(
        'Migration finalized. migration/ directory cleaned up.\n',
      );
    } catch (e) {
      process.stderr.write(`Error: ${(e as Error).message}\n`);
      process.exit(1);
    }
  });

const historyCmd = program
  .command('history')
  .description('Search session history');

historyCmd
  .command('search <query>')
  .description('Search history by keyword')
  .option('--role <role>', 'Filter by role')
  .option('--service <service>', 'Filter by service')
  .option('--max <max>', 'Max results', '10')
  .action(async (query, opts) => {
    const projectRoot = resolve('.');
    try {
      const results = await searchHistory({
        projectRoot,
        query,
        role: opts.role,
        service: opts.service,
        maxResults: parseInt(opts.max, 10),
        fs: fsAdapter,
      });
      process.stdout.write(formatSearchResults(results) + '\n');
    } catch (e) {
      process.stderr.write(`Error: ${(e as Error).message}\n`);
      process.exit(1);
    }
  });

const mcpCmd = program.command('mcp').description('Manage MCP servers');

mcpCmd
  .command('list')
  .description('List configured MCP servers')
  .action(async () => {
    const projectRoot = resolve('.');
    try {
      const servers = await listMcpServers(projectRoot, fsAdapter);
      process.stdout.write(formatMcpList(servers) + '\n');
    } catch (e) {
      process.stderr.write(`Error: ${(e as Error).message}\n`);
      process.exit(1);
    }
  });

mcpCmd
  .command('add <id>')
  .description('Add an MCP server')
  .requiredOption('--command <command>', 'Server command')
  .requiredOption('--description <desc>', 'Server description')
  .option('--type <type>', 'Server type (builtin or custom)', 'custom')
  .option('--args <args>', 'Comma-separated arguments')
  .action(async (id, opts) => {
    const projectRoot = resolve('.');
    try {
      const entry = await addMcpServer({
        projectRoot,
        serverId: id,
        type: opts.type,
        command: opts.command,
        description: opts.description,
        args: opts.args
          ? (opts.args as string).split(',').map((s: string) => s.trim())
          : undefined,
        fs: fsAdapter,
      });
      process.stdout.write(`Added MCP server "${entry.id}"\n`);
    } catch (e) {
      process.stderr.write(`Error: ${(e as Error).message}\n`);
      process.exit(1);
    }
  });

mcpCmd
  .command('test <id>')
  .description('Test an MCP server')
  .action(async (id) => {
    const projectRoot = resolve('.');
    try {
      const result = await testMcpServer(projectRoot, id, fsAdapter);
      if (result.success) {
        process.stdout.write(
          `✓ ${result.serverId}: ${result.output.slice(0, 200)}\n`,
        );
      } else {
        process.stderr.write(`✗ ${result.serverId}: ${result.output}\n`);
        process.exit(1);
      }
    } catch (e) {
      process.stderr.write(`Error: ${(e as Error).message}\n`);
      process.exit(1);
    }
  });

program
  .command('generate')
  .description('Generate IDE instruction files')
  .option(
    '--target <target>',
    'Target IDE (all, claude-code, cursor, copilot)',
    'all',
  )
  .action(async (opts) => {
    const projectRoot = resolve('.');
    try {
      const config = await loadConfig(projectRoot, fsAdapter);
      const targets = resolveTargets(opts.target);
      const created = await generateInstructions({
        projectRoot,
        config,
        targets,
        fs: fsAdapter,
      });
      process.stdout.write(`Generated ${created.length} instruction file(s)\n`);
    } catch (e) {
      process.stderr.write(`Error: ${(e as Error).message}\n`);
      process.exit(1);
    }
  });

const workflowCmd = program
  .command('workflow')
  .description('Manage and run custom workflows');

workflowCmd
  .command('list')
  .description('List available workflows')
  .action(async () => {
    const projectRoot = resolve('.');
    try {
      const workflows = await listWorkflows(projectRoot, fsAdapter);
      process.stdout.write(formatWorkflowList(workflows) + '\n');
    } catch (e) {
      process.stderr.write(`Error: ${(e as Error).message}\n`);
      process.exit(1);
    }
  });

workflowCmd
  .command('run <name>')
  .description('Run the next step of a workflow for a feature')
  .requiredOption('--feature <feature>', 'Feature slug')
  .option('--service <service>', 'Target service ID')
  .option('--lang <lang>', 'Language override')
  .action(async (name, opts) => {
    const projectRoot = resolve('.');
    try {
      const result = await runWorkflow({
        projectRoot,
        workflowName: name,
        feature: opts.feature,
        builtInSkillsDir: getBuiltInSkillsDir(),
        fs: fsAdapter,
        service: opts.service,
        lang: opts.lang,
      });
      if (result.remainingSteps.length > 0) {
        process.stderr.write(
          `\n[workflow:${result.workflow.name}] ran role=${result.roleId}. ` +
            `Remaining: ${result.remainingSteps.join(' → ')}\n` +
            `After the AI finishes, save with: octs save ${opts.feature} --role=${result.roleId} --output="..."\n`,
        );
      } else {
        process.stderr.write(
          `\n[workflow:${result.workflow.name}] ran final role=${result.roleId}. ` +
            `Save with: octs save ${opts.feature} --role=${result.roleId} --output="..."\n`,
        );
      }
    } catch (e) {
      process.stderr.write(`Error: ${(e as Error).message}\n`);
      process.exit(1);
    }
  });

program.parse();
