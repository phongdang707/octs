# Python Conventions

## Style & Formatting
- Follow PEP 8: 4-space indentation, 79-char line limit for code, 72 for docstrings.
- Use `snake_case` for functions, variables, and modules. Use `PascalCase` for classes.
- Constants in `UPPER_SNAKE_CASE` at module level.

## Type Hints
- Add type hints to all function signatures: parameters and return types.
- Use `from __future__ import annotations` for forward references.
- Prefer `list[str]` over `List[str]` (Python 3.9+), `str | None` over `Optional[str]` (Python 3.10+).
- Use `TypeAlias` for complex types: `UserId: TypeAlias = int`.

## Data Structures
- Prefer `@dataclass` or `NamedTuple` over plain dicts for structured data.
- Use `@dataclass(frozen=True)` for immutable value objects.
- Use `Enum` for fixed sets of choices instead of string constants.

## Idioms
- Use f-strings for string formatting: `f"Hello, {name}"`.
- Use context managers (`with`) for resource management: files, locks, connections.
- Prefer list/dict/set comprehensions over `map()`/`filter()` for readability.
- Use `pathlib.Path` instead of `os.path` for file path manipulation.
- Unpack with `*args` and `**kwargs` intentionally; avoid passing them blindly.

## Error Handling
- Catch specific exceptions, never bare `except:`.
- Use custom exception classes inheriting from a project base exception.
- Let unexpected exceptions propagate rather than silencing them.

## Project Structure
- Use virtual environments (`venv` or `uv`) for dependency isolation.
- Pin dependencies in `requirements.txt` or `pyproject.toml` with exact versions.
- Organize packages with `__init__.py`; keep it minimal or empty.
- Place configuration in `pyproject.toml` where possible (tool settings, metadata).
