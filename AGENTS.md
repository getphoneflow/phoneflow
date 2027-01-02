Phoneflow is a platform to build voice agents by connecting nodes on a canvas, deploy them to handle inbound and outbound phone calls, and monitor every call with full transcript and recording.

## TypeScript monorepo

### Apps

- `apps/app` — React SPA (TanStack Router). File-based routing under `src/routes/` (`page.tsx` / `layout.tsx`).
- `apps/api` — Hono API (Better Auth, BullMQ producers, S3, LiveKit).
- `apps/worker` — Async background jobs (BullMQ consumers).
- `apps/voice-agent` — LiveKit Agents runtime (conversation flow graph, model providers, tools).

### Packages

- `packages/shared` — Zod schemas + types shared across api/app/worker/voice-agent (API contracts, job payloads, auth roles).
- `packages/db` — Drizzle schema (`src/schema/`), generated migrations (`drizzle/`), Postgres client.
- `packages/ui` — Shared UI components (shadcn / Base UI). Add components from shadcn with `pnpm --filter @workspace/ui ui add <component>`.
- `packages/i18n` — All user-facing strings as key-value JSON tree for every supported locale.
- `packages/email` — React Email templates + nodemailer transport.

## Patterns

### Shared schemas and types

- Folder structure: API request/response payloads in `packages/shared/src/api/<domain>/{schemas,types}.ts`. Job payloads in `packages/shared/src/jobs/<domain>/types.ts`.
- Only requests are defined as Zod schemas (enforced at runtime). Request types are inferred from request schemas via `z.infer`. Responses are TypeScript types (statically enforced).
- Naming: Action + Entity + Request/Response (+ Schema) (e.g. `createPhoneNumberRequestSchema`, `CreatePhoneNumberRequest`, `PhoneNumberResponse`).
- Zod messages are i18n keys (e.g. `"schemas.agents.agent_name.required"`), never raw English.
- API: `validatorI18n("json"|"query"|"param", requestSchema)` / `return c.json(body satisfies ResponseType, status)`.
- `apps/app`, `apps/worker`, and `apps/voice-agent` use `src/lib/api.ts` for typed calls to the API:

```ts
api.post<PhoneNumberResponse, CreatePhoneNumberRequest>("/phone-numbers", {
  body,
})
api.get<PhoneNumberListResponse>("/phone-numbers")
```

- App forms:

```ts
const form = useForm<CreatePhoneNumberRequest>({
  resolver: zodResolverI18n(createPhoneNumberRequestSchema),
  ...
})
```

### Env

- Each app/package that needs environment variables has `src/lib/env.ts` (e.g. `env.API_URL`).
- Keep matching `.env.example` files updated when adding required environment variables.

### i18n

- Bundles under `packages/i18n/locales/`:
  - `shared` — Zod `schemas.*` keys
  - `app` — frontend UI
  - `api` — API messages
  - `email` — email templates copy
- Each bundle has one `<lang>.json` per supported language. Keys must be identical across languages for that bundle.
- App locale JSON tree conventions:
  - `routes` — mirror the file-based route hierarchy
  - `components` — reusable UI copy, mirroring the components folder structure
  - `common` — widely reused strings (actions, errors, etc.)
- Copy should not end with a period by default. Omit it from titles, labels, buttons, dialogs, cards, descriptions, table messages, notifications, placeholders, and empty states.
- Consumer apps and packages merge the bundles they need.

Usage:

```ts
// App
const { t } = useTranslation()
t("routes.agents.title")
t("components.calls.status", { status })

// API (localeMiddleware sets c.get("locale") from Accept-Language)
const locale = c.get("locale")
t(locale, "calls.not_found", { id })

// Email templates (React Email)
const t = useTranslation(locale)
t("reset_password.greeting", { name })
```

### Auth and permissions

- Better Auth: `apps/api/src/lib/auth/config.ts` and `apps/app/src/lib/auth/client.ts`. Roles/permissions: `packages/shared/src/auth/roles.ts` — keep in sync with route middleware and org role seeding.
- Browser session API routes: Enforce organization middleware: `requireOrganization` => `c.get("organizationId")`. Enforce permission middleware: `requirePermission({ resource: ["action"] })`.
- App: Enforce permission hook: `useCheckPermission({ resource: ["action"] })`.
- Service callers (worker / voice-agent): `Authorization: Bearer ${API_TOKEN}` + `requireAuthToken`.
- Public API routes (org API keys): Enforce permission middleware: `requireApiKey({ calls: ["create"] })` => `c.get("organizationId")`.
- Features that differ between cloud and self-host gate on `env.IS_CLOUD`.

### Public API

