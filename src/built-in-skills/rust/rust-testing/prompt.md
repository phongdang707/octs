# Rust Testing

## Unit Tests

- Place unit tests in a `#[cfg(test)]` module at the bottom of the source file.
- Annotate test functions with `#[test]`. Use `#[should_panic(expected = "...")]` for panic tests.
- Test functions must return `()` or `Result<(), E>` — use `Result` to leverage `?` in tests.

## Assert Macros

- `assert_eq!(left, right)` — both values must implement `Debug` for error messages.
- `assert_ne!(left, right)` for inequality checks.
- `assert!(condition, "message with {} interpolation", var)` for boolean conditions.
- Custom messages on all assertions help diagnose failures in CI.

## Test Organization

- Name tests descriptively: `fn parse_returns_error_on_empty_input()`.
- Group related tests with a nested `mod` inside the `#[cfg(test)]` block.
- Use helper functions within the test module to reduce setup duplication.

## Integration Tests

- Place integration tests in `tests/` at the crate root — each file is a separate crate.
- Integration tests only see the public API. Use them for end-to-end workflow validation.
- Share test utilities via `tests/common/mod.rs`.

## Test Fixtures & Setup

- Use builder functions or factory helpers to construct test data consistently.
- For resource cleanup, rely on `Drop` implementations or scoped guards.
- Use `tempfile::tempdir()` for filesystem tests — the directory is cleaned up on drop.

## Async Tests

- Use `#[tokio::test]` for async test functions when using Tokio.
- Keep async tests focused — avoid spawning tasks unless testing concurrency behavior.

## Running Tests

- `cargo test` runs all unit and integration tests.
- `cargo test --lib` runs only unit tests. `cargo test --test <name>` runs a specific integration test.
- Use `-- --nocapture` to see `println!` output during test runs.
