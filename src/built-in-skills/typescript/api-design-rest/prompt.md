# REST API Design

## URL Structure
- Use nouns, not verbs: `/users` not `/getUsers`
- Plural resource names: `/users`, `/orders`
- Nested resources for relationships: `/users/:id/orders`
- Use query parameters for filtering: `/users?role=admin`

## HTTP Methods
- `GET` — read (idempotent, no body)
- `POST` — create (returns 201 + Location header)
- `PUT` — full replace (idempotent)
- `PATCH` — partial update
- `DELETE` — remove (idempotent, returns 204)

## Response Codes
- `200` OK — successful GET/PUT/PATCH
- `201` Created — successful POST
- `204` No Content — successful DELETE
- `400` Bad Request — validation error
- `401` Unauthorized — missing/invalid auth
- `403` Forbidden — authenticated but not allowed
- `404` Not Found
- `409` Conflict — duplicate resource
- `422` Unprocessable Entity — semantic validation
- `500` Internal Server Error

## Error Response Format
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable message",
    "details": [{ "field": "email", "message": "Invalid format" }]
  }
}
```

## Pagination
- Use `?page=1&limit=20` or cursor-based
- Return `total`, `page`, `limit` in response metadata

## Versioning
- Prefer URL path versioning: `/api/v1/users`
