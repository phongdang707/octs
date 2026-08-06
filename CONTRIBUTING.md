# Contributing to OCTS

Thank you for your interest in contributing to OCTS!

## Development Setup

```bash
git clone <repo-url>
cd octs
yarn install --frozen-lockfile
yarn verify
```

## Commit Convention

We use [Conventional Commits](https://www.conventionalcommits.org/). All commits must follow this format:

```
<type>(<scope>): <description>
```

Types: `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`, `ci`

## Pull Requests

1. Fork the repository
2. Create a feature branch
3. Write tests alongside code
4. Ensure `yarn verify` passes
5. Submit a pull request

## Code Standards

- TypeScript strict mode
- No `any` without justification
- Coverage >= 80% for `src/core/`
- Functions <= 50 lines
