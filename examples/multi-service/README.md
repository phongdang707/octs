# Example: Multi-service platform

Assumes git submodules for `backend/` and `frontend/`.

```bash
git submodule add <backend-url> ./backend
git submodule add <frontend-url> ./frontend
npx octs init --mode=new --target=claude-code
npx octs service validate
npx octs run login --role=dev --service=backend
npx octs run login --role=dev --service=frontend
```

See `.gitmodules.example` and `.octs/services.yaml`.
