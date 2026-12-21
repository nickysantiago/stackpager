import { InvalidInput } from "../shared/input.ts";

// Everything the app's API knows about alerts comes from the collector's API.
//
// Answers are kept until the collector has new data, because most requests need
// a large part of them. While the collector's API can't be reached, the kept
// answers are used for as long as it takes.

/** Sent at the same time. More wouldn't be faster, and the ones at the back could time out. */
const MAX_AT_ONCE = 4;
/** Fits the longest versions people can enter into one address. */
const VERSIONS_PER_REQUEST = 10;

/** Nothing can be said right now: the collector's API doesn't answer, and never answered this before. */
export class Unavailable extends Error {}

/** An alert about a tool. The ones a version is known to be safe from are never listed, so there's no "no". */
export type ToolAlert = {
  id: string;
  kind: string;
  title: string;
  cve: string | null;
  severity: string | null;
  cvss: number | null;
  published: string;
  exploited: boolean;
  answer: "yes" | "unknown";
  action: string;
};
/** The rest of an alert's details is passed on as it is. */
type Details = { id: string; kind: string; severity: string | null; published: string; tools: { id: string }[] };
export type ToolVersion = { tool: string; version: string };
export type Verdict = ToolVersion & { answer: "yes" | "no" | "unknown"; action: string };
type SourceStatus = {
  name: string;
  label: string;
  checked: string | null;
  succeeded: string | null;
  late: boolean;
  error: string | null;
};
type Status = { ok: boolean; sources: SourceStatus[] };

/** `version` is the data version it came with, and `asked` the newest one we knew of when asking. */
type Copy = { value: unknown; size: number; version: number; asked: number | null };

const isUnavailable = (error: unknown): error is Unavailable => error instanceof Unavailable;

export type Collector = ReturnType<typeof createCollector>;

