# Security

OCTS is a local CLI. It does not send data to remote AI APIs. Still follow these practices.

## Path safety

All user input used in file paths goes through `sanitizeSlug()`:

- Allowed: `[a-zA-Z0-9_-]`, must start alphanumeric
- Rejected: `..`, `/`, `\`, and other characters

This blocks path traversal into session/workflow/role filenames.

## YAML / JSON validation

Every config file is parsed then validated with Zod before use. Invalid schemas fail with field-level errors — no silent coercion into unsafe shapes.

## Subprocess execution

When OCTS needs a subprocess (e.g. `octs mcp test`), it uses `execFile` (not `exec`) to avoid shell injection.

## MCP secrets

`mcp/servers.yaml` may contain `env` maps. OCTS **warns** (does not block) when values look like secrets:

- `ghp_…`, `sk-…`, `xoxb-…`, `AKIA…`, `glpat-…`

Prefer environment variable references in your MCP host config rather than hardcoding tokens in `.octs/`.

OCTS advertises MCP servers in prompts; it does **not** execute MCP tools (C5).

## Supply chain

- Publish via Changesets with npm provenance (`id-token: write` in release workflow)
- Published package contents: `dist/`, `README.md`, `LICENSE` only
- CI uses lockfile installs; Dependabot + CodeQL enabled

## Reporting vulnerabilities

See [SECURITY.md](../SECURITY.md) at the repo root.
