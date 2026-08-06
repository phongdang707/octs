import { z } from 'zod';

/** Status lifecycle shared across sessions and roles */
const statusEnum = z.enum(['pending', 'in_progress', 'done', 'failed']);

/** `.octs/config.yaml` */
export const configSchema = z.object({
  version: z.number().int().positive(),
  project: z.object({
    name: z.string().min(1),
    type: z.enum(['single', 'multi-service']).default('single'),
    default_lang: z.string().min(1).default('typescript'),
  }),
  token_budget: z.object({
    max_context_tokens: z.number().int().positive().default(4000),
    max_skill_tokens: z.number().int().positive().default(2000),
  }),
  retrieval: z.object({
    engine: z.literal('flexsearch'),
    max_results: z.number().int().positive().default(5),
  }),
  output: z.object({
    mode: z.enum(['clipboard', 'stdout', 'file']),
  }),
  roles: z.object({
    order: z.array(z.string().min(1)).min(1),
  }),
});

/** Single service entry in `services.yaml` */
const serviceEntrySchema = z.object({
  id: z.string().min(1),
  path: z.string().min(1),
  type: z.enum(['backend', 'frontend', 'service', 'worker', 'infra']),
  lang: z.string().min(1),
  framework: z.string().optional(),
  stack: z.array(z.string()).optional().default([]),
  description: z.string().min(1),
});

/** `.octs/services.yaml` */
export const servicesFileSchema = z.object({
  services: z.array(serviceEntrySchema).min(1),
});

/** `skills/<id>/skill.yaml` */
export const skillSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().min(1),
  triggers: z.array(z.string().min(1)).min(1),
  file_patterns: z.array(z.string()).optional().default([]),
  applicable_roles: z.array(z.string().min(1)).min(1),
  token_estimate: z.number().int().positive(),
  lang: z.string().nullable().default(null),
});

/** `roles/<role>.yaml` */
export const roleSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  persona: z.string().min(1),
  skill_ids: z.array(z.string()).default([]),
  default_mcp_suggested: z.array(z.string()).default([]),
});

/** Role status entry within `meta.json` */
const roleStatusSchema = z.object({
  status: statusEnum,
  output: z.string().nullable().default(null),
  updatedAt: z.string().nullable().default(null),
});

/** `history/sessions/<feature>/meta.json` */
export const sessionMetaSchema = z.object({
  feature: z.string().min(1),
  service: z.string().nullable().default(null),
  lang: z.string().nullable().default(null),
  status: statusEnum,
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
  roles: z.record(z.string(), roleStatusSchema),
});

/** Single MCP server entry */
const mcpServerEntrySchema = z.object({
  id: z.string().min(1),
  type: z.enum(['builtin', 'custom']),
  command: z.string().min(1),
  args: z.array(z.string()).default([]),
  env: z.record(z.string(), z.string()).default({}),
  description: z.string().min(1),
});

/** `mcp/servers.yaml` */
export const mcpServersFileSchema = z.object({
  servers: z.array(mcpServerEntrySchema).default([]),
});

/** `mcp/mappings.yaml` */
export const mcpMappingsFileSchema = z.object({
  mappings: z.record(
    z.string(),
    z.object({
      suggested: z.array(z.string()).default([]),
    }),
  ),
});

/** `workflows/<name>.yaml` */
export const workflowSchema = z.object({
  name: z.string().min(1),
  steps: z
    .array(
      z.object({
        role: z.string().min(1),
        needs: z.string().nullable().default(null),
      }),
    )
    .min(1),
});

/** Single service scan entry in `migration/scan-report.json` */
const scanServiceEntrySchema = z.object({
  serviceId: z.string().min(1),
  path: z.string().min(1),
  lang: z.string().min(1),
  filesScanned: z.number().int().nonnegative(),
  directories: z.array(z.string()),
  detectedPatterns: z.array(z.string()),
  scannedAt: z.string().min(1),
});

/** `migration/scan-report.json` */
export const scanReportSchema = z.object({
  projectName: z.string().min(1),
  scannedAt: z.string().min(1),
  services: z.array(scanServiceEntrySchema),
});

/** `migration/review-status.yaml` */
export const reviewStatusSchema = z.object({
  services: z.record(
    z.string(),
    z.object({
      status: z.enum(['pending', 'approved', 'rejected']),
      reviewedAt: z.string().nullable().default(null),
    }),
  ),
});

/** `.octs/manifest.yaml` */
export const manifestSchema = z.object({
  project_type: z.enum(['single', 'multi-service']),
  schema_version: z.number().int().positive(),
  octs_version: z.string().min(1),
});
