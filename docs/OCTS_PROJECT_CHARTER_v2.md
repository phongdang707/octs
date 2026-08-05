# OCTS — Project Charter & Implementation Plan
## Optimized Chat & Team Simulation | v2.0

> **Tài liệu tổng hợp duy nhất** của dự án OCTS.
> Gộp toàn bộ vision, kiến trúc, phases, CI/CD, security, hướng dẫn sử dụng.
> v2.0 — cập nhật: multi-service, multi-language, git submodule support.

---

# PHẦN I — VISION & CONCEPT

## 1. OCTS là gì

**OCTS (Optimized Chat & Team Simulation)** là một CLI tool viết bằng TypeScript,
phân phối qua npm, đóng vai trò **context compiler** cho các IDE Chat AI
(Claude Code, Cursor, GitHub Copilot Chat...).

OCTS **không phải** một agent framework, **không phải** một AI wrapper,
**không phải** một RAG hoàn chỉnh. Nó là một lớp **middleware quản lý ngữ cảnh**
đứng giữa developer và AI coding assistant — hỗ trợ đầy đủ từ project đơn giản
tới kiến trúc microservice nhiều ngôn ngữ.

## 2. Vấn đề OCTS giải quyết

**Vấn đề 1 — AI mất context khi conversation dài**
Sau vài chục lượt hỏi đáp, AI bắt đầu "quên" thông tin từ đầu buổi.
Nhồi toàn bộ history vào mỗi prompt tốn token, cắt bớt thì AI hiểu sai.

**Vấn đề 2 — Một AI đóng nhiều vai cùng lúc**
AI phải vừa phân tích nghiệp vụ (BA), vừa thiết kế/code (Dev), vừa viết test (QC)
→ lẫn lộn ngữ cảnh, chất lượng không đều.

**Vấn đề 3 — Multi-service, multi-language không có chuẩn chung**
Khi project có nhiều service với nhiều ngôn ngữ khác nhau, AI không biết
convention, framework, test tool nào đang áp dụng cho service nào.
Developer phải nhắc lại context ngôn ngữ mỗi lần — lãng phí và dễ sai.

## 3. Cách OCTS giải quyết

**Cho vấn đề 1**: Lưu history có cấu trúc trong `.octs/history/`, dùng
keyword search + metadata filter để chỉ nạp đúng đoạn liên quan vào prompt mới.

**Cho vấn đề 2**: Sinh chuỗi prompt theo persona (BA → Dev → QC → Automation).
Mỗi persona chỉ nạp đúng skill cần. Output role trước làm input role sau.

**Cho vấn đề 3**: User khai báo service trong `.octs/services.yaml`
(map với `.gitmodules`). OCTS tự load đúng skill/convention cho ngôn ngữ của
từng service khi chạy — không cần nhắc lại mỗi lần.

## 4. Ranh giới sản phẩm (Non-negotiable Constraints)

| # | Ràng buộc | Ý nghĩa |
|---|---|---|
| C1 | OCTS **không tự gọi AI model** | Không cần API key, không billing — chỉ compose prompt |
| C2 | **Không dùng Vector DB, không embedding** | Keyword search (flexsearch) + metadata filter |
| C3 | **Roles không tự chạy tuần tự trong OCTS** | OCTS sinh prompt; AI trong IDE thực thi từng bước |
| C4 | `.octs/` nằm ở **root repo của end-user** | Giống `.git/`, mỗi project 1 bản |
| C5 | MCP: OCTS là **Advertiser, không phải Executor** | Khai báo MCP vào prompt, AI tự gọi tool |
| C6 | MVP: **Reverse-sync** (code → mô tả) | Forward-generate để Phase sau |
| C7 | Skill match MVP **chỉ dùng keyword + service lang** | `file_patterns` để sẵn schema, chưa code |
| C8 | TypeScript + vitest, coverage **≥80%** `src/core/` | Bắt buộc mọi phase |
| C9 | **Git submodule** là cơ chế quản lý source | `.gitmodules` là nguồn sự thật về vị trí service |
| C10 | Bắt buộc có ít nhất **backend + frontend** | Tối thiểu 2 service khi `octs init` |

## 5. Non-goals

- Không phải AI wrapper hay API gateway
- Không tự động chạy code hay deploy
- Không thay thế git/CI/CD
- Không cạnh tranh với Cursor/Copilot — bổ trợ cho chúng
- Không enforce kiến trúc nội bộ từng service (chỉ biết ngôn ngữ/framework, không đọc sâu vào code)

## 6. Đối tượng người dùng

- **Primary**: Developer/team dùng Claude Code, Cursor Agent, Copilot Agent
- **Secondary**: Team muốn chuẩn hoá cách làm việc với AI (skill/rule dùng chung, commit vào git)
- **Đặc biệt phù hợp**: Team có microservice nhiều ngôn ngữ, muốn AI luôn aware đúng convention từng service

---

# PHẦN II — PROJECT MODEL & CẤU TRÚC

## 7. Project Model chuẩn của OCTS

OCTS có quan điểm rõ ràng về cấu trúc project. User phải follow model này:

