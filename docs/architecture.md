# OCTS Architecture

OCTS is a **context compiler**: it assembles the right prompt for an AI coding assistant. It never calls an LLM (constraint C1).

## Pipeline

```
CLI (bin/octs.ts)
  → ConfigLoader / ServiceResolver / SkillResolver
  → SessionManager + RetrievalEngine
  → PromptComposer (persona → context → service → skills → MCP → history → task)
  → OutputHandler (stdout | clipboard | file)
```

IDE AI (Claude Code, Cursor, Copilot) reads the prompt and executes. Roles do **not** auto-run in sequence inside OCTS (C3).

## Non-negotiable constraints (C1–C10)

| ID | Rule |
|----|------|
| C1 | No AI model calls, API keys, or LLM SDKs |
| C2 | No Vector DB — `flexsearch` + metadata filter only |
| C3 | Roles don't auto-execute; OCTS generates prompts |
| C4 | `.octs/` lives at the end-user project root |
| C5 | MCP: advertiser only, never executor |
| C6 | MVP sync is reverse-only (code → architecture) |
| C7 | Skill match = keyword + service language |
| C8 | TypeScript + vitest, ≥80% coverage on `src/core/` |
| C9 | Git submodules via `simple-git` / `.gitmodules` |
| C10 | Init expects backend + frontend for multi-service |

## Module map (`src/core/`)

| Module | Responsibility |
|--------|----------------|
| `config-loader` | Load/validate YAML/JSON (config, roles, MCP, workflows) |
| `skill-resolver` | 2-pass skill load; user overrides built-in by ID |
| `service-resolver` | Service context + 3-level lang priority |
| `session-manager` | Session CRUD and status transitions |
| `prompt-composer` | Assemble final prompt under token budgets |
| `retrieval-engine` | Flexsearch index over session history |
| `token-counter` | `gpt-tokenizer` estimates |
| `sync-engine` | Reverse-sync drafts into architecture |
| `instruction-generator` | Claude / Cursor / Copilot instruction files |
| `output-handler` | Deliver composed prompt |
| `sanitize` | `sanitizeSlug()` for all path-bound user input |

## Language priority

1. Task flag (`--lang`)
2. Service language (`services.yaml`)
3. Platform default (`config.yaml` → `project.default_lang`)

## Storage model

- File-based: YAML / JSON / Markdown — no database
- Lazy loading: never dump entire `.octs/` into one prompt
- Stateless core: no long-lived in-memory process state

## Further reading

- [OCTS_PROJECT_CHARTER_v2.md](./OCTS_PROJECT_CHARTER_v2.md) — full vision
- [OCTS_IMPLEMENTATION_BRIEF_v2.md](./OCTS_IMPLEMENTATION_BRIEF_v2.md) — schemas & phase scope
