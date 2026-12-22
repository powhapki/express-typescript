# Repository Guidelines

## Project Structure & Module Organization

Express 5 + TypeScript REST API, organized by feature.

- `src/index.ts`: process entry (`app.listen`, SIGINT/SIGTERM shutdown).
- `src/server.ts`: builds and exports the Express `app` and `logger`; tests import `app` from here.
- `src/api/<feature>/`: one folder per feature. `user/` follows Model → Router → Controller → Service → Repository (`userModel.ts`, `userRouter.ts`, ...). The repository is an in-memory array.
- `src/api-docs/`: OpenAPI generation from Zod schemas and Swagger UI. Register each new feature's `OpenAPIRegistry` in `openAPIDocumentGenerator.ts`.
- `src/common/`: `middleware/`, `models/serviceResponse.ts`, `utils/` (`envConfig.ts`, `httpHandlers.ts`, `commonValidation.ts`).
- Tests live in `__tests__/` next to the code they cover.

## Build, Test, and Development Commands

- `pnpm start:dev`: run `src/index.ts` with tsx in watch mode.
- `pnpm build`: `tsc && tsup`, output to `dist/`.
- `pnpm start:prod`: run `dist/index.js`.
- `pnpm test` / `pnpm test:cov`: Vitest, without and with coverage.
- `pnpm exec tsc --noEmit`: type check only.
- `pnpm exec biome ci .`: lint and format check, same as CI. Does not modify files.
- `pnpm check`: `biome check --write`. **Rewrites files**; review the diff afterward.

## Coding Style & Naming Conventions

- Biome formatting: tabs, 120-character lines, double quotes, recommended lint rules, organized imports.
- Import from `src/` with the `@/` alias; use `import type` for type-only imports.
- Use `StatusCodes.*` from `http-status-codes`, not numeric literals.
- Handlers respond with `ServiceResponse.success(...)` / `ServiceResponse.failure(...)`: `res.status(sr.statusCode).send(sr)`.
- Services catch errors and return a failure `ServiceResponse` instead of throwing. Services take their repository through the constructor.
- Validate requests with Zod schemas via `validateRequest(schema)`.
- Files are camelCase and prefixed with the feature name (`userService.ts`).

## Active migration: Express 5 -> Fastify 5
- The running Express server is the reference. parity/golden.json was recorded from it.
- Never edit parity/golden.json, parity/cases*.json, or existing tests to make a check pass.
  If you think one is wrong, stop and explain why.
- Fastify code lives in src/fastify-app/. Never create src/fastify/: tsconfig baseUrl is ./src,
  so that folder would shadow the fastify package.
- The repo is CommonJS. No top-level await.
- Reuse services, models, and ServiceResponse from src/api and src/common. Do not import Express
  routers or controllers into Fastify code.
- One route group per change. If a default differs from Express, match Express and add a one-line comment.
- Baseline: biome already reports 1 error in src/api/user/__tests__/userRouter.test.ts. Leave it.
- Open questions live in docs/migration/decisions.md. Never decide an open item yourself; add
  it there and ask.

## Done means
1. `node scripts/parity.mjs compare --base http://localhost:8081 --cases parity/cases.<group>.json`
   reports all identical.
2. `pnpm test` passes, `pnpm exec tsc --noEmit` passes, biome on new paths is clean.

## Git
- Work on migrate/* branches. Never push to master.
- Commit only after the gate passes. One purpose per commit. Conventional commits.
- Stage explicit paths. Never commit .env, notes/, or logs.
- Do not push or open PRs unless asked. PRs are drafts by default.
