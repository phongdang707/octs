# Java Testing

## JUnit 5 Basics

- Annotate test methods with `@Test`. Test classes and methods can be package-private.
- Use `@DisplayName("descriptive label")` for readable test reports.
- Structure tests with Arrange-Act-Assert (AAA) pattern.

## Assertions

- Use `assertEquals(expected, actual)` — expected value always comes first.
- Use `assertThrows(ExceptionType.class, () -> ...)` to verify exceptions.
- Use `assertAll()` to group related assertions that should all be evaluated.
- Prefer `assertThat()` from AssertJ for fluent, readable assertions.

## Lifecycle

- `@BeforeEach` / `@AfterEach` for per-test setup/teardown.
- `@BeforeAll` / `@AfterAll` (static methods) for expensive shared setup.
- Keep `@BeforeEach` minimal — only shared state that every test in the class needs.

## Parameterized Tests

- Use `@ParameterizedTest` with `@ValueSource`, `@CsvSource`, or `@MethodSource`.
- Name the source method clearly: `provideInvalidEmails()`, not `data()`.

## Mockito

- Use `@ExtendWith(MockitoExtension.class)` at the class level.
- Annotate dependencies with `@Mock`, the subject with `@InjectMocks`.
- Stub with `when(mock.method()).thenReturn(value)`.
- Verify interactions with `verify(mock).method()` — avoid over-verification.
- Use `ArgumentCaptor` to inspect complex arguments passed to mocks.

## Best Practices

- One logical assertion per test. Test method names describe the scenario and expected outcome.
- Test behavior, not implementation — refactoring should not break tests.
- Isolate unit tests from I/O, databases, and network. Use mocks or in-memory fakes.
- Place tests in `src/test/java` mirroring the main source package structure.
