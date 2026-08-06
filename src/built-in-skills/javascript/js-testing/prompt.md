# JavaScript Testing

## Structure

- Use `describe` blocks to group related tests by feature or function.
- Use `it` or `test` for individual test cases with descriptive names.
- Follow Arrange-Act-Assert: set up data, perform the action, check the result.

## Matchers

- `expect(value).toBe(exact)` for primitives (strict equality).
- `expect(value).toEqual(deep)` for objects and arrays (deep equality).
- `expect(fn).toThrow(ErrorType)` to assert thrown errors.
- `expect(array).toContain(item)`, `expect(object).toHaveProperty('key')`.
- `expect(value).toBeTruthy()` / `.toBeFalsy()` for boolean coercion checks.

## Mocking

- `jest.fn()` creates a standalone mock function. Check calls with `.toHaveBeenCalledWith()`.
- `jest.mock('./module')` auto-mocks an entire module at the top of the test file.
- `jest.spyOn(object, 'method')` to spy on existing methods without replacing them.
- Always restore mocks in `afterEach` or use `jest.restoreAllMocks()`.

## Async Testing

- Return a Promise, use `async`/`await`, or pass the `done` callback.
- Prefer `async`/`await` for readability: `const result = await fetchData()`.
- Use `expect.assertions(n)` in async tests to ensure assertions actually run.

## Setup & Teardown

- `beforeEach` / `afterEach` for per-test setup and cleanup.
- `beforeAll` / `afterAll` for expensive one-time operations (DB connections, server start).
- Keep setup minimal — only what the tests in that `describe` block share.

## Best Practices

- Test behavior and outcomes, not internal implementation details.
- One logical assertion per test — split complex scenarios into multiple `it` blocks.
- Co-locate test files next to source: `utils.js` and `utils.test.js` in the same directory.
- Mock external dependencies (network, filesystem, timers) — never hit real services in unit tests.
