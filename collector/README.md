# Stackpager collector

Collects vulnerabilities and release news for every tool in the catalog, and answers questions about them. To start it, see the [main README](../README.md#run-it).

Everyone's stacks are checked against the same collected data, so the number of requests to each source stays the same however many people use Stackpager.

## Layout

The collector and its API run in separate containers from one image, so an import that fails or takes long can't take the API down.

| Path | What's in it |
| --- | --- |
| [`src/collector.ts`](src/collector.ts) | Starts the collector, which reads the sources and saves alerts |
| [`src/api.ts`](src/api.ts) | Starts [its API](#api). It never changes anything. |
| [`src/tools.ts`](src/tools.ts) | The list of tools, with the packages and products to follow for each |
| [`migrations`](migrations) | The database tables. The collector creates them, and its API waits for that. |

Only these two containers use the database. Nothing else knows its tables, so they can change freely, as long as the API's answers stay the same.

The tables are in a schema called `collector`. The collector's login can change it, and the API's login can only read it. [`database/setup.sql`](../database/setup.sql) creates all three, and new tables from a migration get the same rules by themselves.

To look at the tables, without being able to change anything:

```bash
docker compose exec database psql -U collector_reader stackpager
```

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
docker compose exec collector node src/collect.ts github
```

## From record to alert

1. [`tools.ts`](src/tools.ts) lists the packages and products that belong to each tool. Records about anything else are skipped.
2. Each record is saved in `advisories`, as its source describes it.
3. [`alerts.ts`](src/alerts.ts) combines records about the same CVE into one alert.
4. Exploit data is added when an alert is read, so it's always the latest.

The first run loads the past year. After that, only changes are read. Changing `tools.ts` loads the year again on the next start. If you change how records are read, raise `PARSER_VERSION` in [`collect.ts`](src/collect.ts) to do the same.

When a source doesn't say which versions are affected, or says it in a way the collector can't read, the alert has an empty `versions` list. It means "unknown", not "safe".

## Which versions are affected

[`versions.ts`](src/versions.ts) compares a version with the affected ones. The answer is `yes`, `no` or `unknown`, and only a `no` hides an alert. Without a version, it's always `unknown`.

A short version such as `18` stands for every 18.x release. If only some of those are affected, the answer is "unknown".

Windows and SQL Server need the build as well, such as `11 25H2 26200.10248`. Without it, there's no way to tell which updates are installed.

## API

Everything the collector knows, as read-only JSON on port 4001. It knows nothing about users or stacks. It isn't published, so only other containers can reach it.

| Request | What it returns |
| --- | --- |
| `GET /v1/version` | The data version, as `dataVersion` |
| `GET /v1/status` | When each source last worked. This can change without a new data version. |
| `GET /v1/tools` | What is watched for each tool |
| `GET /v1/tools/<tool>/alerts?version=18.3` | Every alert about a tool, except the ones that version is known to be safe from. Leave out the version if it isn't known. |
| `POST /v1/summaries` | The start of the descriptions of up to 1,000 alerts, by id. Send `{"ids": ["cve-2026-53362"]}`. |
| `GET /v1/alerts` | Alerts, newest first. Takes the [filters below](#filters). |
| `GET /v1/alerts/<id>?versions=postgresql@18.3,linux@6.12` | Everything about one alert. With `versions`, also what it means for each version of a tool it's about. |

### Filters

`/v1/alerts` takes these:

| Filter | Example |
| --- | --- |
| `tools` | `tools=nextjs,postgresql` |
| `kind` | `vulnerability`, `end-of-life` or `release` |
| `severity` | `severity=high` for high and critical. This leaves out vulnerabilities nobody has rated yet. |
| `exploited` | `exploited` for the ones in CISA's catalog |
| `since` | `since=2026-12-01` |
| `limit`, `offset` | `limit=50&offset=100`. The limit can be up to 200. |

### Answers

For a version, `answer` is `yes`, `no` or `unknown`, and `action` says what to do.

In `versions`, URL-encode each version by itself, and then the whole list as usual. That way a version can have a comma in it.

**The data version** is a number that goes up whenever an alert or its exploit data changes. Every answer has it in the `data-version` header, so whoever keeps a copy knows when to ask again. Compare it with "is it different", not "is it higher", because it starts over with a new database.

**Changing it.** Adding a field is always fine. Removing or renaming one needs a `/v2/` that runs next to `/v1/` until nothing uses the old one. After a change to how versions are compared, the app's API keeps its earlier answers until the next data version. Restart it to see the change right away.

To try it out:

```bash
docker compose exec collector-api node -e "fetch('http://localhost:4001/v1/tools/postgresql/alerts?version=18.3').then((r) => r.json()).then(console.log)"
```

## What it can't see yet

- **HTML, CSS & JS, CircleCI and Bitbucket** have no public source in a fixed format, so nothing is watched for them. `/tools` says so.
- **Ubuntu, Debian and Alpine** only get the few vulnerabilities that name them directly. Most are filed under the affected package, and need each distribution's own security feed.
- **News and incidents**, such as a breach at Okta, need the vendors' blogs and status pages.
- **Which GitHub Actions you use.** A stack with GitHub Actions gets alerts about every published action, so each one starts with "If you use".
- **Which parts you use.** A version of the Linux kernel gets every flaw in it, including drivers you don't have. One release can bring dozens of alerts that all need the same upgrade.
