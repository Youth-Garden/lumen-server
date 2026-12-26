# Stage 1: Build
FROM node:24-alpine AS builder

WORKDIR /build

# Enable pnpm
RUN corepack enable

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm run build

# Remove development dependencies to save space
RUN pnpm prune --prod

# Stage 2: Runtime
FROM node:24-alpine

WORKDIR /app

# Only copy necessary files from builder
COPY --from=builder /build/node_modules ./node_modules
COPY --from=builder /build/dist ./dist
COPY --from=builder /build/migrations ./migrations
COPY --from=builder /build/package.json ./

# Expose port (defaults to 8080)
EXPOSE 8080

# Start the application (does not run migrations automatically)
CMD ["node", "dist/main.js"]
