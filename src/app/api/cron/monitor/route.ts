import { NextResponse } from "next/server";
import { analyzeBacklog, runSweep } from "@/lib/monitor";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

/**
 * Scheduled sweep. Wired up in vercel.ts; Vercel Cron sends
 * `Authorization: Bearer $CRON_SECRET` when CRON_SECRET is set.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const sweep = await runSweep({ trigger: "cron" });
  // Pick up anything captured while the AI key was missing or rate-limited.
  const backlog = await analyzeBacklog(10);

  return NextResponse.json({ sweep, backlog });
}