```
my-platform/                        ← root repo (chứa .octs/, CLAUDE.md)
├── .git/
├── .gitmodules                      ← nguồn sự thật về vị trí service
├── .octs/                           ← OCTS config cho toàn platform
│   ├── config.yaml
│   ├── services.yaml                ← metadata từng service (map với .gitmodules)
│   └── ...
│
├── backend/                         ← git submodule (BẮT BUỘC)
├── frontend/                        ← git submodule (BẮT BUỘC)
├── payment-service/                 ← git submodule (optional)
├── notification-service/            ← git submodule (optional)
│
└── CLAUDE.md                        ← sinh tự động bởi octs init
```

**Điểm mấu chốt**:
- Service **không nhất thiết phải nằm trong thư mục `services/`** — có thể ở bất kỳ đâu trong repo, miễn là khai báo đúng trong `.gitmodules` và `.octs/services.yaml`
- OCTS đọc `.gitmodules` để biết path, đọc `services.yaml` để biết metadata (ngôn ngữ, framework, stack)
- Hai file phải **khớp nhau** về `path` — OCTS validate khi load

## 8. `.octs/services.yaml` — schema chi tiết

```yaml
# Bắt buộc có ít nhất backend + frontend
# id phải khớp với submodule path trong .gitmodules
services:
  - id: backend
    path: ./backend                  # phải khớp path trong .gitmodules
    type: backend                    # backend | frontend | service | worker | infra
    lang: go                         # ngôn ngữ chính (quyết định skill được load)
    framework: gin                   # optional — ảnh hưởng skill cụ thể hơn
    stack: [postgres, redis]         # optional — thêm skill liên quan
    description: "Core API service"  # mô tả cho AI hiểu ngữ cảnh

  - id: frontend
    path: ./frontend
    type: frontend
    lang: typescript
    framework: nextjs
    stack: [tailwind, zustand]
    description: "Customer-facing web app"

  - id: payment-service
    path: ./payment-service
    type: service
    lang: python
    framework: fastapi
    stack: [postgres, stripe]
    description: "Payment processing microservice"
```

## 9. Ưu tiên ngôn ngữ khi resolve skill (3 cấp)

```
Cấp 1 — Platform default (config.yaml):
  default_lang: typescript

Cấp 2 — Service level (services.yaml):
  services[id].lang: go
  → override platform default cho service đó

Cấp 3 — Task level (CLI flag):
  octs run login --role=dev --service=backend --lang=python
  → override tạm thời cho lần chạy này
```

→ Thứ tự ưu tiên: **task flag > service lang > platform default**

## 10. Built-in Skill Sets theo ngôn ngữ

OCTS ship sẵn skill sets cho các ngôn ngữ phổ biến.
User chỉ cần khai báo `lang: go` — OCTS tự load đúng:

| Lang | Built-in skills |
|---|---|
| `typescript` | ts-conventions, jest-testing, eslint-rules, api-design-rest, nextjs-patterns |
| `javascript` | js-conventions, jest-testing, api-design-rest |
| `go` | go-conventions, go-testing, gin-patterns, grpc-design, go-modules |
| `python` | python-conventions, pytest-testing, fastapi-patterns, django-patterns |
| `java` | java-conventions, junit-testing, spring-patterns, maven-gradle |
| `rust` | rust-conventions, cargo-testing, actix-patterns |
| `kotlin` | kotlin-conventions, kotest-testing, ktor-patterns |
| `swift` | swift-conventions, xctest-testing |
| `csharp` | csharp-conventions, nunit-testing, aspnet-patterns |

**Framework-specific skills** (load thêm khi khai báo `framework:`):

| Framework | Skill bổ sung |
|---|---|
| `nextjs` | nextjs-routing, nextjs-ssr, nextjs-api-routes |
| `gin` | gin-middleware, gin-validation |
| `fastapi` | fastapi-dependency-injection, fastapi-pydantic |
| `spring` | spring-boot-config, spring-security |
| `django` | django-orm, django-rest-framework |

**User có thể override built-in** bằng cách tạo skill cùng ID trong `.octs/skills/`:
```
.octs/skills/go-conventions/     ← ghi đè built-in go-conventions
```

---

# PHẦN III — KIẾN TRÚC ĐẦY ĐỦ

## 11. Cấu trúc `.octs/` (cập nhật v2)

