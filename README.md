# Stackpager

Pick the tools in your tech stack, and Stackpager watches them for vulnerabilities and important news.

The alerts are real. Add the version of a tool, and you only see what affects that version. Stacks and comments are still saved in the browser's localStorage, and no emails are sent yet.

| Directory | What it holds |
| --- | --- |
| [`frontend/`](frontend) | The Next.js app |
| [`backend/`](backend) | The app's API, which finds the alerts for each stack |
| [`collector/`](collector) | The collector that watches for new alerts, and its own API |
| [`database/`](database) | Creates the schema and logins in the database |
| [`tests/`](tests) | [Browser tests](tests/e2e), tests for the [backend](tests/backend) and the [collector](tests/collector), and for [what they expect from each other](tests/contract) |

## Run it

You only need Docker. Dependencies are installed inside the image, not on your machine. Run these from the top of the repo.

The first time, this gives the database three random passwords. They go in a file called `.env`, which git ignores:

```bash
(umask 077; { echo; for login in DB COLLECTOR COLLECTOR_READER; do echo "STACKPAGER_${login}_PASSWORD=$(openssl rand -hex 24)"; done; } >> .env)
```

Then start everything:

```bash
docker compose up --build
```

Then open http://localhost:3000, or `http://<server-ip>:3000` from another machine.

This starts six containers:

| Container | What it does | What it can reach |
| --- | --- | --- |
| `frontend` | The app | `api` |
| `api` | Finds the alerts for a stack | `collector-api` |
| `collector` | Checks every source for changes, around the clock | `database` and the internet |
| `collector-api` | Answers questions about what the collector found | `database`, but it can only read |
| `database` | PostgreSQL. Its data is kept in a Docker volume. | |
| `database-setup` | Creates the schema and logins if they're missing, then stops | `database` |

The first start downloads a year of vulnerabilities (about 700 MB, and 1.5 GB of disk space while it unpacks). That takes a few minutes, and the app says so at the top of the page until it's done. Alerts appear as they come in.

Edits under `frontend/src/` reload by themselves. After changing anything else, run the command again.

### Who can reach it

The frontend listens on `0.0.0.0`, so any machine that can reach this one can open it. There is no sign-in yet, so only run it on a network you trust. To keep it on this machine:

```bash
STACKPAGER_BIND=127.0.0.1 docker compose up --build
```

The API only answers on this machine. The database and the collector's API only answer inside Docker, and only to the containers in the table above. The frontend and the API can reach the internet too, because Docker only publishes ports on networks that have it. Browsers never talk to the API themselves. They ask the frontend, which passes it on.

### Settings

All of these are optional. Set them the same way, or add them to `.env`.

| Variable | What it changes |
| --- | --- |
| `STACKPAGER_BIND` | Address the frontend listens on. Default: `0.0.0.0` |
| `STACKPAGER_PORT` | Port of the frontend. Default: 3000 |
| `STACKPAGER_API_PORT` | Port of the API. Default: 4000 |
| `GITHUB_TOKEN` | Raises GitHub's limit from 60 to 5,000 requests an hour. The token needs no permissions. |

The database passwords are in `.env` too. For new ones, run the first command again and start again. If you pick your own, use only letters and digits, because they become part of an address.

| Variable | Whose password it is |
| --- | --- |
| `STACKPAGER_DB_PASSWORD` | The administrator's. No container logs in with it. |
| `STACKPAGER_COLLECTOR_PASSWORD` | The collector's |
| `STACKPAGER_COLLECTOR_READER_PASSWORD` | The one for the collector's API, which can only read |

Hot reload works from `192.168.x.x`, `10.x.x.x` and `*.local` addresses. If you open the app through any other address or hostname, add it to `allowedDevOrigins` in `frontend/next.config.ts`, because the Next.js dev server blocks addresses it doesn't know.

### Other commands

```bash
docker compose run --rm frontend npm run lint
docker compose run --rm frontend npm run typecheck
docker build --target prod -t stackpager frontend
```

## Run the tests

The browser tests use Playwright and run in Docker. This builds the app and tests that build, whether or not the app is already running. The tests use the real API, with made-up alerts from `tests/e2e/data.ts`:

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

The backend tests use a stand-in for the collector, so they need no database:

```bash
docker compose -f tests/compose.yaml run --rm --build backend
```

The collector tests run against a database of their own, with fake sources:

```bash
docker compose -f tests/compose.yaml run --rm --build collector
```

After a change to the collector's API, or to how the backend uses it, also check that they still understand each other:

```bash
docker compose -f tests/compose.yaml run --rm --build contract
```

After a change to `compose.yaml` or `database/`, check which containers can reach each other, what each login may do, and that an older database keeps its data. This starts the real `compose.yaml` under another name, so the app can stay up:

```bash
tests/containers/test.sh
```

After a failure in the full browser run, this copies out a recording of each failed test, which you can open at [trace.playwright.dev](https://trace.playwright.dev):

```bash
docker compose -f tests/compose.yaml cp e2e:/repo/tests/e2e/test-results .
```

When you're done, this removes the test containers:

```bash
docker compose -f tests/compose.yaml --profile "*" down
```

## Where things are in the frontend

Paths are relative to `frontend/src/`.

| Path | What it holds |
| --- | --- |
| `lib/catalog.ts` | Categories and tools in the picker. Add a tool here and in `collector/src/tools.ts`. |
| `lib/tech-icons.ts` | Logo paths from Simple Icons, with a color for each theme |
| `lib/alerts.ts` | What an alert looks like, as the API sends it |
| `lib/matches.ts` | Asks which alerts apply to your stacks |
| `lib/server-api.ts` | Reads from the API on the server, for the page of a single alert |
| `app/api/match/` | Passes questions from the browser on to the API |
| `lib/versions.ts` | Checks the versions people enter, and puts affected versions into words |
| `lib/examples.ts` | The alerts on the landing page. They're fixed, so it works without the API. |
| `lib/stacks.ts` | Sample stacks and default alert settings |
| `lib/stack-store.ts` | Saves stacks in the browser. Replace with API calls once there is sign-in. |
| `lib/comment-store.ts` | Saves comments in the browser. Replace with API calls once there is sign-in. |
| `components/alert/` | The page for a single alert, including comments |
| `components/builder/` | The form for creating and editing a stack |
| `components/theme-toggle.tsx` | The dark and light mode switch |
| `app/globals.css` | Colors for both themes, fonts and animations |

## Future improvements

- **Teams and organizations.** Comments on an alert are private to the person who wrote them. Once people can belong to a team or organization, members could share the comment section and discuss an alert together. Comments written before that should stay private unless their author shares them.
