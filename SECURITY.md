# Security Policy

## Supported Versions

Only the latest npm release receives security patches.

| Version | Supported          |
| ------- | ------------------ |
| latest  | :white_check_mark: |
| < latest | :x:               |

## Reporting a Vulnerability

**Do not open a public issue for security vulnerabilities.**

Please report security vulnerabilities through [GitHub Security Advisories](https://github.com/user/octs/security/advisories/new).

We will acknowledge your report within **5 business days** and work with you to understand and address the issue.

## Known Security Considerations

- **Path Traversal**: All user-provided slugs are validated via `sanitizeSlug()` — only `[a-zA-Z0-9_-]` characters allowed
- **YAML Deserialization**: Uses `yaml` package in safe mode, no custom tag execution
- **Secrets in MCP config**: OCTS warns when it detects secret patterns in `mcp/servers.yaml` — use `${ENV_VAR}` references instead of hardcoded values
- **Command Injection**: Uses `execFile` (not `exec`) for any subprocess execution
