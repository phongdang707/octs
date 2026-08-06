# FastAPI Patterns

## Route Structure
- Group routes with `APIRouter` and include them in the main app with prefixes.
- Use HTTP method decorators: `@router.get`, `@router.post`, `@router.put`, `@router.delete`.
- Return explicit status codes: `status_code=status.HTTP_201_CREATED`.
- Use path parameters for resource identity, query parameters for filtering/pagination.

## Pydantic Models
- Define request and response models as Pydantic `BaseModel` subclasses.
- Use `Field()` for validation constraints: `Field(min_length=1, max_length=100)`.
- Separate create, update, and response schemas (e.g., `UserCreate`, `UserUpdate`, `UserOut`).
- Use `model_config = ConfigDict(from_attributes=True)` for ORM integration.

## Dependency Injection
- Use `Depends()` for shared logic: auth, database sessions, config.
- Define reusable dependencies as functions or classes with `__call__`:
  ```python
  async def get_db() -> AsyncGenerator[AsyncSession, None]:
      async with async_session() as session:
          yield session
  ```
- Chain dependencies for layered validation (auth -> permissions -> resource).

## Async Patterns
- Use `async def` for I/O-bound route handlers (database, HTTP calls).
- Use `def` (sync) for CPU-bound handlers; FastAPI runs them in a thread pool.
- Use `httpx.AsyncClient` for outbound HTTP requests in async handlers.
- Never call blocking I/O inside `async def` without `run_in_executor`.

## Error Handling
- Raise `HTTPException` with appropriate status codes and detail messages.
- Register custom exception handlers for domain exceptions.
- Return consistent error response shapes across the API.

## Middleware & Lifecycle
- Use `@app.on_event("startup")` or lifespan context for setup/teardown.
- Add CORS middleware for browser clients with explicit allowed origins.
- Use middleware for cross-cutting concerns: logging, request IDs, timing.

## Response Models
- Set `response_model` on route decorators to control serialization.
- Use `response_model_exclude_unset=True` for partial responses.
- Document endpoints with docstrings; FastAPI generates OpenAPI docs automatically.
