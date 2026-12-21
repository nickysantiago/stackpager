FROM node:24-slim AS base
WORKDIR /app
COPY package.json package-lock.json ./

# Type checking and tests.
FROM base AS dev
RUN npm ci --no-audit --no-fund
COPY . .

# Node runs the TypeScript files directly, so there is no build step.
FROM base AS prod
ENV NODE_ENV=production
RUN npm ci --omit=dev --no-audit --no-fund
COPY . .
USER node
# compose.yaml picks what to start: src/api/api.ts, src/collector/collector.ts or src/collector/api.ts.
