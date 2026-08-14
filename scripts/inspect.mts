/**
 * Ad-hoc verification of change detection.
 *
 *   pnpm exec tsx scripts/inspect.mts
 *
 * Re-sweeps everything (expecting no changes, which proves the pipeline is
 * idempotent), then rewrites one stored snapshot to simulate a competitor
 * edit and re-checks that source to confirm the diff is detected and readable.
 */
import "dotenv/config";
import { prisma } from "@/lib/db";
import { checkSource, runSweep } from "@/lib/monitor";
import { hash } from "@/lib/collect/extract";

console.log("▸ Re-sweep (expect every source unchanged)");
const again = await runSweep({ force: true, analyze: false });
const tally = again.outcomes.reduce<Record<string, number>>((a, o) => {
  a[o.status] = (a[o.status] ?? 0) + 1;
  return a;
}, {});
console.log(`  ${JSON.stringify(tally)}`);

const pricing = await prisma.source.findFirst({ where: { kind: "pricing", enabled: true } });
if (!pricing) {
  console.log("\nNo pricing source to test against.");
  await prisma.$disconnect();
  process.exit(0);
}

const snap = await prisma.snapshot.findFirst({
  where: { sourceId: pricing.id },
  orderBy: { fetchedAt: "desc" },
});
if (!snap) {
  console.log("\nNo snapshot for the pricing source.");
  await prisma.$disconnect();
  process.exit(0);
}

console.log(`\n▸ Simulating a prior version of ${pricing.url}`);
const doctored = snap.text
  .split("\n")
  .filter((_, i) => i !== 3)
  .concat(["$9 per user / month", "Team plan — for growing teams"])
  .join("\n");

await prisma.snapshot.update({
  where: { id: snap.id },
  data: { text: doctored, contentHash: hash(doctored) },
});

const outcome = await checkSource(pricing.id, { analyze: false });
console.log(`  outcome: ${outcome.status}${outcome.detail ? ` (${outcome.detail})` : ""}`);

const change = await prisma.change.findFirst({
  where: { sourceId: pricing.id },
  orderBy: { detectedAt: "desc" },
});
if (change && change.changeType === "update") {
  console.log(`  similarity: ${(change.similarity * 100).toFixed(1)}%`);
  console.log(`  added ${change.addedCount} / removed ${change.removedCount}`);
  console.log("\n  diff:");
  for (const line of [change.addedText, change.removedText].join("\n").split("\n").filter(Boolean)) {
    console.log(`    ${line}`);
  }
} else {
  console.log("  no update-type change was recorded — detection did not fire");
}

await prisma.$disconnect();
console.log("");
