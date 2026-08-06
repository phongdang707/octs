# OCTS — Optimized Chat & Team Simulation

[![CI](https://github.com/user/octs/actions/workflows/ci.yml/badge.svg)](https://github.com/user/octs/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/octs)](https://www.npmjs.com/package/octs)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

Context compiler for AI coding assistants (Claude Code, Cursor, GitHub Copilot Chat).

OCTS optimizes token usage and simulates team workflows (BA → Dev → QC → DevOps → Automation) by composing targeted prompts with the right persona, skills, context, and history for each task.

**OCTS does not call any AI model** — it only composes prompts. Your IDE AI executes them.

## 15-minute Quick Start

```bash
# 1. Install (recommended: local, locked for the team)
yarn add -D octs
# or: npm install -D octs

# 2. Initialize in your project
yarn octs init --target=claude-code
# options: --mode=new|existing  --target=all|claude-code|cursor|copilot

# 3. Run BA analysis for a feature
yarn octs run login --role=ba
# Paste the prompt into your IDE AI, then save the output:

yarn octs save login --role=ba --output="User logs in with email and password..."

# 4. Continue the chain (BA context is included automatically)
yarn octs run login --role=dev
yarn octs save login --role=dev --output="..."

yarn octs run login --role=qc
# … devops → automation
```

### Custom workflows (one step at a time)

```bash
yarn octs workflow list
# bugfix — dev → qc
# refactor — ba → dev → qc
# new-feature — ba → dev → qc → devops → automation

yarn octs workflow run bugfix --feature=null-crash
# Runs the next eligible role only (never auto-chains)
yarn octs save null-crash --role=dev --output="Fixed null check"
yarn octs workflow run bugfix --feature=null-crash
# Now runs qc
```

### Multi-service

```bash
# Ensure git submodules exist, then:
yarn octs init --mode=new --target=claude-code
yarn octs service list
yarn octs service validate
yarn octs run login --role=dev --service=backend
```

### Adopt an existing project

```bash
yarn octs init --mode=existing --target=claude-code
yarn octs scan
yarn octs migrate list
yarn octs migrate approve backend
yarn octs migrate finalize
```

See [docs/tutorial.md](docs/tutorial.md) and [docs/migration-guide.md](docs/migration-guide.md).

## How it works

1. `octs init` creates `.octs/` with config, roles, workflows, and IDE instruction files
2. `octs run <feature> --role=<role>` composes a prompt (persona + context + skills + MCP hints + history)
3. `octs save <feature> --role=<role> --output="..."` stores output for the next role
4. Roles build on previous outputs: BA → Dev → QC → DevOps → Automation

## Project structure after init

```
.octs/
├── config.yaml          # Token budgets, output mode, role order
├── manifest.yaml        # Schema version, project type
├── context/             # Tech stack, constraints, glossary, conventions
├── roles/               # Persona YAML files
├── skills/              # Custom skills (override built-in by same ID)
├── workflows/           # new-feature, bugfix, refactor
├── mcp/                 # Optional MCP server ads + role mappings
└── history/sessions/    # Per-feature session data
```

## Documentation

| Doc | Topic |
|-----|--------|
| [Tutorial](docs/tutorial.md) | End-to-end feature walkthrough |
| [Architecture](docs/architecture.md) | Design, constraints, module map |
| [Migration guide](docs/migration-guide.md) | Adopt existing repos |
| [Security](docs/security.md) | Path sanitization, MCP secrets, supply chain |
| [Adding languages](docs/adding-languages.md) | Built-in skills & overrides |
| [Examples](examples/) | Single, multi-service, existing project |

## Commands

| Command | Purpose |
|---------|---------|
| `octs init` | Create `.octs/` |
| `octs run <feature> --role=<role>` | Compose prompt |
| `octs save <feature> --role=<role> --output=...` | Save role output |
| `octs workflow list\|run <name> --feature=...` | Custom workflows |
| `octs service list\|add\|validate` | Multi-service management |
| `octs mcp list\|add\|test` | MCP server ads |
| `octs history search <query>` | Search past sessions |
| `octs scan` / `octs migrate …` | Existing-project adoption |
| `octs generate --target=…` | Regenerate IDE instruction files |
| `octs role list\|add\|remove` | Manage roles |

## License

MIT
