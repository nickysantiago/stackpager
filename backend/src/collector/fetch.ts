import { setTimeout as sleep } from "node:timers/promises";

const RETRIES = 3;

/** fetch() with a time limit, which tries again when the server is busy or the connection drops. */
export async function request(url: string, { headers = {}, timeout = 60_000 } = {}): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    let problem: string;
    try {
      const response = await fetch(url, {
        headers: { "user-agent": "vulnerability-collector", ...headers },
        signal: AbortSignal.timeout(timeout),
      });
      if (response.ok) return response;
      problem = `HTTP ${response.status}`;
      // Other 4xx errors won't change by asking again. Neither will a used-up rate limit.
      if (response.status < 500 && response.status !== 408) throw new HttpError(url, response, await response.text());
    } catch (error) {
      if (error instanceof HttpError) throw error;
      problem = error instanceof Error ? error.message : String(error);
    }
    if (attempt === RETRIES) throw new Error(`${withoutQuery(url)}: ${problem}`);
    await sleep(attempt * 2_000);
  }
}

export class HttpError extends Error {
  readonly status: number;
  constructor(url: string, response: Response, body: string) {
    const limited = response.headers.get("x-ratelimit-remaining") === "0";
    // The query can be very long, and the reason is in the body.
    super(`${withoutQuery(url)}: ${limited ? "rate limit used up" : `HTTP ${response.status} ${body.slice(0, 200)}`}`);
    this.status = response.status;
  }
}

export async function requestJson<T>(url: string, options?: Parameters<typeof request>[1]): Promise<T> {
  return (await request(url, options)).json() as Promise<T>;
}

function withoutQuery(url: string) {
  return url.split("?")[0];
}
