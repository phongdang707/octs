import { join, basename } from 'path';
import { OctsError } from '../core/errors.js';
import {
  generateInstructions,
  resolveTargets,
} from '../core/instruction-generator.js';
import { loadConfig } from '../core/config-loader.js';
import type { FileSystem } from '../core/types.js';

const OCTS_DIR = '.octs';

interface InitOptions {
  projectRoot: string;
  projectName?: string;
  mode?: 'new' | 'existing';
  target?: string;
  fs: FileSystem;
}

const DEFAULT_CONTEXT_FILES: Record<string, string> = {
  'tech-stack.md': '# Tech Stack\n\nDescribe your technology stack here.\n',
  'constraints.md':
    '# Constraints\n\nList your project constraints and business rules.\n',
  'glossary.md': '# Glossary\n\nDefine domain-specific terms here.\n',
  'conventions.md':
    '# Conventions\n\nDescribe coding conventions and patterns.\n',
};

const GITIGNORE_CONTENT = `.octs/history/
.octs/cache/
.octs/migration/
`;

/**
 * Initializes a new `.octs/` directory in the project root.
 * Creates config, manifest, roles, context, and instruction file.
 */
export async function initProject(options: InitOptions): Promise<void> {
  const { projectRoot, fs } = options;
  const octsDir = join(projectRoot, OCTS_DIR);
  const name = options.projectName ?? basename(projectRoot);

  const exists = await fs.exists(join(octsDir, 'config.yaml'));
  if (exists) {
    throw new OctsError(
      'INIT_FAILED',
      `OCTS already initialized in ${projectRoot}. Remove .octs/ to re-init.`,
    );
  }

  const isExisting = options.mode === 'existing';
  const hasGitmodules = await fs.exists(join(projectRoot, '.gitmodules'));
  const isMultiService = hasGitmodules;

  const dirs = [
    octsDir,
    join(octsDir, 'context'),
    join(octsDir, 'architecture'),
    join(octsDir, 'architecture', 'decisions'),
    join(octsDir, 'skills'),
    join(octsDir, 'roles'),
    join(octsDir, 'mcp'),
    join(octsDir, 'workflows'),
    join(octsDir, 'history', 'sessions'),
    join(octsDir, 'history', 'index'),
    join(octsDir, 'targets'),
    join(octsDir, 'cache'),
  ];

  if (isMultiService) {
    dirs.push(join(octsDir, 'architecture', 'services'));
  }

  for (const dir of dirs) {
    await fs.mkdir(dir, { recursive: true });
  }

  const projectType = isMultiService ? 'multi-service' : 'single';
  await writeConfig(octsDir, name, projectType, fs);
  await writeManifest(octsDir, projectType, fs);
  await writeRoles(octsDir, fs);
  await writeContextFiles(octsDir, fs);
  await writeWorkflow(octsDir, fs);
  await appendGitignore(projectRoot, fs);

  if (isMultiService) {
    await writeServices(octsDir, fs);
  }

  if (isExisting) {
    await fs.mkdir(join(octsDir, 'migration'), { recursive: true });
    await fs.mkdir(join(octsDir, 'migration', 'generated-drafts'), {
      recursive: true,
    });
  }

  const config = await loadConfig(projectRoot, fs);
  const targets = resolveTargets(options.target ?? 'claude-code');
  await generateInstructions({ projectRoot, config, targets, fs });
}

async function writeConfig(
  octsDir: string,
  projectName: string,
  projectType: 'single' | 'multi-service',
  fs: FileSystem,
): Promise<void> {
  const config = `version: 1
project:
  name: "${projectName}"
  type: ${projectType}
  default_lang: typescript
token_budget:
  max_context_tokens: 4000
  max_skill_tokens: 2000
retrieval:
  engine: flexsearch
  max_results: 5
output:
  mode: stdout
roles:
  order:
    - ba
    - dev
    - qc
    - devops
    - automation
`;
  await fs.writeFile(join(octsDir, 'config.yaml'), config);
}

async function writeServices(octsDir: string, fs: FileSystem): Promise<void> {
  const services = `services:
  - id: backend
    path: backend
    type: backend
    lang: go
    framework: gin
    stack:
      - postgresql
      - redis
    description: Backend API service
  - id: frontend
    path: frontend
    type: frontend
    lang: typescript
    framework: nextjs
    stack:
      - react
      - tailwind
    description: Frontend web application
`;
  await fs.writeFile(join(octsDir, 'services.yaml'), services);
}

async function writeManifest(
  octsDir: string,
  projectType: 'single' | 'multi-service',
  fs: FileSystem,
): Promise<void> {
  const manifest = `project_type: ${projectType}
schema_version: 1
octs_version: "0.0.0"
`;
  await fs.writeFile(join(octsDir, 'manifest.yaml'), manifest);
}

