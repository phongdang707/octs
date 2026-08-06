# OCTS — Project Instructions

This project uses **OCTS** (Optimized Chat & Team Simulation) to manage AI-assisted development workflows.

## How to use

When implementing a new feature, follow this workflow:

1. **BA Phase**: Run `octs run <feature> --role=ba` to get the BA prompt, then analyze requirements
2. **Save BA output**: Run `octs save <feature> --role=ba --output="<your analysis>"`
3. **Dev Phase**: Run `octs run <feature> --role=dev` to get the Dev prompt (includes BA output as context)
4. **Save Dev output**: Run `octs save <feature> --role=dev --output="<your code>"`
5. **QC Phase**: Run `octs run <feature> --role=qc` for testing
6. **DevOps Phase**: Run `octs run <feature> --role=devops` for K8s, AWS, CI/CD infrastructure
7. **Automation Phase**: Run `octs run <feature> --role=automation` for release automation

## Important

- Always follow the role order defined in `.octs/config.yaml`
- Each role's output becomes context for the next role
- Use `octs save` after completing each role to preserve context
