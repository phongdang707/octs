# Spring Framework

## Layered Architecture

- **Controller** (`@RestController`): HTTP handling only — validate input, delegate to service, return response.
- **Service** (`@Service`): business logic. Keep controllers thin and services testable.
- **Repository** (`@Repository`): data access via Spring Data JPA or JDBC.

## Dependency Injection

- Prefer constructor injection (implicit `@Autowired` on single-constructor classes).
- Avoid field injection (`@Autowired` on fields) — it hides dependencies and breaks testability.
- Use `@Qualifier` or custom annotations when multiple beans of the same type exist.

## REST Controllers

- Map endpoints with `@GetMapping`, `@PostMapping`, `@PutMapping`, `@DeleteMapping`.
- Accept request bodies with `@RequestBody` and validate with `@Valid`.
- Return `ResponseEntity<T>` for explicit control over status codes and headers.
- Use `@ExceptionHandler` or `@ControllerAdvice` for centralized error responses.

## Transactions

- Annotate service methods with `@Transactional` for write operations.
- Use `@Transactional(readOnly = true)` for read-only queries to enable optimizations.
- Keep transactions short — never call external APIs inside a transaction boundary.

## Configuration

- Externalize config with `application.yml` and `@ConfigurationProperties`.
- Use Spring Profiles (`@Profile("dev")`, `spring.profiles.active`) for environment-specific beans.
- Validate configuration eagerly with `@Validated` on config classes.

## Testing

- Use `@SpringBootTest` for integration tests with full context.
- Use `@WebMvcTest` for controller-only tests with `MockMvc`.
- Use `@DataJpaTest` for repository tests with an embedded database.
- Mock service dependencies with `@MockBean` in slice tests.