```
.octs/
├── config.yaml                   # Entry point, platform-level config
├── manifest.yaml                 # project type, schema version, OCTS version
│
├── services.yaml                 # [MỚI] Khai báo services + language mapping
│
├── context/                      # Context tĩnh, load mặc định mọi prompt
│   ├── tech-stack.md             # Platform-level stack (shared libs, infra)
│   ├── constraints.md            # Business rules, system constraints
│   ├── glossary.md               # Thuật ngữ domain
│   └── conventions.md            # Cross-service conventions (API versioning, error format...)
│
├── architecture/                 # Kiến trúc platform (lazy load theo service/module)
│   ├── overview.md               # High-level: service topology, communication pattern
│   ├── services/                 # [MỚI] Mỗi service 1 folder
│   │   ├── backend/
│   │   │   ├── description.md
│   │   │   ├── api-contracts.md  # Endpoints expose ra ngoài
│   │   │   └── data-model.md
│   │   ├── frontend/
│   │   │   ├── description.md
│   │   │   └── component-tree.md
│   │   └── payment-service/
│   │       ├── description.md
│   │       └── api-contracts.md
│   ├── data-flow.md              # Luồng data giữa các services
│   ├── dependencies.md           # External services, third-party
│   └── decisions/                # ADR
│       └── 001-<slug>.md
│
├── skills/                       # Custom skills (override hoặc bổ sung built-in)
│   ├── _registry.json            # Auto-generated index
│   └── <skill-id>/
│       ├── skill.yaml
│       └── prompt.md
│
├── roles/                        # Personas
│   ├── ba.yaml
│   ├── dev.yaml
│   ├── qc.yaml
│   └── automation.yaml
│
├── mcp/                          # MCP servers (advertiser only)
│   ├── servers.yaml
│   ├── mappings.yaml
│   └── custom/<name>.yaml
│
├── workflows/                    # Pipeline YAML
│   ├── new-feature.yaml
│   ├── bugfix.yaml
│   ├── refactor.yaml
│   └── migration.yaml
│
├── history/
│   ├── sessions/<feature-slug>/
│   │   ├── meta.json             # status + service context
│   │   ├── ba.md
│   │   ├── dev.md
│   │   ├── qc.md
│   │   └── automation.md
│   └── index/search-index.json   # gitignore
│
├── targets/                      # IDE instruction files
│   ├── enabled.yaml
│   └── instruction.template.md
│
├── migration/                    # Tạm thời, tự dọn sau finalize
│   ├── scan-report.json
│   ├── generated-drafts/
│   └── review-status.yaml
│
└── cache/
    └── last-context.json

# .gitignore mặc định (sinh bởi octs init)
# .octs/history/
# .octs/cache/
# .octs/migration/
```

## 12. Kiến trúc lõi package `octs` (cập nhật v2)

```
                    ┌───────────────────────────────────────────┐
                    │               OCTS CLI Layer                │
                    │  init / run / save / sync / migrate /        │
                    │  skill / mcp / workflow / service            │
                    └──────────────────┬────────────────────────┘
                                        │
    ┌──────────────┬───────────┬────────┼───────┬───────────┬──────────────┐
    ▼               ▼            ▼        ▼        ▼           ▼              ▼
┌──────────┐┌──────────┐┌──────────┐┌───────┐┌────────┐┌─────────┐┌───────────┐
│Config     ││Service    ││Skill      ││Retriev││Session ││Sync      ││Instruction│
│Loader     ││Resolver   ││Resolver   ││Engine ││Manager ││Engine    ││Generator  │
│           ││[MỚI]      ││(keyword + ││(flex- ││        ││(code →   ││(CLAUDE.md │
│           ││map .octs  ││lang-aware)││search)││        ││ arch.)   ││ etc.)     │
│           ││→.gitmod.  ││           ││       ││        ││          ││           │
└──────────┘└──────────┘└──────────┘└───────┘└────────┘└─────────┘└───────────┘
    │              │           │          │         │          │             │
    └──────────────┴─────┬─────┴──────────┴─────────┴──────────┴─────────────┘
                          ▼
              ┌───────────────────────────────┐
              │         PromptComposer          │
              │  persona + context + skills    │
              │  (lang-aware) + MCP + history  │
              └──────────────┬────────────────┘
                              ▼
              ┌───────────────────────────────┐
              │         OutputHandler           │
              │  clipboard | stdout | file     │
              └───────────────────────────────┘
```

### Module mới/cập nhật so với v1

| Module | Thay đổi |
|---|---|
| `ServiceResolver` (**MỚI**) | Đọc `services.yaml` + validate với `.gitmodules`. Resolve service context (lang, framework, stack) từ `--service` flag hoặc detect từ working directory |
| `SkillResolver` (cập nhật) | Nhận thêm `ServiceContext` — ưu tiên built-in lang skills trước, merge với custom skills của user |
| `ConfigLoader` (cập nhật) | Load thêm `services.yaml`, validate path khớp với `.gitmodules` |
| `PromptComposer` (cập nhật) | Ghép thêm service context (lang, framework, conventions) vào prompt |
| `SyncEngine` (cập nhật) | Tổ chức output vào `architecture/services/<id>/` thay vì `architecture/modules/` |

## 13. Schemas (cập nhật v2)

### `config.yaml`
```yaml
version: 1
project:
  name: string
  type: "single" | "multi-service"   # [MỚI]
  default_lang: string               # [MỚI] fallback khi service không khai báo lang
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

### `services.yaml` (MỚI)
```yaml
services:
  - id: string                       # phải match submodule path basename
    path: string                     # phải khớp path trong .gitmodules
    type: "backend"|"frontend"|"service"|"worker"|"infra"
    lang: string                     # quyết định built-in skill set
    framework: string                # optional, skill bổ sung
    stack: string[]                  # optional, skill bổ sung
    description: string              # AI đọc để hiểu ngữ cảnh
