# Stackpager backend

Nothing here yet. This is where the API, the vulnerability and news monitoring, and email delivery will go.

Until then, the frontend uses sample alerts and saves stacks and comments in the browser. These are the files to replace with API calls, all in `frontend/src/lib/`:

| File | What it stands in for |
| --- | --- |
| `alerts.ts` | The list of alerts |
| `alert-details.ts` | CVE records, exploit probability and links for each alert |
| `stack-store.ts` | Saved stacks |
| `comment-store.ts` | Saved comments |

## Comments must be private

Only the person who wrote a comment may read or delete it. The frontend filters comments by author, but that only decides what the page shows. The API has to take the author from the signed-in session and check it on every request.

## Data sources

The sample alert details came from these public sources. EPSS scores change daily, so refresh them daily.

| Data | Source |
| --- | --- |
| CVE records | `https://cveawg.mitre.org/api/cve/<CVE id>` |
| Exploit probability (EPSS) | `https://api.first.org/data/v1/epss?cve=<CVE id>` |
| Known exploitation (KEV) | [CISA's Known Exploited Vulnerabilities catalog](https://www.cisa.gov/known-exploited-vulnerabilities-catalog) |
