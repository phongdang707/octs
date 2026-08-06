# Example: Existing project adoption

```bash
cd existing-platform
git submodule update --init --recursive
npx octs init --mode=existing --target=claude-code
npx octs scan
npx octs migrate list
npx octs migrate approve backend
npx octs migrate approve frontend
npx octs migrate finalize
```

After finalize, `.octs/migration/` is removed and architecture drafts live under `.octs/architecture/`.

This folder only documents the flow — run the commands in a real repo rather than copying a frozen `migration/` tree.
