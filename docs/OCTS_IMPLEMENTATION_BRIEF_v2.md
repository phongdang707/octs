# OCTS — Implementation Brief v2.0
## Dành cho Claude Code — Đọc kỹ trước khi viết bất kỳ dòng code nào

> File này ĐI KÈM với `OCTS_PROJECT_CHARTER_v2.md` (vision + kiến trúc đầy đủ).
> Brief này tập trung vào CHỈ DẪN THỰC THI — scope, constraints, checklist từng phase.

---

## 0. Quy trình bắt buộc khi nhận file này

1. Đọc toàn bộ file này VÀ `OCTS_PROJECT_CHARTER_v2.md`
2. Xác nhận với tôi bằng cách tóm tắt:
   - (a) OCTS làm gì, không làm gì
   - (b) Constraint nào là bất di bất dịch (C1-C10)
   - (c) Phase 0 + Phase 1 sẽ tạo file/module nào
3. Tôi confirm → mới bắt đầu scaffold
4. Viết test SONG SONG với code (TDD ưu tiên)
5. Sau mỗi module: TỰ CHẠY `npx vitest run` → báo kết quả → chờ approve trước khi qua module tiếp theo

---

## 1. Constraints bất di bất dịch (C1-C10)

| # | Ràng buộc | Vi phạm = dừng lại hỏi |
|---|---|---|
| C1 | OCTS **không tự gọi AI model** | Không import bất kỳ LLM SDK nào |
| C2 | **Không Vector DB, không embedding** | Chỉ `flexsearch` + metadata filter |
| C3 | **Roles không tự chạy tuần tự** | OCTS sinh prompt, AI trong IDE thực thi |
| C4 | `.octs/` ở **root project end-user** | Không trong package OCTS |
| C5 | MCP: **Advertiser only** | Không gọi MCP tool trực tiếp |
| C6 | MVP: **Reverse-sync only** | Không sinh code từ `.octs/` |
| C7 | Skill match = **keyword + service lang** | `file_patterns` để sẵn schema, chưa code logic |
| C8 | **TypeScript + vitest, coverage ≥80%** `src/core/` | Không dùng Jest, không dùng Mocha |
| C9 | **Git submodule** quản lý source | `simple-git` để parse `.gitmodules` |
| C10 | Bắt buộc **backend + frontend** khi init | Validate khi `octs init` |

---

## 2. Schema bắt buộc (validate bằng zod)

### `config.yaml`
```yaml
version: 1
project:
  name: string
  type: "single" | "multi-service"
  default_lang: string
token_budget:
  max_context_tokens: 4000
  max_skill_tokens: 2000
retrieval:
  engine: "flexsearch"
  max_results: 5
output:
  mode: "clipboard" | "stdout" | "file"
roles:
  order: [ba, dev, qc, automation]
```

### `services.yaml`
```yaml
services:
  - id: string
    path: string          # phải khớp .gitmodules
    type: "backend" | "frontend" | "service" | "worker" | "infra"
    lang: string
    framework: string     # optional
    stack: string[]       # optional
    description: string
```

### `skill.yaml`
```yaml
id: string
name: string
description: string
triggers: string[]
file_patterns: string[]   # để sẵn, chưa dùng logic ở MVP
applicable_roles: string[]
token_estimate: number
lang: string | null       # null = language-agnostic
```

### `meta.json`
```json
{
  "feature": "string",
  "service": "string | null",
  "lang": "string | null",
  "status": "pending | in_progress | done | failed",
  "createdAt": "ISO date",
  "updatedAt": "ISO date",
  "roles": {
    "<role-id>": {
      "status": "pending | in_progress | done | failed",
      "output": "string | null",
      "updatedAt": "ISO date | null"
    }
  }
}
```

### `mcp/servers.yaml`
```yaml
servers:
  - id: string
    type: "builtin" | "custom"
    command: string
    args: string[]
    env: Record<string, string>
    description: string
```

### `workflows/<name>.yaml`
```yaml
name: string
steps:
  - role: string
    needs: string | null
```

---

## 3. Cấu trúc source code (tạo ĐÚNG như này)

