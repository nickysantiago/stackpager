# Stackpager backend

Collects vulnerabilities and release news for every tool in the catalog, and serves them as alerts. To start it, see the [main README](../README.md#run-it).

Everyone's stacks are checked against the same collected data, so the number of requests to each source stays the same however many people use Stackpager.

## Layout

The API and the collector run in separate containers. They share one image, because they use the same tools and the same database tables.

| Folder | What's in it |
| --- | --- |
| [`src/api`](src/api) | Answers the app's questions. Starts with `api.ts`. |
| [`src/collector`](src/collector) | Reads the sources and saves alerts. Starts with `collector.ts`. |
| [`src/shared`](src/shared) | What both need: the list of tools, the sources' names and schedules, and the database connection |
| [`migrations`](migrations) | The database tables. Whichever container starts first creates them. |

The API and the collector never import from each other, and a test checks that. Code that both need goes in `shared`.

## Sources

| Name | Source | What it adds | Checked every |
| --- | --- | --- | --- |
| `github` | [GitHub Advisories](https://github.com/advisories) | Vulnerabilities in packages from npm, pip, Maven and so on | 15 minutes |
| `cve` | [The CVE list](https://github.com/CVEProject/cvelistV5) | Vulnerabilities in everything else, such as databases and operating systems | 30 minutes |
| `exploited` | [CISA's catalog](https://www.cisa.gov/known-exploited-vulnerabilities-catalog) | Which vulnerabilities attackers are using | hour |
| `epss` | [EPSS](https://www.first.org/epss/) | How likely each one is to be exploited in the next 30 days | 6 hours (it changes daily) |
| `releases` | [endoflife.date](https://endoflife.date) | New releases, and the end of support | 12 hours |

A source that fails is tried again after at most 15 minutes, and keeps the data it already had.

To check a source right away, name it. Without a name, this checks all of them:

```bash
docker compose exec collector node src/collector/collect.ts github
```

## From record to alert

1. [`shared/tools.ts`](src/shared/tools.ts) lists the packages and products that belong to each tool. Records about anything else are skipped.
2. Each record is saved in `advisories`, as its source describes it.
3. [`collector/alerts.ts`](src/collector/alerts.ts) combines records about the same CVE into one alert.
4. Exploit data is added when an alert is read, so it's always the latest.

The first run loads the past year. After that, only changes are read. Changing `shared/tools.ts` loads the year again on the next start. If you change how records are read, raise `PARSER_VERSION` in [`collector/collect.ts`](src/collector/collect.ts) to do the same.

When a source doesn't say which versions are affected, or says it in a way the collector can't read, the alert has an empty `versions` list. It means "unknown", not "safe".

## From alert to stack

[`api/match.ts`](src/api/match.ts) decides which alerts a stack gets. [`api/versions.ts`](src/api/versions.ts) compares the stack's versions with the affected ones, and has three answers:

| Is the version affected? | The stack gets the alert |
| --- | --- |
| Yes | Always, unless it's from before the stack's own start |
| No | Never |
| Unknown, or no version entered | Only if it also came out after the tool was added, or up to 30 days before |

A new stack starts 7 days before it was created. Stacks from before that rule have no start, so they get everything.

A short version such as `18` stands for every 18.x release. If only some of those are affected, the answer is "unknown".

Windows and SQL Server need the build as well, such as `11 25H2 26200.10248`. Without it, there's no way to tell which updates are installed.

The stack's own settings come on top: the lowest severity, and the kinds of news. A vulnerability that nobody has rated yet is only included when the stack asks for everything.

## API

Everything is read-only JSON on port 4000. Stacks are sent along with each question and never saved.

| Path | What it returns |
| --- | --- |
| `/alerts` | Alerts, newest first |
| `/alerts/<id>` | Everything about one alert, such as `/alerts/cve-2026-53362` |
| `/tools` | What is watched for each tool |
| `/status` | When each source last worked. `late` means it has missed three rounds. |
| `/health` | Whether the API is running |
| `POST /match/summary` | The status of each stack, its vulnerabilities in each of the past 12 months, and the latest open alerts |
| `POST /match/alerts` | The alerts of one or more stacks, filtered and sorted |
| `POST /match/alert` | What one alert means for each stack, and why a stack isn't alerted |

`/alerts` takes these filters:

| Filter | Example |
| --- | --- |
| `tools` | `tools=nextjs,postgresql` |
| `kind` | `vulnerability`, `end-of-life` or `release` |
| `severity` | `severity=high` for high and critical. This leaves out vulnerabilities nobody has rated yet. |
| `exploited` | `exploited` for the ones in CISA's catalog |
| `since` | `since=2026-12-01` |
| `limit`, `offset` | `limit=50&offset=100`. The limit can be up to 200. |

This asks for the open high and critical alerts of a stack that runs PostgreSQL 18.3, with the most severe first:

```bash
curl http://localhost:4000/match/alerts -d '{
  "severities": ["critical", "high"],
  "sort": "severity",
  "stacks": [{
    "id": "shop",
    "tools": [{ "id": "postgresql", "version": "18.3", "since": "2026-12-01" }],
    "minSeverity": "high",
    "news": ["end-of-life"]
  }]
}'
```

A tool's `since` is the date that decides about alerts with an unknown answer. A stack can have a `since` of its own, which leaves out everything from before that day, whatever the version. The app sets it to 7 days before the stack was created.

Next to `stacks`, all of these are optional:

| Field | Values |
| --- | --- |
| `status` | `open` (the default), `handled` or `all` |
| `kinds` | A list with any of `vulnerability`, `end-of-life`, `release` and `incident`. The app shows the last two as "Announcement". |
| `severities` | A list with any of `critical`, `high`, `medium`, `low` and `unrated`. News has no severity, so this leaves it out. |
| `tools` | A list of tools, such as `["linux", "mysql"]` |
| `since` | The first day to include, such as `2026-12-01` |
| `sort` | `newest` (the default), `oldest` or `severity` |
| `limit` | Up to 1000. The default is 50. |

The answer also has `counts`: how many alerts each status, type, severity and tool would give, with the other filters as they are.

## What it can't see yet

- **HTML, CSS & JS, CircleCI and Bitbucket** have no public source in a fixed format, so nothing is watched for them. `/tools` says so.
- **Ubuntu, Debian and Alpine** only get the few vulnerabilities that name them directly. Most are filed under the affected package, and need each distribution's own security feed.
- **News and incidents**, such as a breach at Okta, need the vendors' blogs and status pages.
- **Which GitHub Actions you use.** A stack with GitHub Actions gets alerts about every published action, so each one starts with "If you use".
- **Which parts you use.** A version of the Linux kernel gets every flaw in it, including drivers you don't have. One release can bring dozens of alerts that all need the same upgrade.

## Still to build

Sign-in, email, and saving stacks and comments. Until then, the frontend keeps stacks and comments in the browser, in `stack-store.ts` and `comment-store.ts` under `frontend/src/lib/`. Emails should use the same rules as the app, from `src/api/match.ts`.

**Comments must be private.** Only the person who wrote a comment may read or delete it. The frontend filters comments by author, but that only decides what the page shows. The API has to take the author from the signed-in session and check it on every request.
