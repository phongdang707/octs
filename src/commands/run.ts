import {
  loadConfig,
  loadRole,
  loadContext,
  loadServices,
  loadMcpServers,
  loadMcpMappings,
} from '../core/config-loader.js';
import { resolveSkills } from '../core/skill-resolver.js';
import {
  getOrCreateSession,
  updateRoleStatus,
  getSession,
} from '../core/session-manager.js';
import { composePrompt } from '../core/prompt-composer.js';
import { handleOutput } from '../core/output-handler.js';
import {
  resolveServiceContext,
  resolveLang,
} from '../core/service-resolver.js';
import { OctsError } from '../core/errors.js';
import type { FileSystem, ServiceContext } from '../core/types.js';

interface RunOptions {
  projectRoot: string;
  feature: string;
  roleId: string;
  builtInSkillsDir: string;
  fs: FileSystem;
  writeToStdout?: (text: string) => void;
  writeToClipboard?: (text: string) => Promise<void>;
  service?: string;
  lang?: string;
}

/**
 * Executes a single role run for a feature.
 * Loads config, resolves skills, composes prompt, delivers output.
 */
export async function runRole(options: RunOptions): Promise<string> {
  const { projectRoot, feature, roleId, builtInSkillsDir, fs } = options;

  const config = await loadConfig(projectRoot, fs);
  const role = await loadRole(projectRoot, roleId, fs);

  if (!config.roles.order.includes(roleId)) {
    throw new OctsError(
      'ROLE_NOT_FOUND',
      `Role "${roleId}" is not in roles.order: [${config.roles.order.join(', ')}]`,
    );
  }

  let serviceContext: ServiceContext | undefined;
  let resolvedLang: string | null = null;

  if (options.service) {
    const services = await loadServices(projectRoot, fs);
    serviceContext = resolveServiceContext(services, options.service);
    resolvedLang = resolveLang({
      platformDefault: config.project.default_lang,
      serviceLang: serviceContext.lang,
      taskOverride: options.lang ?? null,
    });
  } else if (options.lang) {
    resolvedLang = resolveLang({
      platformDefault: config.project.default_lang,
      serviceLang: null,
      taskOverride: options.lang,
    });
  }

  await getOrCreateSession(projectRoot, feature, config.roles.order, fs, {
    service: serviceContext?.id ?? null,
    lang: resolvedLang,
  });

  const session = await getSession(projectRoot, feature, fs);
  const currentStatus = session.roles[roleId]?.status;
  if (currentStatus !== 'in_progress') {
    await updateRoleStatus(
      projectRoot,
      feature,
      roleId,
      'in_progress',
      null,
      fs,
    );
  }

  const context = await loadContext(projectRoot, fs);
  const mcpServers = await loadMcpServers(projectRoot, fs);
  const mcpMappings = await loadMcpMappings(projectRoot, fs);

  const skills = await resolveSkills(
    projectRoot,
    builtInSkillsDir,
    feature,
    roleId,
    fs,
    resolvedLang,
  );

  const prompt = await composePrompt({
    projectRoot,
    feature,
    role,
    skills,
    skillsDir: builtInSkillsDir,
    context,
    rolesOrder: config.roles.order,
    maxContextTokens: config.token_budget.max_context_tokens,
    maxSkillTokens: config.token_budget.max_skill_tokens,
    serviceContext,
    mcpServers,
    mcpMappings,
    fs,
  });

  await handleOutput({
    mode: config.output.mode,
    content: prompt,
    writeToStdout: options.writeToStdout,
    writeToClipboard: options.writeToClipboard,
  });

  return prompt;
}
