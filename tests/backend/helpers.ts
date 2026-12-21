import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { mock } from "node:test";
import { crc32 } from "node:zlib";
import type { CveRecord } from "../../backend/src/collector/sources/cve-record.ts";
import { daysAgo } from "../../backend/src/shared/dates.ts";

/** A CVE record with only the parts a test cares about filled in. */
export function cveRecord(
  id: string,
  cna: Partial<CveRecord["containers"]["cna"]>,
  meta: Partial<CveRecord["cveMetadata"]> = {},
  adp: CveRecord["containers"]["adp"] = [],
): CveRecord {
  return {
    cveMetadata: {
      cveId: id,
      state: "PUBLISHED",
      assignerShortName: "vendor",
      datePublished: `${daysAgo(3)}T10:00:00.000Z`,
      dateUpdated: `${daysAgo(2)}T10:00:00.000Z`,
      ...meta,
    },
    containers: { cna: { descriptions: [{ lang: "en", value: "A flaw. More text." }], ...cna }, adp },
  };
}

export const postgres = (
  versions: object[] = [{ version: "18", lessThan: "18.4", status: "affected", versionType: "rpm" }],
) => ({
  vendor: "n/a",
  product: "PostgreSQL",
  defaultStatus: "unaffected",
  versions,
});

export function githubAdvisory(changes: object = {}) {
  return {
    ghsa_id: "GHSA-aaaa-bbbb-cccc",
    cve_id: "CVE-2026-1000",
    html_url: "https://github.com/advisories/GHSA-aaaa-bbbb-cccc",
    summary: "Next.js: cookies can leak",
    description: "## Long\nMarkdown text",
    severity: "medium",
    references: ["https://github.com/vercel/next.js/commit/abc", "https://nextjs.org/blog/fix"],
    published_at: `${daysAgo(5)}T22:00:00Z`,
    updated_at: `${daysAgo(4)}T22:00:00Z`,
    withdrawn_at: null,
    vulnerabilities: [
      {
        package: { ecosystem: "npm", name: "next" },
        vulnerable_version_range: ">= 15.0.0, <= 15.5.28",
        first_patched_version: "15.5.29",
      },
      {
        package: { ecosystem: "npm", name: "next" },
        vulnerable_version_range: ">= 16.0.0, < 16.4.5",
        first_patched_version: "16.4.5",
      },
    ],
    cvss_severities: {
      cvss_v3: { vector_string: null, score: 0 },
      cvss_v4: { vector_string: "CVSS:4.0/AV:N", score: 6 },
    },
    cwes: [{ cwe_id: "CWE-200", name: "Exposure of Sensitive Information" }],
    ...changes,
  };
}

/** Builds an uncompressed zip file. */
export function zip(files: Record<string, string | Buffer>): Buffer {
  const parts: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.from(content);
    const path = Buffer.from(name);
    const fields = Buffer.alloc(26);
    fields.writeUInt16LE(20, 0);
    fields.writeUInt32LE(crc32(data), 10);
    fields.writeUInt32LE(data.length, 14);
    fields.writeUInt32LE(data.length, 18);
    fields.writeUInt16LE(path.length, 22);
    parts.push(Buffer.from("PK\x03\x04"), fields, path, data);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    directory.push(Buffer.from("PK\x01\x02\x14\x00"), fields, tail, path);
    offset += 30 + path.length + data.length;
  }
  const listing = Buffer.concat(directory);
  const end = Buffer.alloc(18);
  end.writeUInt16LE(Object.keys(files).length, 4);
  end.writeUInt16LE(Object.keys(files).length, 6);
  end.writeUInt32LE(listing.length, 8);
  end.writeUInt32LE(offset, 12);
  return Buffer.concat([...parts, listing, Buffer.from("PK\x05\x06"), end]);
}

export type Answer = object | string | Buffer | Response | undefined;

/** Replaces the internet. Each request goes to `answer`, and anything it doesn't know is a 404. */
export function fakeInternet(answer: (url: URL) => Answer) {
  const requests: URL[] = [];
  mock.method(globalThis, "fetch", async (input: string) => {
    const url = new URL(input);
    requests.push(url);
    const body = answer(url);
    if (body instanceof Response) return body;
    if (body === undefined) return new Response("{}", { status: 404 });
    if (typeof body === "string") return new Response(body);
    if (Buffer.isBuffer(body)) return new Response(new Uint8Array(body));
    return Response.json(body);
  });
  return requests;
}

/** Starts a server on any free port, and returns its address. */
export async function listen(server: Server) {
  server.listen(0);
  await once(server, "listening");
  return `http://localhost:${(server.address() as AddressInfo).port}`;
}
