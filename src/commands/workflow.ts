import {
  loadWorkflow,
  listWorkflows as loadAllWorkflows,
  loadConfig,
} from '../core/config-loader.js';
import { getOrCreateSession } from '../core/session-manager.js';
import { OctsError } from '../core/errors.js';
import { runRole } from './run.js';
import type { Workflow, FileSystem, SessionMeta } from '../core/types.js';

/**
 * Lists all workflows defined in the project.
 */
export async function listWorkflows(
  projectRoot: string,
  fs: FileSystem,
): Promise<Workflow[]> {
  return loadAllWorkflows(projectRoot, fs);
}

/**
 * Formats workflow list for CLI display.
 */
export function formatWorkflowList(workflows: Workflow[]): string {
  if (workflows.length === 0) return 'No workflows found.';

  const lines: string[] = [];
  for (const wf of workflows) {
    const stepSummary = wf.steps.map((s) => s.role).join(' → ');
    lines.push(`  ${wf.name} — ${stepSummary}`);
  }
  return lines.join('\n');
}

interface RunWorkflowOptions {
  projectRoot: string;
  workflowName: string;
  feature: string;
  builtInSkillsDir: string;
  fs: FileSystem;
  service?: string;
  lang?: string;
  writeToStdout?: (text: string) => void;
  writeToClipboard?: (text: string) => Promise<void>;
}

export interface RunWorkflowResult {
  prompt: string;
  roleId: string;
  workflow: Workflow;
  remainingSteps: string[];
}

/**
 * Advances a workflow by one step: finds the next eligible role and runs it.
 * Does not auto-chain roles (C3).
 */
export async function runWorkflow(
  options: RunWorkflowOptions,
): Promise<RunWorkflowResult> {
  const { projectRoot, workflowName, feature, fs } = options;

  const workflow = await loadWorkflow(projectRoot, workflowName, fs);
  const config = await loadConfig(projectRoot, fs);

  const session = await getOrCreateSession(
    projectRoot,
    feature,
    config.roles.order,
    fs,
    { service: options.service ?? null, lang: options.lang ?? null },
  );

  const next = resolveNextStep(workflow, session);
  if (!next) {
    throw new OctsError(
      'WORKFLOW_INVALID',
      `Workflow "${workflow.name}" is complete for feature "${feature}".`,
    );
  }

  if (next.blockedBy) {
    throw new OctsError(
      'WORKFLOW_INVALID',
      `Step "${next.role}" needs "${next.blockedBy}" to be done first. ` +
        `Run: octs save ${feature} --role=${next.blockedBy} --output="..."`,
    );
  }

  const prompt = await runRole({
    projectRoot,
    feature,
    roleId: next.role,
    builtInSkillsDir: options.builtInSkillsDir,
    fs,
    service: options.service,
    lang: options.lang,
    writeToStdout: options.writeToStdout,
    writeToClipboard: options.writeToClipboard,
  });

  const remainingSteps = computeRemaining(workflow, session, next.role);

  return {
    prompt,
    roleId: next.role,
    workflow,
    remainingSteps,
  };
}

interface NextStep {
  role: string;
  blockedBy: string | null;
}

/**
 * Finds the next workflow step that is not yet done.
 * Returns blockedBy when dependency is unfinished.
 */
export function resolveNextStep(
  workflow: Workflow,
  session: SessionMeta,
): NextStep | null {
  for (const step of workflow.steps) {
    const roleStatus = session.roles[step.role]?.status ?? 'pending';
    if (roleStatus === 'done') continue;

    if (step.needs !== null) {
      const depStatus = session.roles[step.needs]?.status ?? 'pending';
      if (depStatus !== 'done') {
        return { role: step.role, blockedBy: step.needs };
      }
    }

    return { role: step.role, blockedBy: null };
  }

  return null;
}

function computeRemaining(
  workflow: Workflow,
  session: SessionMeta,
  currentRole: string,
): string[] {
  const remaining: string[] = [];
  for (const step of workflow.steps) {
    if (step.role === currentRole) continue;
    const status = session.roles[step.role]?.status ?? 'pending';
    if (status !== 'done') {
      remaining.push(step.role);
    }
  }
  return remaining;
}
