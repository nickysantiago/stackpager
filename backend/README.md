# Stackpager backend

The app's API. It decides which alerts each stack gets. To start it, see the [main README](../README.md#run-it).

Everything about the alerts themselves comes from the [collector's API](../collector/README.md#api). The two share no files, and this one has no access to the collector's database.

| Path | What's in it |
| --- | --- |
| [`src/api.ts`](src/api.ts) | Starts the [API](#api) |
| [`src/match.ts`](src/match.ts) | The rules for stacks: filters, sorting and counts |
| [`src/collector.ts`](src/collector.ts) | [Asks the collector's API](#asking-the-collector), and keeps its answers |

## From alert to stack

[`match.ts`](src/match.ts) decides which alerts a stack gets. For each version, the collector says [whether it's affected](../collector/README.md#which-versions-are-affected), and has three answers:

| Is the version affected? | The stack gets the alert |
| --- | --- |
| Yes | Always, unless it's from before the stack's own start |
| No | Never |
| Unknown, or no version entered | Only if it also came out after the tool was added, or up to 30 days before |

A new stack starts 7 days before it was created. Stacks from before that rule have no start, so they get everything.

The stack's own settings come on top: the lowest severity, and the kinds of news. A vulnerability that nobody has rated yet is only included when the stack asks for everything.

## Asking the collector

The address of the collector's API is in `COLLECTOR_API_URL`.

- The backend keeps each answer in memory, and asks every 30 seconds whether there's a new data version. If there is, it asks again the next time someone needs that answer.
- While the collector's API can't be reached, it keeps using the answers it has, however old. A question it never asked before gets a 503, so it can't be mistaken for "no alerts".
- After 90 seconds of that, `/status` lists `collector` as late, and the app says that alerts may be missing.
- A request to the collector's API gets 10 seconds, and people with the same question at the same time share one request.

[`tests/contract`](../tests/contract) checks that the two still understand each other.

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

`/alerts` takes the same [filters as the collector's API](../collector/README.md#filters), and passes them on.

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

## Still to build

Sign-in, email, and saving stacks and comments. Until then, the frontend keeps stacks and comments in the browser, in `stack-store.ts` and `comment-store.ts` under `frontend/src/lib/`. Emails should use the same rules as the app, from `src/match.ts`.

**Comments must be private.** Only the person who wrote a comment may read or delete it. The frontend filters comments by author, but that only decides what the page shows. The API has to take the author from the signed-in session and check it on every request.
