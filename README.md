# Stackpager

Pick the tools in your tech stack, and Stackpager watches them for vulnerabilities and important news.

Only the frontend exists so far. Alerts are sample data, stacks and comments are saved in the browser's localStorage, and no emails are sent.

| Directory | What it holds |
| --- | --- |
| [`frontend/`](frontend) | The Next.js app |
| [`backend/`](backend) | Placeholder for the API and monitoring |
| [`tests/`](tests) | Browser tests, in [`tests/e2e/`](tests/e2e) |

## Run it

You only need Docker. Dependencies are installed inside the image, not on your machine. Run this from the top of the repo:

```bash
docker compose up --build
```

Then open http://localhost:3000, or `http://<server-ip>:3000` from another machine.

Edits under `frontend/src/` reload by themselves. After changing `package.json` or a config file, run the command again.

### Who can reach it

The app listens on `0.0.0.0`, so any machine that can reach this one can open it. There is no sign-in yet, so only run it on a network you trust. To keep it on this machine:

```bash
STACKPAGER_BIND=127.0.0.1 docker compose up --build
```

`STACKPAGER_PORT` changes the port the same way.

Hot reload works from `192.168.x.x`, `10.x.x.x` and `*.local` addresses. If you open the app through any other address or hostname, add it to `allowedDevOrigins` in `frontend/next.config.ts`, because the Next.js dev server blocks addresses it doesn't know.

### Other commands

```bash
docker compose run --rm web npm run lint
docker compose run --rm web npm run typecheck
docker build --target prod -t stackpager frontend
```

## Run the tests

The browser tests use Playwright and run in Docker. This builds the app and tests that build, whether or not the app is already running:

```bash
docker compose -f tests/compose.yaml up --build --attach e2e --exit-code-from e2e
```

To run one file, or tests whose name matches, build first and then pick them:

```bash
docker compose -f tests/compose.yaml build
```

```bash
docker compose -f tests/compose.yaml run --rm e2e npx playwright test comments
```

After a failure in the full run, this copies out a recording of each failed test, which you can open at [trace.playwright.dev](https://trace.playwright.dev):

```bash
docker compose -f tests/compose.yaml cp e2e:/repo/tests/e2e/test-results .
```

When you're done, this removes the test containers:

```bash
docker compose -f tests/compose.yaml down
```

## Where things are in the frontend

Paths are relative to `frontend/src/`.

| Path | What it holds |
| --- | --- |
| `lib/catalog.ts` | Categories and tools in the picker. Add a tool here. |
| `lib/tech-icons.ts` | Logo paths from Simple Icons, with a color for each theme |
| `lib/alerts.ts` | Sample alerts. Replace with API data. |
| `lib/alert-details.ts` | CVE records, exploit probability and links for each alert. Replace with API data. |
| `lib/stacks.ts` | Sample stacks, default alert settings and alert matching |
| `lib/stack-store.ts` | Saves stacks in the browser. Replace with API calls. |
| `lib/comment-store.ts` | Saves comments in the browser. Replace with API calls. |
| `components/alert/` | The page for a single alert, including comments |
| `components/builder/` | The form for creating and editing a stack |
| `components/theme-toggle.tsx` | The dark and light mode switch |
| `app/globals.css` | Colors for both themes, fonts and animations |

## Future improvements

- **Teams and organizations.** Comments on an alert are private to the person who wrote them. Once people can belong to a team or organization, members could share the comment section and discuss an alert together. Comments written before that should stay private unless their author shares them.