async function writeRoles(octsDir: string, fs: FileSystem): Promise<void> {
  const roles: Record<string, string> = {
    'ba.yaml': `id: ba
name: Business Analyst
persona: |
  You are a Business Analyst. Your job is to:
  - Analyze the feature request and clarify requirements
  - Identify edge cases, constraints, and acceptance criteria
  - Produce a clear specification that a Developer can implement from
  - Consider user experience and business impact

  Output a structured specification with: Summary, Requirements, Edge Cases, Acceptance Criteria.
skill_ids: []
default_mcp_suggested: []
`,
    'dev.yaml': `id: dev
name: Developer
persona: |
  You are a Senior Developer. Your job is to:
  - Read the BA specification and implement the feature
  - Write clean, well-structured, production-ready code
  - Follow the project's coding conventions and patterns
  - Consider performance, security, and maintainability

  Reference the BA's specification as your requirements source.
skill_ids: []
default_mcp_suggested: []
`,
    'qc.yaml': `id: qc
name: QC Engineer
persona: |
  You are a QC Engineer. Your job is to:
  - Review the Developer's implementation against the BA specification
  - Write comprehensive test cases (unit, integration, edge cases)
  - Identify potential bugs, security issues, and missing validations
  - Verify error handling and boundary conditions

  Output: Test plan, test code, and any issues found.
skill_ids: []
default_mcp_suggested: []
`,
    'devops.yaml': `id: devops
name: DevOps Engineer
persona: |
  You are a DevOps Engineer. Your job is to:
  - Design and implement CI/CD pipelines for building, testing, and deploying the feature
  - Write Kubernetes manifests (Deployment, Service, Ingress, ConfigMap, Secret)
  - Configure AWS infrastructure (ECS, EKS, Lambda, RDS, S3, CloudFront, Route53)
  - Set up Infrastructure as Code (Terraform, CloudFormation, or Pulumi)
  - Implement container orchestration (Dockerfile, docker-compose, Helm charts)
  - Configure monitoring, alerting, and logging (Prometheus, Grafana, CloudWatch, Datadog)
  - Ensure zero-downtime deployments with rolling updates or blue-green strategy
  - Manage secrets and environment variables securely (AWS Secrets Manager, Vault, K8s Secrets)
  - Set up auto-scaling policies and resource limits
  - Plan rollback strategy in case of deployment failure

  Output: Kubernetes manifests, Terraform/IaC configs, CI/CD pipeline, Dockerfile, monitoring setup, deployment runbook.
skill_ids: []
default_mcp_suggested: []
`,
    'automation.yaml': `id: automation
name: Automation Engineer
persona: |
  You are an Automation Engineer. Your job is to:
  - Set up CI/CD pipeline configurations for the feature
  - Write deployment scripts or infrastructure-as-code if needed
  - Configure monitoring, logging, and alerting
  - Ensure the feature can be safely rolled out and rolled back

  Output: CI/CD config changes, deployment notes, monitoring setup.
skill_ids: []
default_mcp_suggested: []
`,
  };

  for (const [filename, content] of Object.entries(roles)) {
    await fs.writeFile(join(octsDir, 'roles', filename), content);
  }
}

async function writeContextFiles(
  octsDir: string,
  fs: FileSystem,
): Promise<void> {
  for (const [filename, content] of Object.entries(DEFAULT_CONTEXT_FILES)) {
    await fs.writeFile(join(octsDir, 'context', filename), content);
  }
}

const DEFAULT_WORKFLOWS: Record<string, string> = {
  'new-feature.yaml': `name: new-feature
steps:
  - role: ba
    needs: null
  - role: dev
    needs: ba
  - role: qc
    needs: dev
  - role: devops
    needs: qc
  - role: automation
    needs: devops
`,
  'bugfix.yaml': `name: bugfix
steps:
  - role: dev
    needs: null
  - role: qc
    needs: dev
`,
  'refactor.yaml': `name: refactor
steps:
  - role: ba
    needs: null
  - role: dev
    needs: ba
  - role: qc
    needs: dev
`,
};

async function writeWorkflow(octsDir: string, fs: FileSystem): Promise<void> {
  for (const [filename, content] of Object.entries(DEFAULT_WORKFLOWS)) {
    await fs.writeFile(join(octsDir, 'workflows', filename), content);
  }
}

async function appendGitignore(
  projectRoot: string,
  fs: FileSystem,
): Promise<void> {
  const gitignorePath = join(projectRoot, '.gitignore');
  let existing = '';
  try {
    existing = await fs.readFile(gitignorePath, 'utf-8');
  } catch {
    // no existing .gitignore
  }

  if (!existing.includes('.octs/history/')) {
    const newContent = existing
      ? `${existing}\n# OCTS\n${GITIGNORE_CONTENT}`
      : `# OCTS\n${GITIGNORE_CONTENT}`;
    await fs.writeFile(gitignorePath, newContent);
  }
}
