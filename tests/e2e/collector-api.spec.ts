import type { APIRequestContext } from "@playwright/test";
import { LINUX_END, MONGODB, NODE, POSTGRES, REACT } from "./data";
import { expect, open, test } from "./fixtures";

// The collector's API in its own container, asked the way the app's API will.

const url = process.env.COLLECTOR_API_URL ?? "http://localhost:4001";
type Listed = { id: string; answer: string };

async function ask(request: APIRequestContext, path: string) {
  const response = await request.get(url + path);
  expect(response.status(), path).toBe(200);
  return response.json();
}

test("knows every alert of the sample stacks", async ({ page, request }) => {
  const question = page.waitForRequest("**/api/match/summary");
  await open(page, "/stacks");
  const { stacks } = (await question).postDataJSON();
  expect(stacks).toHaveLength(4);

  const found = new Map<string, Listed>();
  for (const { tools } of stacks) {
    for (const tool of tools) {
      // What the app gives a stack with only this tool, and without rules that leave anything out.
      const stack = {
        id: "all",
        tools: [{ ...tool, since: "" }],
        minSeverity: "low",
        news: ["end-of-life", "release"],
      };
      const answer = await request.post("/api/match/alerts", { data: { stacks: [stack], limit: 1000 } });
      const expected = (await answer.json()).alerts.map(({ id, title, action }: Record<string, string>) => ({
        id,
        title,
        action,
      }));
      const { alerts } = await ask(request, `/v1/tools/${tool.id}/alerts?version=${encodeURIComponent(tool.version)}`);
      expect(
        alerts.map(({ id, title, action }: Record<string, string>) => ({ id, title, action })),
        `${tool.id} ${tool.version}`,
      ).toEqual(expected);
      for (const alert of alerts) found.set(alert.id, alert);
    }
  }
  for (const { id } of [NODE, POSTGRES, MONGODB, REACT, LINUX_END]) expect(found.get(id)?.answer, id).toBe("yes");
});

test("explains one alert, and says which data that's from", async ({ request }) => {
  const alert = await ask(request, `/v1/alerts/${NODE.id}?versions=nodejs@24.22.3,nodejs@24.24.0,react@19.3.1`);
  expect(alert.title).toBe(NODE.title);
  expect(alert.versions).toEqual([
    { tool: "nodejs", version: "24.22.3", answer: "yes", action: "Upgrade to 24.24.0" },
    { tool: "nodejs", version: "24.24.0", answer: "no", action: expect.any(String) },
  ]);

  const { dataVersion } = await ask(request, "/v1/version");
  const response = await request.post(`${url}/v1/summaries`, { data: { ids: [NODE.id] } });
  expect(response.headers()["data-version"]).toBe(String(dataVersion));
  expect((await response.json()).summaries[NODE.id]).toContain("A crafted header lets a second request through.");
});
