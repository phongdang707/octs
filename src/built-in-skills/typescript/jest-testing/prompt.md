# Testing Patterns (Jest/Vitest)

## Structure
- One test file per module: `module.test.ts` alongside `module.ts`
- Use `describe` blocks to group related tests
- Use `it` with descriptive names: `it('returns empty array when no matches found')`

## Arrange-Act-Assert
```typescript
it('parses valid input', () => {
  // Arrange
  const input = { name: 'test' };
  
  // Act
  const result = parse(input);
  
  // Assert
  expect(result.name).toBe('test');
});
```

## Best Practices
- Test behavior, not implementation
- Each test should be independent — no shared mutable state
- Use `beforeEach` for common setup, not shared variables
- Prefer `toEqual` for objects, `toBe` for primitives
- Test error cases explicitly with `expect(() => ...).toThrow()`
- Mock external dependencies (filesystem, network) — not internal modules
- Use dependency injection to make code testable

## Coverage
- Aim for ≥80% line coverage on core modules
- Cover: happy path, edge cases, error cases
- Don't chase 100% — focus on meaningful assertions

## Async Testing
- Always `await` async operations
- Use `rejects.toThrow()` for async error testing
