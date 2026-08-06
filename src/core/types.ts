import type { z } from 'zod';
import type {
  configSchema,
  servicesFileSchema,
  skillSchema,
  roleSchema,
  sessionMetaSchema,
  mcpServersFileSchema,
  mcpMappingsFileSchema,
  workflowSchema,
  manifestSchema,
  scanReportSchema,
  reviewStatusSchema,
} from './schemas.js';

/** Platform-level configuration from `.octs/config.yaml` */
export type OctsConfig = z.infer<typeof configSchema>;

/** Services declaration from `.octs/services.yaml` */
export type ServicesFile = z.infer<typeof servicesFileSchema>;

/** Single service entry */
export type ServiceEntry = ServicesFile['services'][number];

/** Service type discriminator */
export type ServiceType = ServiceEntry['type'];

/** Single skill metadata from `skill.yaml` */
export type Skill = z.infer<typeof skillSchema>;

/** Role persona from `roles/<role>.yaml` */
export type Role = z.infer<typeof roleSchema>;

/** Session metadata from `history/sessions/<feature>/meta.json` */
export type SessionMeta = z.infer<typeof sessionMetaSchema>;

/** Role status within a session */
export type RoleStatus = SessionMeta['roles'][string];

/** MCP servers file from `mcp/servers.yaml` */
export type McpServersFile = z.infer<typeof mcpServersFileSchema>;

/** MCP mappings file from `mcp/mappings.yaml` */
export type McpMappingsFile = z.infer<typeof mcpMappingsFileSchema>;

/** Workflow definition from `workflows/<name>.yaml` */
export type Workflow = z.infer<typeof workflowSchema>;

/** Manifest from `.octs/manifest.yaml` */
export type Manifest = z.infer<typeof manifestSchema>;

/** Scan report from `migration/scan-report.json` */
export type ScanReport = z.infer<typeof scanReportSchema>;

/** Review status from `migration/review-status.yaml` */
export type ReviewStatus = z.infer<typeof reviewStatusSchema>;

/** Output mode for prompt delivery */
export type OutputMode = OctsConfig['output']['mode'];

/** Session status lifecycle */
export type SessionStatus = 'pending' | 'in_progress' | 'done' | 'failed';

/** Supported project types */
export type ProjectType = 'single' | 'multi-service';

/** Language priority resolution context */
export interface LangContext {
  platformDefault: string | null;
  serviceLang: string | null;
  taskOverride: string | null;
}

/** Resolved service context passed to SkillResolver and PromptComposer */
export interface ServiceContext {
  id: string;
  lang: string;
  framework: string | null;
  stack: string[];
  description: string;
}

/** Filesystem interface for dependency injection */
export interface FileSystem {
  readFile(path: string, encoding: 'utf-8'): Promise<string>;
  writeFile(path: string, content: string): Promise<void>;
  mkdir(path: string, options?: { recursive?: boolean }): Promise<void>;
  readdir(path: string): Promise<string[]>;
  stat(path: string): Promise<{ isFile(): boolean; isDirectory(): boolean }>;
  exists(path: string): Promise<boolean>;
  rm(path: string, options?: { recursive?: boolean }): Promise<void>;
}
