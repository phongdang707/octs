# Go Conventions

## Naming
- Exported: `PascalCase` (functions, types, constants, variables)
- Unexported: `camelCase`
- Packages: short, lowercase, single word — avoid `util`, `common`, `base`
- Interfaces: single-method interfaces use method name + `er` suffix (`Reader`, `Stringer`)
- Acronyms: all caps when exported (`HTTPClient`, `ID`), all lower when unexported (`httpClient`)

## Error Handling
- Return `error` as the last return value
- Handle errors immediately — never discard with `_`
- Wrap errors with context: `fmt.Errorf("loading config: %w", err)`
- Use `errors.Is` and `errors.As` for error inspection
- Reserve `panic` for truly unrecoverable situations — never for control flow

## Interfaces
- Accept interfaces, return concrete structs
- Keep interfaces small — prefer one or two methods
- Define interfaces where they are consumed, not where they are implemented
- Use the empty interface `any` sparingly — prefer concrete types

## Packages
- One package per directory
- Avoid stuttering: `http.Client` not `http.HTTPClient`
- Internal packages (`internal/`) for implementation details
- Keep `main` packages thin — delegate to library packages

## Formatting & Style
- Always run `gofmt` / `goimports` — no exceptions
- Use `golangci-lint` for static analysis
- Prefer short variable names in small scopes (`r` for reader, `ctx` for context)
- Group declarations: constants, variables, types, then functions
- Use `context.Context` as the first parameter when needed