```
octs/
├── bin/octs.ts
├── src/
│   ├── core/
│   │   ├── types.ts
│   │   ├── schemas.ts
│   │   ├── errors.ts
│   │   ├── sanitize.ts
│   │   ├── config-loader.ts + .test.ts
│   │   ├── service-resolver.ts + .test.ts
│   │   ├── skill-resolver.ts + .test.ts
│   │   ├── retrieval-engine.ts + .test.ts
│   │   ├── session-manager.ts + .test.ts
│   │   ├── sync-engine.ts + .test.ts
│   │   ├── prompt-composer.ts + .test.ts
│   │   ├── output-handler.ts + .test.ts
│   │   └── instruction-generator.ts + .test.ts
│   ├── commands/
│   │   ├── init.ts + .test.ts
│   │   ├── run.ts + .test.ts
│   │   ├── save.ts + .test.ts
│   │   ├── skill.ts + .test.ts
│   │   ├── mcp.ts + .test.ts
│   │   ├── sync.ts + .test.ts
│   │   ├── migrate.ts + .test.ts
│   │   ├── service.ts + .test.ts
│   │   └── workflow.ts + .test.ts
│   ├── built-in-skills/
│   │   ├── typescript/{ts-conventions,jest-testing,api-design-rest}/
│   │   ├── go/{go-conventions,go-testing,gin-patterns}/
│   │   ├── python/{python-conventions,pytest-testing,fastapi-patterns}/
│   │   ├── java/{java-conventions,junit-testing,spring-patterns}/
│   │   └── rust/{rust-conventions,cargo-testing}/
│   ├── templates/
│   │   ├── default-config.yaml
│   │   ├── default-services.yaml
│   │   ├── default-roles/
│   │   └── instruction.template.md
│   └── index.ts
├── tests/
│   ├── fixtures/
│   │   ├── valid-single-service/.octs/
│   │   ├── valid-multi-service/.octs/ + .gitmodules
│   │   └── invalid-project/.octs/
│   └── integration/
│       ├── init-then-run.test.ts
│       └── multi-service-run.test.ts
└── [config files như Charter Mục 14]
```

---

## 4. Phạm vi từng Phase (làm ĐÚNG scope, không thêm không bớt)

### Phase 0 — Setup (làm trước tiên)

```
BẮT BUỘC:
- npm init + toàn bộ dependency (xem Charter Mục 15)
- tsconfig strict, tsup, vitest config
- eslint, prettier, husky, lint-staged, commitlint
- src/core/types.ts + schemas.ts (zod đầy đủ)
- src/core/errors.ts (OctsError + codes)
- src/core/sanitize.ts + test (PATH TRAVERSAL TEST BẮT BUỘC)
- LICENSE MIT, README placeholder + badges, CONTRIBUTING, CODE_OF_CONDUCT, SECURITY
- .github/workflows/ci.yml, release.yml, codeql.yml
- .github/dependabot.yml
- .changeset/config.json
- bin/octs.ts dummy (--help, --version)
- Smoke test: npm run verify pass + push → CI xanh

CHƯA làm: bất kỳ logic nghiệp vụ nào
```

### Phase 1 — MVP Core, Single Service

```
BẮT BUỘC:
- ConfigLoader + test
- SkillResolver + test (keyword thuần, chưa lang-aware)
- SessionManager + test
- PromptComposer + test (chưa service context)
- OutputHandler + test
- commands/init.ts (mode=new, single, target=claude-code)
- commands/run.ts
- commands/save.ts
- 3 built-in skills: typescript/ts-conventions, typescript/api-design-rest, typescript/jest-testing
- tests/integration/init-then-run.test.ts
- README Quick Start thực

CHƯA làm: ServiceResolver, multi-language, retrieval engine thật,
           MCP, multi-IDE instruction, migration
```

### Phase 2 — Retrieval & History

```
BẮT BUỘC:
- RetrievalEngine + test (flexsearch + metadata filter)
- gpt-tokenizer integration (đếm token, cắt theo budget)
- PromptComposer dùng RetrievalEngine
- Auto-rebuild search-index.json khi octs save
- commands/history search
- Ghi cache/last-context.json
- Integration test: 20+ session, verify chỉ load relevant

CHƯA làm: multi-service, MCP, sync engine thật
```

### Phase 3 — Multi-Service & Multi-Language

