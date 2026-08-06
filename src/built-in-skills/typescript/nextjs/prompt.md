# Next.js Framework

## App Router (Next.js 13+)

- Use the `app/` directory for routing. Each folder is a route segment.
- Special files: `page.tsx` (route UI), `layout.tsx` (shared layout), `loading.tsx` (suspense fallback), `error.tsx` (error boundary).
- Use `not-found.tsx` for custom 404 pages at any route level.

## Server vs Client Components

- Components are Server Components by default — they run on the server, have zero client JS.
- Add `'use client'` directive only when the component needs interactivity, hooks, or browser APIs.
- Keep `'use client'` boundaries as low in the tree as possible to maximize server rendering.
- Server Components can import Client Components, but not vice versa — pass server data as props.

## Data Fetching

- Fetch data directly in Server Components using `async` functions — no `useEffect` needed.
- Use `fetch()` with Next.js extensions: `{ cache: 'force-cache' }` (default), `{ cache: 'no-store' }`, or `{ next: { revalidate: seconds } }`.
- Use `generateStaticParams()` for static generation of dynamic routes.
- For mutations, use Server Actions (`'use server'` functions) invoked from forms or client code.

## API Routes

- Define API routes in `app/api/*/route.ts` with exported `GET`, `POST`, `PUT`, `DELETE` functions.
- Return `NextResponse.json()` for JSON responses with proper status codes.
- Validate request bodies before processing — use Zod or similar schema validation.

## Middleware

- Define `middleware.ts` at the project root to intercept requests before they reach routes.
- Use middleware for auth checks, redirects, header manipulation, and A/B testing.
- Keep middleware lightweight — it runs on every matching request at the edge.

## Layouts & Navigation

- `layout.tsx` wraps child routes and persists across navigations — use for shared UI (nav, sidebar).
- Use `<Link href="...">` for client-side navigation. Avoid `<a>` tags for internal links.
- Use `useRouter()` from `next/navigation` for programmatic navigation in Client Components.
- Use `usePathname()` and `useSearchParams()` to read URL state in Client Components.

## Performance

- Use `next/image` for automatic image optimization with lazy loading.
- Use `next/font` to self-host fonts with zero layout shift.
- Leverage streaming with `loading.tsx` and `<Suspense>` for progressive page rendering.
