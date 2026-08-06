# Django Patterns

## Models
- Define one model per concept; keep models focused on data and validation.
- Use descriptive `related_name` on all ForeignKey and ManyToMany fields.
- Add `__str__` to every model returning a human-readable representation.
- Use `Meta` class for ordering, constraints, indexes, and verbose names.
- Prefer `choices` with `TextChoices`/`IntegerChoices` over raw string constants.

## Views
- Use class-based views (CBV) for CRUD with `ListView`, `DetailView`, `CreateView`, `UpdateView`.
- Use function-based views (FBV) for simple or non-standard logic.
- Keep view logic thin: delegate business logic to model methods or service functions.
- Use `get_object_or_404()` and `get_list_or_404()` for safe object retrieval.
- Apply `@login_required` or `LoginRequiredMixin` for protected views.

## URL Patterns
- Use `path()` with named URL patterns: `path("users/<int:pk>/", views.user_detail, name="user-detail")`.
- Namespace URL configs with `app_name` to avoid collisions.
- Use `reverse()` and `{% url %}` template tag instead of hardcoding paths.

## ORM Queries
- Use `select_related()` for ForeignKey joins and `prefetch_related()` for reverse/M2M.
- Avoid N+1 queries: always check query count in views that list related objects.
- Use `F()` and `Q()` objects for database-level expressions and complex filters.
- Use `.only()` or `.defer()` to limit fields when loading large models.
- Run data changes in `transaction.atomic()` blocks.

## Migrations
- Generate migrations after every model change: `python manage.py makemigrations`.
- Review generated migrations before committing; rename for clarity if needed.
- Never edit a migration that has been applied in production; create a new one instead.
- Use `RunPython` with a reverse function for data migrations.

## Admin
- Register all models with `@admin.register(Model)` and a `ModelAdmin` class.
- Add `list_display`, `list_filter`, and `search_fields` for usability.
- Use `readonly_fields` for computed or sensitive fields.

## Signals & Tasks
- Use signals (`post_save`, `pre_delete`) sparingly; prefer explicit method calls.
- Offload heavy work to background tasks (Celery/Django-Q) instead of signal handlers.
- Keep signal receivers in a dedicated `signals.py` and connect in `AppConfig.ready()`.
