import type { IncomingMessage } from "node:http";

// Reads and checks what comes in over the network.

const MAX_BODY = 2_000_000;

export class InvalidInput extends Error {}

export function oneOf(value: string | null, allowed: string[], name: string) {
  if (value !== null && !allowed.includes(value))
    throw new InvalidInput(`${name} must be one of: ${allowed.join(", ")}`);
  return value;
}

export function wholeNumber(value: string | null, name: string, fallback: number, max: number) {
  if (value === null) return fallback;
  if (!/^\d{1,7}$/.test(value) || Number(value) > max) throw new InvalidInput(`${name} must be a number up to ${max}`);
  return Number(value);
}

export async function readBody(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY) throw new InvalidInput("that's too much at once");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new InvalidInput("send valid JSON");
  }
}
