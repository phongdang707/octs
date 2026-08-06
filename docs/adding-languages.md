# Adding Languages & Skills

OCTS ships built-in skill sets under `src/built-in-skills/<lang>/`. Matching uses keywords (`triggers`) plus the resolved service language (C7).

## Built-in languages (v1)

| Language | Example skills |
|----------|----------------|
| typescript | conventions, jest-testing, nextjs, api-design-rest |
| javascript | js-conventions, js-testing |
| go | go-conventions, go-testing, gin |
| python | python-conventions, python-testing, fastapi, django |
| java | java-conventions, java-testing, spring |
| rust | rust-conventions, rust-testing |

## Override a built-in skill

Create a custom skill with the **same `id`** under the project:

```
.octs/skills/<skill-id>/
  skill.yaml
  prompt.md
```

User skills win over built-in skills with the same ID.

### `skill.yaml` shape

```yaml
id: go-conventions
name: Go Conventions
description: Project-specific Go style
triggers:
  - go
  - golang
file_patterns: []          # reserved; not used for matching yet
applicable_roles:
  - dev
  - qc
token_estimate: 400
lang: go                   # null = language-agnostic
```

## Add a new language to the package

1. Create `src/built-in-skills/<lang>/<skill-id>/skill.yaml` + `prompt.md`
2. Ensure `lang` in skill metadata matches the directory language
3. Add tests if skill resolution behavior changes
4. Document the language in this file and the README

## Language resolution order

When composing a prompt:

1. `--lang` flag on `octs run` / `octs workflow run`
2. Service `lang` from `services.yaml` (when `--service` is set)
3. `project.default_lang` in `config.yaml`

## Tips

- Keep `token_estimate` realistic — it feeds the skill token budget
- Prefer specific `triggers` so skills do not attach to every feature
- `file_patterns` is reserved for a future matcher; do not rely on it yet