```

### `history/sessions/<feature>/meta.json` (cập nhật)
```json
{
  "feature": "string",
  "service": "string | null",        // [MỚI] service context khi tạo session
  "lang": "string | null",           // [MỚI] lang đang dùng khi tạo session
  "status": "pending|in_progress|done|failed",
  "createdAt": "ISO date",
  "updatedAt": "ISO date",
  "roles": {
    "<role-id>": {
      "status": "pending|in_progress|done|failed",
      "output": "string | null",
      "updatedAt": "ISO date | null"
    }
  }
}
```

---

# PHẦN IV — SOURCE CODE STRUCTURE

## 14. Cấu trúc repo `octs` (package npm bạn phát triển)

```
octs/
├── bin/
│   └── octs.ts
├── src/
│   ├── core/
│   │   ├── types.ts
│   │   ├── schemas.ts
│   │   ├── errors.ts                # OctsError + error codes
│   │   ├── sanitize.ts              # sanitizeSlug()
│   │   ├── config-loader.ts + test
│   │   ├── service-resolver.ts + test   # [MỚI]
│   │   ├── skill-resolver.ts + test     # cập nhật: lang-aware
│   │   ├── retrieval-engine.ts + test
│   │   ├── session-manager.ts + test
│   │   ├── sync-engine.ts + test
│   │   ├── prompt-composer.ts + test
│   │   ├── output-handler.ts + test
│   │   └── instruction-generator.ts + test
│   ├── commands/
│   │   ├── init.ts + test
│   │   ├── run.ts + test
│   │   ├── save.ts + test
│   │   ├── skill.ts + test
│   │   ├── mcp.ts + test
│   │   ├── sync.ts + test
│   │   ├── migrate.ts + test
│   │   ├── service.ts + test        # [MỚI] octs service list/add/validate
│   │   └── workflow.ts + test
│   ├── built-in-skills/             # [MỚI] skill sets ship kèm package
│   │   ├── typescript/
│   │   │   ├── ts-conventions/
│   │   │   │   ├── skill.yaml
│   │   │   │   └── prompt.md
│   │   │   ├── jest-testing/
│   │   │   └── api-design-rest/
│   │   ├── go/
│   │   │   ├── go-conventions/
│   │   │   ├── go-testing/
│   │   │   └── gin-patterns/
│   │   ├── python/
│   │   │   ├── python-conventions/
│   │   │   ├── pytest-testing/
│   │   │   └── fastapi-patterns/
│   │   ├── java/
│   │   ├── rust/
│   │   ├── kotlin/
│   │   ├── swift/
│   │   └── csharp/
│   ├── templates/
│   │   ├── default-config.yaml
│   │   ├── default-services.yaml    # [MỚI] template services.yaml với backend+frontend
│   │   ├── default-roles/
│   │   └── instruction.template.md
│   └── index.ts
├── tests/
│   ├── fixtures/
│   │   ├── valid-single-service/
│   │   ├── valid-multi-service/     # [MỚI] fixture với .gitmodules + services.yaml
│   │   └── invalid-project/
│   └── integration/
│       ├── init-then-run.test.ts
│       └── multi-service-run.test.ts  # [MỚI]
├── .github/
│   ├── workflows/
│   │   ├── ci.yml
│   │   ├── release.yml
│   │   └── codeql.yml
│   ├── ISSUE_TEMPLATE/
│   ├── PULL_REQUEST_TEMPLATE.md
│   └── dependabot.yml
├── .changeset/config.json
├── .husky/{pre-commit, commit-msg}
├── LICENSE
├── README.md
├── CONTRIBUTING.md
├── CODE_OF_CONDUCT.md
├── SECURITY.md
├── CHANGELOG.md
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── tsup.config.ts
├── .eslintrc.cjs
├── .prettierrc
└── commitlint.config.cjs
```

---

# PHẦN V — TECH STACK

## 15. Dependencies

| Nhu cầu | Package | Lý do |
|---|---|---|
| CLI framework | `commander` | Nhẹ, đủ mạnh cho subcommands |
| YAML parsing | `yaml` | Giữ được comments khi ghi lại |
| Schema validation | `zod` | TypeScript-first, sinh type tự động |
| Keyword search | `flexsearch` | Thuần JS, nhanh, không cần server |
| File watching | `chokidar` | Chuẩn ngành |
| Clipboard | `clipboardy` | Cross-platform |
| Token counting | `gpt-tokenizer` | Ước lượng token cho budget |
| Git submodule parse | `simple-git` | Đọc `.gitmodules`, validate submodule |
| Testing | `vitest` | Nhanh, native TS/ESM |
| Coverage | `@vitest/coverage-v8` | Đi kèm vitest |
| FS mock | `memfs` | Test I/O không đụng ổ đĩa thật |
| Build | `tsup` | Output ESM + CJS + `.d.ts` |
| Lint | `eslint` + `@typescript-eslint` | Chuẩn |
| Format | `prettier` | Tự động |
| Git hooks | `husky` + `lint-staged` | Chặn commit chưa lint pass |
| Commit convention | `commitlint` | Ép Conventional Commits |
| Versioning | `@changesets/cli` | Changelog + release PR tự động |

**Mới so với v1**: `simple-git` — để đọc/parse `.gitmodules` và validate
submodule paths khi load `services.yaml`.

**Không dùng**: Vector DB, embedding SDK, LLM SDK — không có trong core package.

---

# PHẦN VI — CLEAN CODE & QUALITY

## 16. Quy tắc code bắt buộc

- **Không `any`** trừ khi có comment giải thích
- **Mọi hàm public `src/core/` phải có JSDoc**
- **1 hàm ≤ 50 dòng**, cyclomatic complexity ≤ 10
- **Naming**: file `kebab-case.ts`, class `PascalCase`, function `camelCase`, const `UPPER_SNAKE_CASE`
- **Dependency injection**: hàm core không tự `import fs` — nhận interface qua tham số
- **Error nhất quán**: `OctsError` với `code` field (`CONFIG_INVALID`, `SERVICE_NOT_FOUND`, `SKILL_NOT_FOUND`, `GITMODULE_MISMATCH`...)
- **Conventional Commits**: bắt buộc cho mọi commit

## 17. Build Requirements

4 điều kiện phải đủ mới coi build xong:

1. `npm run typecheck` — 0 lỗi type
2. `npm run build` — sinh `dist/` (ESM + CJS + `.d.ts`)
3. `node dist/bin/octs.js --help` — CLI chạy được
4. `package.json` exports/bin/main/module/types trỏ đúng

## 18. Scripts chuẩn

```json
{
  "scripts": {
    "build": "tsup",
    "dev": "tsup --watch",
    "typecheck": "tsc --noEmit",
    "lint": "eslint . --max-warnings=0",
    "lint:fix": "eslint . --fix",
    "format": "prettier --write .",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:coverage": "vitest run --coverage",
    "audit": "npm audit --audit-level=high",
    "verify": "npm run typecheck && npm run lint && npm run test:coverage && npm run build && npm run audit",
    "changeset": "changeset",
    "release": "changeset publish"
  }
}
```

## 19. Unit Test Requirements

Coverage ≥ 80% cho `src/core/`. Test case tối thiểu:

| Module | Test case bắt buộc |
|---|---|
| `ConfigLoader` | Load valid; reject invalid schema; fallback default |
| `ServiceResolver` | Parse `.gitmodules` đúng; validate path khớp services.yaml; warn khi lệch; resolve lang theo 3-cấp ưu tiên |
| `SkillResolver` | Match keyword; lang-aware (go → go skills, python → python skills); không load skill ngôn ngữ sai; user override built-in |
| `RetrievalEngine` | Relevance ranking đúng; tôn trọng token budget; filter metadata đúng |
| `SessionManager` | CRUD đúng; status transition; lưu service context vào meta.json |
| `SyncEngine` | Sinh `architecture/services/<id>/` đúng; không ghi đè khi user đã sửa |
| `PromptComposer` | Thứ tự ghép đúng; lang context được inject; cắt đúng khi vượt budget |
| `InstructionGenerator` | Sinh đúng per target; idempotent |
| `sanitizeSlug()` | Reject `../`, `/`, `\`; chỉ accept `[a-zA-Z0-9-_]` |

---

# PHẦN VII — CI/CD

## 20. GitHub Actions — CI

```yaml
# .github/workflows/ci.yml
name: CI
on:
  push: { branches: [main] }
  pull_request: { branches: [main] }
