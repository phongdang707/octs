# JavaScript Conventions

## Variables & Declarations

- Use `const` by default. Use `let` only when reassignment is needed. Never use `var`.
- Declare variables close to where they are used, not at the top of the function.

## Naming

- Variables and functions: `camelCase`. Classes: `PascalCase`. Constants: `UPPER_SNAKE_CASE`.
- Boolean variables: prefix with `is`, `has`, `should` (`isVisible`, `hasPermission`).
- Event handlers: prefix with `handle` or `on` (`handleClick`, `onSubmit`).

## Modern Syntax

- Use ES modules (`import`/`export`) over CommonJS (`require`/`module.exports`).
- Use destructuring for objects and arrays: `const { name, age } = user`.
- Use template literals for string interpolation: `` `Hello, ${name}` ``.
- Use optional chaining (`user?.address?.city`) and nullish coalescing (`value ?? fallback`).
- Use spread syntax for shallow copies and merges: `{ ...defaults, ...overrides }`.

## Functions

- Prefer arrow functions for callbacks and short expressions.
- Use default parameters: `function greet(name = 'World')`.
- Keep functions pure where possible — same input, same output, no side effects.

## Async Patterns

- Use `async`/`await` over raw Promises and `.then()` chains.
- Always handle errors with `try`/`catch` around `await` calls or attach `.catch()`.
- Use `Promise.all()` for independent concurrent operations.
- Never use `await` inside a loop when operations are independent — batch with `Promise.all()`.

## Error Handling

- Throw `Error` objects, never strings or plain objects.
- Use custom error classes extending `Error` for domain-specific failures.
- Validate at boundaries — function entry, API responses, user input.

## Code Style

- Keep functions short (≤ 30 lines). One responsibility per function.
- Avoid deeply nested callbacks — extract named functions or use `async`/`await`.