export function createCollector(
  url: string,
  {
    /** How often to ask whether there's new data, and how soon to try again when there's no answer. */
    every = 30_000,
    retry = 5_000,
    timeout = 10_000,
    /** How much to keep, in characters of JSON. In memory it takes a few times as much. */
    maxSize = 50_000_000,
  } = {},
) {
  /** By path. The ones used last are at the end. */
  const copies = new Map<string, Copy>();
  let size = 0;
  const loading = new Map<string, Promise<unknown>>();
  let running = 0;
  const waiting: (() => void)[] = [];

  /** The data version at the last check. */
  let current: number | null = null;
  let status: Status | null = null;
  let checked = 0;
  let reached = 0;
  let down = false;
  let checking: Promise<void> | null = null;
  let timer: NodeJS.Timeout | undefined;
  let closed = false;

  function schedule(delay: number) {
    clearTimeout(timer);
    if (!closed) timer = setTimeout(check, delay).unref();
  }

  function setDown(reason: unknown) {
    if (down) return;
    down = true;
    console.error("The collector's API can't be reached:", reason);
    schedule(retry);
  }

  async function send(path: string, body?: object) {
    let response: Response;
    let text: string;
    try {
      response = await fetch(url + path, {
        ...(body && { method: "POST", body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(timeout),
      });
      text = await response.text();
    } catch (error) {
      setDown(error);
      throw new Unavailable("the collector can't be reached");
    }
    if (response.status >= 500) throw new Unavailable("the collector can't answer");
    const value = JSON.parse(text);
    if (response.status === 400) throw new InvalidInput(value.error);
    if (response.status !== 200 && response.status !== 404)
      throw new Error(`The collector's API answered ${response.status} for ${path}`);
    return {
      value: response.ok ? value : null,
      size: path.length + text.length,
      version: Number(response.headers.get("data-version")),
    };
  }

  /** Sends a request once it's its turn. */
  async function sendInTurn(path: string, body?: object) {
    if (running >= MAX_AT_ONCE) {
      await new Promise<void>((resolve) => waiting.push(resolve));
      // Whoever was ahead has just found out, so waiting for the same again is no use.
      if (down) {
        finish();
        throw new Unavailable("the collector can't be reached");
      }
    } else running++;
    try {
      return await send(path, body);
    } finally {
      finish();
    }
  }
  function finish() {
    const next = waiting.shift();
    if (next) next();
    else running--;
  }

  function drop(key: string) {
    size -= copies.get(key)?.size ?? 0;
    copies.delete(key);
  }

  function keep(key: string, copy: Copy) {
    drop(key);
    copies.set(key, copy);
    size += copy.size;
    for (const oldest of copies.keys()) {
      if (size <= maxSize) break;
      drop(oldest);
    }
  }

  function use(key: string) {
    const copy = copies.get(key);
    if (!copy) return null;
    copies.delete(key);
    copies.set(key, copy);
    return copy;
  }

  /** There's no use in asking again while the collector can't be reached. The next check finds out when it's back. */
  const isGood = ({ version, asked }: Copy) => down || version === current || asked === current;

  /** Asks for a path. Whoever wants the same meanwhile gets the same answer. */
  function load(path: string) {
    const known = loading.get(path);
    if (known) return known;
    const asked = current;
    const promise = sendInTurn(path)
      .then(({ value, ...rest }) => {
        if (value === null) drop(path);
        else keep(path, { value, asked, ...rest });
        return value as unknown;
      })
      .finally(() => loading.delete(path));
    loading.set(path, promise);
    return promise;
  }

  /** Null if there's nothing at that path. */
  async function get<T>(path: string): Promise<T | null> {
    const copy = use(path);
    if (copy && isGood(copy)) return copy.value as T;
    try {
      return (await load(path)) as T | null;
    } catch (error) {
      if (copy && isUnavailable(error)) return copy.value as T;
      throw error;
    }
  }

  /** Finds out whether there's new data. The status comes with the data version, so one request is enough. */
  function check() {
    checking ??= (async () => {
      try {
        const { value, version } = await send("/v1/status");
        if (down) console.log("The collector's API is back");
        [status, current, down, reached] = [value, version, false, Date.now()];
      } catch (error) {
        setDown(error);
      }
      checked = Date.now();
      checking = null;
      schedule(down ? retry : every);
    })();
    return checking;
  }

  return {
    check,
    /** Stops checking for new data. */
    close() {
      closed = true;
      clearTimeout(timer);
    },

    /** When each source last worked, as of the last check. */
    async getStatus(): Promise<Status> {
      if (!status) await check();
      if (!status) throw new Unavailable("the collector can't be reached");
      // A restart takes seconds and changes nothing. Like a source, it's late after three rounds.
      if (Date.now() - reached <= 3 * every) return status;
      const collector = {
        name: "collector",
        label: "the collector",
        checked: new Date(checked).toISOString(),
        succeeded: new Date(reached).toISOString(),
        late: true,
        error: "can't be reached, so alerts may be out of date",
      };
      return { ok: false, sources: [...status.sources, collector] };
    },

    getTools: async () => (await get<{ tools: { id: string }[] }>("/v1/tools"))!,

    /** The public list of alerts, with the filters as they came in. */
    listAlerts: (search: string) => get<object>(`/v1/alerts${search}`),

    /** Everything about one alert, or null. */
    getAlert: (id: string) => get<Details>(`/v1/alerts/${encodeURIComponent(id)}`),

    /** Every alert about a tool that may apply to a version. */
    async getToolAlerts(tool: string, version: string): Promise<ToolAlert[]> {
      const path = `/v1/tools/${encodeURIComponent(tool)}/alerts?version=${encodeURIComponent(version)}`;
      try {
        const answer = await get<{ alerts: ToolAlert[] }>(path);
        if (!answer) throw new InvalidInput(`unknown tool: ${tool}`);
        return answer.alerts;
      } catch (error) {
        if (!isUnavailable(error)) throw error;
        throw new Unavailable(`alerts for ${tool} ${version}`.trimEnd() + ` aren't available: ${error.message}`);
      }
    },

    /** What an alert means for each of these versions. Tools it isn't about are left out. */
    async getVerdicts(id: string, versions: ToolVersion[]): Promise<Verdict[]> {
      // Encoded one by one as well, because people can put a comma in a version.
      const wanted = [...new Set(versions.map(({ tool, version }) => `${tool}@${encodeURIComponent(version)}`))];
      const parts = [];
      for (let start = 0; start < wanted.length; start += VERSIONS_PER_REQUEST) {
        const list = encodeURIComponent(wanted.slice(start, start + VERSIONS_PER_REQUEST).join(","));
        parts.push(get<{ versions: Verdict[] }>(`/v1/alerts/${encodeURIComponent(id)}?versions=${list}`));
      }
      return (await Promise.all(parts)).flatMap((part) => part?.versions ?? []);
    },

    /** The start of each alert's description. A list is still useful without, so ones that can't be loaded are left out. */
    async getSummaries(ids: string[]): Promise<Map<string, string>> {
      const keyOf = (id: string) => `summary ${id}`;
      const kept = ids.flatMap((id) => {
        const copy = use(keyOf(id));
        return copy ? [{ id, copy }] : [];
      });
      const summaries = new Map(kept.map(({ id, copy }) => [id, copy.value as string]));
      const good = new Set(kept.filter(({ copy }) => isGood(copy)).map(({ id }) => id));
      const missing = ids.filter((id) => !good.has(id));
      if (missing.length === 0 || down) return summaries;
      const asked = current;
      try {
        const { value, version } = await sendInTurn("/v1/summaries", { ids: missing });
        for (const [id, summary] of Object.entries<string>(value.summaries)) {
          keep(keyOf(id), { value: summary, size: keyOf(id).length + summary.length, version, asked });
          summaries.set(id, summary);
        }
      } catch (error) {
        if (!isUnavailable(error)) throw error;
      }
      return summaries;
    },
  };
}
