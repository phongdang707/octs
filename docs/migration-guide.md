# Migration Guide — Existing Projects

Use this flow when the repo already has code and you want OCTS to adopt it.

## Prerequisites

- Git repo at the project root
- For multi-service: `.gitmodules` populated and submodules initialized

```bash
git submodule update --init --recursive
```

## Steps

### 1. Initialize in existing mode

```bash
npx octs init --mode=existing --target=claude-code
```

Creates `.octs/` plus a temporary `migration/` directory.

### 2. Scan services

```bash
npx octs scan
```

Writes `scan-report.json` and draft architecture notes under `.octs/migration/generated-drafts/`.

### 3. Review drafts

```bash
npx octs migrate list
```

Inspect drafts, edit if needed, then approve per service:

```bash
npx octs migrate approve backend
npx octs migrate approve frontend
```

### 4. Finalize

```bash
npx octs migrate finalize
```

Promotes approved drafts into `.octs/architecture/` and cleans up `migration/`.

## After migration

```bash
npx octs service validate   # paths match .gitmodules
npx octs run feature-x --role=ba
```

## Tips

- Approve only services you have reviewed — drafts are heuristics, not ground truth
- Keep secrets out of MCP config; use env var references (see [security.md](./security.md))
- Re-run `octs generate --target=all` if you change roles or project name

See [examples/existing-project/](../examples/existing-project/) for a sketched layout.
