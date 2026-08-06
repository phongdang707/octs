# Java Conventions

## Naming

- Classes: `PascalCase`. Interfaces: adjective or noun (`Serializable`, `UserRepository`).
- Methods/variables: `camelCase`. Constants: `UPPER_SNAKE_CASE`.
- Packages: all lowercase, reverse domain (`com.example.billing`).

## SOLID Principles

- **Single Responsibility**: one reason to change per class.
- **Open/Closed**: extend via interfaces/abstract classes, not modification.
- **Liskov Substitution**: subtypes must honor the base contract.
- **Interface Segregation**: prefer small, focused interfaces over fat ones.
- **Dependency Inversion**: depend on abstractions, inject implementations.

## Modern Java

- Prefer `record` for immutable data carriers (Java 16+).
- Use `sealed` classes/interfaces to restrict hierarchies (Java 17+).
- Use `Optional<T>` for return types that may be absent — never for fields or parameters.
- Prefer `Stream` pipelines for transformations; avoid side effects inside streams.
- Use `var` for local variables when the type is obvious from the right-hand side.

## Error Handling

- Throw specific exceptions (`IllegalArgumentException`, custom checked exceptions).
- Never catch `Exception` or `Throwable` broadly — catch the narrowest type.
- Use try-with-resources for all `AutoCloseable` resources.

## Collections & Immutability

- Return `List.of()`, `Map.of()`, or `Collections.unmodifiable*` from public APIs.
- Prefer `List`, `Set`, `Map` interfaces over concrete types in signatures.

## Code Style

- Keep methods short (≤ 30 lines). Extract private helpers when logic branches.
- Annotate `@Override` on every overridden method.
- Use `@Nullable` / `@NonNull` annotations to document nullability contracts.
