# TypeScript Conventions

## Naming
- Files: `kebab-case.ts`
- Classes/Interfaces/Types: `PascalCase`
- Functions/Variables: `camelCase`
- Constants: `UPPER_SNAKE_CASE`
- Enums: `PascalCase` for name, `PascalCase` for members

## Type Safety
- Enable `strict: true` in tsconfig
- Never use `any` — use `unknown` and narrow with type guards
- Prefer `interface` for object shapes, `type` for unions/intersections
- Use `readonly` for properties that should not be mutated
- Use `as const` for literal types

## Functions
- Keep functions under 50 lines
- Use explicit return types for public functions
- Prefer named exports over default exports
- Use destructured parameters for functions with 3+ arguments

## Error Handling
- Create custom error classes extending `Error`
- Always include a `code` field for programmatic handling
- Never throw strings or plain `new Error()` without context

## Imports
- Use `import type` for type-only imports
- Group: external → internal → relative
- Avoid circular dependencies
