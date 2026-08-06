# Glossary

- **Context compiler** — OCTS role: assemble prompts, never call models
- **Session** — per-feature state under `.octs/history/sessions/<slug>/`
- **Skill** — reusable prompt fragment with triggers and role applicability
- **Workflow** — ordered role steps (`needs` dependency); one step per `workflow run`
- **Service** — multi-repo unit declared in `services.yaml` + `.gitmodules`
