# Rust Conventions

## Naming

- Types and traits: `PascalCase`. Functions, methods, variables: `snake_case`.
- Constants: `UPPER_SNAKE_CASE`. Modules and crates: `snake_case`.
- Builder methods: `with_*`. Conversion methods: `to_*` (owned), `as_*` (borrowed), `into_*` (consuming).

## Ownership & Borrowing

- Prefer borrowing (`&T`, `&mut T`) over cloning. Clone only when ownership transfer is truly needed.
- Use `&str` in function parameters, return `String` when the function creates new data.
- Avoid `Rc`/`Arc` unless shared ownership is required by the design.

## Error Handling

- Use `Result<T, E>` for recoverable errors. Define domain error enums with `thiserror`.
- Use `anyhow::Result` in application code, typed errors in library code.
- Propagate errors with `?` — avoid `.unwrap()` and `.expect()` outside tests and infallible cases.
- Reserve `panic!` for unrecoverable invariant violations only.

## Option

- Use `Option<T>` instead of sentinel values or nullability.
- Chain with `.map()`, `.and_then()`, `.unwrap_or_default()` instead of nested `match`.

## Traits & Generics

- Implement standard traits: `Display`, `Debug`, `Clone`, `PartialEq` as appropriate.
- Use `impl Trait` in argument position for simple cases, named generics for complex bounds.
- Derive traits with `#[derive(...)]` — manual impls only when custom behavior is needed.

## Modules & Visibility

- Keep items private by default. Use `pub` only for the public API, `pub(crate)` for internal sharing.
- One module per file. Use `mod.rs` or the filename-as-module pattern consistently.

## Clippy & Formatting

- Run `cargo clippy` with `--deny warnings`. Fix all lints before committing.
- Run `cargo fmt` — never deviate from `rustfmt` defaults.
