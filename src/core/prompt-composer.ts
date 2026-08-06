import type {
  Role,
  Skill,
  ServiceContext,
  McpServersFile,
  McpMappingsFile,
  FileSystem,
} from './types.js';
import { loadSkillPrompt } from './skill-resolver.js';
import { getRoleOutput } from './session-manager.js';
import { retrieve, type RetrievalFilter } from './retrieval-engine.js';
import { truncateToTokenBudget, countTextTokens } from './token-counter.js';
import { join } from 'path';

/** Options for composing a prompt */
export interface ComposeOptions {
  projectRoot: string;
  feature: string;
  role: Role;
  skills: Skill[];
  skillsDir: string;
  context: Record<string, string>;
  rolesOrder: string[];
  maxContextTokens: number;
  maxSkillTokens: number;
  fs: FileSystem;
  serviceContext?: ServiceContext;
  mcpServers?: McpServersFile;
  mcpMappings?: McpMappingsFile;
  retrievalQuery?: string;
  retrievalFilter?: RetrievalFilter;
  retrievalMaxResults?: number;
}

/**
 * Composes a full prompt for a given role and feature.
 * Order: persona → context → skills → history → relevant sessions → task.
 * Respects token budgets for context and skills.
 */
export async function composePrompt(options: ComposeOptions): Promise<string> {
  const sections: string[] = [];

  sections.push(buildPersonaSection(options.role));

  const contextSection = buildContextSection(options.context);
  sections.push(
    truncateToTokenBudget(contextSection, options.maxContextTokens),
  );

  if (options.serviceContext) {
    sections.push(buildServiceContextSection(options.serviceContext));
  }

  const skillSection = await buildSkillSection(
    options.skills,
    options.skillsDir,
    options.maxSkillTokens,
    options.fs,
  );
  if (skillSection) {
    sections.push(skillSection);
  }

  if (options.mcpServers && options.mcpServers.servers.length > 0) {
    const mcpSection = buildMcpSection(
      options.mcpServers,
      options.mcpMappings,
      options.role.id,
    );
    if (mcpSection) {
      sections.push(mcpSection);
    }
  }

  const historySection = await buildHistorySection(
    options.projectRoot,
    options.feature,
    options.role.id,
    options.rolesOrder,
    options.fs,
  );
  if (historySection) {
    sections.push(historySection);
  }

  if (options.retrievalQuery) {
    const relevantSection = await buildRelevantHistorySection(
      options.projectRoot,
      options.retrievalQuery,
      options.retrievalFilter ?? {},
      options.retrievalMaxResults ?? 3,
      options.maxContextTokens,
      options.fs,
    );
    if (relevantSection) {
      sections.push(relevantSection);
    }
  }

  sections.push(buildTaskSection(options.feature));

  const prompt = sections.filter(Boolean).join('\n\n---\n\n');

  await saveLastContext(options.projectRoot, prompt, options.fs);

  return prompt;
}

function buildPersonaSection(role: Role): string {
  return `## Role: ${role.name}\n\n${role.persona}`;
}

function buildServiceContextSection(ctx: ServiceContext): string {
  const lines = [
    `## Service Context`,
    '',
    `**Service:** ${ctx.id}`,
    `**Language:** ${ctx.lang}`,
  ];
  if (ctx.framework) {
    lines.push(`**Framework:** ${ctx.framework}`);
  }
  if (ctx.stack.length > 0) {
    lines.push(`**Stack:** ${ctx.stack.join(', ')}`);
  }
  lines.push(`**Description:** ${ctx.description}`);
  return lines.join('\n');
}

function buildMcpSection(
  servers: McpServersFile,
  mappings: McpMappingsFile | undefined,
  roleId: string,
): string | null {
  const suggestedIds = mappings?.mappings[roleId]?.suggested ?? [];
  const relevant =
    suggestedIds.length > 0
      ? servers.servers.filter((s) => suggestedIds.includes(s.id))
      : servers.servers;

  if (relevant.length === 0) return null;

  const lines = ['## Available MCP Tools', ''];
  for (const server of relevant) {
    lines.push(`- **${server.id}** (${server.type}): ${server.description}`);
  }
  return lines.join('\n');
}

function buildContextSection(context: Record<string, string>): string {
  const entries = Object.entries(context);
  if (entries.length === 0)
    return '## Project Context\n\nNo project context provided.';

  const parts = entries.map(
    ([filename, content]) => `### ${filename.replace('.md', '')}\n\n${content}`,
  );
  return `## Project Context\n\n${parts.join('\n\n')}`;
}

async function buildSkillSection(
  skills: Skill[],
  skillsDir: string,
  maxTokens: number,
  fs: FileSystem,
): Promise<string | null> {
  if (skills.length === 0) return null;

  const prompts: string[] = [];
  let tokenCount = 0;

  for (const skill of skills) {
    try {
      const content = await loadSkillPrompt(skillsDir, skill.id, fs);
      const contentTokens = countTextTokens(content);
      if (tokenCount + contentTokens > maxTokens) break;
      prompts.push(`### ${skill.name}\n\n${content}`);
      tokenCount += contentTokens;
    } catch {
      // skip skills whose prompt.md is missing
    }
  }

  if (prompts.length === 0) return null;
  return `## Applicable Skills\n\n${prompts.join('\n\n')}`;
}

async function buildHistorySection(
  projectRoot: string,
  feature: string,
  currentRoleId: string,
  rolesOrder: string[],
  fs: FileSystem,
): Promise<string | null> {
  const previousOutputs: string[] = [];

  for (const roleId of rolesOrder) {
    if (roleId === currentRoleId) break;

    const output = await getRoleOutput(projectRoot, feature, roleId, fs);
    if (output) {
      previousOutputs.push(`### Output from ${roleId}\n\n${output}`);
    }
  }

  if (previousOutputs.length === 0) return null;
  return `## Previous Roles Output\n\n${previousOutputs.join('\n\n')}`;
}

async function buildRelevantHistorySection(
  projectRoot: string,
  query: string,
  filter: RetrievalFilter,
  maxResults: number,
  maxTokens: number,
  fs: FileSystem,
): Promise<string | null> {
  const results = await retrieve(
    projectRoot,
    query,
    filter,
    maxResults,
    maxTokens,
    fs,
  );

  if (results.length === 0) return null;

  const parts = results.map(
    (r) =>
      `### ${r.document.feature} (${r.document.role})\n\n${r.document.content}`,
  );

  return `## Relevant History\n\n${parts.join('\n\n')}`;
}

function buildTaskSection(feature: string): string {
  return `## Task\n\nFeature: **${feature}**\n\nPlease complete your role's responsibilities for this feature.`;
}

async function saveLastContext(
  projectRoot: string,
  prompt: string,
  fs: FileSystem,
): Promise<void> {
  try {
    const cacheDir = join(projectRoot, '.octs', 'cache');
    await fs.mkdir(cacheDir, { recursive: true });
    await fs.writeFile(
      join(cacheDir, 'last-context.json'),
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          tokenCount: countTextTokens(prompt),
          promptLength: prompt.length,
          prompt,
        },
        null,
        2,
      ),
    );
  } catch {
    // cache write failure is non-critical
  }
}