jobs:
  verify:
    strategy:
      matrix:
        node: [18, 20, 22]
        os: [ubuntu-latest, macos-latest, windows-latest]
    runs-on: ${{ matrix.os }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '${{ matrix.node }}', cache: npm }
      - run: npm ci
      - run: npm run typecheck
      - run: npm run lint
      - run: npm run test:coverage
      - run: npm run build
      - if: matrix.node == 20 && matrix.os == 'ubuntu-latest'
        uses: codecov/codecov-action@v4
```

**Branch protection**: không merge vào `main` nếu chưa xanh cả 9 tổ hợp.

## 21. GitHub Actions — Release (Changesets)

```yaml
# .github/workflows/release.yml
name: Release
on: { push: { branches: [main] } }
permissions:
  contents: write
  pull-requests: write
  id-token: write
jobs:
  release:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: npm }
      - run: npm ci
      - run: npm run verify
      - uses: changesets/action@v1
        with:
          publish: npm run release
          version: npm run changeset version
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          NPM_TOKEN: ${{ secrets.NPM_TOKEN }}
```

**Release Page**: tự động có tại `github.com/<org>/octs/releases` mỗi khi
Release PR được merge — không cần code thêm.

## 22. GitHub Actions — Security

```yaml
# .github/workflows/codeql.yml
name: CodeQL
on:
  push: { branches: [main] }
  pull_request: { branches: [main] }
  schedule: [{ cron: "0 6 * * 1" }]
jobs:
  analyze:
    runs-on: ubuntu-latest
    permissions: { security-events: write }
    steps:
      - uses: actions/checkout@v4
      - uses: github/codeql-action/init@v3
        with: { languages: javascript-typescript }
      - uses: github/codeql-action/analyze@v3
```

```yaml
# .github/dependabot.yml
version: 2
updates:
  - package-ecosystem: npm
    directory: /
    schedule: { interval: weekly }
    open-pull-requests-limit: 10
  - package-ecosystem: github-actions
    directory: /
    schedule: { interval: weekly }
