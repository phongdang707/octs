# Conventions

- Conventional Commits (`feat`, `fix`, `docs`, …)
- `OctsError` with `code` — never raw `Error` / strings
- `sanitizeSlug()` for all path-bound user input
- Zod before use on all YAML/JSON
- `execFile` not `exec`
- Public `src/core/` functions have JSDoc
- Tests use injected `FileSystem` mocks
