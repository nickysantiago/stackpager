# Keep this version the same as @playwright/test in package.json.
FROM mcr.microsoft.com/playwright:v1.64.1-noble
WORKDIR /repo/tests/e2e
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
CMD ["npx", "playwright", "test"]
