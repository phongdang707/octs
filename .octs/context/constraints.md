# Constraints

Non-negotiable (C1–C10):

1. No AI model calls / API keys / LLM SDKs
2. No Vector DB — flexsearch + metadata filter only
3. Roles don't auto-execute inside OCTS
4. `.octs/` is for end-user projects (this repo dogfoods its own `.octs/`)
5. MCP: advertiser only
6. Reverse-sync only for MVP
7. Skill match = keyword + service lang
8. Coverage ≥ 80% on `src/core/`
9. Git submodules via simple-git / `.gitmodules`
10. Multi-service init requires backend + frontend

See `docs/OCTS_PROJECT_CHARTER_v2.md` and `CLAUDE.md`.
