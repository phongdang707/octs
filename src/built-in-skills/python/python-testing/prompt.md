# Python Testing with pytest

## Test Organization
- Name test files `test_<module>.py` or `<module>_test.py`.
- Name test functions `test_<behavior_under_test>`.
- Group related tests in classes: `class TestUserCreation:`.
- Use `conftest.py` for shared fixtures scoped to a directory.

## Fixtures
- Use `@pytest.fixture` for setup/teardown logic instead of `setUp`/`tearDown`.
- Scope fixtures appropriately: `function` (default), `class`, `module`, `session`.
- Prefer factory fixtures over complex parameterized fixtures:
  ```python
  @pytest.fixture
  def make_user():
      def _make(name="default", role="viewer"):
          return User(name=name, role=role)
      return _make
  ```

## Parametrize
- Use `@pytest.mark.parametrize` for testing multiple inputs:
  ```python
  @pytest.mark.parametrize("input,expected", [("a", 1), ("b", 2)])
  def test_lookup(input, expected):
      assert lookup(input) == expected
  ```
- Combine multiple `parametrize` decorators for cross-product test cases.

## Mocking
- Use `unittest.mock.patch` or `pytest-mock`'s `mocker` fixture.
- Patch where the object is used, not where it is defined.
- Prefer dependency injection over patching when possible.
- Use `spec=True` to catch attribute errors on mocks.

## Assertions
- Use plain `assert` statements; pytest rewrites them for clear diffs.
- Use `pytest.raises(ExceptionType)` as a context manager for error cases.
- Use `pytest.approx()` for floating-point comparisons.

## Best Practices
- Keep tests fast: mock I/O, databases, and network calls.
- Each test should assert one logical concept.
- Use `tmp_path` fixture for filesystem tests instead of manual cleanup.
- Mark slow tests with `@pytest.mark.slow` and exclude from default runs.