```

---

# PHẦN VIII — SECURITY

## 23. Security Policy

- Chỉ hỗ trợ vá bảo mật cho **version npm mới nhất**
- Báo qua **GitHub Security Advisories** (không public issue)
- Phản hồi trong **5 ngày làm việc**

## 24. Rủi ro đặc thù OCTS

| Rủi ro | Xử lý trong code |
|---|---|
| **Path Traversal** | `sanitizeSlug()` — chỉ `[a-zA-Z0-9-_]`, reject `..`/`/`/`\`. Áp dụng MỌI chỗ build path từ input user (feature slug, skill id, service id) |
| **YAML deserialization** | Dùng `yaml` package ở chế độ safe, không custom tag execution |
| **Secrets trong `mcp/servers.yaml`** | File này commit vào git — warn khi detect pattern token (`ghp_`, `sk-`). README cảnh báo dùng `${ENV_VAR}` thay vì hardcode |
| **Submodule path injection** | `ServiceResolver` validate path trong `services.yaml` khớp với `.gitmodules` bằng exact match — không interpolate path string từ input user |
| **Command Injection (MCP test)** | Dùng `execFile` (không `exec` với string concat) khi test connection MCP |
| **Zod là lớp phòng thủ đầu** | Mọi file YAML/JSON phải qua zod validate trước khi dùng |

## 25. Supply Chain Security

- Commit `package-lock.json`, dùng `npm ci` trong CI
- **npm provenance** khi publish (`id-token: write` trong release workflow)
- Chỉ publish `dist/`, `README.md`, `LICENSE` — không đưa `src/`, `tests/`, `.github/` lên registry

---

# PHẦN IX — CÁC PHASE IMPLEMENT

## Tổng quan roadmap

```
Phase 0: Setup & Foundation              [1 tuần]
Phase 1: MVP Core (single service)       [2-3 tuần]
Phase 2: Retrieval & History             [1-2 tuần]
Phase 3: Multi-Service & Multi-Language  [2 tuần]     ← MỚI
Phase 4: Existing Project Support        [2 tuần]
Phase 5: MCP & Multi-IDE                 [1-2 tuần]
Phase 6: Polish & v1.0.0 Release         [1 tuần]
─────────────────────────────────────────────────────
Tổng: ~10-13 tuần cho v1.0.0
```

---

## Phase 0 — Setup & Foundation (1 tuần)

**Mục tiêu**: Repo trống nhưng đầy đủ tooling — build/test/lint/CI/release hoạt động.

- [ ] `npm init`, cài toàn bộ dependency (Mục 15)
- [ ] `tsconfig.json` (strict), `tsup.config.ts`, `vitest.config.ts`
- [ ] `.eslintrc.cjs`, `.prettierrc`, `husky`, `lint-staged`, `commitlint`
- [ ] `src/core/types.ts` + `src/core/schemas.ts` — zod schemas đầy đủ (Mục 13)
- [ ] `src/core/errors.ts` — `OctsError` + error codes
- [ ] `src/core/sanitize.ts` — `sanitizeSlug()` + unit test path traversal
- [ ] `LICENSE`, `README.md` (placeholder + badges), `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`
- [ ] `.github/workflows/` — ci.yml, release.yml, codeql.yml, dependabot.yml
- [ ] `.changeset/config.json`
- [ ] Bin entry với `--help` và `--version` dummy
- [ ] Smoke test: `npm run verify` pass + CI xanh

**Done**: `npm pack` ra `.tgz` cài được, dù chưa có tính năng thật.

---

## Phase 1 — MVP Core, Single Service (2-3 tuần)

**Mục tiêu**: Luồng cơ bản `init → run → save → run` chạy được cho project đơn giản (1 service, 1 ngôn ngữ). Multi-service để Phase 3.

- [ ] `ConfigLoader` + test
- [ ] `SkillResolver` + test (keyword thuần, chưa lang-aware)
- [ ] `SessionManager` + test
- [ ] `PromptComposer` + test (chưa có service context)
- [ ] `OutputHandler` + test
- [ ] `commands/init.ts` (mode=new, single service, target=claude-code)
- [ ] `commands/run.ts`
- [ ] `commands/save.ts`
- [ ] 3 built-in skill mặc định: `typescript/ts-conventions`, `typescript/api-design-rest`, `typescript/jest-testing`
- [ ] `tests/integration/init-then-run.test.ts`
- [ ] README Quick Start thực (không placeholder)

**Done**: Cài package vào project TypeScript, chạy `octs init` → `octs run` → thấy prompt hợp lệ.

---

## Phase 2 — Retrieval & History (1-2 tuần)

**Mục tiêu**: Search history thực sự với flexsearch, token budget hoạt động đúng.

- [ ] `RetrievalEngine` + test — flexsearch index, keyword + metadata filter
- [ ] Tích hợp `gpt-tokenizer` — đếm token, cắt theo budget
- [ ] `PromptComposer` dùng `RetrievalEngine`
- [ ] Auto-rebuild `search-index.json` khi `octs save`
- [ ] `commands/history search <query>`
- [ ] Ghi `cache/last-context.json` để debug
- [ ] Integration test: 20+ session, verify chỉ load session liên quan

**Done**: History search hoạt động, token budget được tôn trọng.

---

## Phase 3 — Multi-Service & Multi-Language (2 tuần)

**Mục tiêu**: OCTS aware được service context, load đúng skill theo ngôn ngữ.

- [ ] `ServiceResolver` + test — parse `.gitmodules` (dùng `simple-git`), validate khớp `services.yaml`
- [ ] `commands/service.ts` — `list`, `add`, `validate`
- [ ] `octs init` cập nhật: sinh `services.yaml` với backend+frontend template
- [ ] `SkillResolver` cập nhật — lang-aware, merge built-in + custom skill
- [ ] Built-in skills cho: `go`, `python`, `java`, `rust`, `typescript`, `javascript`
- [ ] Framework skills: `gin`, `fastapi`, `nextjs`, `spring`, `django`
- [ ] `PromptComposer` inject service context (lang, framework, description) vào prompt
- [ ] `SessionManager` lưu service context vào `meta.json`
- [ ] `SyncEngine` tổ chức output vào `architecture/services/<id>/`
- [ ] `commands/run.ts` cập nhật: nhận `--service=<id>` và `--lang=<lang>` (override)
- [ ] 3-cấp priority: task flag > service lang > platform default
- [ ] `tests/integration/multi-service-run.test.ts`

**Done**: 
```bash
octs run login --role=dev --service=backend   # load Go skills
octs run login --role=dev --service=frontend  # load TypeScript skills
```

---

## Phase 4 — Existing Project Support (2 tuần)

**Mục tiêu**: Adopt được vào project cũ (có sẵn code, chưa có `.octs/`).

- [ ] `octs init --mode=existing`
- [ ] `octs scan` — quét từng service (`services.yaml`), sinh `migration/scan-report.json`
- [ ] `SyncEngine` — sinh draft vào `migration/generated-drafts/`
- [ ] `commands/migrate.ts` — `list`, `approve <service>`, `finalize`
- [ ] Conflict detection: warn khi user đã sửa tay `architecture/services/*`
- [ ] Test với ít nhất 2 project thực tế khác nhau

**Done**: Onboard project cũ có backend Go + frontend TypeScript vào OCTS trong < 10 phút.

---

## Phase 5 — MCP & Multi-IDE (1-2 tuần)

**Mục tiêu**: MCP advertised trong prompt, instruction file cho nhiều IDE.

- [ ] `ConfigLoader` đọc `mcp/servers.yaml`, `mcp/mappings.yaml`
- [ ] `PromptComposer` ghép "Available MCP Tools" section
- [ ] Cảnh báo khi detect secrets pattern trong `servers.yaml`
- [ ] `commands/mcp.ts` — `list`, `add`, `test` (dùng `execFile`)
- [ ] `InstructionGenerator` — sinh cho `claude-code` / `cursor` / `copilot`
- [ ] `octs init --target=all|claude-code|cursor|copilot`
- [ ] Idempotent: chạy lại `octs init` không nhân đôi instruction

**Done**: Cùng project, Claude Code + Cursor đều tự gọi OCTS đúng cách.

---

## Phase 6 — Polish & v1.0.0 Release (1 tuần)

**Mục tiêu**: Ra bản v1.0.0 open-source, người lạ dùng được trong 15 phút.

- [ ] Custom workflows: `bugfix.yaml`, `refactor.yaml`
- [ ] `commands/workflow.ts` — `list`, `run`
- [ ] Documentation đầy đủ: README, tutorial, examples với 3 project types
- [ ] `docs/` — architecture, migration-guide, security, adding-languages
- [ ] Dogfooding: dùng OCTS để phát triển chính OCTS (ít nhất Phase 5-6)
- [ ] Publish npm v1.0.0 qua Changesets
- [ ] GitHub Release page với full changelog
- [ ] Coverage tổng ≥ 80%, không có CodeQL alert High/Critical

**Done**: 
- Người lạ dùng được trong 15 phút
- ≥ 2 project real đã dogfood OCTS end-to-end

---

## Backlog (sau v1.0.0)

- Forward-generate: sinh code stub từ `architecture/`
- VSCode Chat Participant Extension (native `@octs`)
- Skill match theo file extension (`file_patterns` đã reserve)
- Session versioning (nhiều lần run cùng role)
- Vector search optional layer
- MCP role-based ACL thật sự
- Thêm ngôn ngữ: Swift, Kotlin, C#, Dart

---

# PHẦN X — HƯỚNG DẪN SỬ DỤNG

## 26. Cài đặt

```bash
# Khuyến nghị: cài local vào devDependencies (lock version cho team)
npm install -D octs

# Hoặc global
npm install -g octs
```

## 27. Khởi tạo project mới (single service)

```bash
cd my-app
npx octs init --mode=new --target=claude-code
```

→ Sinh `.octs/`, `CLAUDE.md`, cập nhật `.gitignore`

## 28. Khởi tạo project multi-service

```bash
# 1. Setup git submodules trước (nếu chưa có)
git submodule add https://github.com/org/backend ./backend
git submodule add https://github.com/org/frontend ./frontend
git submodule add https://github.com/org/payment ./payment-service

# 2. Init OCTS
npx octs init --mode=new --target=claude-code

# 3. Khai báo services (edit .octs/services.yaml)
# OCTS sinh sẵn template với backend + frontend,
# thêm payment-service thủ công hoặc dùng:
npx octs service add payment-service --path=./payment-service --lang=python --framework=fastapi

# 4. Validate services khớp .gitmodules
npx octs service validate
```

## 29. Adopt project cũ

```bash
cd existing-platform
git submodule update --init --recursive   # đảm bảo submodules đã pull
npx octs init --mode=existing --target=claude-code
npx octs scan                             # quét toàn bộ services
npx octs migrate list                     # xem drafts sinh ra
npx octs migrate approve backend
npx octs migrate approve frontend
npx octs migrate finalize
```

## 30. Workflow hằng ngày

**Với Claude Code (agentic — tự động)**:
```
User: "Implement login feature"
  → Claude Code đọc CLAUDE.md
  → Chạy: octs run login --role=ba
  → OCTS in prompt BA → Claude đóng vai BA, sinh spec
  → Chạy: octs save login --role=ba --output="<spec>"
  → Chạy: octs run login --role=dev --service=backend
  → OCTS load Go skills (backend dùng Go) + ba.md làm context
  → Claude đóng vai Dev, viết Go code
  → Chạy: octs run login --role=dev --service=frontend
  → OCTS load TypeScript/NextJS skills
  → Claude viết TypeScript code
  → Chạy: octs run login --role=qc
  → ...
```

**Với IDE non-agentic (copy-paste)**:
```bash
octs run login --role=ba                              # copy prompt vào clipboard
# paste vào chat → nhận spec
octs save login --role=ba --output="$(pbpaste)"
octs run login --role=dev --service=backend           # paste → code Go
octs run login --role=dev --service=frontend          # paste → code TypeScript
```

## 31. Commands đầy đủ

| Command | Chức năng |
|---|---|
| `octs init [--mode=new\|existing] [--target=...]` | Khởi tạo `.octs/` |
| `octs run <feature> --role=<role> [--service=<id>] [--lang=<lang>]` | Sinh prompt |
| `octs save <feature> --role=<role> --output=<content>` | Lưu output |
| `octs service list\|add\|validate` | Quản lý services |
| `octs skill list\|add\|remove` | Quản lý custom skills |
| `octs mcp list\|add\|test` | Quản lý MCP |
| `octs history search <query>` | Search history |
| `octs scan` | Quét services (mode=existing) |
| `octs migrate list\|approve\|finalize` | Migration flow |
| `octs workflow list\|run <name>` | Workflow custom |
| `octs config validate` | Validate toàn bộ `.octs/` |
| `octs service validate` | Validate services.yaml khớp .gitmodules |

## 32. Debug

```bash
cat .octs/cache/last-context.json       # xem prompt cuối build ra gì
cat .octs/history/sessions/<f>/meta.json # xem status feature
npx octs config validate                 # validate toàn bộ config
npx octs service validate               # validate services khớp .gitmodules
```

---

# PHẦN XI — CHECKLIST "DONE" CHO v1.0.0

- [ ] `npm run verify` pass 100% local
- [ ] CI xanh 3 OS × 3 Node version
- [ ] Coverage `src/core/` ≥ 80%
- [ ] Không warning ESLint (`--max-warnings=0`)
- [ ] CodeQL không có alert High/Critical
- [ ] File đầy đủ: LICENSE, README, CONTRIBUTING, CODE_OF_CONDUCT, SECURITY, CHANGELOG
- [ ] `sanitizeSlug()` áp dụng cho mọi input path — unit test path traversal pass
- [ ] `ServiceResolver` validate `.gitmodules` ↔ `services.yaml` — có test cho mismatch case
- [ ] Built-in skills đủ cho: typescript, go, python, java, rust
- [ ] `npm pack` + cài vào project test → `octs init` + `octs run` chạy được
- [ ] GitHub Release page có changelog đầy đủ
- [ ] npm publish với provenance
- [ ] ≥ 2 project real dogfood OCTS end-to-end (bao gồm ít nhất 1 multi-service)

---

# PHỤ LỤC — DECISION LOG

| # | Quyết định |
|---|---|
| 1 | OCTS không tự gọi AI model |
| 2 | Không dùng Vector DB — dùng flexsearch |
| 3 | Roles không tự chạy tuần tự trong OCTS |
| 4 | `.octs/` ở root project end-user |
| 5 | Phân phối qua npm (khuyến nghị local devDeps) |
| 6 | Instruction File thay vì native UI |
| 7 | Bidirectional — MVP làm Chiều 1 (reverse-sync) |
| 8 | MCP: Advertiser, không phải Executor |
| 9 | Workflow YAML tối giản riêng OCTS |
| 10 | `migration/` trong `.octs/`, tự dọn sau finalize |
| 11 | TypeScript + vitest, coverage 80% core |
| 12 | License MIT, CI/CD GitHub Actions, Changesets |
| 13 | Git submodule là cơ chế quản lý source — `.gitmodules` là nguồn sự thật |
| 14 | Service không nhất thiết trong `services/` — khai báo trong `.gitmodules` + `services.yaml` |
| 15 | 3-cấp language priority: task flag > service lang > platform default |
| 16 | Built-in skill sets per language — user override bằng cách tạo skill cùng ID |
| 17 | Bắt buộc ít nhất backend + frontend khi init |
| 18 | `simple-git` để parse/validate `.gitmodules` |

---

*OCTS Project Charter v2.0 — source of truth cho toàn bộ dự án.*
*Mọi thay đổi lớn với Decision Log phải được ghi ADR trong `docs/decisions/` sau khi repo tạo.*
