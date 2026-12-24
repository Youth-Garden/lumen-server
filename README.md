# Lumen Server

Lumen's backend is a Modular Monolith built with NestJS 11 and TypeORM, following Domain-Driven Design (DDD) and CQRS principles. It exposes a fast, secure REST API powering the Lumen vocabulary learning platform.

## Authentication (Passwordless)

The server enforces a passwordless authentication model:

- **Google OAuth2**: Client sends a Google ID token; server verifies it via `google-auth-library` and logs the user in (auto-registering on first use).
- **Email OTP**: Client requests a 6-digit code, the server stores a bcrypt-hashed copy in Redis (`otp:{email}`, 5-minute TTL) and emails it via Resend; the client verifies the code to log in.

Endpoints under `/api/iam`:

| Method | Path | Purpose |
| ------ | ---- | ------- |
| POST | `/email-otp/send` | Generate + email a 6-digit OTP |
| POST | `/login` | Verify OTP, auto-register, return tokens |
| POST | `/google-login` | Verify Google ID token, return tokens |
| POST | `/refresh` | Rotate access + refresh tokens |
| POST | `/logout` | Revoke the current refresh token |
| GET  | `/me` | Current user profile |
| GET  | `/sessions` | Active sessions |
| PUT  | `/profile` | Update profile (fullName, avatarUrl, phone) |

Access + refresh tokens are returned in the response body. Clients send the access token as `Authorization: Bearer` and the refresh token in the body or the `x-refresh-token` header; cookies are never read. `AuthProvider` is `GOOGLE` | `EMAIL`.

## Architecture Principles

- **Modular Monolith**: Organized by bounded contexts deployed as a single unified service for transactional integrity and simplified operations.
- **CQRS & Domain Events**: Commands and Queries are decoupled using `@nestjs/cqrs` and in-process EventBus.
- **Bounded Contexts**:
  - `IAM` - Identity & Access Management (users, authentication, sessions).
  - `Vocabulary` - Words, folders, flashcards, and spaced repetition scheduling.
  - `Progress` - Habit tracking, gamification, streaks, streak freezes, XP, and activity heatmaps.
  - `Material` - Dictation exercises, audio media, and transcripts.
  - `Notification` - In-app notification management.
  - `Billing` - Subscription and transaction records.

## Project Structure

```
src/
  app.module.ts
  seed.ts                      # database seeding script
  shared/                      # cross-cutting: config, exceptions, mail, redis, strategies
    application/services/      # HashingService, TokenService, GoogleAuthService, HttpClientService
    infrastructure/redis/      # RedisService (ioredis client, caching, OTP)
    infrastructure/mail/       # ResendService (email processor with Handlebars)
    infrastructure/storage/    # Cloudflare R2 / S3 storage service
    infrastructure/keep-alive/ # KeepAliveService
    presentation/              # guards, decorators (Public, CurrentUser, RefreshToken), interceptors
  contexts/
    iam/
      domain/                  # entities, enums, repositories (interfaces), exceptions
      application/             # commands, queries, handlers, dtos, services
      infrastructure/          # TypeORM entities, repository implementation
      presentation/http/       # IamController
      iam.module.ts
    vocabulary/
    progress/
    material/
    notification/
    billing/
```

## Key Technologies
- NestJS 11 (Fastify platform adapter)
- PostgreSQL + TypeORM
- Upstash Redis (`ioredis` + `cache-manager-redis-yet`) for OTP verification, rate limiting, and caching
- CQRS & In-Process Event Bus (`@nestjs/cqrs`)
- JWT (`@nestjs/jwt`) with HTTP-only cookie sessions
- `class-validator` / `class-transformer` for DTO validation
- Resend + Handlebars for transactional emails
- Cloudflare R2 / S3 storage
- Swagger / OpenAPI
- Throttler for rate limiting
- `ts-fsrs` for spaced repetition algorithm

## Getting Started

```bash
pnpm install
cp .env.example .env
pnpm run db:up      # local Postgres/Redis via Docker, waits until both are ready
pnpm db:migrate     # create or update tables, run again after pulling new migrations
pnpm run seed       # add or update system content, never deletes user data
pnpm run seed:demo  # optional demo users and progress (development only)
pnpm run start:dev  # watch mode, http://localhost:3000
```

## Scripts
- `pnpm run build` - compile with `nest build`.
- `pnpm run start:dev` - development server with watch mode.
- `pnpm run start:prod` - run the compiled `dist/main`.
- `pnpm run db:up` - start Postgres and Redis from `docker-compose.yml`.
- `pnpm db:migrate` - apply new files from `migrations/`. The app never changes tables by itself.
- `pnpm run seed` - add or update system content (`src/seed.ts`). Local databases only; safe to run again. Add `--dry-run` to see the counts without writing. The rules are in `docs/plans/lumen-complete/seed-plan.md` of the main repository.
- `pnpm run seed:demo` - add demo users, materials and progress when missing. Development only.
- `pnpm run seed:reset --confirm-reset=<database>` - **delete every user, all progress and all content**. Development only.
- `pnpm run lint` - ESLint with `--fix`.
- `pnpm run format` - Prettier formatting.
- `pnpm run test` - Jest unit tests across CQRS commands, event listeners, domain aggregates, and DTOs (located in `__tests__/` subfolders).
- `pnpm run test:e2e` - end-to-end tests.

## Migrations
- Files in `migrations/` run in name order, each in its own transaction, and are recorded with a checksum in `schema_migrations`.
- Never edit an applied file. Add `NNNN_description.sql` and update the entity in the same commit.
- A database that has tables but no `schema_migrations` is rejected. Recreate it when it is local and disposable. To keep its data, compare its tables with the entities, then run `pnpm db:migrate --baseline` to mark `0000` as applied.

## Configuration
All configuration is validated by `shared/infrastructure/config/validation.schema.ts` (Joi). Required variables: `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `GOOGLE_CLIENT_ID`, `UPSTASH_REDIS_URL`, `RESEND_API_KEY`, `EMAIL_FROM` (the sender, needed with `RESEND_API_KEY`), `R2_*`, `FRONTEND_URL`. See `.env.example`.
