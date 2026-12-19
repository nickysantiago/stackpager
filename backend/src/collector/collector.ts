import { setTimeout as sleep } from "node:timers/promises";
import { connect, migrate } from "../shared/db.ts";
import { isDue, runSource, sources } from "./collect.ts";

// Checks every source on its own schedule, one at a time. The times are kept in
// the database, so a restart doesn't make it check everything again.

const sql = connect();
// Docker stops containers with SIGTERM, which Node ignores as a container's main
// process. Stopping halfway is safe: unfinished work is repeated on the next start.
for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => process.exit(0));

await migrate(sql);
console.log("collector: started");

for (;;) {
  for (const source of sources) {
    if (await isDue(sql, source)) await runSource(sql, source);
  }
  await sleep(30_000);
}
