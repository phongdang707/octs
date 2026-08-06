# Tutorial — Ship a Feature with OCTS

This walkthrough uses the default `new-feature` workflow on a single-service app.

## Setup

```bash
mkdir my-app && cd my-app
git init
yarn init -y
yarn add -D octs
yarn octs init --target=claude-code
```

Edit `.octs/context/tech-stack.md` and `constraints.md` so prompts reflect your stack.

## Feature: login

### BA

```bash
yarn octs run login --role=ba
```

Paste the prompt into Claude Code / Cursor. Save the AI’s specification:

```bash
yarn octs save login --role=ba --output="$(cat <<'EOF'
## Summary
Email/password login with session cookie.

## Requirements
- POST /auth/login
- Lock after 5 failures

## Acceptance Criteria
- Valid credentials → 200 + Set-Cookie
- Invalid → 401
EOF
)"
```

### Dev

```bash
yarn octs run login --role=dev
# AI implements against the BA spec embedded in the prompt
yarn octs save login --role=dev --output="Implemented POST /auth/login …"
```

### QC → DevOps → Automation

```bash
yarn octs run login --role=qc
yarn octs save login --role=qc --output="Test plan …"

yarn octs run login --role=devops
yarn octs save login --role=devops --output="Deploy notes …"

yarn octs run login --role=automation
yarn octs save login --role=automation --output="E2E script …"
```

## Shortcut: workflow command

Same chain, one step per invocation:

```bash
yarn octs workflow run new-feature --feature=login
# → ba prompt
yarn octs save login --role=ba --output="…"
yarn octs workflow run new-feature --feature=login
# → dev prompt
# …
```

For a hotfix without BA:

```bash
yarn octs workflow run bugfix --feature=session-leak
```

## Search history later

```bash
yarn octs history search "login cookie"
```

## Multi-service tip

```bash
yarn octs run login --role=dev --service=backend
yarn octs run login --role=dev --service=frontend
```

Language-specific skills load from each service’s `lang`.

## Next

- [Migration guide](./migration-guide.md) for brownfield repos
- [Adding languages](./adding-languages.md) for custom skills
- [examples/](../examples/) for sample `.octs/` trees