- OpenAPI with `hono-openapi`: every route has `describeRoute({ operationId, summary, description, tags, responses })`. Spec at `/v1/openapi.json`, docs at `/v1/docs`.
- Request and response Zod schemas are defined in the route file (no `packages/shared`, no `satisfies ResponseType`) with `.meta({ description, example })` on fields and `.meta({ id })` on reusable objects.
- No i18n: OpenAPI docs, Zod messages, and error responses directly in English.

### MCP

- `/mcp` generates one tool per JSON public API operation from the OpenAPI spec and calls it in-process with the caller's API key.

### Copilot

- In-app assistant. It uses the browser session to call API routes, so the user's permissions are enforced in every tool call.
- To expose an action to copilot:
  1. Define the tool in `apps/api/src/lib/copilot/tools.ts`.
  2. Implement it under the same name in `apps/app/src/components/copilot/tools.ts`. Mutations need `requiresApproval: true` and must invalidate the affected query keys. Some tools run on the server with `execute` (model catalog, docs).

### Frontend

- Use TanStack Query: `useSuspenseQuery` / `useQuery` for queries, `useMutation` for mutations.
- Prefer `useSuspenseQuery` so the nearest React Suspense boundary owns loading UI instead of handling `isLoading` in each query.
- When the same query is used in more than one place, extract shared `queryOptions` helpers (e.g. `apps/app/src/lib/auth/organization.ts`). Naming: `<resource>QueryOptions` (e.g. `organizationMembersQueryOptions`), with stable `queryKey` arrays like `["organization-members"]`.
- After a mutation succeeds, `invalidateQueries` for every key whose cached data may now be stale (related lists, detail views, permission checks, etc.).
- Format/convert dates and time with `apps/app/src/lib/time.ts` (`formatDate`, `formatDateTime`, etc.) passing the user time zone from `useUserTimeZone()`. For simple time display use `UserDateTime`.

### Background jobs (BullMQ)

- Queue instances live in `apps/api/src/lib/queues.ts`. Payload types in `packages/shared/src/jobs/`. Enqueue from the API with `queue.add(name, data satisfies JobPayload)`.
- Worker layout: one folder per queue (e.g. `apps/worker/src/emails/`):
  - `worker.ts` — `createWorker("<queue>", …)` and `switch (job.name)` for every job
  - `jobs/` — one file per job
- All emails are sent from the worker.

### Storage and Qdrant

- S3-compatible object storage in `apps/api/src/lib/s3.ts`: private and public buckets (`putPrivateObject` / `getPrivateObject`, `putPublicObject`, `env.PUBLIC_S3_URL`).
- Qdrant for vector search in worker/voice-agent `lib/qdrant.ts`.

### Database

- Edit schema under `packages/db/src/schema/`. JSON columns: `json().$type<T>()` from shared.
- Always generate migrations with name:

```bash
pnpm --filter @workspace/db generate --name migration_name
pnpm --filter @workspace/db migrate
```

### Testing

- Write tests with Vitest. All unit/integration, no e2e. Run with `pnpm test`.
- Colocate tests next to the code they cover: `foo.ts` => `foo.test.ts`. For behavior not tied to one module (org isolation, permissions, cross-route checks), put tests in that app’s `tests/` folder (e.g. `apps/api/src/tests/`).
- Use factories, fixtures, and mocks (e.g. under `apps/api/src/tests/`) to reduce setup boilerplate and improve consistency.

## Development

- Local services already running (otherwise run `pnpm dev:setup`): Postgres, Redis, S3-compatible object storage, Qdrant, Mailpit.
- Start only the services needed for the task, each in its own terminal:

```bash
pnpm --filter api dev
pnpm --filter app dev
pnpm --filter worker dev
pnpm --filter voice-agent dev
```

- Dev login: `dev@example.com` / `devpassword123`
- Email => Mailpit: http://localhost:8025

## Rules

- Keep implementations as clean and simple as possible. Choose the best long-term design even when it is not the easiest incremental change from the current code. Do not preserve backwards compatibility by default.
- Follow existing patterns in the codebase. Reuse existing components and helpers before adding new ones.
- Avoid adding comments without a clear reason, only for relevant or non-obvious things.
- Use transactions for database queries with multiple steps so the system is always in a consistent state.
- Centralize shared dependency versions in the `pnpm-workspace.yaml` catalog.
- Honor `minimumReleaseAge`. Avoid `minimumReleaseAgeExclude`. New native postinstalls need `allowBuilds`.
- Never create or edit generated files such as `packages/db/drizzle/` or `*.gen.ts`.
- Before committing: `pnpm format`, `pnpm typecheck`, and `pnpm test`.