```
BẮT BUỘC:
- ServiceResolver + test (parse .gitmodules, validate khớp services.yaml)
- commands/service list|add|validate
- octs init cập nhật: sinh services.yaml với backend+frontend
- SkillResolver cập nhật: lang-aware, merge built-in + custom
- Built-in skills: go, python, java, rust, javascript
- Framework skills: gin, fastapi, nextjs, spring, django
- PromptComposer inject service context
- SessionManager lưu service context vào meta.json
- SyncEngine output vào architecture/services/<id>/
- commands/run.ts cập nhật: --service, --lang flags
- 3-cấp priority: task > service > platform
- tests/integration/multi-service-run.test.ts

CHƯA làm: existing project support, MCP, multi-IDE
```

### Phase 4 — Existing Project Support

```
BẮT BUỘC:
- octs init --mode=existing
- octs scan (quét từng service)
- SyncEngine full (reverse-sync: code → architecture/services/)
- commands/migrate list|approve|finalize
- Conflict detection khi user đã sửa tay architecture/
- Test với ≥2 project thực tế

CHƯA làm: MCP, multi-IDE, custom workflows
```

### Phase 5 — MCP & Multi-IDE

```
BẮT BUỘC:
- ConfigLoader đọc mcp/servers.yaml + mappings.yaml
- PromptComposer ghép MCP section
- Warn khi detect secrets pattern trong servers.yaml
- commands/mcp list|add|test (dùng execFile, KHÔNG exec)
- InstructionGenerator: claude-code, cursor, copilot
- octs init --target=all|claude-code|cursor|copilot
- Idempotent regeneration

CHƯA làm: custom workflows, docs đầy đủ
```

### Phase 6 — Polish & Release

```
BẮT BUỘC:
- Custom workflows: bugfix.yaml, refactor.yaml
- commands/workflow list|run
- Documentation đầy đủ: README, tutorial, examples
- docs/: architecture, migration-guide, security, adding-languages
- Dogfooding OCTS với chính OCTS
- Publish npm v1.0.0
- Full checklist (Charter Mục XI)
```

---

## 5. Quy tắc code (không ngoại lệ)

1. **Không `any`** — comment giải thích nếu bắt buộc
2. **JSDoc** cho mọi public function trong `src/core/`
3. **1 hàm ≤ 50 dòng**, complexity ≤ 10
4. **Dependency injection** — hàm core nhận filesystem interface qua tham số (dùng `memfs` trong test)
5. **`OctsError`** với `code` field — không throw string, không throw `new Error()` trần
6. **Conventional Commits** mọi commit
7. **`sanitizeSlug()`** áp dụng MỌI chỗ build path từ input user
8. **Mọi YAML/JSON input** phải qua zod validate trước khi dùng
9. **`execFile`** (không `exec`) khi cần chạy shell command
10. **`npm ci`** trong CI, không `npm install`

---

## 6. Test case bắt buộc (PHẢI CÓ trước khi coi module là "done")

| Module | Test cases |
|---|---|
| `sanitizeSlug()` | `"../../etc/passwd"` → throw; `"feature-name_123"` → pass; `"feat/slash"` → throw |
| `ConfigLoader` | valid config → parse đúng; invalid schema → zod error rõ field; thiếu file → default |
| `ServiceResolver` | `.gitmodules` + `services.yaml` khớp → ok; path lệch → throw `GITMODULE_MISMATCH`; resolve lang 3-cấp đúng thứ tự |
| `SkillResolver` | match keyword đúng; go service → go skills, không load python skills; user custom override built-in |
| `RetrievalEngine` | ranking đúng; cắt đúng khi vượt budget; filter theo service/role đúng |
| `SessionManager` | tạo session với service context; transition status đúng; đọc lại sau ghi |
| `PromptComposer` | thứ tự: persona → context → service → skill → MCP → history; cắt đúng; service context được inject |
| `InstructionGenerator` | sinh đúng nội dung; chạy 2 lần không duplicate |

---

## 7. Khi gặp điểm mơ hồ

- Chi tiết nhỏ (naming, error message cụ thể) → tự quyết theo TypeScript best practice, ghi chú
- Quyết định có thể vi phạm C1-C10 → **DỪNG, HỎI NGAY**
- Muốn thêm dependency mới ngoài Charter Mục 15 → HỎI TRƯỚC khi `npm install`
