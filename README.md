# Lumen Server

Lumen's backend is a Modular Monolith built with NestJS 11 (Fastify) and TypeORM, following Domain-Driven Design (DDD) and CQRS principles. It exposes a REST API powering the Lumen vocabulary learning platform.

Requires **Node.js >= 24** and **pnpm 9**.

## Authentication (Passwordless)

The server enforces a passwordless authentication model:

- **Google OAuth2**: Client sends a Google ID token; the server verifies it via `google-auth-library` and logs the user in (auto-registering on first use).
- **Email OTP**: Client requests a 6-digit code; the server stores a bcrypt-hashed copy in Redis (`otp:{email}`, 5-minute TTL) and emails it via Resend (or logs it to the local server console in development when `RESEND_API_KEY` is empty); the client verifies the code to log in.

Endpoints under `/api/iam`:

| Method | Path | Purpose |
| ------ | ---- | ------- |
| POST | `/email-otp/send` | Generate and send a 6-digit OTP |
| POST | `/login` | Verify OTP, auto-register, return tokens |
| POST | `/google-login` | Verify Google ID token, return tokens |
| POST | `/refresh` | Rotate access and refresh tokens |
| POST | `/logout` | Revoke the current refresh token |
| GET  | `/me` | Current user profile |
| GET  | `/me/access` | Current user permissions |
| GET  | `/sessions` | Active sessions |
| PUT  | `/profile` | Update profile (`fullName`, `avatarUrl`, `phone`) |
| PUT  | `/time-zone` | Update account time zone |

Access and refresh tokens are returned in the response body. Clients send the access token in the `Authorization: Bearer <token>` header and the refresh token in the request body or the `x-refresh-token` header; the server never sets or reads auth cookies. `AuthProvider` is `GOOGLE` | `EMAIL`.

## Architecture Principles

- **Modular Monolith**: Organized by bounded contexts deployed as a single unified service for transactional integrity and simplified operations.
- **CQRS & Domain Events**: Commands and Queries are decoupled using `@nestjs/cqrs` and in-process EventBus.
- **Bounded Contexts**:
  - `IAM` - Identity & Access Management (users, authentication, sessions, roles, permissions, audit logs).
  - `Vocabulary` - Words, folders, topics, flashcards, and spaced repetition scheduling (FSRS via `ts-fsrs`).
  - `Progress` - Habit tracking, gamification, streaks, streak freezes, XP, leaderboards, badges, and activity heatmaps.
  - `Material` - Dictation exercises, audio media, and transcripts.
  - `Media` - Image and audio uploads and storage management.
  - `Notification` - In-app notification management.

## Project Structure

```
src/
  app.module.ts
  seed.ts                      # database seeding script
  shared/                      # cross-cutting: config, exceptions, mail, redis, strategies
    application/services/      # HashingService, TokenService, GoogleAuthService, HttpClientService
    infrastructure/redis/      # RedisService (ioredis client, caching, OTP)
    infrastructure/mail/       # ResendService (email processor with Handlebars)
    infrastructure/storage/    # Cloudflare R2 / S3 and local development file storage
    infrastructure/keep-alive/ # KeepAliveService
    presentation/              # guards, decorators (Public, CurrentUser, RefreshToken), interceptors
  contexts/
    iam/
      domain/                  # entities, enums, repositories (interfaces), exceptions
      application/             # commands, queries, handlers, dtos, services
      infrastructure/          # TypeORM entities, repository implementation
      presentation/http/       # REST controllers
      iam.module.ts
    vocabulary/
    progress/
    material/
    media/
    notification/
```

## Key Technologies

- Node.js 24+ & NestJS 11 (Fastify platform adapter)
- PostgreSQL + TypeORM
- Redis (`ioredis` + `cache-manager-redis-yet`) for OTP verification, rate limiting, and caching
- CQRS & In-Process Event Bus (`@nestjs/cqrs`)
- JWT (`@nestjs/jwt`) with Bearer access tokens and rotating refresh tokens
- `class-validator` / `class-transformer` for DTO validation
- Resend + Handlebars for transactional emails
- Cloudflare R2 / S3 storage (with local disk storage in development)
- Swagger / OpenAPI (served at `/api/docs`)
- Throttler for rate limiting
- FSRS via `ts-fsrs` for the spaced repetition algorithm

## Getting Started

```bash
pnpm install
cp .env.example .env
pnpm run db:up      # start local Postgres and Redis via Docker, waits until both are ready
pnpm db:migrate     # create or update tables; run again after pulling new migrations
pnpm run seed       # add or update system content, never deletes user data
pnpm run seed:demo  # optional demo users and progress (development only)
pnpm run start:dev  # watch mode, http://localhost:8080 (Swagger at http://localhost:8080/api/docs)
```

In development (`NODE_ENV=development`), leaving `RESEND_API_KEY` empty allows local sign-in without a Resend account: OTP codes are written to the server console. In every other environment, `RESEND_API_KEY` and `EMAIL_FROM` are required.

## Scripts

- `pnpm run build` - compile with `nest build`.
- `pnpm run start:dev` - development server with watch mode (default port `8080`).
- `pnpm run start:prod` - run the compiled `dist/main`.
- `pnpm run db:up` - start Postgres and Redis from `docker-compose.yml`.
- `pnpm db:migrate` - apply new files from `migrations/` via `ts-node`. The app never changes tables by itself.
- `pnpm run db:migrate:prod` - apply migrations using the compiled `dist/shared/infrastructure/database/migrations/run-migrations.js` (used in Docker / production images without `devDependencies`).
- `pnpm run seed` - add or update system content (`src/seed.ts`). Local databases only; safe to run again. Add `--dry-run` to see the counts without writing. The rules are in `docs/plans/lumen-complete/seed-plan.md` of the main repository.
- `pnpm run seed:demo` - add demo users, materials and progress when missing. Development only.
- `pnpm run seed:reset --confirm-reset=<database>` - **delete every user, all progress and all content**. Development only.
- `pnpm run lint` - ESLint with `--fix`.
- `pnpm run format` - Prettier formatting.
- `pnpm run test` - Jest unit tests across CQRS commands, event listeners, domain aggregates, and DTOs (located in `__tests__/` subfolders).
- `pnpm run test:e2e` - end-to-end tests.

## Migrations & Docker

- Files in `migrations/` run in name order, each in its own transaction, and are recorded with a checksum in `schema_migrations`.
- Never edit an applied file. Add `NNNN_description.sql` and update the entity in the same commit.
- A database that has tables but no `schema_migrations` is rejected. Recreate it when it is local and disposable. To keep its data, compare its tables with the entities, then run `pnpm db:migrate --baseline` to install required baseline extensions and mark `0000` as applied.
- The Docker image (`Dockerfile`, Node 24) includes `migrations/` and compiled migration code in `dist/`. Starting the container does **not** run migrations automatically; run them explicitly before starting or deploying:
  ```bash
  docker run --rm -e DATABASE_URL="$DATABASE_URL" <image> node dist/shared/infrastructure/database/migrations/run-migrations.js
  ```

## Configuration

All configuration is validated by `shared/infrastructure/config/validation.schema.ts` (Joi). `PORT` defaults to `8080` when unset. Required variables: `NODE_ENV`, `COOKIE_SECRET`, `FRONTEND_URL`, `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `GOOGLE_CLIENT_ID`, `UPSTASH_REDIS_URL`, `R2_*`, plus `RESEND_API_KEY` and `EMAIL_FROM` outside `development`. See `.env.example`.
