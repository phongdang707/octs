# OCTS — Claude Code Instructions

## What is this project

OCTS (Optimized Chat & Team Simulation) is a CLI tool (TypeScript/npm) that acts as a **context compiler** for AI coding assistants. It composes prompts with the right persona, skills, context, and history — it does NOT call any AI model itself.

Role pipeline: `ba → dev → qc → devops → automation`

## Non-negotiable constraints (C1-C10)

- **C1**: No AI model calls, no API keys, no LLM SDK imports
- **C2**: No Vector DB, no embeddings — only `flexsearch` + metadata filter
- **C3**: Roles don't auto-execute — OCTS generates prompts, IDE AI executes
- **C4**: `.octs/` lives at end-user project root, not inside this package
- **C5**: MCP: advertiser only, never executor
- **C6**: MVP: reverse-sync only (code → architecture)
- **C7**: Skill match = keyword + service lang (`file_patterns` reserved, not coded)
- **C8**: TypeScript + vitest, coverage ≥ 80% on `src/core/`
- **C9**: Git submodule via `simple-git` to parse `.gitmodules`
- **C10**: Must have backend + frontend when `octs init`

## Commands

```bash
yarn verify          # typecheck + lint + test:coverage + build
yarn test            # vitest run
yarn test:coverage   # vitest run --coverage
yarn build           # tsup (ESM + CJS + DTS)
yarn typecheck       # tsc --noEmit
yarn lint            # eslint . --max-warnings=0
```

## Code rules

- **No `any`** — use `unknown` + type guards
- **JSDoc** on all public functions in `src/core/`
- **Functions ≤ 50 lines**, cyclomatic complexity ≤ 10
- **Dependency injection** — core functions receive `FileSystem` interface, use `memfs` in tests
- **`OctsError`** with `code` field — never throw raw strings or `new Error()`
- **`sanitizeSlug()`** on ALL user input used in file paths
- **Zod validation** on ALL YAML/JSON input before use
- **`execFile`** not `exec` for shell commands
- **Conventional Commits** required (enforced by commitlint)

## Architecture

```
bin/octs.ts                    # CLI entry (commander)
src/core/                      # Business logic (coverage enforced ≥ 80%)
  types.ts, schemas.ts         # Zod schemas for all .octs/ files
  errors.ts                    # OctsError + error codes
  sanitize.ts                  # sanitizeSlug() — path traversal protection
  config-loader.ts             # Load/validate config.yaml, manifest, roles, context
  skill-resolver.ts            # Keyword-based skill matching, user override
  session-manager.ts           # Session CRUD, status transitions
  prompt-composer.ts           # Assemble: persona → context → skills → history → task
  retrieval-engine.ts          # flexsearch index, metadata filter, token budget
  token-counter.ts             # gpt-tokenizer integration
  output-handler.ts            # stdout / clipboard / file output
src/commands/                  # CLI command handlers
  init, run, save, role, history, service, scan, migrate, mcp, workflow
src/built-in-skills/           # Shipped skill sets per language
src/templates/                 # Default configs, roles, instruction templates
tests/integration/             # End-to-end tests
```

## Test patterns

- Every `src/core/*.ts` has a corresponding `.test.ts`
- Use `createMockFs()` helper — never touch real filesystem in tests
- Test: happy path, edge cases, error codes, status transitions
- Integration tests cover full `init → run → save → run` flow

## Current state

- **Phase 0** ✅ — project scaffold, tooling, CI/CD
- **Phase 1** ✅ — MVP core (ConfigLoader, SkillResolver, SessionManager, PromptComposer, OutputHandler, init/run/save commands)
- **Phase 2** ✅ — Retrieval & History (flexsearch, token counting, history search, auto-index rebuild)
- **Phase 3** ✅ — Multi-Service & Multi-Language (ServiceResolver, lang-aware skills, 6 languages, SyncEngine)
- **Phase 4** ✅ — Existing Project Support (init --mode=existing, scan, migrate list/approve/finalize)
- **Phase 5** ✅ — MCP & Multi-IDE (MCP servers/mappings, secrets detection, instruction generator, multi-IDE targets)
- **Phase 6** ✅ — Polish & v1.0.0 Prep (workflows, docs, examples, dogfood; npm publish deferred)

## Key design decisions

- File-based — all config is YAML/JSON/Markdown, no DB
- Lazy loading — never load entire `.octs/` into one prompt
- Stateless core, stateful storage — no long-lived RAM state
- 2-pass skill loading — read `skill.yaml` metadata first, then `prompt.md` only for matches
- 3-level language priority: task flag > service lang > platform default
- User custom skills override built-in skills with same ID

## References

- `docs/OCTS_PROJECT_CHARTER_v2.md` — full vision, architecture, all phases
- `docs/OCTS_IMPLEMENTATION_BRIEF_v2.md` — implementation constraints, schemas, checklist

<!-- OCTS-MANAGED -->
# OCTS — octs

This project uses **OCTS** (Optimized Chat & Team Simulation).

## Workflow

1. `octs run <feature> --role=ba`
2. `octs run <feature> --role=dev`
3. `octs run <feature> --role=qc`
4. `octs run <feature> --role=devops`
5. `octs run <feature> --role=automation`

## Important

- Default language: typescript
- Project type: single
- Run `octs save` after each role to preserve context
- Dogfood: project config lives in `.octs/`; use `octs workflow run bugfix|refactor|new-feature --feature=<slug>`
<!-- OCTS-MANAGED -->
