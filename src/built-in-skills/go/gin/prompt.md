# Gin Framework Patterns

## Route Groups
```go
v1 := r.Group("/api/v1")
{
    v1.GET("/users", listUsers)
    v1.POST("/users", createUser)
    v1.GET("/users/:id", getUser)
}
```
- Group related routes with `r.Group` for shared prefixes and middleware
- Apply auth middleware at the group level, not per-route

## Middleware
- Use `c.Next()` to pass control to the next handler
- Use `c.Abort()` to stop the middleware chain
- Set shared values with `c.Set(key, value)`, retrieve with `c.MustGet(key)`
- Order matters — register global middleware before routes

## Context Usage
- Extract path params: `c.Param("id")`
- Extract query params: `c.DefaultQuery("page", "1")`
- Pass request-scoped values via `c.Set` / `c.Get`
- Access the stdlib `context.Context` with `c.Request.Context()`

## Binding & Validation
```go
type CreateUserReq struct {
    Name  string `json:"name" binding:"required"`
    Email string `json:"email" binding:"required,email"`
}

func createUser(c *gin.Context) {
    var req CreateUserReq
    if err := c.ShouldBindJSON(&req); err != nil {
        c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
        return
    }
}
```
- Use `ShouldBindJSON` over `BindJSON` to control error responses
- Add struct tags for validation rules (`binding:"required,min=1"`)

## Error Handling
- Return early on errors — avoid deep nesting
- Use a consistent error response shape: `gin.H{"error": message}`
- Create an error middleware to catch panics and log structured errors

## Response Helpers
- `c.JSON(code, obj)` for JSON responses
- `c.Status(http.StatusNoContent)` for empty success responses
- Set response headers with `c.Header("X-Request-ID", id)`
