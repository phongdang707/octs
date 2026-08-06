# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] — Unreleased

### Added

- Full context-compiler CLI: `init`, `run`, `save`, `role`, `service`, `scan`, `migrate`, `mcp`, `history`, `generate`, `workflow`
- Built-in skills for TypeScript, JavaScript, Go, Python, Java, Rust
- Multi-service support via `.gitmodules` + `services.yaml`
- Flexsearch history retrieval with token budgets
- MCP server advertising (list/add/test) with secret warnings
- Multi-IDE instruction generation (Claude Code, Cursor, Copilot)
- Custom workflows: `new-feature`, `bugfix`, `refactor` with `octs workflow list|run`
- Existing-project migration flow (`init --mode=existing`, scan, migrate)
- Documentation: tutorial, architecture, migration, security, adding-languages, examples

## [0.0.0] — Scaffold

- Project tooling, CI/CD, Changesets, license, and contribution docs
