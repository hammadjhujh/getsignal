import { NextResponse } from "next/server";
import { runSweep } from "@/lib/monitor";

export const maxDuration = 300;

/**
 * External trigger for a monitoring sweep.
 *
 * Protected by MONITOR_SECRET when set; left open otherwise so local
 * development doesn't need configuration.
 */
function authorized(req: Request): boolean {
  const secret = process.env.MONITOR_SECRET;
  if (!secret) return true;
  const header = req.headers.get("authorization") ?? "";
  return header === `Bearer ${secret}`;
}

export async function POST(req: Request) {
  if (!authorized(req)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: { competitorId?: string; force?: boolean; analyze?: boolean; limit?: number } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    // An empty body means "sweep everything that is due".
  }

  const result = await runSweep({
    trigger: "manual",
    competitorId: body.competitorId,
    force: body.force ?? false,
    analyze: body.analyze ?? true,
    limit: body.limit,
  });

  return NextResponse.json(result);
}
