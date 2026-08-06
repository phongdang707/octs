# Go Testing Patterns

## Table-Driven Tests
```go
func TestParse(t *testing.T) {
    tests := []struct {
        name    string
        input   string
        want    int
        wantErr bool
    }{
        {"valid input", "42", 42, false},
        {"empty string", "", 0, true},
    }
    for _, tt := range tests {
        t.Run(tt.name, func(t *testing.T) {
            got, err := Parse(tt.input)
            if (err != nil) != tt.wantErr {
                t.Fatalf("unexpected error: %v", err)
            }
            if got != tt.want {
                t.Errorf("got %d, want %d", got, tt.want)
            }
        })
    }
}
```

## Best Practices
- Use `t.Run` subtests for grouping and parallel execution
- Call `t.Helper()` in test helper functions for correct line reporting
- Use `t.Parallel()` for independent tests to speed up the suite
- Use `t.Cleanup` instead of `defer` for test resource teardown
- Prefer `t.Fatalf` for setup failures, `t.Errorf` for assertion failures

## Benchmarks
- Name benchmarks `BenchmarkXxx(b *testing.B)`
- Use `b.ResetTimer()` after expensive setup
- Run with `go test -bench=. -benchmem`

## Test Helpers
- Place shared helpers in `testutil` or `_test.go` files
- Use `t.TempDir()` for filesystem tests — auto-cleaned after test
- Use `httptest.NewServer` for HTTP integration tests

## Testify (optional)
- `assert` for non-fatal checks, `require` for fatal preconditions
- `suite.Suite` for complex test setups with shared state
- Prefer stdlib `testing` for simple cases — add testify when assertions get verbose
