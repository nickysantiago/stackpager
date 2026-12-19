import { apiUrl } from "@/lib/server-api";

const questions = ["summary", "alerts", "alert"];

/** Passes questions about stacks on to the API, which checks the contents. */
export async function POST(request: Request, { params }: RouteContext<"/api/match/[question]">) {
  const { question } = await params;
  if (!questions.includes(question)) return Response.json({ error: "not found" }, { status: 404 });
  if (Number(request.headers.get("content-length") ?? 0) > 2_000_000) {
    return Response.json({ error: "that's too much at once" }, { status: 413 });
  }
  try {
    const answer = await fetch(`${apiUrl}/match/${question}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: await request.text(),
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
    return new Response(answer.body, {
      status: answer.status,
      headers: { "content-type": "application/json", "cache-control": "no-store" },
    });
  } catch (error) {
    console.error("Can't reach the API:", error);
    return Response.json({ error: "alerts aren't available right now" }, { status: 502 });
  }
}
